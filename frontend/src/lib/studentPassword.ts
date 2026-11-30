/**
 * Generates a deterministic 10-character dashboard password from the student's
 * name and 10-digit mobile number:
 * - Lowercase letters from name (non-letters/spaces stripped), up to 5 characters
 * - Followed by the leading digits of mobileNumber to make a 10-character password.
 *
 * Examples:
 *   generateStudentPassword('BHARATH', '9994611054') -> 'bhara99946'
 *   generateStudentPassword('Abi',     '9994611054') -> 'abi9994611'
 *   generateStudentPassword('Arun',    '9994611054') -> 'arun999461'
 */
export function generateStudentPassword(name: string, mobileNumber: string): string {
  const letters = (name || '').replace(/[^a-zA-Z]/g, '').toLowerCase();
  const baseName = letters || 'user';
  const namePart = baseName.slice(0, 5);
  const digits = (mobileNumber || '').replace(/\D/g, '');
  const needDigits = Math.max(0, 10 - namePart.length);
  return namePart + digits.slice(0, needDigits);
}
