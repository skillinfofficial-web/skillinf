/**
 * Fast Web Crypto PBKDF2-SHA256 password/mobile hashing for Cloudflare Workers.
 * Runs in native C++/BoringSSL (~2ms CPU) instead of pure-JS bcrypt (~300ms+ CPU
 * at cost 12, which triggers Cloudflare Error 1102 on Worker resource limits).
 *
 * Still supports verifying legacy bcrypt hashes ($2a$ / $2b$ / $2y$) via lazy import
 * so pre-existing accounts continue working seamlessly.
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

function fromHex(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    const byte = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) return null;
    out[i] = byte;
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function derivePbkdf2(plain: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(plain),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltBuf = new Uint8Array(salt).buffer as ArrayBuffer;
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuf, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashSecret(plain: string): Promise<string> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const derived = await derivePbkdf2(plain, salt, ITERATIONS);
  return `${PREFIX}$${ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

export function isLegacyBcryptHash(hash: string): boolean {
  return /^\$2[aby]\$/.test(hash);
}

export async function verifySecret(plain: string, storedHash: string): Promise<boolean> {
  if (!plain || !storedHash) return false;

  if (storedHash.startsWith(`${PREFIX}$`)) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number.parseInt(parts[1], 10);
    const salt = fromHex(parts[2]);
    const expected = fromHex(parts[3]);
    if (!iterations || iterations < 1000 || !salt || !expected) return false;
    const actual = await derivePbkdf2(plain, salt, iterations);
    return constantTimeEqual(actual, expected);
  }

  if (isLegacyBcryptHash(storedHash)) {
    const { default: bcrypt } = await import('bcryptjs');
    return bcrypt.compare(plain, storedHash);
  }

  return false;
}
