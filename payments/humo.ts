import type { DocumentData } from 'firebase-admin/firestore';
import { digest } from './owner.js';
import { hookUrl, telegram, updates } from './telegram.js';

export function isHumo(message: any) {
  const from = message?.from;
  return from?.is_bot === true && from.username?.toLowerCase() === 'humocardbot' &&
    Number.isSafeInteger(from.id) && from.id > 0 && from.id === message.chat?.id &&
    message.chat.type === 'private' && !message.forward_origin && !message.via_bot &&
    Boolean(message.business_connection_id) && !message.sender_chat;
}

// Only the owner's connected chat can supply evidence. A direct bot reply or
// failure from an old /start probe says nothing about that chat.
export async function status(owner: DocumentData | undefined, token: string) {
  if (!owner || owner.connected !== digest(token)) return 'setup';
  if (!owner.owner) return 'pair';
  const hook = await telegram(token, 'getWebhookInfo');
  if (hook.url && hook.url !== hookUrl) return 'existing_hook';
  if (!hook.url || (hook.allowed_updates?.length &&
      updates.some(type => !hook.allowed_updates.includes(type)))) return 'hook_missing';
  if (hook.pending_update_count > 0 && hook.last_error_date > Date.now() / 1000 - 120)
    return 'delivery_pending';
  return 'linked';
}
