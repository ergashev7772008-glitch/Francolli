import { randomBytes, createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { bot, hookSecret, hookUrl, telegram, updates, site, TelegramError } from './telegram.js';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const ownerDoc = (db: Firestore) => db.doc('francolliPayments/owner');

async function installWebhook(token: string) {
  const [account, hook] = await Promise.all([
    telegram(token, 'getMe'), telegram(token, 'getWebhookInfo'),
  ]);
  if (account?.username?.toLowerCase() !== bot) return { error: 'wrong_bot' };
  if (typeof hook?.url !== 'string') return { error: 'telegram_hook' };
  if (hook.url && hook.url !== hookUrl) return { error: 'existing_hook' };
  // InfoPul already has chat access in Telegram. Register only the site's
  // authenticated webhook, without changing the bot's business permissions.
  const installed = await telegram(token, 'setWebhook', {
    url: hookUrl, secret_token: hookSecret(token), allowed_updates: updates,
  });
  return installed === true ? {ok:true} : {error:'telegram_hook'};
}

// Register only on the shop's production deployment. Never create an owner
// or issue a pairing link at build time. Keep cash checkout deployable.
export async function registerInfoPul(env: NodeJS.ProcessEnv) {
  const token = env.INFOPUL_BOT_TOKEN?.trim();
  if (env.VERCEL !== '1' || env.VERCEL_ENV !== 'production' ||
      env.VERCEL_PROJECT_PRODUCTION_URL !== new URL(site).host || !token) return 'skipped';
  try {
    const result = await installWebhook(token);
    return result.error || 'registered';
  } catch (error) {
    // Telegram request URLs contain credentials.
    return error instanceof TelegramError ? error.reason : 'unavailable';
  }
}

export async function connect(db: Firestore, token: string) {
  const ref = ownerDoc(db);
  const current = await ref.get();
  const hook = await installWebhook(token);
  if (hook.error) return {error: hook.error};
  if (current.get('owner')) {
    await ref.update({ connected: digest(token) });
    return { linked: true };
  }
  const key = randomBytes(24).toString('hex');
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).get('owner')) throw new Error('linked');
    tx.set(ref, { pairHash: digest(key), pairUntil: Date.now() + 5 * 60_000, connected: digest(token) });
  });
  return { url: 'https://t.me/' + bot + '?start=pair_' + key };
}

export function privateSender(message: any) {
  const id = message?.from?.id;
  return Number.isSafeInteger(id) && id > 0 && !message.from.is_bot &&
    message.chat?.type === 'private' && id === message.chat.id ? id : null;
}

export async function pair(db: Firestore, token: string, message: any) {
  const id = privateSender(message);
  const key = /^\/start pair_([a-f0-9]{48})$/.exec(message?.text ?? '')?.[1];
  if (!id || !key) return false;
  const ref = ownerDoc(db);
  const linked = await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    if (!data || data.owner || data.pairUntil < Date.now() ||
        data.connected !== digest(token) || data.pairHash !== digest(key)) return false;
    tx.set(ref, { owner: id, connected: digest(token) });
    return true;
  });
  await telegram(token, 'sendMessage', {
    chat_id: id, text: linked ? 'InfoPul Francolli saytiga ulandi. Saytdagi «Do‘kon sozlamalari»ga qayting va karta oxirini tekshiring.'
      : 'Havola eskirgan yoki allaqachon ishlatilgan.',
  });
  return true;
}
