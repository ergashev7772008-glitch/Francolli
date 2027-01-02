import type { Firestore } from 'firebase-admin/firestore';
import { parseEvidence } from './evidence.js';
import { ownerDoc, digest, pair, privateSender } from './owner.js';
import { isHumo } from './humo.js';
import { recipientFor, type Recipient } from './recipient.js';
import { site, telegram } from './telegram.js';
import { customerState, recordReceipt, recordCredit, transfer, validReference, ready } from './transfers.js';
import { readReceipt } from './readReceipt.js';

const paidText = '✅ To‘lov tasdiqlandi. Buyurtmangiz qabul qilindi va yetkazish navbatiga qo‘yildi.';
const unpaidText = '⚠️ HUMO’da mos kirim topilmadi. Tizimda «Siz hali to‘lov qilganingiz yo‘q» deb ko‘rsatilmoqda. Buyurtma qabul qilinmadi. Agar pul yechilgan bo‘lsa, qayta to‘lamang va operatorga murojaat qiling.';
const checkingText = '⏳ Chek olindi. HUMO’da mos kirim hali ko‘rinmadi. Buyurtma tasdiqlanmadi. Pul o‘tkazgan bo‘lsangiz, qayta to‘lamang. Holatni tekshirish uchun /status ni bosing.';
const reviewText = '⚠️ Chekni HUMO kirimi bilan tasdiqlab bo‘lmadi. Buyurtma qabul qilinmadi. Aniqroq chek rasmini yuboring yoki operatorga murojaat qiling. Qayta pul o‘tkazmang.';

function instructions(ref: string, amount: number, recipient: Recipient) {
  return [
    '<b>FRANCOLLI · ' + ref + '</b>',
    'To‘lov summasi <b>' + String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m</b>',
    '',
    '💳 <b>To‘lov uchun karta</b>',
    '<code>' + recipient.card + '</code>',
    recipient.holder,
    '',
    '❗️ <b>Eslatma</b>',
    'Cheksiz to‘lov qabul qilinmaydi.',
    'To‘lovdan so‘ng chek rasmini shu chatga yuboring. Sana, vaqt, summa va qabul qiluvchi kartaning oxirgi 4 raqami ko‘rinsin.',
    'PIN, SMS kod va o‘z kartangizning to‘liq raqamini yubormang.',
    'Chek va HUMO kirimi mos kelsa, buyurtma qabul qilinadi. Pul o‘tkazgan bo‘lsangiz, qayta to‘lamang.',
    'Holatni tekshirish → /status',
  ].join('\n');
}

// Telegram delivers both sides to InfoPul. The storefront only reads the
// result of the bot's transaction and cannot submit a credit or mark it paid.
export async function infoPulUpdate(db: Firestore, token: string, update: any, read = readReceipt) {
  if (update?.business_connection) await connection(db, token, update.business_connection);
  else if (update?.business_message) await bankMessage(db, token, update.business_message);
  else if (update?.message) await customerMessage(db, token, update.message, read);
}

// A Telegram Business connection may predate this webhook or the shop pairing.
// Recover it only from an authenticated InfoPul update and Telegram's own API.
function belongsToOwner(event: any, id: string, owner: number) {
  return event?.id === id && !event.user?.is_bot && event.user?.id === owner &&
    event.user_chat_id === owner && Number.isSafeInteger(event.date) &&
    typeof event.is_enabled === 'boolean';
}

export async function connection(db: Firestore, token: string, event: any) {
  if (!event?.id || typeof event.id !== 'string') return;
  const doc = ownerDoc(db);
  await db.runTransaction(async tx => {
    const data = (await tx.get(doc)).data();
    if (data?.connected !== digest(token) || !data.owner ||
        !belongsToOwner(event, event.id, data.owner) || event.date < (data.businessDate || 0)) return;
    if (!event.is_enabled && data.business && data.business !== event.id) return;
    if (event.is_enabled && data.business === event.id) return;
    if (event.is_enabled && data.revokedBusiness === event.id && event.date <= data.businessDate) return;
    tx.update(doc, { business: event.is_enabled ? event.id : null, businessDate: event.date,
      revokedBusiness: event.is_enabled ? null : event.id, seenBusiness: null, creditFormat: null });
  });
}

