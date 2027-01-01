import { randomBytes } from 'node:crypto';
import type { Firestore, DocumentData } from 'firebase-admin/firestore';
import { digest, ownerDoc } from './owner.js';
import { quote } from './quote.js';
import { bot } from './telegram.js';
import type { Evidence } from './evidence.js';

const life = 24 * 60 * 60 * 1000;
const orders = 'francolliTransfers';
export const validReference = (id: unknown): id is string => typeof id === 'string' && /^FRC-[0-9A-F]{12}$/.test(id);
export const transfer = (db: Firestore, id: string) => {
  if (!validReference(id)) throw new Error('order');
  return db.collection(orders).doc(id);
};
export function ready(owner: DocumentData | undefined, token: string, last4: string) {
  return Boolean(token && owner?.owner && owner.connected === digest(token) && owner.business &&
    owner.humoId && owner.seenBusiness === owner.business && /^\d{4}$/.test(last4));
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

export async function track(db: Firestore, id: string, key: string) {
  if (!validReference(id) || typeof key !== 'string' || !/^[a-f0-9]{40}$/.test(key)) return null;
  const data = (await transfer(db, id).get()).data();
  if (!data || data.keyHash !== digest(key)) return null;
  return {state: data.state === 'paid' ? 'paid' : Date.now() > data.expires ? 'expired' : data.state};
}

export async function recordEvidence(db: Firestore, ref: string, kind: 'receipt' | 'credit',
  evidence: Evidence | null, source: {time: number; customer?: number; connection?: string; sender?: number; file?: string}) {
  const doc = transfer(db, ref);
  return db.runTransaction(async tx => {
    const data = (await tx.get(doc)).data();
    if (!data || data.state === 'paid' || data.expires < Date.now() ||
        !Number.isSafeInteger(source.time) || source.time < Math.floor(data.created/1000) ||
        source.time > Date.now()/1000 + 30) return 'ignored';
    if (kind === 'credit') {
      const owner = (await tx.get(ownerDoc(db))).data();
      if (!source.connection || source.connection !== owner?.business || source.sender !== owner.humoId ||
          !evidence || evidence.reference !== ref || data.credit) return 'ignored';
    } else if (!source.customer || data.customer !== source.customer || !source.file) return 'ignored';
    if (!evidence || evidence.amount !== data.order.totalAmount || evidence.last4 !== data.last4 ||
        (evidence.reference && evidence.reference !== ref)) {
      if (kind === 'credit') return 'ignored';
      tx.update(doc, {state: 'review', receipt: null});
      return 'review';
    }
    const rrn = digest('HUMO/' + evidence.rrn);
    const fields = kind === 'credit' ? {credit: rrn} : {receipt: rrn, fileHash: digest(source.file!)};
    const other = kind === 'credit' ? data.receipt : data.credit;
    if (!other || rrn !== other) {
      const state = other || (kind === 'credit' && data.state === 'review') ? 'review' :
        kind === 'credit' ? 'awaiting' : 'checking';
      tx.update(doc, {...fields, state});
      return state;
    }
    const fileHash = kind === 'credit' ? data.fileHash : digest(source.file!);
    const marks = [rrn, fileHash].map(id => db.collection('francolliUsedEvidence').doc(id));
    if ((await tx.getAll(...marks)).some(s => s.exists)) {
      tx.update(doc, {state: 'review'});
      return 'review';
    }
    // Record both idempotency markers and make the order ready for delivery atomically.
    for (const mark of marks) tx.create(mark, {order: ref});
    tx.update(doc, {...fields, state: 'paid', paidAt: Date.now(), 'order.status': 'confirmed'});
    return 'paid';
  });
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
