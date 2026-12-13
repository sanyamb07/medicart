// Which drawing stands in for a product that has no approved pack photo.
// The API only knows the dosage form, so every device came back as the same
// monitor; the kind of device is read from the name instead. Real photos are
// returned untouched, and drawings stay labelled "Illustration" in the UI.
const DEVICE_ART: [RegExp, string][] = [
  [/syring|\bneedle\b/i, "syringe"],
  [/nebuli[sz]er/i, "nebulizer"],
  [/\bmask\b/i, "mask"],
  [/puls\w*\W*oxy|oxymeter|oximeter/i, "oximeter"],
  [/\bb\.?p\b|blood pressure/i, "bp"],
  [/gluco(se|meter).*(monitor|meter|kit)|glucometer/i, "glucometer"],
  [/pregnancy|\btest kit\b/i, "testkit"],
  [/prep pad|swab|wipe/i, "wipes"],
  [/crepe|bandage/i, "bandage"],
];

// Bump when a file in public/img/forms changes: browsers keep them for a day.
const ART_VERSION = "2";

export function productImage(p: {
  name: string;
  genericName?: string | null;
  dosageForm?: string | null;
  imageUrl: string | null;
}): string | null {
  if (p.imageUrl && !p.imageUrl.startsWith("/img/")) return p.imageUrl;
  const form = (p.dosageForm ?? "").toUpperCase();
  if (form === "DEVICE" || form === "OTHER") {
    const text = `${p.name} ${p.genericName ?? ""}`;
    const kind = DEVICE_ART.find(([re]) => re.test(text))?.[1] ?? (form === "DEVICE" ? "supplies" : null);
    if (kind) return `/img/forms/device-${kind}.svg?v=${ART_VERSION}`;
  }
  return p.imageUrl ? `${p.imageUrl}?v=${ART_VERSION}` : null;
}
