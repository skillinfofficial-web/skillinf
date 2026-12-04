export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeCollegeName(raw: unknown): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function sanitizeCollegesList(
  rawList: unknown,
  fallbackSingle?: unknown,
): { collegeNames: string[]; collegeNormalizedList: string[] } {
  const candidates: string[] = [];
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (typeof item === 'string') candidates.push(item);
    }
  } else if (typeof rawList === 'string') {
    candidates.push(...rawList.split(/[\n,;]+/));
  }
  if (typeof fallbackSingle === 'string' && fallbackSingle.trim()) {
    candidates.push(...fallbackSingle.split(/[\n;]+/));
  }

  const seen = new Map<string, string>();
  for (const raw of candidates) {
    const cleaned = raw.trim().replace(/\s+/g, ' ');
    const norm = normalizeCollegeName(cleaned);
    if (!norm) continue;
    if (!seen.has(norm)) {
      seen.set(norm, cleaned);
    }
  }

  return {
    collegeNames: Array.from(seen.values()),
    collegeNormalizedList: Array.from(seen.keys()),
  };
}

export function sanitizeEmailsList(rawInput: unknown): { emails: string[]; invalidCount: number } {
  const tokens: string[] = [];
  if (Array.isArray(rawInput)) {
    for (const item of rawInput) {
      if (typeof item === 'string') {
        tokens.push(...item.split(/[\s,;]+/));
      }
    }
  } else if (typeof rawInput === 'string') {
    tokens.push(...rawInput.split(/[\s,;]+/));
  }

  const seen = new Set<string>();
  let invalidCount = 0;

  for (const raw of tokens) {
    const cleaned = raw.trim().replace(/^["']|["']$/g, '').toLowerCase();
    if (!cleaned) continue;
    if (EMAIL_REGEX.test(cleaned)) {
      seen.add(cleaned);
    } else {
      invalidCount++;
    }
  }

  return { emails: Array.from(seen), invalidCount };
}

export function validatePricingPayload(body: Record<string, unknown>):
  | { error: string }
  | {
      eCertPrice: number;
      eCertDiscount: number;
      physicalCertPrice: number;
      physicalCertDiscount: number;
    } {
  const eCertPrice = Number(body.eCertPrice);
  const physicalCertPrice = Number(body.physicalCertPrice);
  const eCertDiscountRaw = body.eCertDiscount === '' || body.eCertDiscount === undefined ? 0 : Number(body.eCertDiscount);
  const physicalCertDiscountRaw = body.physicalCertDiscount === '' || body.physicalCertDiscount === undefined ? 0 : Number(body.physicalCertDiscount);

  if (!Number.isFinite(eCertPrice) || eCertPrice < 1 || eCertPrice > 9999) {
    return { error: 'E-Certificate price must be between Rs. 1 and Rs. 9999.' };
  }
  if (!Number.isFinite(physicalCertPrice) || physicalCertPrice < 1 || physicalCertPrice > 9999) {
    return { error: 'Physical Certificate price must be between Rs. 1 and Rs. 9999.' };
  }
  if (!Number.isFinite(eCertDiscountRaw) || eCertDiscountRaw < 0 || eCertDiscountRaw > 99) {
    return { error: 'E-Certificate discount must be between 0% and 99%.' };
  }
  if (!Number.isFinite(physicalCertDiscountRaw) || physicalCertDiscountRaw < 0 || physicalCertDiscountRaw > 99) {
    return { error: 'Physical Certificate discount must be between 0% and 99%.' };
  }

  return {
    eCertPrice: Math.round(eCertPrice),
    eCertDiscount: Math.round(eCertDiscountRaw),
    physicalCertPrice: Math.round(physicalCertPrice),
    physicalCertDiscount: Math.round(physicalCertDiscountRaw),
  };
}
