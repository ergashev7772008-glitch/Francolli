import { createPrivateKey } from 'node:crypto';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

function clean(value?: string) {
  return (value || '').trim().replace(/^(["'])([\s\S]*)\1$/, '$2').trim();
}

// Accept a copied JSON field (including the trailing comma) as well as its value.
function field(input: string | undefined, name: string) {
  const text = (input || '').trim().replace(/,$/, '').trim();
  if (text.startsWith('"' + name + '"')) return clean(text.replace(/^"[^"]+"\s*:\s*/, ''));
  return clean(text);
}

class ConfigError extends Error {}

function serviceAccount(input?: string) {
  if (!input?.trim().startsWith('{')) return;
  try {
    const account = JSON.parse(input);
    if (account.type === 'service_account' && typeof account.client_email === 'string' &&
        typeof account.private_key === 'string' && typeof account.project_id === 'string') return account;
  } catch { /* Do not include any part of the JSON in errors. */ }
  throw new ConfigError('firebase_key');
}

export function paymentConfig(env: NodeJS.ProcessEnv) {
  const account = serviceAccount(env.FIREBASE_PRIVATE_KEY);
  const clientEmail = account?.client_email || field(env.FIREBASE_CLIENT_EMAIL, 'client_email');
  const projectId = field(env.FIREBASE_PROJECT_ID, 'project_id') || account?.project_id ||
    clientEmail.match(/@([a-z0-9-]+)\.iam\.gserviceaccount\.com$/)?.[1];
  const databaseId = field(env.FIRESTORE_DATABASE_ID, 'firestoreDatabaseId');
  if (!/^[^@\s]+@[^@\s]+\.gserviceaccount\.com$/.test(clientEmail)) throw new ConfigError('firebase_email');
  if (!projectId || !/^[a-z][a-z0-9-]+$/.test(projectId)) throw new ConfigError('firebase_project');
  if (!databaseId || /[\s/]/.test(databaseId)) throw new ConfigError('firebase_database');

  const pem = (account?.private_key || field(env.FIREBASE_PRIVATE_KEY, 'private_key')).replace(/(?:\\+r)?\\+n|\r\n?/g, '\n');
  let privateKey: string;
  try {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== 'rsa') throw new Error();
    privateKey = key.export({format:'pem', type:'pkcs8'}).toString();
  } catch {
    throw new ConfigError('firebase_key');
  }
  return { projectId, clientEmail, privateKey, databaseId };
}

let paymentCredential: ReturnType<typeof cert> | undefined;
let db: ReturnType<typeof getFirestore> | undefined;
export function getAdminDb() {
  if (db) return db;
  const {databaseId, ...account} = paymentConfig(process.env);
  paymentCredential = cert(account);
  const app = initializeApp({projectId: account.projectId, credential: paymentCredential}, 'francolli-payments');
  db = getFirestore(app, databaseId);
  return db;
}

// Provider errors may contain credentials, email addresses or customer data.
export function storageError(error: unknown) {
  if (error instanceof ConfigError) return error.message;
  const {code, message, details} = (error || {}) as Record<string, unknown>;
  const text = [code, message, details].join(' ');
  if (/invalid_grant|invalid jwt|invalid.credentials?|unauthenticated|invalid signature|access token|oauth2/i.test(text) || code === 16)
    return 'firebase_account';
  if (/SERVICE_DISABLED|has not been used|API.*disabled/i.test(text)) return 'firebase_api';
  if (/permission.denied|insufficient permissions/i.test(text) || code === 7) return 'firebase_access';
  if (code === 5 || (/not.found|database .*does not exist/i.test(text) && !/module/i.test(text))) return 'firebase_database';
  if (/resource.exhausted|quota/i.test(text) || code === 8) return 'firebase_quota';
  if (/deadline.exceeded|unavailable|ETIMEDOUT|ENOTFOUND/i.test(text) || code === 4 || code === 14) return 'firebase_network';
  if (/module|dependency|package/i.test(text)) return 'firebase_sdk';
  return 'service';
}

// A Firestore UNAUTHENTICATED can hide both credential and transport failures.
// Ask the Admin SDK to authenticate the very same account only on that failure.
// Share one check per warm instance for a minute. Never return or log the token.
let lastCheck: {until: number; result: Promise<string>} | undefined;

export function accountFailure(error: unknown, fullJson: boolean) {
  const e = error as {message?: string; response?: {data?: {error_description?: string}}};
  const detail = [e?.message, e?.response?.data?.error_description].join(' ');
  if (/invalid jwt signature|invalid signature|key (?:is )?(?:disabled|deleted|revoked)/i.test(detail))
    return fullJson ? 'firebase_key_rejected' : 'firebase_key_pair';
  if (/account (?:not found|has been deleted|has been disabled|disabled|does not exist)|invalid (?:email|issuer)|invalid_client/i.test(detail))
    return 'firebase_identity';
  if (/short.lived|reasonable timeframe|clock skew/i.test(detail)) return 'firebase_time';
  if (storageError(error) === 'firebase_network') return 'firebase_network';
  return 'firebase_account';
}

export async function paymentFailure(error: unknown) {
  const reason = storageError(error);
  if (reason !== 'firebase_account' || !paymentCredential) return reason;
  const now = Date.now();
  if (!lastCheck || now >= lastCheck.until) {
    const fullJson = !!process.env.FIREBASE_PRIVATE_KEY?.trim().startsWith('{');
    const result = paymentCredential.getAccessToken().then(
      () => 'firebase_transport',
      failure => accountFailure(failure, fullJson)
    );
    lastCheck = {until: now + 60_000, result};
  }
  return lastCheck.result;
}
