import { createHmac, timingSafeEqual } from 'node:crypto';

export const site = 'https://francolli.vercel.app';
export const updates = ['message', 'business_connection', 'business_message'];
export const bot = 'infopul_bot';
export const hookUrl = site + '/api/payments?telegram=1';
export function hookSecret(token: string) {
  return createHmac('sha256', token).update(hookUrl).digest('hex');
}

export function trusted(token: string, header: unknown) {
  if (!token || typeof header !== 'string') return false;
  const a = Buffer.from(hookSecret(token)), b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

export class TelegramError extends Error {
  constructor(readonly reason: 'telegram' | 'telegram_network' | 'telegram_busy' | 'telegram_token' | 'telegram_settings' | 'telegram_hook') {
    super('telegram');
  }
}

export async function telegram(token: string, method: string, body: object = {}) {
  const response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5000), redirect: 'error',
  }).catch(() => { throw new TelegramError('telegram_network'); });
  const data = await response.json().catch(() => null);
  if (response.status === 401 || (response.status === 404 && method === 'getMe'))
    throw new TelegramError('telegram_token');
  if (response.status === 429 || response.status >= 500) throw new TelegramError('telegram_busy');
  if (!response.ok || !data?.ok) throw new TelegramError(
    method === 'setMySettings' ? 'telegram_settings' : method === 'setWebhook' ? 'telegram_hook' : 'telegram'
  );
  return data.result;
}
