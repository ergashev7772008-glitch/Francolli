import type { IncomingMessage, ServerResponse } from 'node:http';
import { site, trusted } from '../payments/telegram.js';
import { customerMessage, bankMessage, connection } from '../payments/secretary.js';
import { ready, createTransfer, track, paidOrders, waitingOrders, ship } from '../payments/transfers.js';
import { quote, CheckoutError } from '../payments/quote.js';
import { connect, ownerDoc } from '../payments/owner.js';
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
  const last4 = process.env.HUMO_LAST4?.trim() || '';
  const webhook = new URL(req.url || '/', site).searchParams.get('telegram') === '1';
  if (process.env.VERCEL_ENV !== 'production' || req.headers.host !== new URL(site).host)
    return reply(403, { error: 'production' });
  if (!req.headers['content-type']?.startsWith('application/json'))
    return reply(415, { error: 'json' });
  try {
    if (webhook) {
      if (!trusted(token, req.headers['x-telegram-bot-api-secret-token']))
        return reply(403, { error: 'untrusted' });
      const { adminDb } = await import('../src/firebase-admin.js');
      const update = req.body;
      if (update?.business_connection) await connection(adminDb, token, update.business_connection);
      else if (update?.business_message) await bankMessage(adminDb, token, update.business_message);
      else if (update?.message && !(await customerMessage(adminDb, token, update.message))) {
        await receive(adminDb, token, update.message);
      }
      return reply(200, { ok: true });
    }
    if (req.headers.origin !== site) return reply(403, {error: 'auth'});
    const action = req.body?.action;
    if (action === 'available' || action === 'create' || action === 'track') {
      if (!token && action !== 'track') return reply(action === 'available' ? 200 : 503, {available: false});
      const { adminDb } = await import('../src/firebase-admin.js');
      if (action === 'track') {
        const result = await track(adminDb, req.body.orderNumber, req.body.key);
        return result ? reply(200, result) : reply(404, {error:'missing'});
      }
      const owner = (await ownerDoc(adminDb).get()).data();
      const available = ready(owner, token, last4);
      if (action === 'available') return reply(200, {available});
      if (!available) return reply(503, {error:'setup'});
      const [catalog, admin] = await Promise.all(['store','admin/status'].map(path =>
        fetch('https://francolli.onrender.com/api/' + path, {
          cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
        })));
      if (!catalog.ok || !admin.ok || (await admin.json()).mode !== 'env')
        return reply(503, {error:'setup'});
      const details = quote(req.body, await catalog.json());
      return reply(201, await createTransfer(adminDb, details, last4));
    }
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith('Bearer '))
      return reply(403, { error: 'auth' });
    const check = await fetch('https://francolli.onrender.com/api/admin/status', {
      headers: { authorization }, signal: AbortSignal.timeout(8000),
      cache: 'no-store', redirect: 'error',
    });
    const auth = check.ok && await check.json();
    if (!auth?.authenticated || auth.mode !== 'env') return reply(403, { error: 'auth' });
    if (!token && action !== 'ship' && action !== 'orders') return reply(503, { error: 'token' });
    const { adminDb } = await import('../src/firebase-admin.js');
    switch (req.body?.action) {
      case 'connect': return reply(200, await connect(adminDb, token));
      case 'probe': return reply(200, await probe(adminDb, token));
      case 'orders': return reply(200, {orders: [...await waitingOrders(adminDb), ...await paidOrders(adminDb)]});
      case 'ship': {
        const order = await ship(adminDb, req.body.orderNumber, req.body.status);
        return order ? reply(200, {order}) : reply(409, {error: 'state'});
      }
      case 'status': {
        const owner = (await ownerDoc(adminDb).get()).data();
        return reply(200, {state: await status(adminDb, token), business: !!owner?.business, creditFormat: owner?.creditFormat || null,
          seen: !!owner?.business && owner.seenBusiness === owner.business,
          available: ready(owner, token, last4)});
      }
      default: return reply(400, { error: 'action' });
    }
  } catch (error) {
    if (error instanceof CheckoutError) return reply(400, {error:error.message});
    // Never log Telegram fetch errors: the request URL contains the bot token.
    return reply(502, { error: error instanceof Error && error.message === 'telegram' ? 'telegram' : 'service' });
  }
}
