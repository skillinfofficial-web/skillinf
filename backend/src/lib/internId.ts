import { randomInt } from 'crypto';
import type { Db } from 'mongodb';

const INTERN_ID_LENGTH = 8;
const MAX_NAME_PREFIX = 4;

function randomDigits(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String(randomInt(0, 10));
  }
  return out;
}

/**
 * Builds an 8-character Intern ID combining up to 4 uppercase letters from the
 * intern's name with random digits (e.g. "ARUN4829").
 */
export function buildInternId(name: string): string {
  const letters = String(name ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  const prefix = letters.length > 0 ? letters.slice(0, MAX_NAME_PREFIX) : 'INTN';
  return prefix + randomDigits(INTERN_ID_LENGTH - prefix.length);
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

  const letters = String(name ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  const shortPrefix = letters.length >= 2 ? letters.slice(0, 2) : (letters || 'IN').padEnd(2, 'X');
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = shortPrefix + randomDigits(INTERN_ID_LENGTH - shortPrefix.length);
    const exists = await users.findOne({ internId: candidate }, { projection: { _id: 1 } });
    if (!exists) return candidate;
  }

  return randomDigits(INTERN_ID_LENGTH);
}
