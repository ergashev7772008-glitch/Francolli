import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import { validGoogleAccount, verifyGoogle, matchOwner, owner } from './admin/google.ts';
import { adminSessions } from './src/adminSessions.ts';
import { registerGoogleLogin } from './src/googleLogin.ts';

const clientId = '123456-test.apps.googleusercontent.com';
const nonce = 'a'.repeat(64);
const now = Math.floor(Date.now() / 1000);
const claims = {
  iss: 'https://accounts.google.com',
  aud: clientId,
  sub: 'user-one',
  email_verified: true,
  iat: now,
  exp: now + 3600,
  nonce,
};

test('Google library verifies a test issuer key, audience, nonce and verified identity', async (t) => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  t.mock.method(OAuth2Client.prototype, 'getFederatedSignonCertsAsync', async () => ({
    certs: { sample: publicKey.export({ type: 'spki', format: 'pem' }).toString() },
  }));
  const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const body = encode({ alg: 'RS256', kid: 'sample' }) + '.' + encode(claims);
  const token = body + '.' + crypto.sign('sha256', Buffer.from(body), privateKey).toString('base64url');
  assert.equal(await verifyGoogle(token, clientId, nonce), claims.sub);
  assert.equal(await verifyGoogle(token, clientId, 'other'), null);
  await assert.rejects(verifyGoogle(token, 'other', nonce));
  for (const change of [
    { iss: 'other' },
    { sub: '' },
    { email_verified: false },
    { iat: now - 700 },
    { exp: now - 10 },
    { azp: 'other' },
  ])
    assert.equal(validGoogleAccount({ ...claims, ...change }, clientId, nonce), false);
});

test('only a recent code login authorizes binding, never a remembered or Google session', (t) => {
  const clock = Date.now();
  t.mock.method(Date, 'now', () => clock);
  const s = adminSessions('local-admin-test', '');
  const bearer = 'Bearer ' + s.issuePassword().token;
  assert.equal(s.verify(bearer), true);
  assert.equal(s.canLinkGoogle(bearer), true);
  assert.equal(s.canLinkGoogle('Bearer ' + s.issue().token), false);
  t.mock.method(Date, 'now', () => clock + 31 * 60_000);
  assert.equal(s.canLinkGoogle(bearer), false);
  assert.equal(s.verify(bearer), true);
});

test('Render only issues a session after a single-use, cookie-bound Google challenge', async (t) => {
  const app = express();
  app.use(express.json());
  const sessions = adminSessions('local-admin-test', '');
  registerGoogleLogin(app, sessions, () => 'env');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
  });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const localFetch = fetch;
  let verified = false;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://francolli.vercel.app/api/admin-google');
    const data = JSON.parse(String(init.body));
    return Response.json({ verified, nonce: data.nonce });
  });
  const post = (action: string, cookie = '', origin = 'https://francolli.vercel.app', reload = false) =>
    localFetch('http://127.0.0.1:' + address.port + '/api/admin/google', {
      method: 'POST',
      headers: { cookie, origin, 'X-Francolli-Session': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, credential: 'test', clientId, remember: !reload, reload }),
    });
  assert.equal((await post('challenge', '', 'https://other.example')).status, 403);
  assert.equal((await post('login')).status, 401);
  const start = async () => (await post('challenge')).headers.get('set-cookie')!.split(';')[0];
  const first = await start();
  assert.equal((await post('link', first)).status, 403);
  assert.equal((await post('login', first)).status, 403);
  verified = true;
  assert.equal((await post('login', first)).status, 401);
  const second = await start();
  const result = await post('login', second);
  const auth = 'Bearer ' + (await result.json()).token;
  assert.equal(sessions.verify(auth), true);
  assert.equal(sessions.canLinkGoogle(auth), false);
  assert.match(result.headers.get('set-cookie')!, /francolli-device=/);
  assert.equal((await post('login', second)).status, 401);
  const third = await start();
  const handoff = await post('login', third, undefined, true);
  assert.deepEqual(await handoff.json(), { ok:true, reload:true });
  const cookie = handoff.headers.getSetCookie().find(v => v.startsWith('__Secure-francolli-return='));
  assert.ok(cookie);
  assert.ok(sessions.takeReturn({clearCookie() {}} as any, cookie.split(';')[0]));
  verified = false;
  const failed = await post('login', await start(), undefined, true);
  assert.equal(failed.status, 403);
  assert.doesNotMatch(failed.headers.get('set-cookie') || '', /francolli-return/);
});

test(
  'Firestore only links one owner even when two accounts try to enroll together',
  {
    skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8099',
  },
  async (t) => {
    const { initializeApp, deleteApp } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    const app = initializeApp({ projectId: 'demo-francolli' }, 'owner-test');
    t.after(async () => {
      await deleteApp(app);
    });
    const db = getFirestore(app);
    await owner(db).delete();
    assert.equal(await matchOwner(db, clientId, 'unknown', false), false);
    const attempts = await Promise.all(['one', 'two'].map((sub) => matchOwner(db, clientId, sub, true)));
    assert.equal(attempts.filter(Boolean).length, 1);
    const sub = attempts[0] ? 'one' : 'two';
    assert.equal(await matchOwner(db, clientId, sub, false), true);
    assert.equal(await matchOwner(db, 'other', sub, false), false);
    assert.equal(await matchOwner(db, clientId, 'other', true), false);
    assert.equal(await matchOwner(db, clientId, 'other', false), false);
    assert.equal((await owner(db).get()).data()?.sub, sub);
  },
);
