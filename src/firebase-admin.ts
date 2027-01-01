import { createPrivateKey } from 'node:crypto';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

function clean(value?: string) {
  return (value || '').trim().replace(/^(["'])([\s\S]*)\1$/, '$2').trim();
}

class ConfigError extends Error {}

export function paymentConfig(env: NodeJS.ProcessEnv) {
  const clientEmail = clean(env.FIREBASE_CLIENT_EMAIL);
  const projectId = clean(env.FIREBASE_PROJECT_ID) ||
    clientEmail.match(/@([a-z0-9-]+)\.iam\.gserviceaccount\.com$/)?.[1];
  const databaseId = clean(env.FIRESTORE_DATABASE_ID);
  if (!/^[^@\s]+@[^@\s]+\.gserviceaccount\.com$/.test(clientEmail)) throw new ConfigError('firebase_email');
  if (!projectId || !/^[a-z][a-z0-9-]+$/.test(projectId)) throw new ConfigError('firebase_project');
  if (!databaseId || /[\s/]/.test(databaseId)) throw new ConfigError('firebase_database');

  const pem = clean(env.FIREBASE_PRIVATE_KEY).replace(/(?:\\+r)?\\+n|\r\n?/g, '\n');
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

let db: ReturnType<typeof getFirestore> | undefined;
export function getAdminDb() {
  if (db) return db;
  const {databaseId, ...account} = paymentConfig(process.env);
  const app = initializeApp({projectId: account.projectId, credential: cert(account)}, 'francolli-payments');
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
  if (/not.found|database .*does not exist/i.test(text) && !/module/i.test(text) || code === 5) return 'firebase_database';
  if (/resource.exhausted|quota/i.test(text) || code === 8) return 'firebase_quota';
  if (/deadline.exceeded|unavailable|ETIMEDOUT|ENOTFOUND/i.test(text) || code === 4 || code === 14) return 'firebase_network';
  if (/module|dependency|package/i.test(text)) return 'firebase_sdk';
  return 'service';
}
