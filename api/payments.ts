import { recipientFor } from '../payments/recipient.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminDb, paymentFailure } from '../src/firebase-admin.js';
import { site, trusted, TelegramError } from '../payments/telegram.js';
import { infoPulUpdate } from '../payments/secretary.js';
import { ready, createTransfer, track, paidOrders, waitingOrders, ship } from '../payments/transfers.js';
import { quote, CheckoutError } from '../payments/quote.js';
import { connect, ownerDoc } from '../payments/owner.js';
import { infoPulOnline, savedState, status } from '../payments/humo.js';

export default async function handler(req: IncomingMessage & {body?: any}, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  const reply = (code: number, data: object) => {
    res.statusCode = code;
    res.end(JSON.stringify(data));
  };
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const token = process.env.INFOPUL_BOT_TOKEN?.trim() || '';
  const configuredCard = process.env.HUMO_LAST4?.trim() || '';
  const webhook = new URL(req.url || '/', site).searchParams.get('telegram') === '1';
  if (process.env.VERCEL_ENV !== 'production' || req.headers.host !== new URL(site).host)
    return reply(403, { error: 'production' });
  if (!req.headers['content-type']?.startsWith('application/json'))
    return reply(415, { error: 'json' });
  let adminVerified = false;
  try {
    if (webhook) {
      if (!trusted(token, req.headers['x-telegram-bot-api-secret-token']))
        return reply(403, { error: 'untrusted' });
      await infoPulUpdate(getAdminDb(), token, req.body);
      return reply(200, { ok: true });
    }
    if (req.headers.origin !== site) return reply(403, {error: 'auth'});
    const action = req.body?.action;
    if (action === 'available' || action === 'create' || action === 'track') {
      if (!token && action !== 'track') return reply(action === 'available' ? 200 : 503, {available: false});
      const adminDb = getAdminDb();
      if (action === 'track') {
        const result = await track(adminDb, req.body.orderNumber, req.body.key);
        return result ? reply(200, result) : reply(404, {error:'missing'});
      }
      const owner = (await ownerDoc(adminDb).get()).data();
      const last4 = configuredCard || owner?.cardLast4 || '';
      const available = ready(owner, token, last4) && !!await recipientFor(token, last4);
      if (action === 'available') {
        const infopul = await infoPulOnline(token);
        return reply(200, {available: available && infopul, infopul});
      }
      if (!available) return reply(503, {error:'setup'});
      // Don't give payment instructions when Telegram can't reach this bot.
      if (await status(owner, token).catch(() => 'offline') !== 'linked')
        return reply(503, {error:'infopul_offline'});
      const [catalog, admin] = await Promise.all(['store','admin/status'].map(path =>
        fetch('https://francolli.onrender.com/api/' + path, {
          cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(25000),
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
      headers: { authorization }, signal: AbortSignal.timeout(20000),
      cache: 'no-store', redirect: 'error',
    }).catch(() => null);
    if (!check?.ok) return reply(503, {error:'render'});
    const auth = await check.json().catch(() => null);
    if (!auth) return reply(503, {error:'render'});
    if (!auth?.authenticated || auth.mode !== 'env') return reply(403, { error: 'auth' });
    adminVerified = true;
    if (!token && action !== 'ship' && action !== 'orders') return reply(503, { error: 'token' });
    const adminDb = getAdminDb();
    switch (req.body?.action) {
      case 'orders': return reply(200, {orders: [...await waitingOrders(adminDb), ...await paidOrders(adminDb)]});
      case 'ship': {
        const order = await ship(adminDb, req.body.orderNumber, req.body.status);
        return order ? reply(200, {order}) : reply(409, {error: 'state'});
      }
      case 'saveCard': {
        const suffix = req.body.last4;
        if (configuredCard) return reply(409, {error: 'card_env'});
        if (typeof suffix !== 'string' || (suffix !== '' && !/^\d{4}$/.test(suffix)))
          return reply(400, {error: 'card_digits'});
        const ref = ownerDoc(adminDb);
        const saved = await adminDb.runTransaction(async tx => {
          const owner = (await tx.get(ref)).data();
          if (savedState(owner, token) !== 'linked') return false;
          tx.update(ref, {cardLast4: suffix});
          return true;
        });
        return saved ? reply(200, {ok:true}) : reply(409, {error:'setup'});
      }
      case 'connect':
      case 'probe': // Old tabs can still request this. Never send a message.
      case 'status': {
        if (action === 'connect') {
          const result = await connect(adminDb, token);
          if (!result.linked) return reply(200, result);
        }
        const owner = (await ownerDoc(adminDb).get()).data();
        const state = savedState(owner, token);
        if (state !== 'linked') return reply(200, {state});
        const last4 = configuredCard || owner?.cardLast4 || '';
        const mismatch = !!last4 && !await recipientFor(token, last4);
        const snapshot = {
          ...(mismatch && {recipientMismatch:true}),
          cardLocked: Boolean(configuredCard),
          last4: typeof last4 === 'string' && /^\d{4}$/.test(last4) ? last4 : '',
          state, business: !!owner?.business, creditFormat: owner?.creditFormat || null,
          ...(owner?.business === null && {revoked:true}),
          seen: !!owner?.business && owner.seenBusiness === owner.business,
          available: !mismatch && ready(owner, token, last4),
        };
        if (action === 'connect') return reply(200, {...snapshot, linked:true});
        if (action === 'probe' || req.body.savedOnly === true) return reply(200, snapshot);
        // Telegram being unreachable must not discard an authenticated Firestore result.
        const hook = await status(owner, token).catch(error =>
          error instanceof TelegramError ? error.reason : 'hook_check');
        return reply(200, hook === 'linked' ? snapshot : {...snapshot, warning: hook});
      }
      default: return reply(400, { error: 'action' });
    }
  } catch (error) {
    if (error instanceof CheckoutError) return reply(400, {error:error.message});
    // Never log Telegram fetch errors: the request URL contains the bot token.
    const reason = error instanceof TelegramError ? error.reason : await paymentFailure(error);
    if (adminVerified) {
      if (reason === 'service' && req.body?.action === 'status')
        return reply(502, {error: 'owner_read'});
      return reply(502, {error: reason});
    }
    if (!webhook && req.body?.action === 'available')
      return reply(503, {available: false, error: reason.startsWith('firebase_') ? reason : 'service'});
    return reply(502, {error: 'service'});
  }
}
