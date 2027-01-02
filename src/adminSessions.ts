import crypto from 'node:crypto';
import type { Response } from 'express';

const hour = 60 * 60 * 1000;
const rememberFor = 30 * 24 * hour;
const returnCookie = '__Secure-francolli-return';
const returnLifetime = 90_000;
const cookieName = '__Secure-francolli-device';
const options = {
  path: '/api/admin/session',
  secure: true,
  httpOnly: true,
  sameSite: 'strict',
} as const;

// Access tokens stay in memory. Only the session endpoint receives the
// longer-lived cookie, and it cannot be used as an Authorization header.
function tokens(key: Buffer, role: 'admin' | 'device' | 'password', lifetime: number) {
  const sign = (body: string) => crypto.createHmac('sha256', key).update(body).digest('base64url');
  return {
    issue(until: number = Infinity) {
      const now = Date.now();
      const expiresAt = Math.min(now + lifetime, until);
      const body = Buffer.from(JSON.stringify({
        role, exp: expiresAt, id: crypto.randomUUID(),
      })).toString('base64url');
      return {token: body + '.' + sign(body), expiresAt, expiresInMs: expiresAt - now};
    },
    expiry(value?: string) {
      if (!value || value.length > 512) return 0;
      const [body, signature, ...rest] = value.split('.');
      if (!body || !signature || rest.length) return 0;
      const received = Buffer.from(signature);
      const expected = Buffer.from(sign(body));
      if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return 0;
      try {
        const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
        return data.role === role && Number.isSafeInteger(data.exp) && data.exp > Date.now() ? data.exp : 0;
      } catch {
        return 0;
      }
    },
  };
}

export function adminSessions(passcode: string, secret: string) {
  // Render may restart between visits. Bind remembered devices to the current
  // operator-configured passcode and optional secret, never a public default.
  const deviceKey = passcode ? crypto.scryptSync(passcode, 'francolli:device:v1:' + secret, 32) : null;
  const devices = deviceKey && tokens(deviceKey, 'device', rememberFor);
  // A new Render instance must verify an unexpired login issued by the previous one.
  // Keep the signing keys for access and remembered devices distinct.
  const accessKey = secret
    ? crypto.createHmac('sha256', secret).update('francolli:admin:v1:' + passcode).digest()
    : deviceKey
      ? crypto.createHmac('sha256', deviceKey).update('francolli:admin:access:v1').digest()
      : crypto.randomBytes(32);
  const access = tokens(accessKey, 'admin', 12 * hour);
  const password = tokens(accessKey, 'password', 12 * hour);

  // The Google page can be completely discarded before rendering the panel.
  // This browser handoff is single-use and never carries an API token.
  const returns = new Map<string, number>();
  function takeReturn(res: Response, cookie?: string) {
    const prefix = returnCookie + '=';
    const id = cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(prefix))?.slice(prefix.length);
    if (!id) return null;
    const expiry = returns.get(id);
    returns.delete(id);
    res.clearCookie(returnCookie, options);
    return expiry && expiry > Date.now() ? access.issue() : null;
  }

  return {
    beginReturn(res: Response) {
      const now = Date.now();
      for (const [id, expiry] of returns) if (expiry <= now) returns.delete(id);
      const id = crypto.randomBytes(32).toString('hex');
      returns.set(id, now + returnLifetime);
      res.cookie(returnCookie, id, {...options, maxAge: returnLifetime});
    },
    takeReturn,
    issue: access.issue,
    issuePassword: () => password.issue(),
    verify(header?: string) {
      if (!header?.startsWith('Bearer ')) return false;
      const value = header.slice(7).trim();
      return !!(access.expiry(value) || password.expiry(value));
    },
    canLinkGoogle(header?: string) {
      if (!devices || !header?.startsWith('Bearer ')) return false;
      const issuedAt = password.expiry(header.slice(7).trim()) - 12 * hour;
      return issuedAt > Date.now() - 30 * 60_000;
    },
    remember(res: Response, enabled: boolean) {
      if (enabled && devices) {
        res.cookie(cookieName, devices.issue().token, {...options, maxAge: rememberFor});
      } else {
        res.clearCookie(cookieName, options);
      }
    },
    resume(cookie?: string) {
      const prefix = cookieName + '=';
      const value = cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(prefix));
      const until = devices?.expiry(value?.slice(prefix.length));
      // A visit never pushes the original 30-day deadline forward.
      return until ? access.issue(until) : null;
    },
  };
}
