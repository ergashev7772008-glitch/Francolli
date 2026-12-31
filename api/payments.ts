import type { IncomingMessage, ServerResponse } from 'node:http';
import { site, trusted } from '../payments/telegram.js';
import { connect } from '../payments/owner.js';
import { probe, receive, status } from '../payments/humo.js';

export default async function handler(req: IncomingMessage & {body?: any}, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  const reply = (code: number, data: object) => {
    res.statusCode = code;
    res.end(JSON.stringify(data));
  };
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const token = process.env.INFOPUL_BOT_TOKEN?.trim() || '';
  const webhook = new URL(req.url || '/', site).searchParams.get('telegram') === '1';
  if (process.env.VERCEL_ENV !== 'production' || req.headers.host !== new URL(site).host)
    return reply(403, { error: 'production' });
  if (!req.headers['content-type']?.startsWith('application/json'))
    return reply(415, { error: 'json' });
  try {
    if (webhook) {
      if (!trusted(token, req.headers['x-telegram-bot-api-secret-token']))
        return reply(403, { error: 'untrusted' });
      if (req.body?.message) {
        const { adminDb } = await import('../src/firebase-admin.js');
        await receive(adminDb, token, req.body.message);
      }
      return reply(200, { ok: true });
    }
    const authorization = req.headers.authorization;
    if (req.headers.origin !== site || !authorization?.startsWith('Bearer '))
      return reply(403, { error: 'auth' });
    const check = await fetch('https://francolli.onrender.com/api/admin/status', {
      headers: { authorization }, signal: AbortSignal.timeout(8000),
      cache: 'no-store', redirect: 'error',
    });
    const auth = check.ok && await check.json();
    if (!auth?.authenticated || auth.mode !== 'env') return reply(403, { error: 'auth' });
    if (!token) return reply(503, { error: 'token' });
    const { adminDb } = await import('../src/firebase-admin.js');
    switch (req.body?.action) {
      case 'connect': return reply(200, await connect(adminDb, token));
      case 'probe': return reply(200, await probe(adminDb, token));
      case 'status': return reply(200, {state: await status(adminDb, token)});
      default: return reply(400, { error: 'action' });
    }
  } catch (error) {
    // Never log Telegram fetch errors: the request URL contains the bot token.
    return reply(502, { error: error instanceof Error && error.message === 'telegram' ? 'telegram' : 'service' });
  }
}
