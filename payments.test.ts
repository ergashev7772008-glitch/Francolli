import assert from 'node:assert/strict';
import test from 'node:test';
import { quote } from './payments/quote.ts';
import { hookSecret, hookUrl, trusted, updates } from './payments/telegram.ts';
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

import { isHumo, status } from './payments/humo.ts';
import { connect, ownerDoc, registerInfoPul } from './payments/owner.ts';
const reply = {
  from: { is_bot: true, username: 'HUMOcardbot', id: 555 },
  chat: { type: 'private', id: 555 }, date: Math.floor(Date.now()/1000),
  text: 'not a real transaction',
};

test('Only the private HUMO chat on a connected account can supply evidence', () => {
  assert.ok(!isHumo(reply));
  const connected = {...reply, business_connection_id:'owner'};
  assert.ok(isHumo(connected));
  for (const other of [{ forward_origin: {} }, { via_bot: {} }, { business_connection_id: '' },
    { from: { ...reply.from, is_bot: false } }, { from: { ...reply.from, username: 'other' } },
    { chat: { id: 555, type: 'group' } }, { chat: { id: 444, type: 'private' } }])
    assert.ok(!isHumo({ ...connected, ...other }));
});
test('production registers only InfoPul at the canonical shop, preserving other webhook destinations', async t => {
  const original = globalThis.fetch;
  t.after(() => {globalThis.fetch = original;});
  const env = {VERCEL:'1', VERCEL_ENV:'production', VERCEL_PROJECT_PRODUCTION_URL:'francolli.vercel.app',
    INFOPUL_BOT_TOKEN:'mock'};
  let username = 'different_bot', url = '';
  const calls: string[] = [];
  globalThis.fetch = async (input, options) => {
    const method = String(input).split('/').pop()!;
    calls.push(method);
    if (method === 'getMe') return Response.json({ok:true,result:{username}});
    if (method === 'getWebhookInfo') return Response.json({ok:true,result:{url}});
    assert.equal(method,'setWebhook');
    assert.deepEqual(JSON.parse(String(options?.body)), {
      url:hookUrl, secret_token:hookSecret('mock'), allowed_updates:updates,
    });
    return Response.json({ok:true,result:true});
  };
  for (const change of [{VERCEL_ENV:'preview'}, {VERCEL_PROJECT_PRODUCTION_URL:'copy.vercel.app'},
    {INFOPUL_BOT_TOKEN:''}, {VERCEL:''}]) {
    assert.equal(await registerInfoPul({...env,...change}),'skipped');
  }
  assert.equal(calls.length,0);
  assert.equal(await registerInfoPul(env),'wrong_bot');
  username = 'infopul_bot';
  url = 'https://example.org/';
  assert.equal(await registerInfoPul(env),'existing_hook');
  assert.ok(!calls.includes('setWebhook'));
  url = '';
  assert.equal(await registerInfoPul(env),'registered');
  assert.equal(calls.filter(c => c === 'setWebhook').length,1);
  assert.ok(!calls.includes('setMySettings'));
});

