import { hkdfSync } from 'node:crypto';
import sodium from 'libsodium-wrappers';

// Only a deployment with the current bot credential can open this sealed box.
// Never send the private half to clients or put the plaintext in source control.
async function keys(token: string) {
  if (!token) throw new Error('Missing bot credential');
  await sodium.ready;
  const seed = new Uint8Array(hkdfSync('sha256', token, 'francolli', 'infopul/recipient/v1', 32));
  return sodium.crypto_box_seed_keypair(seed);
}

const sealed = 'TzwV7BurPnTfWK9DvHKCTsw0QSKFJWpmpDLv5NX9X2RvARHp75FZkHId3CEXSZydxrqyTTjPVAlXU9WhwNQwrq1mcERdv0weiKfMyjwnm3MaC/NxxAYQTZVpb63zIsUzsuXmL27Qzw==';

export type Recipient = {card: string; holder: string};

export async function recipientFor(token: string, last4: string): Promise<Recipient | null> {
  if (!token || !/^\d{4}$/.test(last4)) return null;
  try {
    // A server-side override supports card or bot token rotation without publishing details.
    let value = process.env.HUMO_RECIPIENT_JSON?.trim();
    if (!value) {
      const pair = await keys(token);
      try {
        const bytes = sodium.crypto_box_seal_open(Buffer.from(sealed, 'base64'), pair.publicKey, pair.privateKey);
        value = sodium.to_string(bytes);
      } finally {
        sodium.memzero(pair.privateKey);
      }
    }
    const {card,holder} = JSON.parse(value);
    if (typeof card !== 'string' || !/^9860\d{12}$/.test(card) || !card.endsWith(last4) ||
        typeof holder !== 'string' || !/^[\p{L} .’'-]{2,80}$/u.test(holder)) return null;
    return {card, holder};
  } catch {
    return null;
  }
}
