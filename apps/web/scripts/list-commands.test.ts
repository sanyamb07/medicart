// Unit test for the medicine-list commands: node --experimental-strip-types scripts/list-commands.test.ts
import { parseCommand, type ListItem } from "../src/lib/listCommands.ts";
const items: ListItem[] = [
  { key: "d", label: "Dolo 650", qty: 2, unit: "strip" },
  { key: "p", label: "Pan 40", qty: 5, unit: "strip" },
  { key: "g1", label: "Glycomet 500", qty: 2, unit: "strip" },
  { key: "g2", label: "Glycomet 1000", qty: 1, unit: "strip" },
];
const cases: [string, ListItem[], string][] = [
  ["Make Dolo three strips", items, "set d 3 strip"],
  ["make dolo 650 3", items, "set d 3"],
  ["make dolo 650", items, "none"],
  ["Make Pan 40 quantity five", items, "set p 5"],
  ["change the quantity of pan to 4", items, "set p 4"],
  ["Add two more strips of Dolo", items, "more d 2 strip"],
  ["2 more dolo", items, "more d 2 strip"],
  ["Remove Pan 40", items, "remove p"],
  ["delete glycomet", items, "ask"],
  ["remove glycomet 1000", items, "remove g2"],
  ["Change the quantity to five", items, "ask"],
  ["Change the quantity to five", [items[0]], "set d 5"],
  ["pan 40 hatao", items, "remove p"],
  ["dolo teen strip kar do", items, "set d 3 strip"],
  ["Glycomet 500 two strips", items, "none"],
  ["Add Glycomet 500 two strips", items, "none"],
  ["remove crocin", items, "none"],
  ["make dolo 5000 strips", items, "ask"],
  ["No, I meant Dolo 500", items, "correct d dolo 500"],
  ["I meant Glycomet 1000", items, "ask"],
  ["i meant azithral 500", items, "correct g2 azithral 500"],
  ["not pan 40 but pan 80", items, "correct p pan 80"],
  ["Not Pan 40, Pan 80", items, "correct p pan 80"],
];
let fail = 0;
for (const [text, its, want] of cases) {
  const c = parseCommand(text, its);
  const got = c.kind === "set" || c.kind === "more" ? `${c.kind} ${c.key} ${c.qty}${c.unit ? " " + c.unit : ""}` : c.kind === "remove" ? `remove ${c.key}` : c.kind === "correct" ? `correct ${c.key} ${c.text}` : c.kind;
  const ok = got === want;
  if (!ok) fail++;
  console.log(ok ? "ok  " : "FAIL", JSON.stringify(text), "→", got, ok ? "" : `(want ${want})`);
}
process.exit(fail ? 1 : 0);
