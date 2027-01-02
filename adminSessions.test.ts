import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Response} from 'express';
import {adminSessions} from './src/adminSessions.ts';

const day = 24 * 60 * 60 * 1000;
function capture() {
  const calls: {value: string; options: object}[] = [];
  const res = {
    cookie(name: string, token: string, options: object) {
      calls.push({value: name + '=' + token, options});
    },
    clearCookie(name: string, options: object) {
      calls.push({value: name + '=', options});
    },
  } as unknown as Response;
  return {res, calls};
}

test('only opted-in environment logins keep a protected, path-scoped credential', () => {
  const s = adminSessions('local-test-code','');
  const {res,calls} = capture();
  s.remember(res, false);
  assert.equal(s.resume(calls[0].value), null);
  s.remember(res, true);
  const cookie = calls[1];
  assert.deepEqual(cookie.options, {secure:true,httpOnly:true,sameSite:'strict',path:'/api/admin/session',maxAge:30*day});
  assert.ok(cookie.value.startsWith('__Secure-francolli-device='));
  assert.ok(!cookie.value.includes('local-test-code'));
  const noEnv = adminSessions('','');
  noEnv.remember(res, true);
  assert.equal(calls[2].value, calls[0].value);
  assert.equal(noEnv.resume(cookie.value), null);
  s.remember(res, false);
  assert.deepEqual(calls[3], calls[0]);
});

test('remembered devices survive restart, but not changes to the passcode or secret', () => {
  const s = adminSessions('first-code','one');
  const {res,calls} = capture();
  s.remember(res,true);
  const cookie = calls[0].value;
  const restarted = adminSessions('first-code', 'one');
  const renewed = restarted.resume('other=one; ' + cookie + '; third=three');
  assert.ok(renewed);
  assert.ok(restarted.verify('Bearer ' + renewed.token));
  for (const next of [adminSessions('changed', 'one'),adminSessions('first-code','two')]) {
    assert.equal(next.resume(cookie), null);
    assert.equal(next.verify('Bearer ' + renewed.token), false);
  }
});

test('remembered device and API tokens are separate and have absolute deadlines', t => {
  const start = Date.now();
  t.mock.method(Date, 'now', () => start);
  const s = adminSessions('test-code','');
  const {res,calls} = capture();
  s.remember(res,true);
  const cookie = calls[0].value;
  const [name,value] = cookie.split('=');
  const token = s.issue().token;
  assert.ok(s.verify('Bearer ' + token));
  assert.ok(!s.verify('Bearer ' + value));
  assert.equal(s.resume(name + '=' + token),null);
  assert.equal(s.resume(),null);
  assert.equal(s.resume(cookie + 'x'),null);
  t.mock.method(Date, 'now', () => start + 30*day - 1000);
  assert.ok(!s.verify('Bearer ' + token));
  const last = s.resume(cookie);
  assert.equal(last?.expiresAt, start + 30*day);
  assert.equal(last?.expiresInMs, 1000);
  t.mock.method(Date, 'now', () => start + 30*day);
  assert.equal(s.resume(cookie),null);
  assert.ok(!s.verify('Bearer ' + last?.token));
});

test('unexpired Google logins survive Render restarts with an environment passcode', () => {
  const original = adminSessions('restart-test-passcode', '');
  const header = 'Bearer ' + original.issue().token;
  const restarted = adminSessions('restart-test-passcode', '');
  assert.ok(restarted.verify(header));
  assert.equal(restarted.canLinkGoogle(header), false);
  assert.equal(adminSessions('rotated', '').verify(header), false);
  assert.equal(adminSessions('', '').verify('Bearer ' + adminSessions('', '').issue().token), false);
});

test('Google return cookie can open the panel once, never relink Google or act as a bearer', t => {
  const start = Date.now();
  t.mock.method(Date, 'now', () => start);
  const s = adminSessions('test-code', '');
  const {res,calls} = capture();
  s.beginReturn(res);
  const cookie = calls[0];
  assert.deepEqual(cookie.options, {secure:true,httpOnly:true,sameSite:'strict',path:'/api/admin/session',maxAge:90000});
  assert.ok(cookie.value.startsWith('__Secure-francolli-return='));
  assert.equal(s.verify('Bearer ' + cookie.value.split('=')[1]), false);
  assert.equal(s.resume(cookie.value), null);
  assert.equal(s.takeReturn(res, 'other=hello'), null);
  const session = s.takeReturn(res, 'other=1; ' + cookie.value);
  assert.ok(session);
  assert.ok(s.verify('Bearer ' + session.token));
  assert.equal(s.canLinkGoogle('Bearer ' + session.token),false);
  assert.equal(s.takeReturn(res, cookie.value), null);
  s.beginReturn(res);
  const late = calls.at(-1)!.value;
  t.mock.method(Date, 'now', () => start + 90000);
  assert.equal(s.takeReturn(res, late), null);
});
