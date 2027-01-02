import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import type { Firestore } from 'firebase-admin/firestore';

const verifier = new OAuth2Client();
export const clientPattern = /^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/;
export const owner = (db: Firestore) => db.doc('francolliAdmin/google');

export function validGoogleAccount(payload: TokenPayload | undefined, clientId: string, nonce: string) {
  return (
    !!payload &&
    ['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss) &&
    payload.aud === clientId &&
    (!payload.azp || payload.azp === clientId) &&
    payload.email_verified === true &&
    typeof payload.sub === 'string' &&
    !!payload.sub &&
    payload.nonce === nonce &&
    payload.exp * 1000 > Date.now() &&
    payload.iat * 1000 >= Date.now() - 10 * 60_000 &&
    payload.iat * 1000 < Date.now() + 60_000
  );
}

export async function verifyGoogle(credential: string, clientId: string, nonce: string) {
  // Google's SDK validates signatures against Google's rotating keys and checks issuer and audience.
  const ticket = await verifier.verifyIdToken({ idToken: credential, audience: clientId });
  const payload = ticket.getPayload();
  return validGoogleAccount(payload, clientId, nonce) ? payload!.sub : null;
}

// Both the audience and immutable Google account ID must match. Never match on email.
export async function matchOwner(db: Firestore, clientId: string, sub: string, link: boolean) {
  const ref = owner(db);
  if (!link) {
    const saved = (await ref.get()).data();
    return saved?.clientId === clientId && saved.sub === sub;
  }
  return db.runTransaction(async (tx) => {
    const saved = (await tx.get(ref)).data();
    if (saved) return saved.clientId === clientId && saved.sub === sub;
    tx.create(ref, { clientId, sub, linkedAt: Date.now() });
    return true;
  });
}
