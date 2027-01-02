import { randomBytes } from 'node:crypto';
import type { Firestore, DocumentData, Transaction } from 'firebase-admin/firestore';
import { digest, ownerDoc } from './owner.js';
import { quote } from './quote.js';
import { bot } from './telegram.js';
import type { Evidence } from './evidence.js';

const life = 24 * 60 * 60 * 1000;
const creditWindow = 11 * 60 * 1000;
const orders = 'francolliTransfers';
export const validReference = (id: unknown): id is string => typeof id === 'string' && /^FRC-[0-9A-F]{12}$/.test(id);
export const transfer = (db: Firestore, id: string) => {
  if (!validReference(id)) throw new Error('order');
  return db.collection(orders).doc(id);
};
export function ready(owner: DocumentData | undefined, token: string, last4: string) {
  // A paired InfoPul bot can receive its first credit after checkout starts.
  // A Telegram revocation is different from a connection we haven't seen yet.
  return Boolean(token && owner?.owner && owner.connected === digest(token) &&
    owner.business !== null && typeof last4 === 'string' && /^\d{4}$/.test(last4));
}

export async function createTransfer(db: Firestore, details: ReturnType<typeof quote>, last4: string) {
  const orderNumber = 'FRC-' + randomBytes(6).toString('hex').toUpperCase();
  const key = randomBytes(20).toString('hex');
  const created = Date.now();
  await transfer(db, orderNumber).create({
    order: { ...details, orderNumber, id: 'humo_' + orderNumber, paymentMethod: 'card',
      status: 'pending', createdAt: new Date(created).toISOString() },
    created, expires: created + life, last4, keyHash: digest(key), state: 'awaiting',
  });
  return { orderNumber, key, totalAmount: details.totalAmount, itemCount: details.itemCount,
    last4, url: 'https://t.me/' + bot + '?start=' + orderNumber + '_' + key };
}

// A late webhook can still confirm the transfer. This is a display state only.
export function customerState(data: DocumentData) {
  if (data.state === 'paid') return 'paid';
  if (Date.now() > data.expires) return 'expired';
  if (data.state === 'checking' && !data.credit && data.checkUntil <= Date.now()) return 'unpaid';
  return data.state;
}

export async function track(db: Firestore, id: string, key: string) {
  if (!validReference(id) || typeof key !== 'string' || !/^[a-f0-9]{40}$/.test(key)) return null;
  const data = (await transfer(db, id).get()).data();
  if (!data || data.keyHash !== digest(key)) return null;
  return {state: customerState(data)};
}

type Source = {time: number; customer?: number; connection?: string; sender?: number; file?: string};

// A code-free credit must have exactly one possible order at the time of payment.
// Include orders without receipts so the first person to upload cannot win a tie.
export async function recordCredit(db: Firestore, evidence: Evidence, source: Source) {
  return db.runTransaction(async tx => {
    const owner = (await tx.get(ownerDoc(db))).data();
    if (!source.connection || source.connection !== owner?.business || source.sender !== owner.humoId)
      return null;
    if (!Number.isSafeInteger(evidence.minute) || !Number.isSafeInteger(source.time)) return null;
    const start = evidence.minute * 60000;
    if (start > source.time * 1000 || source.time * 1000 - start >= creditWindow) return null;
    let ref = evidence.reference;
    if (!ref) {
      const end = Math.min(start + 59999, source.time * 1000 + 999);
      const recent = await tx.get(db.collection(orders)
        .where('created', '>', start - life).where('created', '<=', end).limit(501));
      // A truncated result cannot prove uniqueness.
      if (recent.size > 500) return null;
      const candidates = recent.docs.filter(d => d.get('last4') === evidence.last4 &&
        d.get('order.totalAmount') === evidence.amount &&
        (d.get('state') !== 'paid' || d.get('paidAt') >= start));
      if (candidates.length !== 1) {
        for (const d of candidates) {
          if (d.get('state') !== 'paid') tx.update(d.ref, {state: 'review', ambiguous: true});
        }
        return null;
      }
      ref = candidates[0].id;
    }
    const outcome = await applyEvidence(db, tx, ref, 'credit', evidence, source);
    return outcome === 'paid' ? ref : null;
  });
}

