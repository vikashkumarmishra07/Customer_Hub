/**
 * Basic XSS/HTML tag stripping & control character sanitization for text inputs.
 */
export function sanitizeString(input: string): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/<\s*script[^>]*>.*?<\s*\/\s*script\s*>/gis, '')
    .replace(/<[^>]*>?/gm, '')
    .trim();
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `******${digits.slice(-4)}`;
}
