/** True when another model may still work: rate limit, retired model, or a busy server. */
export function canTryAnotherModel(err: any): boolean {
  return [404, 429, 500, 503].includes(err?.status) || /\b(429|503)\b|quota exceeded|overloaded/i.test(err?.message || '');
}
