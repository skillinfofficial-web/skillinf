import type { Db } from 'mongodb';
import { generateRandomCode } from './security';

const INTERN_ID_LENGTH = 8;
const MAX_NAME_PREFIX = 4;

/**
 * Builds an 8-character Intern ID combining up to 4 uppercase letters from the
 * intern's name with random digits (e.g. "ARUN4829").
 */
export function buildInternId(name: string): string {
  const letters = String(name ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  const prefix = letters.length > 0 ? letters.slice(0, MAX_NAME_PREFIX) : 'INTN';
  const digitCount = INTERN_ID_LENGTH - prefix.length;
  return prefix + generateRandomCode(digitCount, '0123456789');
}

/**
 * Generates an 8-character Intern ID unique across the `users` collection.
 */
export async function generateUniqueInternId(db: Db, name: string): Promise<string> {
  const users = db.collection('users');
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = buildInternId(name);
    const exists = await users.findOne({ internId: candidate }, { projection: { _id: 1 } });
    if (!exists) return candidate;
  }

  // Fallback with 2-letter prefix + 6 digits (still 8 characters) if 4-letter space is saturated
  const letters = String(name ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  const shortPrefix = letters.length >= 2 ? letters.slice(0, 2) : (letters || 'IN').padEnd(2, 'X');
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = shortPrefix + generateRandomCode(INTERN_ID_LENGTH - shortPrefix.length, '0123456789');
    const exists = await users.findOne({ internId: candidate }, { projection: { _id: 1 } });
    if (!exists) return candidate;
  }

  return generateRandomCode(INTERN_ID_LENGTH, '0123456789');
}
