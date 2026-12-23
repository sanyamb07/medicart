// Medicine matching against a real catalogue (read-only: /ai/ask and
// /ai/match only; nothing is sent or stored).
//   node scripts/matching-check.mjs https://api.onetruedose.com
// Each case states what must hold whatever the catalogue holds: what was
// typed, what was suggested, whether anything was selected for the buyer,
// whether they are asked to choose. Expectations about specific products
// (Pan 80 only, Glycomet 250/500/500 SR, PARA 500MG, Zudena 100/200, no Dolo
// or Crocin) are the OneTrueDose catalogue as of 2026-12-23.
const API = (process.argv[2] || "http://localhost:8091").replace(/\/$/, "");
const ask = async (text) => {
  const form = new FormData();
  form.append("message", text);
  const r = await fetch(`${API}/api/v1/ai/ask`, { method: "POST", body: form });
  if (!r.ok) throw new Error(`${text}: ${r.status} ${await r.text()}`);
  return (await r.json()).data;
};
const match = async (q) => (await (await fetch(`${API}/api/v1/ai/match?q=${encodeURIComponent(q)}`)).json()).data;

// selected: was a product ticked for the buyer (only "exact" may be)?
const cases = [
  // [input, expected confirm, check(item) -> error string or ""]
  ["dol", ["choose", "none"], (i) => (i.products.some((p) => /^DOLO 650/i.test(p.name)) ? "suggested Dolo 650 for dol" : "")],
  ["dolo", ["choose", "none"], () => ""],
  ["dolo 650", ["none"], (i) => (i.products.length ? "offered a product for an unlisted Dolo 650" : "")],
  ["dolo 500", ["none"], () => ""],
  ["Dolo", ["choose", "none"], () => ""],
  ["cro", ["choose", "none"], () => ""],
  ["crocin", ["none"], (i) => (i.products.length ? "Crocin is not listed, yet products were offered" : "")],
  ["Add Crocin five strips", ["none"], () => ""],
  ["pan", ["choose"], (i) => (i.products.length === 1 && /PAN 80/i.test(i.products[0].name) ? "" : "pan should offer Pan 80 to choose")],
  ["pan 40", ["none"], (i) => (i.products.some((p) => /80/.test(p.name)) ? "Pan 80 offered for Pan 40" : !/strength/i.test(i.unclear || "") ? "no 'not in this strength' note" : "")],
  ["Pan 40 five strips", ["none"], (i) => (i.qty !== 5 ? `qty ${i.qty}, want 5` : "")],
  ["pan 80", ["exact"], (i) => (/PAN 80/i.test(i.products[0]?.name) ? "" : "wrong exact product")],
  ["gly", ["choose"], (i) => (i.products.some((p) => /GLYCOMET/i.test(p.name)) ? "" : "Glycomet not among possible matches")],
  ["glycomet", ["choose"], (i) => (i.products.length >= 2 ? "" : "Glycomet strengths should all be offered")],
  ["glycomet 500", ["choose"], (i) => (i.products.every((p) => /500/.test(p.name)) && i.products.length === 2 ? "" : "500 and 500 SR expected, nothing else")],
  ["glycomet 500 syrup", ["none"], (i) => (/as syrup/i.test(i.unclear || "") ? "" : "no 'not as syrup' note")],
  ["Mujhe Glycomet 500 chahiye", ["choose"], () => ""],
  ["para", ["choose"], (i) => (i.products.length > 1 ? "" : "para should offer several products")],
  ["paracetamol", ["choose"], (i) => (/paracetamol/i.test(i.products[0]?.genericName || i.products[0]?.name || "") ? "" : "first match is not plain paracetamol")],
  ["paracetamol 500 mg", ["choose"], (i) => (i.products.every((p) => /500/.test(p.strength || p.name)) ? "" : "a different strength was offered")],
  ["paracetmol", ["none"], (i) => (i.didYouMean?.length ? "" : "no spelling suggestion")],
  ["az", ["incomplete"], (i) => (i.products.length ? "searched a 2-letter input" : "")],
  ["zudena", ["choose"], () => ""],
  ["zudena 100", ["exact"], (i) => (/ZUDENA 100/i.test(i.products[0]?.name) ? "" : "wrong exact product")],
  ["zudna 100", ["none"], (i) => (i.didYouMean?.some((s) => /ZUDENA/i.test(s.name)) ? "" : "no Zudena spelling suggestion")],
  ["Zudena 100 ke do strip", ["exact"], (i) => (i.qty === 2 && i.qtyUnit === "strip" ? "" : `qty ${i.qty} ${i.qtyUnit}`)],
  ["zudena 150", ["none"], () => ""],
  ["azithral eye drops", ["choose"], (i) => (i.products.every((p) => /DROPS/i.test(p.name)) ? "" : "ointment offered for drops")],
];

let fail = 0;
const pad = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
console.log(pad("typed", 28), pad("state", 11), pad("selected for buyer", 22), "possible matches / note");
for (const [input, want, check] of cases) {
  const a = await ask(input);
  const i = a.items[0];
  let err = "";
  if (!i) err = "no item read";
  else {
    if (!want.includes(i.confirm)) err = `confirm=${i.confirm}, want ${want.join("|")}`;
    if (!err) err = check(i);
    if (!err && i.confirm !== "exact" && i.matches?.some((m) => m.confidence >= 1)) err = "confidence 1 without exact";
    if (!err && i.products.length !== (i.matches || []).length) err = "products without match records";
  }
  const selected = i?.confirm === "exact" ? i.products[0].name : "—";
  const shown = i ? (i.products.length ? i.products.map((p) => p.name).join(", ") : i.didYouMean?.length ? `did you mean ${i.didYouMean.map((s) => s.name).join(", ")}` : i.unclear || "") : "";
  console.log(err ? "FAIL" : "ok  ", pad(input, 24), pad(i?.confirm ?? "-", 11), pad(selected, 22), pad(shown, 90), err);
  if (err) fail++;
}
// Typing suggestions: short input searches nothing; nothing is ever chosen.
for (const [q, want] of [["d", "incomplete"], ["do", "incomplete"], ["az", "incomplete"], ["gly", "choose"], ["zudena 100", "exact"]]) {
  const m = await match(q);
  const err = m.state !== want ? `state=${m.state}, want ${want}` : want === "incomplete" && m.items.length ? "searched" : "";
  console.log(err ? "FAIL" : "ok  ", pad(`match ${q}`, 24), pad(m.state, 11), pad("—", 22), m.items.map((c) => `${c.product.name} (${c.method})`).join(", "), err);
  if (err) fail++;
}
console.log(fail ? `${fail} FAILED` : `all ${cases.length + 5} passed`);
process.exit(fail ? 1 : 0);
