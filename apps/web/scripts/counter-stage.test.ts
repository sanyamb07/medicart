// Unit test for the counter-line geometry: node --experimental-strip-types scripts/counter-stage.test.ts
import { counterLinePercent, counterStageCss } from "../src/lib/counterStage.ts";
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
const cases: [string, number, number][] = [
  ["stage narrower than image keeps the line", counterLinePercent(16 / 9, 1.6, 0.7, 1), 70],
  ["same ratio keeps the line", counterLinePercent(16 / 9, 16 / 9, 0.7, 0.5), 70],
  ["2:1 stage, bottom anchor", counterLinePercent(16 / 9, 2, 0.7, 1), 66.25],
  ["2:1 stage, top anchor", counterLinePercent(16 / 9, 2, 0.7, 0), 78.75],
  ["square stage of a 4:5 phone image, bottom anchor", counterLinePercent(0.8, 1, 0.78, 1), 72.5],
];
let failed = 0;
for (const [label, got, want] of cases) if (!near(got, want)) { failed++; console.error(`FAIL ${label}: got ${got}`); }
const css = counterStageCss("x", [{ minWidth: 0, image: { src: "a", ratio: 0.8, lineAt: 0.78 }, stageRatio: 1, anchorY: 1 }, { minWidth: 1024, image: { src: "b", ratio: 16 / 9, lineAt: 0.7 }, stageRatio: 2, anchorY: 1 }]);
if (!css.includes("--line:72.50%") || !css.includes("@media (min-width:1024px){#x{--line:66.25%;")) { failed++; console.error("FAIL css", css); }
const seatCss = counterStageCss("y", [{ minWidth: 0, image: { src: "a", ratio: 16 / 9, lineAt: 0.7, seat: 0.025 }, stageRatio: 2, anchorY: 1 }]);
if (!seatCss.includes("--seat:2.81%")) { failed++; console.error("FAIL seat", seatCss); }
if (failed) process.exit(1);
console.log(`✓ ${cases.length + 2} counter stage cases`);
