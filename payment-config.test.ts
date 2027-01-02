import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { getAdminDb, paymentConfig, storageError, accountFailure, paymentFailure } from './src/firebase-admin.ts';
import { telegram, TelegramError } from './payments/telegram.ts';

const pem = generateKeyPairSync('rsa', {modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'}).toString();
const env = {
  FIREBASE_CLIENT_EMAIL: '  "demo@demo-francolli.iam.gserviceaccount.com" ',
  FIREBASE_PRIVATE_KEY: pem, FIRESTORE_DATABASE_ID: '  test-payments  ',
};
test('Vercel PEM formats produce the same credential and preserve the named database', () => {
  for (const value of [pem, JSON.stringify(pem), pem.replaceAll('\n','\\\\n'), pem.replaceAll('\n','\\r\\n')]) {
    const config = paymentConfig({...env, FIREBASE_PRIVATE_KEY:value});
    assert.equal(config.projectId,'demo-francolli');
    assert.equal(config.databaseId,'test-payments');
    assert.ok(config.privateKey === pem);
  }
});
test('missing or invalid settings fail closed, returning only known labels', () => {
  for (const [field, reason] of Object.entries({
    FIREBASE_PRIVATE_KEY:'firebase_key', FIREBASE_CLIENT_EMAIL:'firebase_email',
    FIRESTORE_DATABASE_ID:'firebase_database', FIREBASE_PROJECT_ID:'firebase_project',
  })) {
    assert.throws(() => paymentConfig({...env,[field]:'invalid value'}), e => storageError(e) === reason);
  }
  assert.equal(storageError(new Error('invalid_grant: sensitive detail')), 'firebase_account');
  assert.equal(storageError({code:7, message:'sensitive detail'}), 'firebase_access');
  assert.equal(storageError(new Error('sensitive detail')), 'service');
});
test('Telegram rejections identify the failed step without returning credentials', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  for (const [method, code, reason] of [['getMe',401,'telegram_token'],['getWebhookInfo',429,'telegram_busy'],['getWebhookInfo',503,'telegram_busy'],['setWebhook',400,'telegram_hook'],['setMySettings',400,'telegram_settings']] as const) {
    globalThis.fetch = async () => Response.json({ok:false,description:'secret'}, {status:code});
    await assert.rejects(telegram('mock',method), e => e instanceof TelegramError && e.reason === reason && !JSON.stringify(e).includes('secret'));
  }
});
test('production Firestore client can read a named database', {
  skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
}, async () => {
  Object.assign(process.env,env,{FIREBASE_PROJECT_ID:'demo-francolli'});
  const db = getAdminDb();
  assert.equal(db, getAdminDb());
  assert.equal(db.databaseId, 'test-payments');
  await db.doc('francolliPayments/owner').get();
  await db.terminate();
});

test('copied JSON lines and complete service account JSON are accepted', () => {
  const email = 'demo@demo-francolli.iam.gserviceaccount.com';
  const fromLines = paymentConfig({...env, FIREBASE_CLIENT_EMAIL: ' "client_email": "' + email + '",',
    FIREBASE_PRIVATE_KEY: '"private_key": ' + JSON.stringify(pem) + ','});
  assert.equal(fromLines.clientEmail, email);
  assert.ok(fromLines.privateKey === pem);
  const account = {type:'service_account',project_id:'demo-francolli',client_email:email,private_key:pem};
  const fromJson = paymentConfig({FIRESTORE_DATABASE_ID: 'test-payments', FIREBASE_PRIVATE_KEY:JSON.stringify(account)});
  assert.equal(fromJson.projectId,fromLines.projectId);
  assert.equal(fromJson.clientEmail, email);
  assert.ok(fromJson.privateKey === pem);
  assert.throws(() => paymentConfig({...env,FIREBASE_PRIVATE_KEY:'{"private_key":"secret"'}), e => storageError(e) === 'firebase_key');
});

test('OAuth rejections are distinguished without disclosing credentials or provider text', async () => {
  const failure = {message:'invalid_grant',response:{data:{error_description:'Invalid JWT Signature. sensitive'}}};
  assert.equal(accountFailure(failure, true),'firebase_key_rejected');
  assert.equal(accountFailure(failure, false),'firebase_key_pair');
  assert.equal(accountFailure(new Error('Invalid grant: account not found (private)'), true),'firebase_identity');
  assert.equal(accountFailure(new Error('invalid_grant: JWT must be a short-lived token'), true),'firebase_time');
  assert.equal(accountFailure(new Error('unrecognized secret'), true),'firebase_account');
  assert.equal(await paymentFailure({code:7}), 'firebase_access');
});
