import type { DocumentData } from 'firebase-admin/firestore';
import { digest } from './owner.js';
import { bot, hookUrl, telegram, TelegramError, updates } from './telegram.js';

export function isHumo(message: any) {
  const from = message?.from;
  return from?.is_bot === true && from.username?.toLowerCase() === 'humocardbot' &&
    Number.isSafeInteger(from.id) && from.id > 0 && from.id === message.chat?.id &&
    message.chat.type === 'private' && !message.forward_origin && !message.via_bot &&
    Boolean(message.business_connection_id) && !message.sender_chat;
}

// Only the owner's connected chat can supply evidence. A direct bot reply or
// failure from an old /start probe says nothing about that chat.
export function savedState(owner: DocumentData | undefined, token: string) {
  if (!owner || owner.connected !== digest(token)) return 'setup';
  if (!owner.owner) return 'pair';
  return 'linked';
}

async function webhookStatus(token: string) {
  const hook = await telegram(token, 'getWebhookInfo');
  if (typeof hook?.url !== 'string' || (hook.allowed_updates != null && !Array.isArray(hook.allowed_updates)))
    throw new TelegramError('telegram');

  if (hook.url && hook.url !== hookUrl) return 'existing_hook';
  if (!hook.url || (hook.allowed_updates?.length &&
      updates.some(type => !hook.allowed_updates.includes(type)))) return 'hook_missing';
  if (hook.pending_update_count > 0 && hook.last_error_date > Date.now() / 1000 - 120)
    return 'delivery_pending';
  return 'linked';
}

export async function status(owner: DocumentData | undefined, token: string) {
  const state = savedState(owner, token);
  return state === 'linked' ? webhookStatus(token) : state;
}

// Coalesce storefront checks. Order creation always rechecks the live webhook.
let health: {key: string; expires: number; online: Promise<boolean>} | undefined;
export function infoPulOnline(token: string) {
  const key = digest(token);
  if (!health || health.key !== key || health.expires < Date.now()) {
    const online = Promise.all([telegram(token, 'getMe'), webhookStatus(token)])
      .then(([account, state]) => account?.username?.toLowerCase() === bot && state === 'linked')
      .catch(() => false);
    health = {key, expires: Date.now() + 15000, online};
  }
  return health.online;
}
