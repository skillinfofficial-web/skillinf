/**
 * Fast Web Crypto PBKDF2-SHA256 hashing matching the frontend Cloudflare Worker
 * format (`pbkdf2$10000$<saltHex>$<hashHex>`), keeping CPU usage ~2ms.
 */

const PREFIX = 'pbkdf2';
const ITERATIONS = 10_000;

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function hashSecret(plain: string): Promise<string> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(plain),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return `${PREFIX}$${ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}
