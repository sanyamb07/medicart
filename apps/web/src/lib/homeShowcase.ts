import type { Product } from "../types";

/**
 * Home-page showcases (hero, pack row, banner, maker and category photos)
 * skip a few sensitive medicine groups so they never lead the first page a
 * visitor sees: anabolic steroids, controlled stimulants and sedatives,
 * opioid painkillers and erectile-dysfunction medicines. They stay in the
 * catalogue, search and their own pages; this only affects what the home
 * page picks to show.
 */
const SENSITIVE = new RegExp(
  [
    "testosterone", "nandrolone", "oxandrolone", "stanozolol", "methandienone", "boldenone", "trenbolone", "mesterolone",
    "modafinil", "armodafinil", "methylphenidate",
    "zopiclone", "eszopiclone", "zolpidem", "alprazolam", "clonazepam", "diazepam", "lorazepam", "nitrazepam", "etizolam",
    "tapentadol", "tramadol", "codeine", "morphine", "oxycodone", "fentanyl",
    "sildenafil", "tadalafil", "vardenafil", "avanafil", "udenafil", "dapoxetine",
  ].join("|"),
  "i",
);

export function homeSafe(p: Pick<Product, "name" | "genericName">): boolean {
  return !SENSITIVE.test(`${p.genericName ?? ""} ${p.name}`);
}
