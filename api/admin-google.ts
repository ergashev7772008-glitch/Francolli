import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminDb } from '../src/firebase-admin.js';
import { owner, clientPattern, matchOwner, verifyGoogle } from '../admin/google.js';
import { site } from '../payments/telegram.js';

export default async function handler(req: IncomingMessage & { body?: any }, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  const reply = (status: number, data: object) => {
    res.statusCode = status;
    res.end(JSON.stringify(data));
  };
  if (process.env.VERCEL_ENV !== 'production' || req.headers.host !== new URL(site).host)
    return reply(403, { error: 'production' });
  try {
    if (req.method === 'GET') {
      const saved = (await owner(getAdminDb()).get()).data();
      // Only the public Web client ID is needed to render Google's button.
      return reply(200, { clientId: saved?.clientId || '' });
    }
    if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json'))
      return reply(400, { error: 'request' });
    const { action, credential, clientId, nonce } = req.body || {};
    if (
      !['login', 'link'].includes(action) ||
      typeof clientId !== 'string' ||
      clientId.length > 200 ||
      !clientPattern.test(clientId) ||
      typeof nonce !== 'string' ||
      !/^[a-f0-9]{64}$/.test(nonce) ||
      typeof credential !== 'string' ||
      !credential ||
      credential.length > 8192
    )
      return reply(400, { error: 'request' });
    if (action === 'link') {
      // Require a fresh passcode login even when invoked outside the Render proxy.
      const authorization = req.headers.authorization;
      if (!authorization?.startsWith('Bearer ')) return reply(403, { error: 'reauth' });
      const response = await fetch('https://francolli.onrender.com/api/admin/status', {
        headers: { authorization },
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
        cache: 'no-store',
      });
      if (!response.ok) return reply(503, { error: 'offline' });
      const auth = await response.json();
      if (auth.mode !== 'env' || !auth.authenticated || !auth.canLinkGoogle)
        return reply(403, { error: 'reauth' });
    }
    const sub = await verifyGoogle(credential, clientId, nonce).catch(() => null);
    if (!sub) return reply(401, { error: 'invalid' });
    if (!(await matchOwner(getAdminDb(), clientId, sub, action === 'link')))
      return reply(403, { error: 'different' });
    // No admin session or account information leaves this verifier.
    return reply(200, { verified: true, nonce });
  } catch {
    return reply(503, { error: 'offline' });
  }
}
