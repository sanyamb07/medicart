import { describe, expect, it } from "vitest";
import { homeSafe } from "./homeShowcase";

describe("homeSafe", () => {
  it("keeps everyday medicines", () => {
    for (const g of ["Acarbose", "Anastrozole", "Amoxycilin And Potassium Clavulante", "Azithromycin"]) expect(homeSafe({ name: "X", genericName: g })).toBe(true);
  });
  it("skips sensitive groups on the home page", () => {
    for (const g of ["Testosterone Injection Suspension", "Armodafinil", "Tapentadol", "Avanafil", "Zopiclone", "Sildenafil Citrate"]) expect(homeSafe({ name: "X", genericName: g })).toBe(false);
  });
  it("checks the product name when there is no ingredient", () => {
    expect(homeSafe({ name: "TADALAFIL 20MG", genericName: null })).toBe(false);
  });
});
