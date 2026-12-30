// Unit test for the home-page showcase filter: node --experimental-strip-types scripts/home-showcase.test.ts
import { homeSafe } from "../src/lib/homeShowcase.ts";
const cases: [string, string | null, string, boolean][] = [
  ["X", "Acarbose", "everyday medicine kept", true],
  ["X", "Anastrozole", "anastrozole kept (not a steroid)", true],
  ["X", "Azithromycin", "antibiotic kept", true],
  ["X", "Testosterone Injection Suspension", "steroid skipped", false],
  ["X", "Armodafinil", "controlled stimulant skipped", false],
  ["X", "Tapentadol", "opioid skipped", false],
  ["X", "Avanafil", "ED medicine skipped", false],
  ["X", "Zopiclone", "sedative skipped", false],
  ["TADALAFIL 20MG", null, "name checked when no ingredient", false],
];
let failed = 0;
for (const [name, genericName, label, want] of cases) {
  const got = homeSafe({ name, genericName });
  if (got !== want) { failed++; console.error(`FAIL ${label}: got ${got}`); }
}
if (failed) process.exit(1);
console.log(`✓ ${cases.length} home showcase cases`);
