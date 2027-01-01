import type { Firestore } from 'firebase-admin/firestore';
import { digest, ownerDoc, pair, privateSender } from './owner.js';
import { telegram } from './telegram.js';

const peer = 'HUMOcardbot';
const windowMs = 120_000;
export function isHumo(message: any, business = false) {
  const from = message?.from;
  return from?.is_bot === true && from.username?.toLowerCase() === peer.toLowerCase() &&
    Number.isSafeInteger(from.id) && from.id > 0 && from.id === message.chat?.id &&
    message.chat.type === 'private' && !message.forward_origin && !message.via_bot &&
    Boolean(message.business_connection_id) === business && !message.sender_chat;
}

export async function status(db: Firestore, token: string) {
  const data = (await ownerDoc(db).get()).data();
  if (!data || data.connected !== digest(token)) return 'setup';
  if (!data.owner) return 'pair';
  if (data.peerId && data.peerId === data.replyFrom) return 'received';
  if (data.failed) return 'telegram';
  if (data.sentAt && Date.now() < data.sentAt + windowMs) return 'waiting';
  return data.sentAt ? 'unanswered' : 'linked';
}

// A probe runs only on an explicit admin request. Never echo messages to HUMO.
export async function probe(db: Firestore, token: string) {
  const ref = ownerDoc(db);
  const sentAt = Date.now();
  const start = await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    if (!data?.owner || data.connected !== digest(token)) return false;
    if (data.sentAt && sentAt < data.sentAt + windowMs) return false;
    tx.update(ref, { sentAt, failed: false, peerId: null, replyFrom: null });
    return true;
  });
  if (!start) return { error: 'wait' };
  try {
    const sent = await telegram(token, 'sendMessage', { chat_id: '@' + peer, text: '/start' });
    if (sent.chat?.type !== 'private' || !Number.isSafeInteger(sent.chat.id))
      throw new Error('telegram');
    await ref.update({ peerId: sent.chat.id });
  } catch (error) {
    await ref.update({ failed: true });
    throw error;
  }
  return { state: await status(db, token) };
}

export async function receive(db: Firestore, token: string, message: any) {
  if (isHumo(message)) {
    // Store transport metadata only. No text, card details, balances or OTPs.
    const ref = ownerDoc(db);
    await db.runTransaction(async tx => {
      const data = (await tx.get(ref)).data();
      if (data?.owner && data.connected === digest(token) && data.sentAt &&
          message.date >= Math.floor(data.sentAt / 1000) && Date.now() < data.sentAt + windowMs &&
          (!data.peerId || data.peerId === message.from.id) && !data.replyFrom) {
        tx.update(ref, { replyFrom: message.from.id });
      }
    });
    return;
  }
  if (message?.forward_origin || message?.business_connection_id || !privateSender(message)) return;
  if (await pair(db, token, message)) return;
  if (message.text === '/start') {
    await telegram(token, 'sendMessage', {
      chat_id: message.chat.id,
      text: 'Francolli. Chek yuborish uchun saytdagi buyurtma havolasidan kiring. PIN va SMS kodini yubormang.',
    });
  }
}
