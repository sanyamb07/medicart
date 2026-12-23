// Background for products that still show a drawn illustration. The colour is
// picked from the composition, so brands with the same salt share one tint and
// a shelf of illustrations does not look like one repeated tile.
const TINTS = [
  "from-white to-[#d9efe9]",
  "from-white to-[#dce8f9]",
  "from-white to-[#e9e2f8]",
  "from-white to-[#fbe6d6]",
  "from-white to-[#f8e0e8]",
  "from-white to-[#e4efd9]",
];

export function illustrationTint(key: string | null | undefined): string {
  // Sorted words: "Sildenafil + Tadalafil" and "Tadalafil & Sildenafil" match.
  const words = (key ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && w !== "and" && w !== "with");
  let h = 0;
  for (const c of words.sort().join(" ")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  // One calm neutral for every illustration (the brand avoids a shelf of
  // competing pastels); the hash is kept so a future palette can return.
  void TINTS[h % TINTS.length];
  return "bg-ink-100";
}
