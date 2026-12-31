import assert from 'node:assert/strict';
import test from 'node:test';
import { quote } from './payments/quote.ts';
import { hookSecret, trusted } from './payments/telegram.ts';
import { PRODUCTS, DEFAULT_STORE_SETTINGS as settings } from './src/data/catalog.ts';

const product = { ...PRODUCTS[0], price: 250000 };
const store = { products: [product], settings };
const line = {
  productId: product.id, size: product.sizes[0], colorName: product.colors[0].nameRu,
  unitPrice: 1, quantity: 1, productName: 'override',
};
const request = {
  customerName: 'Test', customerPhone: '+998 00 000 00 00', address: 'Test street',
  city: 'Toshkent', totalAmount: 275000, items: [line], status: 'confirmed',
};
test('catalog defines the price, name, color and delivery fee; caller cannot set status', () => {
  const result = quote(request, store);
  assert.equal(result.items[0].unitPrice, product.price);
  assert.equal(result.items[0].productName, product.nameUz);
  assert.equal(result.items[0].colorName, product.colors[0].nameUz);
  assert.equal(result.deliveryFee, 25000);
  assert.equal('status' in result, false);
});
test('delivery threshold is applied to the entire order', () => {
  assert.equal(quote({ ...request, totalAmount: 500000, items: [{ ...line, quantity: 2 }] }, store).deliveryFee, 0);
});
test('an expired quote or invalid address cannot be submitted', () => {
  assert.throws(() => quote({ ...request, totalAmount: 1 }, store), /price/);
  assert.throws(() => quote({ ...request, address: '' }, store), /details/);
});
test('out-of-stock or invalid variants and quantities cannot be ordered', () => {
  for (const change of [{ size: 'NONE' }, { colorName: '' }, { quantity: -1 }, { quantity: 0.5 }, { quantity: 21 }])
    assert.throws(() => quote({ ...request, items: [{ ...line, ...change }] }, store), /items/);
  assert.throws(() => quote(request, { settings, products: [{ ...product, inStock: false }] }), /items/);
  assert.throws(() => quote({ ...request, items: [line, line] }, store), /items/);
});
test('webhook requires the exact configured secret', () => {
  assert.equal(trusted('token', hookSecret('token')), true);
  for (const bad of [null, '', 'token', [hookSecret('token')], hookSecret('old')])
    assert.equal(trusted('token', bad), false);
  assert.equal(trusted('', hookSecret('')), false);
});

import { isHumo, receive, probe, status } from './payments/humo.ts';
import { connect, ownerDoc } from './payments/owner.ts';
const reply = {
  from: { is_bot: true, username: 'HUMOcardbot', id: 555 },
  chat: { type: 'private', id: 555 }, date: Math.floor(Date.now()/1000),
  text: 'not a real transaction',
};

test('HUMO must reply directly in its own bot chat', () => {
  assert.ok(isHumo(reply));
  for (const other of [{ forward_origin: {} }, { via_bot: {} }, { business_connection_id: '1' },
    { from: { ...reply.from, is_bot: false } }, { from: { ...reply.from, username: 'other' } },
    { chat: { id: 555, type: 'group' } }, { chat: { id: 444, type: 'private' } }])
    assert.ok(!isHumo({ ...reply, ...other }));
});
test('emulated store owner, one-time binding, direct HUMO test, replay and privacy', {
  skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
}, async t => {
  const { initializeApp, deleteApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = initializeApp({ projectId: 'demo-francolli' });
  const db = getFirestore(app);
  const original = globalThis.fetch;
  t.after(async () => { globalThis.fetch = original; await deleteApp(app); });
  const sent: any[] = [];
  globalThis.fetch = async (input, options) => {
    const method = String(input).split('/').pop()!;
    const body = JSON.parse(String(options?.body));
    sent.push({method, body});
    const result = ({ getMe: {username:'infopul_bot'}, getWebhookInfo: {url:''},
      sendMessage: {chat:reply.chat} } as Record<string, unknown>)[method] || true;
    return Response.json({ok:true,result});
  };
  const token = 'mock';
  await ownerDoc(db).delete();
  const { url } = await connect(db, token);
  assert.equal(await status(db, token), 'pair');
  assert.ok(url?.startsWith('https://t.me/infopul_bot?start=pair_'));
  assert.ok((await probe(db, token)).error);
  const start = (id: number) => ({from:{id}, chat:{id,type:'private'}, text:'/start ' + url!.split('=')[1]});
  await receive(db, token, start(123));
  await receive(db, token, start(321));
  assert.equal((await ownerDoc(db).get()).get('owner'), 123);
  assert.equal(await status(db, token), 'linked');
  assert.equal((await probe(db, token)).state, 'waiting');
  await probe(db, token);
  assert.equal(sent.filter(s=>s.body.chat_id === '@HUMOcardbot').length, 1);
  const n = sent.length;
  const msg = {...reply, date: Math.floor(Date.now()/1000)};
  await receive(db, token, {...msg, forward_origin: {}});
  await receive(db, token, {...msg, date: msg.date - 10});
  assert.equal(await status(db, token), 'waiting');
  await receive(db, token, msg);
  await receive(db, token, msg);
  assert.equal(await status(db, token), 'received');
  assert.equal(await status(db, 'changed'), 'setup');
  assert.ok(!JSON.stringify((await ownerDoc(db).get()).data()).includes(reply.text));
  assert.equal(sent.length,n);
  assert.ok((await db.collection('orders').get()).empty);
});