test('emulated store owner, one-time binding, webhook diagnostics, replay and privacy', {
  skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
}, async t => {
  const { initializeApp, deleteApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = initializeApp({ projectId: 'demo-francolli' });
  const db = getFirestore(app);
  const original = globalThis.fetch;
  t.after(async () => { globalThis.fetch = original; await deleteApp(app); });
  const sent: any[] = [];
  let hook: Record<string,unknown> = {url:''};
  globalThis.fetch = async (input, options) => {
    const method = String(input).split('/').pop()!;
    const body = JSON.parse(String(options?.body));
    sent.push({method, body});
    const result = ({ getMe: {username:'infopul_bot'}, getWebhookInfo: hook,
      sendMessage: {chat:reply.chat} } as Record<string, unknown>)[method] || true;
    return Response.json({ok:true,result});
  };
  const token = 'mock';
  await ownerDoc(db).delete();
  const { url } = await connect(db, token);
  const check = async (key = token) => status((await ownerDoc(db).get()).data(), key);
  assert.equal(await check(), 'pair');
  assert.ok(url?.startsWith('https://t.me/infopul_bot?start=pair_'));
  const start = (id: number) => ({from:{id}, chat:{id,type:'private'}, text:'/start ' + url!.split('=')[1]});
  await customerMessage(db, token, start(123));
  await customerMessage(db, token, start(321));
  assert.equal((await ownerDoc(db).get()).get('owner'), 123);
  assert.equal(await check(), 'hook_missing');
  hook = {url:'https://example.org/'};
  assert.equal(await check(), 'existing_hook');
  hook = {url:hookUrl, allowed_updates:['message']};
  assert.equal(await check(), 'hook_missing');
  hook = {url:hookUrl, allowed_updates:updates, pending_update_count:1, last_error_date:Date.now()/1000};
  assert.equal(await check(), 'delivery_pending');
  hook.pending_update_count = 0;
  await ownerDoc(db).update({failed:true,sentAt:Date.now(),peerId:555,replyFrom:null});
  assert.equal(await check(), 'linked');
  await ownerDoc(db).update({replyFrom:555});
  assert.equal(await check(), 'linked');
  assert.equal(await check('changed'), 'setup');
  assert.equal(await customerMessage(db,token,reply), false);
  assert.equal(sent.filter(s=>s.method === 'sendMessage').length, 2);
  assert.equal(sent.filter(s=>s.body.chat_id === '@HUMOcardbot').length, 0);
  assert.ok(!JSON.stringify((await ownerDoc(db).get()).data()).includes(reply.text));
  assert.ok((await db.collection('orders').get()).empty);
});

import { parseEvidence } from './payments/evidence.ts';
import { createTransfer, recordReceipt, recordCredit, transfer, ready, ship, track, paidOrders, waitingOrders } from './payments/transfers.ts';
import { bankMessage, connection, customerMessage, infoPulUpdate } from './payments/secretary.ts';
import { randomInt } from 'node:crypto';
const number = 'FRC-ABCDEF123456';
const incoming = (order: string, rrn = '123456789012') =>
  'Kirim: +275 000.00 UZS\nKarta: ****1234\nRRN: '+rrn+'\nIzoh: '+order;
test('neither a reference nor an RRN replaces the date and time', () => {
  const timestamp = '\n20.12.2026 14:25';
  assert.equal(parseEvidence(incoming(number), 'credit'),null);
  const ok = incoming(number) + timestamp;
  assert.deepEqual(parseEvidence(ok, 'credit'), {amount:275000,last4:'1234',rrn:'123456789012',reference:number,minute:Date.UTC(2026,11,20,9,25)/60000});
  for (const m of ['Izoh: \n'+ok,ok.replace('Kirim','Chiqim'), ok.replace('Kirim','Balance'), ok.replace('+','-'),
    ok.replace('14:25',''),ok.replace('20.12.2026',''),ok.replace('UZS','USD'),ok+'\nOTP',ok+'\nKirim: +1 UZS',
    ok.replace('.00','.01'),ok.replace('Karta','Sender'),ok+'\nBekor qilindi'])
    assert.equal(parseEvidence(m,'credit'),null);
});
test('receipt can never be parsed as income', () => {
  const text = 'Сумма: 275000 СУМ\nКарта получателя: ****1234\nRRN 123456789012';
  assert.equal(parseEvidence(text,'credit'),null);
  assert.equal(parseEvidence(text,'receipt'),null);
  assert.equal(parseEvidence(text+'\n20.12.2026 14:25','receipt')?.amount,275000);
});

test('InfoPul recovers an existing owner connection and publishes one confirmed, code-free payment', {
  skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
}, async t => {
  const {initializeApp,deleteApp} = await import('firebase-admin/app');
  const {getFirestore} = await import('firebase-admin/firestore');
  const app = initializeApp({projectId:'demo-francolli'}, 'existing-info');
  const db = getFirestore(app, 'existing-info');
  const original = globalThis.fetch;
  t.after(async () => {globalThis.fetch = original; await deleteApp(app);});
  const token = 'mock-existing';
  const real = {id:'prior', is_enabled:true, user:{id:101}, user_chat_id:101, date:10};
  let connectionInfo = real;
  const conversations: number[] = [];
  const messages: any[] = [], stickers: any[] = [];
  const sample = {card: '9860000000000123', holder:'Test Recipient'};
  process.env.HUMO_RECIPIENT_JSON = JSON.stringify(sample);
  t.after(() => {delete process.env.HUMO_RECIPIENT_JSON;});
  let lookups = 0;
  globalThis.fetch = async (url, opts) => {
    const method = String(url).split('/').pop();
    const body = JSON.parse(String(opts?.body));
    let result: unknown = true;
    switch (method) {
      case 'getMe': result = {username:'infopul_bot'}; break;
      case 'getWebhookInfo': result = {url:hookUrl}; break;
      case 'setWebhook': assert.equal(body.secret_token,hookSecret(token)); break;
      case 'sendMessage': conversations.push(body.chat_id); messages.push(body); break;
      case 'sendSticker': stickers.push(body); break;
      case 'getBusinessConnection':
        assert.deepEqual(body,{business_connection_id:'prior'});
        lookups++;
        result = connectionInfo;
        break;
      default: assert.fail('Unexpected Telegram method');
    }
    return Response.json({ok:true,result});
  };
  const {url} = await connect(db,token);
  const direct = (id:number, link:string) => ({from:{id},chat:{id,type:'private'},message_id:1,
    text:'/start '+link.split('=')[1]});
  await infoPulUpdate(db,token,{message:direct(101,url!)});
  const owner = ownerDoc(db);
  await owner.update({cardLast4:'0123'});
  assert.ok(ready((await owner.get()).data(),token,'0123'));
  const ticket = await createTransfer(db,quote(request,store),'0123');
  const state = async () => (await track(db,ticket.orderNumber,ticket.key))?.state;
  const buyer = direct(102,ticket.url);
  await infoPulUpdate(db,token,{message:buyer});
  assert.ok(messages.at(-1).text.includes(sample.holder));
  assert.ok(messages.at(-1).text.includes('275 000'));
  assert.ok(messages.at(-1).text.includes('Cheksiz to‘lov qabul qilinmaydi'));
  assert.equal(messages.at(-1).reply_markup.inline_keyboard[0][0].copy_text.text, sample.card);
  assert.equal(stickers.length, 1);
  assert.equal(stickers[0].chat_id, 102);
  assert.ok(stickers[0].sticker.endsWith('infopul-receipt.webp'));
  assert.ok(!JSON.stringify(ticket).includes(sample.card));
  assert.ok(!JSON.stringify((await transfer(db,ticket.orderNumber).get()).data()).includes(sample.card));
  const check = () => infoPulUpdate(db,token,{message:{...buyer,text:'/status'}});
  await check();
  assert.match(messages.at(-1).text,/Siz hali to‘lov qilganingiz yo‘q/);
  await infoPulUpdate(db,token,{message:direct(103,ticket.url)});
  assert.ok(!messages.at(-1).text.includes(sample.card));
  assert.equal(stickers.length,1);
  const now = Math.floor(Date.now()/1000);
  const [date,time] = new Date((now+18000)*1000).toISOString().split('T');
  const stamp = time.slice(0,5)+' '+date.split('-').reverse().join('.');
  const receipt = 'Summa: 275000 UZS\nQabul qiluvchi: ****0123\n'+stamp;
  const photo = {from:buyer.from,chat:buyer.chat,message_id:2,date:now,photo:[
    {width:600,height:900,file_size:1000,file_id:'mock',file_unique_id:'mock-image'},
  ]};
  await infoPulUpdate(db,token,{message:photo},async () => parseEvidence(receipt,'receipt'));
  assert.equal(await state(),'checking');
  await check();
  assert.match(messages.at(-1).text,/tasdiqlanmadi/);
  assert.ok(!(await paidOrders(db)).length);
  const credit = {...reply,date:now,business_connection_id:real.id,
    text:"🎉 To'ldirish\n➕ 275.000,00 UZS\n📍 PAYNET P2P HUM2HUM>T\n💳 HUMOCARD *0123\n🕓 "+stamp+"\n💰 400.000,77 UZS"};
  await infoPulUpdate(db,token,{business_message:{...credit,forward_origin:{}}});
  await infoPulUpdate(db,token,{message:credit});
  assert.equal(lookups,0);
  for (const invalid of [{is_enabled:false},{user:{id:201}},{user_chat_id:201},{id:'foreign'}]) {
    connectionInfo = {...real,...invalid};
    await infoPulUpdate(db,token,{business_message:credit});
    assert.equal(await state(),'checking');
    assert.equal((await owner.get()).get('business'),undefined);
  }
  await transfer(db,ticket.orderNumber).update({checkUntil:Date.now()-1});
  assert.equal(await state(),'unpaid');
  await check();
  assert.match(messages.at(-1).text,/Siz hali to‘lov qilganingiz yo‘q/);
  assert.ok(!(await paidOrders(db)).length);
  connectionInfo = real;
  await infoPulUpdate(db,token,{business_message:credit});
  assert.equal(await state(),'paid');
  assert.equal((await owner.get()).get('seenBusiness'),real.id);
  await infoPulUpdate(db,token,{business_message:credit});
  assert.equal(lookups,5);
  assert.deepEqual(conversations,[101,102,102,103,102,102,102,102]);
  assert.match(messages.at(-1).text,/qabul qilindi/);
  await check();
  assert.match(messages.at(-1).text,/qabul qilindi/);
  assert.deepEqual((await paidOrders(db)).map(o=>o.status),['confirmed']);
  assert.ok(!JSON.stringify((await transfer(db,ticket.orderNumber).get()).data()).includes('PAYNET'));
  await infoPulUpdate(db,token,{business_connection:{...real,is_enabled:false}});
  await infoPulUpdate(db,token,{business_message:credit});
  assert.equal((await owner.get()).get('business'),null);
});

test('Business owner scope, customer binding, both arrival orders, single payment and delivery', {
  skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
}, async t => {
  const {initializeApp,deleteApp} = await import('firebase-admin/app');
  const {getFirestore} = await import('firebase-admin/firestore');
  const app = initializeApp({projectId:'demo-francolli'}, 'transfer');
  const db = getFirestore(app);
  const original = globalThis.fetch;
  t.after(async () => {globalThis.fetch = original; await deleteApp(app);});
  globalThis.fetch = async () => Response.json({ok:true,result:true});
  const token = 'mock2';
  const {digest} = await import('./payments/owner.ts');
  const doc = ownerDoc(db);
  process.env.HUMO_RECIPIENT_JSON = JSON.stringify({card:'9860000000001234',holder:'Test Recipient'});
  t.after(() => {delete process.env.HUMO_RECIPIENT_JSON;});
  await doc.set({owner:123,connected:digest(token),cardLast4:'1234'});
  const event = {id:'secretary', user:{id:123},user_chat_id:123,is_enabled:true,date:20};
  await connection(db,token,{...event,user:{id:321},user_chat_id:321});
  assert.ok(!(await doc.get()).get('business'));
  await connection(db,token,event);
  const now = Math.floor(Date.now()/1000);
  const credit = {...reply,business_connection_id:event.id,date:now};
  await bankMessage(db,token,{...credit,business_connection_id:'other'});
  await bankMessage(db,token,{...credit,forward_origin:{}});
  // A real credit can be the very first InfoPul update for this connection.
  assert.ok(ready((await doc.get()).data(),token,'1234'));
  assert.ok(!(await doc.get()).get('seenBusiness'));
  await bankMessage(db,token,credit);
  assert.ok(ready((await doc.get()).data(),token,'1234'));
  assert.ok(!ready((await doc.get()).data(),token,''));
  const buyer = {chat:{type:'private',id:987},from:{id:987},date:now,message_id:5};
  let previous = '';
  for (const order of ['bank-first','receipt-first','reused','mismatch']) {
    const ticket = await createTransfer(db,quote(request,store),'1234');
    const id = ticket.orderNumber;
    assert.ok((await waitingOrders(db)).some(d => d.orderNumber === id && d.receiptState === 'awaiting'));
    const time = Math.floor(Date.now()/1000);
    const rrn = order === 'reused' ? previous : String(randomInt(100000000000,999999999999));
    previous = rrn;
    const minute = Math.floor(time / 60) - ['bank-first','receipt-first','reused','mismatch'].indexOf(order);
    await transfer(db,id).update({created:minute * 60000});
    const local = new Date((minute + 300) * 60000).toISOString().slice(0,16).replace('T',' ');
    const msg = {...credit,text:incoming(id,rrn)+'\n'+local,date:time};
    const start = {...buyer,text:'/start '+ticket.url.split('=')[1]};
    await customerMessage(db,token,start);
    await customerMessage(db,token,{...start,chat:{...buyer.chat,id:333},from:{id:333}});
    assert.equal((await transfer(db,id).get()).get('customer'),987);
    assert.equal(await track(db,id,'0'.repeat(40)),null);
    assert.equal(await ship(db,id,'shipping'),null);
    if (order === 'bank-first') await bankMessage(db,token,msg);
    const image = {...buyer,date:time,message_id:6,photo:[{
      width:600,height:900,file_size:1000,file_id:'mock',file_unique_id:id,
    }]};
    await customerMessage(db,token,image,async()=>({minute,rrn,amount:order==='mismatch'?1:275000,last4:'1234'}));
    if (order !== 'bank-first') {
      assert.notEqual((await track(db,id,ticket.key))?.state,'paid');
      assert.equal((await transfer(db,id).get()).get('order.status'),'pending');
      assert.equal(await ship(db,id,'shipping'),null);
      await bankMessage(db,token,{...msg,forward_origin:{}});
      await bankMessage(db,token,{...msg,business_connection_id:'untrusted'});
      assert.notEqual((await track(db,id,ticket.key))?.state,'paid');
      await Promise.all([bankMessage(db,token,msg),bankMessage(db,token,msg)]);
    }
    const result = await track(db,id,ticket.key);
    if (order==='reused'||order==='mismatch') {
      assert.equal(result?.state,'review');
      assert.equal(await ship(db,id,'shipping'),null);
      continue;
    }
    assert.equal(result?.state,'paid');
    assert.equal((await transfer(db,id).get()).get('order.status'),'confirmed');
    assert.ok(!(await waitingOrders(db)).some(d=>d.orderNumber===id));
    assert.equal((await paidOrders(db)).filter(o=>o.orderNumber===id).length,1);
    assert.equal(await ship(db,id,'delivered'),null);
    assert.equal((await ship(db,id,'shipping'))?.status,'shipping');
    assert.equal((await ship(db,id,'delivered'))?.status,'delivered');
    assert.equal((await recordReceipt(db,id,null,{time,customer:987})), 'ignored');
    assert.equal((await transfer(db,id).get()).get('order.status'),'delivered');
  }
  await connection(db,token,{...event,is_enabled:false,date:21});
  assert.ok(!ready((await doc.get()).data(),token,'1234'));
});

test('HUMOCARD top-up uses the signed amount and never the wallet balance', () => {
  const message = `🎉 To'ldirish
➕ 75.000,00 UZS
📍 PAYNET P2P HUM2HUM>T
💳 HUMOCARD *0123
🕓 10:20 20.12.2026
💰 125.000,00 UZS`;
  const expected = {amount:75000, last4:'0123', minute:Date.UTC(2026,11,20,5,20)/60000};
  assert.deepEqual(parseEvidence(message, 'credit'), expected);
  assert.deepEqual(parseEvidence(message.replace('125.000,00','125.000,77'), 'credit'), expected);
  assert.equal(parseEvidence(message.replace('75.000','1.275.000'), 'credit')?.amount, 1275000);
  assert.equal(parseEvidence(message,'receipt'),null);
  for (const bad of [message.replace('➕','➖'),message.replace('➕',''),
    message.replace('➕ 75.000,00 UZS\n',''),message.replace('75.000,00','75.000,01'),
    message.replace('75.000,00','75.00,00'),message.replace('➕','💰'),message+'\n➕ 20.000,00 UZS'])
    assert.equal(parseEvidence(bad,'credit'),null,bad);
});

test('code-free income and receipt use one Uzbekistan calendar minute', () => {
  const text = '📅 20.12.2026\n🕓 14:25:58\n💳 HUMO *1234\n+275 000.00 UZS';
  const parsed = {amount:275000, last4:'1234', minute:Date.UTC(2026,11,20,9,25)/60000};
  assert.deepEqual(parseEvidence(text, 'credit'), parsed);
  assert.deepEqual(parseEvidence('Kirim\n275,000.00 UZS\n💳 1234\n🕑 2026-12-20 14:25','credit'), parsed);
  assert.deepEqual(parseEvidence("Kirim: 275000 so‘m\nKarta: 1234\nSana: 20.12.2026\nVaqt: 14:25", 'credit'), parsed);
  assert.deepEqual(parseEvidence('Пополнение\nСумма: 275000 сум\nКарта: *1234\n14:25 20/12/26','credit'), parsed);
  assert.deepEqual(parseEvidence('Summa: 275000 UZS\nQabul qiluvchi: ****1234\n20.12.26 14:25','receipt'), parsed);
  assert.deepEqual(parseEvidence('Summa: 275000 UZS\nQabul giluvchi: ****1234\n20.12.26 14:25','receipt'), parsed);
  assert.equal(parseEvidence('Summa: 275000 UZS\nQabul giluvchi: ****I234\n20.12.26 14:25','receipt'), null);
  for (const bad of [text.replace('+','-'),text.replace('+','Balans: '),text.replace('+',''),
    text.replace('20.12','31.02'),text.replace('14:25','25:00'),text.replace('14:25:58',''),
    text.replace('20.12.2026',''),text+'\nKarta: *1234',text+'\n14:26',text+'\nChiqim'])
    assert.equal(parseEvidence(bad,'credit'), null, bad);
});

test('code-free transfer requires a unique order, matching receipt and trusted credit', {
  skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
}, async t => {
  const {initializeApp,deleteApp} = await import('firebase-admin/app');
  const {getFirestore} = await import('firebase-admin/firestore');
  const app = initializeApp({projectId:'demo-francolli'}, 'code-free');
  const db = getFirestore(app,'code-free');
  t.after(async () => {await deleteApp(app);});
  await ownerDoc(db).set({owner:123,business:'owner',humoId:555});
  const create = async (last4:string) => {
    const ticket = await createTransfer(db,quote(request,store),last4);
    await transfer(db,ticket.orderNumber).update({customer:987, created:Date.now()-120000});
    return ticket.orderNumber;
  };
  const time = Math.floor(Date.now()/1000);
  const source = {time,connection:'owner',sender:555};
  const minute = Math.floor(time/60)-1;
  const details = (last4:string) => ({amount:275000, last4, minute});
  const receipt = (id:string, last4:string, at=minute) => recordReceipt(db,id,
    {...details(last4),minute:at},{time,customer:987,file:id});
  const state = async (id:string) => (await transfer(db,id).get()).get('state');
  const first = await create('1111');
  assert.equal(await receipt(first,'1111'),'checking');
  for (const wrong of [{last4:'1234'},{amount:300000},{minute:minute-1440}])
    assert.equal(await recordCredit(db,{...details('1111'),...wrong},source),null);
  assert.equal(await recordCredit(db,details('1111'),{...source,sender:1}),null);
  assert.equal(await state(first),'checking');
  const results = await Promise.all([1,2].map(()=>recordCredit(db,details('1111'),source)));
  assert.deepEqual(results.filter(Boolean),[first]);
  assert.equal(await state(first),'paid');
  const second = await create('2222');
  const token = 'code-free-test';
  const {digest} = await import('./payments/owner.ts');
  await ownerDoc(db).update({connected:digest(token), seenBusiness:'owner'});
  const [date,clock] = new Date((minute+300)*60000).toISOString().split('T');
  await bankMessage(db,token,{...reply, date:time, business_connection_id:'owner',
    text: "🎉 To'ldirish\n➕ 275.000,00 UZS\n📍 PAYNET P2P HUM2HUM>T\n💳 HUMOCARD *2222\n🕓 "+
      clock.slice(0,5)+' '+date.split('-').reverse().join('.')+'\n💰 400.000,77 UZS'});
  assert.equal((await ownerDoc(db).get()).get('creditFormat'),'recognized');
  assert.equal(await state(second),'awaiting');
  assert.equal(await receipt(second,'2222',minute+1),'review');
  assert.equal(await ship(db,second,'shipping'),null);
  assert.equal(await receipt(second,'2222'),'paid');
  const a = await create('3333'), b = await create('3333');
  await receipt(a,'3333');
  await recordCredit(db,details('3333'),source);
  assert.equal(await receipt(b,'3333'),'review');
  for (const id of [a,b]) {
    assert.equal(await state(id),'review');
    assert.equal(await ship(db,id,'shipping'),null);
  }
});
