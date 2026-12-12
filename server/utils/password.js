import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;
const SCRYPT_PREFIX = 'scrypt';

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH);
  return `${SCRYPT_PREFIX}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password, storedValue) {
  if (typeof password !== 'string' || typeof storedValue !== 'string') return false;
  const [algorithm, saltHex, hashHex] = storedValue.split('$');
  if (algorithm !== SCRYPT_PREFIX || !saltHex || !hashHex) return false;

  try {
    const expected = Buffer.from(hashHex, 'hex');
    if (expected.length !== KEY_LENGTH) return false;
    const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), KEY_LENGTH);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function isPasswordHash(value) {
  return typeof value === 'string' && value.startsWith(`${SCRYPT_PREFIX}$`);
}