export async function recordReceipt(db: Firestore, ref: string, evidence: Evidence | null, source: Source) {
  return db.runTransaction(tx => applyEvidence(db, tx, ref, 'receipt', evidence, source));
}

async function applyEvidence(db: Firestore, tx: Transaction, ref: string, kind: 'receipt' | 'credit',
  evidence: Evidence | null, source: Source) {
  const doc = transfer(db, ref);
  const data = (await tx.get(doc)).data();
  if (!data || data.state === 'paid' || data.expires < Date.now() ||
      !Number.isSafeInteger(source.time) || source.time < Math.floor(data.created/1000) ||
      source.time > Date.now()/1000 + 30) return 'ignored';
  const bank = kind === 'credit';
  if (bank && data.credit) return 'ignored';
  if (!bank && (!source.customer || data.customer !== source.customer || !source.file)) return 'ignored';
  if (data.ambiguous) return 'review';
  if (!evidence || evidence.amount !== data.order.totalAmount || evidence.last4 !== data.last4 ||
      (evidence.reference && evidence.reference !== ref) ||
      !Number.isSafeInteger(evidence.minute) || evidence.minute < Math.floor(data.created / 60000) ||
      evidence.minute > Math.floor(source.time / 60)) {
    if (bank) return 'ignored';
    tx.update(doc, {state: 'review', receipt: null, receiptMinute: null, receiptRrn: null});
    return 'review';
  }
  const minute = digest(['HUMO-minute', evidence.last4, evidence.amount, evidence.minute].join('/'));
  const rrn = evidence.rrn ? digest('HUMO/' + evidence.rrn) : null;
  const fileHash = bank ? data.fileHash : digest(source.file!);
  const fields = bank ? {credit: minute, creditMinute: minute, creditRrn: rrn}
    : {receipt: minute, receiptMinute: minute, receiptRrn: rrn, fileHash, checkUntil: evidence.minute * 60000 + creditWindow};
  const other = bank ? 'receipt' : 'credit';
  // The complete tuple is mandatory. A matching RRN cannot replace a
  // missing date or time, including on a pre-upgrade pending transfer.
  const otherMinute = data[other + 'Minute'];
  const otherRrn = data[other + 'Rrn'];
  const matches = minute === otherMinute && (!rrn || !otherRrn || rrn === otherRrn);
  if (!matches) {
    const state = data[other] || (bank && data.state === 'review') ? 'review' :
      bank ? 'awaiting' : 'checking';
    tx.update(doc, {...fields, state});
    return state;
  }
  const ids = new Set<string>([fileHash, minute, otherMinute, rrn, otherRrn].filter(Boolean));
  const marks = [...ids].map(id => db.collection('francolliUsedEvidence').doc(id));
  if ((await tx.getAll(...marks)).some(s => s.exists)) {
    tx.update(doc, {state: 'review'});
    return 'review';
  }
  for (const mark of marks) tx.create(mark, {order: ref});
  tx.update(doc, {...fields, state: 'paid', paidAt: Date.now(), 'order.status': 'confirmed'});
  return 'paid';
}

export async function paidOrders(db: Firestore) {
  const docs = await db.collection(orders).orderBy('paidAt','desc').limit(500).get();
  return docs.docs.filter(d => d.get('state') === 'paid').map(d => d.get('order'));
}

export async function waitingOrders(db: Firestore) {
  const docs = await db.collection(orders).where('expires','>',Date.now()).orderBy('expires','desc').limit(100).get();
  return docs.docs.filter(d => d.get('state') !== 'paid')
    .map(d => ({...d.get('order'), receiptState: d.get('state')}));
}

export async function ship(db: Firestore, id: string, next: string) {
  if (!validReference(id)) return null;
  const doc = transfer(db, id);
  return db.runTransaction(async tx => {
    const data = (await tx.get(doc)).data();
    if (data?.state !== 'paid' ||
        !((data.order.status === 'confirmed' && next === 'shipping') ||
          (data.order.status === 'shipping' && next === 'delivered'))) return null;
    tx.update(doc, {'order.status': next});
    return {...data.order, status: next};
  });
}
