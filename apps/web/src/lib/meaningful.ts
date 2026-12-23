// When a typed medicine name says enough to look up: three letters, a
// number, or two Devanagari letters. Shorter input shows examples, never
// catalogue guesses (and is never evidence for choosing a medicine).
export function meaningful(q: string): boolean {
  const t = q.trim();
  if (/\d/.test(t)) return t.length >= 2;
  if (/[\u0900-\u097F]/.test(t)) return (t.match(/[\u0900-\u097F]/g) ?? []).length >= 2;
  return (t.match(/\p{L}/gu) ?? []).length >= 3;
}
