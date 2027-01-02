import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offerSafari, safariAdmin } from './src/adminBrowser.ts';

const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15';
const safari = ios + ' Version/18.5 Mobile/15E148 Safari/604.1';
const desktop = 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/18.5 Safari/605.1.15';

test('iOS starts before the Google popup and the clean Safari link continues without a loop', () => {
  assert.equal(offerSafari(safari, 5, ''), true);
  assert.equal(offerSafari(desktop, 5, '?other=value'), true);
  const url = new URL(safariAdmin);
  assert.equal(url.origin, 'https://francolli.vercel.app');
  assert.equal(url.hash, '#admin');
  assert.equal(offerSafari(safari, 5, url.search), false);
  assert.equal(offerSafari(desktop, 5, url.search), false);
});

test('known embedded views keep the handoff even when the Safari link opens inside the app', () => {
  assert.equal(offerSafari(ios + ' Mobile/15E148', 5, '?login=safari'), true);
  assert.equal(offerSafari(safari + ' Instagram', 5, '?login=safari'), true);
});

test('other browsers still go directly to the existing Google sign-in', () => {
  for (const [ua, points] of [[desktop, 0], ['Android Mobile Safari/537.36', 5],
    [safari.replace('Version/', 'CriOS/'), 5]] as const) {
    assert.equal(offerSafari(ua, points, ''), false);
  }
});
