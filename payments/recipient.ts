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

export async function recipientPublicKey(token: string) {
  return Buffer.from((await keys(token)).publicKey).toString('base64');
}
