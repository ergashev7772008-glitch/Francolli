import crypto from 'node:crypto';
import type { Express } from 'express';
import type { adminSessions } from './adminSessions.ts';

const site = 'https://francolli.vercel.app';
const path = '/api/admin/google';
const cookie = '__Secure-francolli-google';
const cookieOptions = { path, secure: true, httpOnly: true, sameSite: 'strict' } as const;
const lifetime = 10 * 60_000;

export function registerGoogleLogin(
  app: Express,
  sessions: ReturnType<typeof adminSessions>,
  mode: () => string,
) {
  const challenges = new Map<string, { nonce: string; expires: number }>();
  app.post(path, async (req, res) => {
    if (
      mode() !== 'env' ||
      req.get('X-Francolli-Session') !== '1' ||
      !req.is('application/json') ||
      (req.get('Origin') && req.get('Origin') !== site)
    ) {
      res.status(403).json({ error: 'origin' });
      return;
    }
    const { action, credential, clientId, remember } = req.body || {};
    const now = Date.now();
    if (action === 'challenge') {
      for (const [key, entry] of challenges) if (entry.expires <= now) challenges.delete(key);
      if (challenges.size >= 2048) {
        res.status(429).json({ error: 'offline' });
        return;
      }
      const id = crypto.randomBytes(32).toString('hex');
      const nonce = crypto.randomBytes(32).toString('hex');
      challenges.set(id, { nonce, expires: now + lifetime });
      res.cookie(cookie, id, { ...cookieOptions, maxAge: lifetime }).json({ nonce, canReload: true });
      return;
    }
    const authorization = req.headers.authorization;
    if (action === 'link' && !sessions.canLinkGoogle(authorization)) {
      res.status(403).json({ error: 'reauth' });
      return;
    }
    if (
      !['link', 'login'].includes(action) ||
      typeof credential !== 'string' ||
      credential.length > 8192 ||
      typeof clientId !== 'string' ||
      clientId.length > 200
    ) {
      res.status(400).json({ error: 'request' });
      return;
    }
    const prefix = cookie + '=';
    const id = req.headers.cookie
      ?.split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith(prefix))
      ?.slice(prefix.length);
    const challenge = id && challenges.get(id);
    if (id) challenges.delete(id);
    res.clearCookie(cookie, cookieOptions);
    if (!challenge || challenge.expires <= now) {
      res.status(401).json({ error: 'expired' });
      return;
    }
    try {
      // Trust only the live store's verifier over HTTPS. Never accept a
      // subject, email, nonce or verification result supplied by the browser.
      const response = await fetch(site + '/api/admin-google', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
        headers: {
          'Content-Type': 'application/json',
          ...(action === 'link' ? { authorization: authorization! } : {}),
        },
        body: JSON.stringify({ action, credential, clientId, nonce: challenge.nonce }),
      });
      const result = await response.json();
      if (!response.ok || result.verified !== true || result.nonce !== challenge.nonce) {
        const safe = ['invalid', 'different', 'reauth', 'offline'].includes(result.error)
          ? result.error
          : 'invalid';
        res.status(403).json({ error: safe });
        return;
      }
      if (action === 'link') {
        res.json({ linked: true });
        return;
      }
      sessions.remember(res, remember === true);
      if (req.body.reload === true) {
        if (remember !== true) sessions.beginReturn(res);
        res.json({ ok: true, reload: true });
        return;
      }
      res.json({ ok: true, ...sessions.issue() });
    } catch {
      res.status(503).json({ error: 'offline' });
    }
  });
}