async function verifySource(db: Firestore, token: string, key: string, sender: number) {
  const doc = ownerDoc(db);
  const saved = (await doc.get()).data();
  if (!saved?.owner || saved.connected !== digest(token) ||
      (saved.humoId && saved.humoId !== sender)) return false;
  if (saved.business === key && saved.seenBusiness === key && saved.humoId === sender) return true;
  const info = saved.business === key ? null : await telegram(token, 'getBusinessConnection', {
    business_connection_id: key,
  });
  return db.runTransaction(async tx => {
    const current = (await tx.get(doc)).data();
    if (current?.owner !== saved.owner || current?.connected !== digest(token) ||
        (current.humoId && current.humoId !== sender)) return false;
    if (current.business !== key) {
      if (!belongsToOwner(info, key, current.owner) || !info.is_enabled ||
          info.date < (current.businessDate || 0) ||
          (current.revokedBusiness === key && info.date <= current.businessDate)) return false;
      tx.update(doc, {business: key, businessDate: info.date, revokedBusiness: null, creditFormat: null});
    }
    tx.update(doc, {seenBusiness: key, humoId: sender});
    return true;
  });
}

export async function bankMessage(db: Firestore, token: string, message: any) {
  const key = message?.business_connection_id;
  if (typeof key !== 'string' || !isHumo(message) || message.sender_business_bot || message.edit_date ||
      typeof message.text !== 'string' || !Number.isSafeInteger(message.date) ||
      Math.abs(Date.now()/1000 - message.date) > 600) return;
  if (!await verifySource(db, token, key, message.from.id)) return;
  const doc = ownerDoc(db);
  const fields = parseEvidence(message.text, 'credit');
  if (!fields) {
    if (/KIRIM|TUSHUM|TO[’‘ʻʼ'`]LDIRISH|ЗАЧИСЛЕНИЕ|ПОПОЛНЕНИЕ|КИРИМ|CREDIT/i.test(message.text))
      await doc.update({creditFormat: 'unrecognized'});
    return;
  }
  await doc.update({creditFormat:'recognized'});
  const ref = await recordCredit(db, fields, {
    time: message.date, connection: key, sender: message.from.id,
  });
  if (ref) {
    const customer = (await transfer(db, ref).get()).get('customer');
    await telegram(token,'sendMessage',{chat_id: customer, text: ref + ' · ' + paidText});
  }
}

export async function customerMessage(db: Firestore, token: string, message: any, read = readReceipt) {
  const user = privateSender(message);
  if (!user || message.forward_origin || message.business_connection_id || message.via_bot) return false;
  if (await pair(db, token, message)) return true;
  const start = /^\/start (FRC-[A-F0-9]{12})_([a-f0-9]{40})$/.exec(message.text || '');
  const send = (text: string) => telegram(token, 'sendMessage', {chat_id: user, text});
  const session = db.collection('francolliBotSessions').doc(String(user));
  if (message.text === '/start' || message.text === '/status') {
    const ref = (await session.get()).get('ref');
    const data = validReference(ref) ? (await transfer(db, ref).get()).data() : null;
    if (!data || data.customer !== user) {
      await send('Francolli savatidan «Karta orqali to‘lov» va «To‘lov qilish»ni tanlang. PIN va SMS kodini yubormang.');
      return true;
    }
    const state = customerState(data);
    const detail = state === 'paid' ? paidText
      : state === 'expired' ? 'Havola eskirgan. Pul o‘tkazmang. Operator bilan bog‘laning.'
      : state === 'unpaid' ? unpaidText
      : state === 'review' ? reviewText
      : state === 'checking' ? checkingText
      : data.credit ? 'Kirim qayd etildi. Chek rasmini shu chatga yuboring. Qayta to‘lamang.'
      : 'Siz hali to‘lov qilganingiz yo‘q deb ko‘rsatilmoqda. To‘lagan bo‘lsangiz, qayta pul yubormang. Chek rasmini yuboring.';
    await send(ref + ' · ' + detail);
    return true;
  }
  if (start) {
    const doc = transfer(db, start[1]);
    const prompt = await db.runTransaction(async tx => {
      const data = (await tx.get(doc)).data();
      if (!data || data.keyHash !== digest(start[2]) || data.expires < Date.now() ||
          (data.customer && data.customer !== user)) return 'Havola eskirgan yoki boshqa hisobga tegishli.';
      if (data.state === 'paid') return paidText;
      const owner = (await tx.get(ownerDoc(db))).data();
      const last4 = process.env.HUMO_LAST4?.trim() || owner?.cardLast4;
      const recipient = last4 === data.last4 && ready(owner, token, last4)
        ? await recipientFor(token, last4) : null;
      if (!recipient) return 'Karta orqali to‘lov vaqtincha yopiq. Pul o‘tkazmang. Operator bilan bog‘laning.';
      tx.update(doc, {customer: user});
      tx.set(session, {ref: start[1], startId: message.message_id}, {merge:true});
      if (customerState(data) === 'unpaid') return unpaidText;
      if (data.state === 'checking') return checkingText;
      if (data.state === 'review') return reviewText;
      if (data.credit) return 'Kirim qayd etildi. Chek rasmini yuboring. Qayta to‘lamang.';
      return {text: instructions(start[1], data.order.totalAmount, recipient), card: recipient.card};
    });
    if (typeof prompt === 'string') await send(prompt);
    else {
      await telegram(token, 'sendMessage', {
        chat_id:user, text:prompt.text, parse_mode:'HTML', protect_content:true,
        reply_markup:{inline_keyboard:[[{text:'Karta raqamini nusxalash',copy_text:{text:prompt.card}}]]},
      });
      // The warning stays in the text even when Telegram cannot fetch the sticker.
      await telegram(token, 'sendSticker', {chat_id:user, sticker:site+'/infopul-receipt.webp',
        disable_notification:true}).catch(() => {});
    }
    return true;
  }
  if (!message.photo && !message.document) return false;
  const photo = message.photo?.filter((p: any) => p.width*p.height <= 4_000_000 && p.file_size <= 3_000_000).at(-1);
  if (!photo?.file_id || !photo.file_unique_id) {
    await send('Chekni fayl sifatida emas, Telegram rasmi sifatida yuboring.');
    return true;
  }
  const ref = await db.runTransaction(async tx => {
    const s = (await tx.get(session)).data();
    if (!s || !validReference(s.ref) || message.message_id <= s.startId) return null;
    const doc = transfer(db, s.ref);
    const data = (await tx.get(doc)).data();
    if (!data || data.customer !== user || data.state === 'paid' || data.expires < Date.now()) return null;
    const hour = Math.floor(Date.now() / 3600000);
    const count = s.hour === hour ? s.count : 0;
    if (count >= 12 || (data.attempts || 0) >= 5 || data.lastPhoto >= message.message_id) return false;
    tx.update(session, {hour, count: count + 1});
    tx.update(doc, {attempts: (data.attempts || 0)+1, lastPhoto: message.message_id});
    return s.ref;
  });
  if (!ref) {
    if (ref === null) await send('Saytdagi buyurtmangizdan «To‘lov qilish» havolasini oching.');
    else await send('Chek avval tekshirilgan yoki urinishlar tugagan. Operator bilan bog‘laning.');
    return true;
  }
  const fields = await read(token, photo.file_id).catch(() => null);
  const outcome = await recordReceipt(db, ref, fields, {
    customer: user, time: message.date, file: photo.file_unique_id,
  });
  if (outcome === 'checking') {
    const latest = (await transfer(db, ref).get()).data();
    if (!latest || latest.state !== 'checking') return true;
    await send(ref + ' · ' + (customerState(latest) === 'unpaid' ? unpaidText : checkingText));
  } else if (outcome !== 'ignored') await send(ref + ' · ' + (outcome === 'paid' ? paidText : reviewText));
  return true;
}
