// Bulk packs: tablets and capsules are sold in multiples of 10 pills —
// strips of 10 and boxes of 100. Quantities everywhere are in pills; the
// server enforces whole packs too (services/api/internal/cart/packs.go).

const PILL_FORMS = new Set(["TABLET", "CAPSULE"]);

export const PACK_SIZES = [10, 100, 500] as const;

/** Pills per pack step (10 for tablets/capsules, 1 for everything else). */
export function packStep(dosageForm?: string | null): number {
  return dosageForm && PILL_FORMS.has(dosageForm.toUpperCase()) ? 10 : 1;
}

export function isBulk(dosageForm?: string | null): boolean {
  return packStep(dosageForm) > 1;
}

/** "tablet"/"tablets", "capsule"/"capsules", "unit"/"units". */
export function unitWord(dosageForm: string | null | undefined, n: number): string {
  const w = dosageForm?.toUpperCase() === "CAPSULE" ? "capsule" : dosageForm?.toUpperCase() === "TABLET" ? "tablet" : "unit";
  return n === 1 ? w : `${w}s`;
}

/** "Strip of 10 tablets" / "Box of 100 tablets" / "Bulk pack of 500 tablets". */
export function packName(size: number, dosageForm?: string | null): string {
  const kind = size <= 10 ? "Strip" : size <= 100 ? "Box" : "Bulk pack";
  return `${kind} of ${size} ${unitWord(dosageForm, size)}`;
}

/** Describes a pill quantity in packs, e.g. 620 → "1 bulk pack of 500 + 1 box of 100 + 2 strips of 10". */
export function describePacks(qty: number): string {
  const packs: [number, string, string][] = [
    [500, "bulk pack", "bulk packs"],
    [100, "box", "boxes"],
    [10, "strip", "strips"],
  ];
  const parts: string[] = [];
  let left = qty;
  for (const [size, one, many] of packs) {
    const n = Math.floor(left / size);
    if (n) parts.push(`${n} ${n === 1 ? one : many} of ${size}`);
    left -= n * size;
  }
  return parts.join(" + ");
}
