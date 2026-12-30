import type { PhotoName } from "../components/Photo";
import { IS_OTD } from "./brand";

const CATEGORY_PHOTOS = new Set<string>([
  "antibiotics",
  "cold-immunity",
  "diabetes-care",
  "digestive-care",
  "pain-relief",
  "skin-care",
  "vitamins-supplements",
]);

// The photo for a category slug, or null when none has been sourced (the
// caller then keeps its icon).
export function categoryPhoto(slug: string): PhotoName | null {
  return IS_OTD && CATEGORY_PHOTOS.has(slug) ? (`cat-${slug}` as PhotoName) : null;
}
