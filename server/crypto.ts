import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';

/** Random secrets for sessions and links (base64url, 256 bits by default). */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

/** Six-digit code typed from an email. */
export const randomCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

/** Letters and digits that cannot be misread for each other (no 0/O, 1/I/L). */
const JOIN_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Code for joining a family, eight characters shown as XXXX-XXXX (31^8, about 8.5e11). */
export const randomJoinCode = (): string =>
  Array.from({ length: 8 }, () => JOIN_ALPHABET[randomInt(0, JOIN_ALPHABET.length)]).join('');

/** The stored form of a typed join code: upper case, no dashes or spaces. */
export const normalizeJoinCode = (value: string): string => value.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const newId = (): string => randomUUID();

/** Tokens and codes are stored only as hashes, so a copy of the database cannot be used to sign in. */
export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

export const sameHash = (a: string, b: string): boolean =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// scrypt cost: ~32 MB and a few tens of milliseconds per password on a Node server.
const COST = { N: 32768, r: 8, p: 1 };
// Web Crypto PBKDF2-SHA256 for Cloudflare Workers (100,000 is the Workers WebCrypto max and fits the 10ms Free CPU limit).
const PBKDF2_ITERATIONS = 100_000;
const KEY_LENGTH = 32;

const isCloudflareWorker = (): boolean =>
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

const deriveScrypt = (password: string, salt: Buffer, keyLength: number, cost: typeof COST) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize('NFC'), salt, keyLength, { ...cost, maxmem: 128 * cost.N * cost.r * 2 }, (error, key) =>
      (error ? reject(error) : resolve(key)));
  });

const derivePbkdf2 = async (password: string, salt: Buffer, keyLength: number, iterations: number): Promise<Buffer> => {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations },
    keyMaterial,
    keyLength * 8,
  );
  return Buffer.from(bits);
};

/**
 * Encodes the algorithm and cost alongside the salt/hash ('scrypt$N$r$p$salt$hash' on Node,
 * 'pbkdf2$iterations$salt$hash' on Cloudflare Workers) so parameters can evolve without breaking stored passwords.
 */
export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16);
  if (isCloudflareWorker()) {
    const key = await derivePbkdf2(password, salt, KEY_LENGTH, PBKDF2_ITERATIONS);
    return ['pbkdf2', PBKDF2_ITERATIONS, salt.toString('base64url'), key.toString('base64url')].join('$');
  }
  const key = await deriveScrypt(password, salt, KEY_LENGTH, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), key.toString('base64url')].join('$');
};

let dummyHash: Promise<string> | null = null;

/**
 * Checks a password against a stored hash. Without a hash (unknown email, or an account that
 * signs in by email code or Google) it still spends the same time, so response times do not
 * reveal which emails have accounts.
 */
export const verifyPassword = async (password: string, stored: string | null | undefined): Promise<boolean> => {
  if (!stored) {
    dummyHash ??= hashPassword('dummy password');
    await verifyPassword(password, await dummyHash);
    return false;
  }
  const parts = stored.split('$');
  if (parts[0] === 'pbkdf2') {
    const [, iterations, salt, hash] = parts;
    if (!iterations || !salt || !hash) return false;
    const expected = Buffer.from(hash, 'base64url');
    const actual = await derivePbkdf2(password, Buffer.from(salt, 'base64url'), expected.length, Number(iterations));
    return timingSafeEqual(actual, expected);
  }
  if (parts[0] === 'scrypt') {
    const [, n, r, p, salt, hash] = parts;
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, 'base64url');
    const actual = await deriveScrypt(password, Buffer.from(salt, 'base64url'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
    return timingSafeEqual(actual, expected);
  }
  return false;
};
