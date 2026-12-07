// Normalise Indian/international numbers to E.164 (e.g. "98765 43210" -> "+919876543210").
export function normalizePhone(raw: string, defaultCountry = '91'): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!hasPlus) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    else if (digits.length === 11 && digits.startsWith('0')) digits = defaultCountry + digits.slice(1);
    else if (digits.length === 10) digits = defaultCountry + digits;
  }
  if (digits.length < 8 || digits.length > 15) return null;
  return '+' + digits;
}
