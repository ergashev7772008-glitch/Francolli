import { randomBytes, createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { bot, hookSecret, hookUrl, telegram } from './telegram.js';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const ownerDoc = (db: Firestore) => db.doc('francolliPayments/owner');

export async function connect(db: Firestore, token: string) {
  const ref = ownerDoc(db);
  const [current, account, hook] = await Promise.all([
    ref.get(), telegram(token, 'getMe'), telegram(token, 'getWebhookInfo'),
  ]);
  if (account.username?.toLowerCase() !== bot) return { error: 'wrong_bot' };
  if (hook.url && hook.url !== hookUrl) return { error: 'existing_hook' };
  await telegram(token, 'setMySettings', { can_communicate_with_bots: true, can_connect_to_business: true });
  await telegram(token, 'setWebhook', {
    url: hookUrl, secret_token: hookSecret(token), allowed_updates: ['message', 'business_connection', 'business_message'],
  });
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
    chat_id: id, text: linked ? 'Francolli do‘koni ulandi. Telegram sozlamalaridan faqat @HUMOcardbot chatiga ruxsat bering.'
      : 'Havola eskirgan yoki allaqachon ishlatilgan.',
  });
  return true;
}
