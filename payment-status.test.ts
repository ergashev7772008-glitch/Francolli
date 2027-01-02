import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import handler from './api/payments.ts';
import { getAdminDb } from './src/firebase-admin.ts';
import { ownerDoc, digest } from './payments/owner.ts';
import { site, hookSecret, hookUrl } from './payments/telegram.ts';

test('only authenticated admins can read the saved Telegram state during API failures', {
  skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
}, async t => {
  const original = globalThis.fetch;
  const token = 'mock-bot';
  Object.assign(process.env, {
    VERCEL_ENV: 'production', INFOPUL_BOT_TOKEN: token, HUMO_LAST4: '',
    FIREBASE_PROJECT_ID: 'demo-francolli', FIRESTORE_DATABASE_ID: 'demo-status',
    FIREBASE_CLIENT_EMAIL: 'demo@demo-francolli.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: generateKeyPairSync('rsa', {modulusLength:2048}).privateKey
      .export({format:'pem',type:'pkcs8'}).toString(),
  });
  process.env.HUMO_RECIPIENT_JSON = JSON.stringify({card:'9860000000000123',holder:'Test Only'});
  const db = getAdminDb();
  t.after(async () => { globalThis.fetch = original; await db.terminate(); });
  await ownerDoc(db).set({owner: 77, connected: digest(token), business: 'private',
    seenBusiness:'private', humoId:88, failed:true});
  let telegramCalls = 0;
  let result: unknown = null;
  globalThis.fetch = async (url, opts) => {
    if (url === 'https://francolli.onrender.com/api/admin/status') {
      return Response.json({authenticated: new Headers(opts?.headers).get('authorization') === 'Bearer admin', mode:'env'});
    }
    if (String(url).endsWith('/getMe')) return Response.json({ok:true,result:{username:'infopul_bot'}});
    assert.ok(String(url).endsWith('/getWebhookInfo'));
    telegramCalls++;
    if (!result) throw new Error('private failure');
    return Response.json({ok: true, result});
  };
  async function send(action: string, savedOnly = false, authorization = 'Bearer admin', last4?: unknown) {
    const req = {headers:{host:new URL(site).host,origin:site,authorization,'content-type':'application/json'},
      method:'POST',url:'/api/payments',body:{action,savedOnly,last4}} as unknown as IncomingMessage;
    let body;
    const res = {setHeader(){},end(data:string){body=JSON.parse(data);}} as unknown as ServerResponse;
    await handler(req,res);
    return {code:res.statusCode,body};
  }
  for (const action of ['status','probe']) {
    assert.deepEqual(await send(action,true,'Bearer expired'), {code:403, body:{error:'auth'}});
  }
  const snapshot = {cardLocked:false,last4:'',state:'linked',business:true,seen:true,creditFormat:null,available:false};
  assert.deepEqual(await send('status',true), {code:200,body:snapshot});
  assert.deepEqual(await send('probe'), {code:200,body:snapshot});
  assert.equal(telegramCalls,0);
  assert.deepEqual(await send('status'), {code:200,body:{...snapshot,warning:'telegram_network'}});
  result = {url:''};
  assert.deepEqual(await send('status'), {code:200,body:{...snapshot,warning:'hook_missing'}});
  result = {url:hookUrl};
  assert.deepEqual(await send('status'), {code:200,body:snapshot});
  assert.equal(telegramCalls,3);
  assert.deepEqual(await send('available', true, ''), {code:200,body:{available:false,infopul:true}});
  const save = (last4: unknown, auth='Bearer admin') => send('saveCard', false, auth, last4);
  assert.equal((await save('0123','')).code,403);
  assert.equal((await save('0123','Bearer expired')).code,403);
  for (const bad of [null,1234,'1','01234','x234','1234567890123456'])
    assert.equal((await save(bad)).code,400);
  assert.equal((await save('0123')).code,200);
  result = {url:''};
  assert.deepEqual(await send('create',false,''), {code:503,body:{error:'infopul_offline'}});
  result = {url:hookUrl};
  assert.deepEqual(await send('status',true), {code:200,body:{...snapshot,last4:'0123',available:true}});
  assert.deepEqual(await send('available',true,''), {code:200,body:{available:true,infopul:true}});
  await ownerDoc(db).update({seenBusiness:null});
  assert.deepEqual(await send('available',true,''), {code:200,body:{available:true,infopul:true}});
  await ownerDoc(db).update({business:null});
  assert.deepEqual(await send('available',true,''), {code:200,body:{available:false,infopul:true}});
  assert.equal((await send('create',false,'')).code,503);
  await ownerDoc(db).update({business:'private',seenBusiness:'private'});
  process.env.HUMO_LAST4='7890';
  assert.equal((await save('1234')).code,409);
  assert.deepEqual(await send('status',true), {code:200,body:{...snapshot,last4:'7890',available:false,cardLocked:true,recipientMismatch:true}});
  assert.equal((await send('create',false,'')).code,503);
  process.env.HUMO_RECIPIENT_JSON = JSON.stringify({card:'9860000000007890',holder:'Test Only'});
  assert.deepEqual(await send('status',true), {code:200,body:{...snapshot,last4:'7890',available:true,cardLocked:true}});
  delete process.env.HUMO_LAST4;
  assert.equal((await save('')).code,200);
  assert.deepEqual(await send('available',true,''), {code:200,body:{available:false,infopul:true}});
  const webhook = async (secret?: string) => {
    const req = {method:'POST', url:'/api/payments?telegram=1',
      headers:{host:new URL(site).host,'content-type':'application/json','x-telegram-bot-api-secret-token':secret},
      body:{business_connection:{id:'private', user:{id:77}, user_chat_id:77, date:22, is_enabled:false}},
    } as unknown as IncomingMessage;
    const res = {setHeader(){}, end(){}} as unknown as ServerResponse;
    await handler(req,res);
    return res.statusCode;
  };
  assert.equal(await webhook(),403);
  assert.equal(await webhook(hookSecret('other')),403);
  assert.equal((await ownerDoc(db).get()).get('business'),'private');
  assert.equal(await webhook(hookSecret(token)),200);
  assert.equal((await ownerDoc(db).get()).get('business'),null);
  await ownerDoc(db).update({connected:digest('old')});
  assert.equal((await save('4321')).code,409);
});
