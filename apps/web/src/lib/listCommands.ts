// Follow-up instructions for the medicine list ("make Dolo three strips",
// "remove Pan 40", "add two more strips of Dolo", "change the quantity to
// five"). Read by rules, no AI call: a command changes only the item it
// names; when the name fits more than one item, or none is named and there
// are several, the buyer is asked which. Anything that isn't a command is a
// new medicine to look up.

export type Unit = "strip" | "box" | "unit";
export interface ListItem {
  key: string;
  label: string; // what the buyer sees as the item's name, e.g. "Dolo 650"
  qty: number;
  unit: Unit;
}

export type Command =
  | { kind: "set"; key: string; qty: number; unit?: Unit }
  | { kind: "more"; key: string; qty: number; unit?: Unit }
  | { kind: "remove"; key: string }
  /** "No, I meant Dolo 500": look up `text` in place of the item (its old entry is kept as history). */
  | { kind: "correct"; key: string; text: string }
  | { kind: "ask"; question: string; options: string[] }
  | { kind: "none" };

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, hundred: 100,
  a: 1, an: 1, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
};

function num(tok: string | undefined): number | undefined {
  if (!tok) return undefined;
  if (/^\d{1,6}$/.test(tok)) return Number(tok);
  return WORDS[tok];
}

function unitOf(tok: string | undefined): Unit | undefined {
  if (!tok) return undefined;
  if (/^(strips?|patt[aeiy]+|packs?|sheets?)$/.test(tok)) return "strip";
  if (/^(box(es)?|dabb[ae]|dibb[ae])$/.test(tok)) return "box";
  if (/^(tablets?|tabs?|capsules?|caps?|pills?|goli(yaa?n)?|units?|bottles?|tubes?)$/.test(tok)) return "unit";
  return undefined;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

/** Items whose name matches the words given (first word must match; a number given must match too). */
function find(items: ListItem[], name: string): ListItem[] {
  const words = norm(name).split(" ").filter((w) => w && !["the", "of", "my", "for", "wali", "vali"].includes(w));
  if (!words.length) return [];
  return items.filter((it) => {
    const label = norm(it.label).split(" ");
    if (!label[0]?.startsWith(words[0]) && !words[0].startsWith(label[0] ?? "\u0000")) return false;
    return words.slice(1).every((w) => !/^\d/.test(w) || label.includes(w) || label.some((l) => l.startsWith(w)));
  });
}

function pick(items: ListItem[], name: string | undefined, verb: string): ListItem | { ask: Command } {
  if (!name || !name.trim()) {
    if (items.length === 1) return items[0];
    return { ask: { kind: "ask", question: `Which medicine should I ${verb}?`, options: items.map((i) => i.label) } };
  }
  const hits = find(items, name);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return { ask: { kind: "ask", question: `“${name.trim()}” fits more than one medicine. Which one?`, options: hits.map((i) => i.label) } };
  return { ask: { kind: "none" } };
}

export function parseCommand(text: string, items: ListItem[]): Command {
  const t = norm(text);
  if (!t || !items.length) return { kind: "none" };
  let m: RegExpMatchArray | null;

  // Corrections: "no, I meant Dolo 500" · "I meant Dolo 500" · "not Pan 40 but Pan 80" · "not Pan 40, Pan 80"
  const meant = t.match(/^(?:no |nahi |sorry )*(?:i )?(?:meant|mean|wanted) (.+)$/);
  const nb = !meant && text.toLowerCase().trim().match(/^(?:no[,!.]?\s+)?not\s+(.+?)\s*(?:,|\bbut\b|\binstead\b|;)\s*(?:it'?s\s+|i meant\s+)?(.+)$/);
  const notBut = nb ? [nb[0], norm(nb[1]), norm(nb[2])] : null;
  if (meant || notBut) {
    const replacement = (meant ? meant[1] : notBut![2]).trim();
    if (!replacement) return { kind: "none" };
    let target: ListItem | { ask: Command };
    if (notBut) target = pick(items, notBut[1], "change");
    else {
      // The item with the same name ("Dolo 650" for "Dolo 500"), or the one
      // just added when no item has that name.
      const same = find(items, replacement.split(" ")[0]);
      target = same.length === 1 ? same[0] : same.length > 1 ? { ask: { kind: "ask", question: `Which one should I change to “${replacement}”?`, options: same.map((i) => i.label) } } : items[items.length - 1];
    }
    if ("ask" in target) return target.ask.kind === "none" ? { kind: "none" } : target.ask;
    return { kind: "correct", key: target.key, text: replacement };
  }

  // remove / delete / drop X  ·  X hatao / hata do / nikalo
  if ((m = t.match(/^(?:please )?(?:remove|delete|drop|cancel|take out|take off)\s+(.+)$/)) || (m = t.match(/^(.+?)\s+(?:hatao|hata do|nikalo|nikal do|remove karo)$/))) {
    const it = pick(items, m[1], "remove");
    return "ask" in it ? it.ask : { kind: "remove", key: it.key };
  }

  // add N more (strips) (of) X  ·  N more strips of X  ·  X N more
  if ((m = t.match(/^(?:please )?(?:add\s+)?(\w+)\s+more\s*(\w+)?\s*(?:of\s+)?(.*)$/))) {
    const n = num(m[1]);
    let unit = unitOf(m[2]);
    let name = m[3];
    if (m[2] && !unit) name = `${m[2]} ${name}`.trim();
    if (n) {
      const it = pick(items, name, "add more of");
      if ("ask" in it) return it.ask.kind === "none" ? { kind: "none" } : it.ask;
      unit = unit ?? it.unit;
      return { kind: "more", key: it.key, qty: n, unit };
    }
  }

  // make / change / set / update X (to) N (unit)  ·  change the quantity (of X) to N  ·  X teen strip kar do
  const verb = t.match(/^(?:please )?(?:make|change|set|update|put)\s+(.+)$/);
  const hinglish = !verb && t.match(/^(.+?)\s+(?:kar do|kardo|karo|kar dijiye)$/);
  const rest = verb ? verb[1] : hinglish ? hinglish[1] : "";
  if (rest) {
    const toks = rest.split(" ");
    const unit = unitOf(toks[toks.length - 1]);
    if (unit) toks.pop();
    const n = num(toks[toks.length - 1]);
    if (n !== undefined && n > 0) {
      toks.pop();
      while (toks.length && ["to", "as", "quantity", "qty", "the", "of", "for", "amount"].includes(toks[toks.length - 1])) toks.pop();
      let name = toks.join(" ").replace(/^(the\s+)?(quantity|qty|amount)(\s+(of|for))?\s*/, "").replace(/\s+(quantity|qty)$/, "");
      name = name.trim();
      const it = pick(items, name, "change");
      if ("ask" in it) return it.ask.kind === "none" ? { kind: "none" } : it.ask;
      // "make Dolo 650" names a strength, not a quantity.
      if (!unit && norm(it.label).split(" ").includes(String(n)) && !/\b(to|quantity|qty)\b/.test(rest)) return { kind: "none" };
      if (n > 1000) return { kind: "ask", question: `Set ${it.label} to ${n}? That's a lot: type the number again with strips, boxes or tablets.`, options: [] };
      return { kind: "set", key: it.key, qty: n, unit };
    }
  }
  return { kind: "none" };
}

const UNIT_WORD: Record<Unit, [string, string]> = { strip: ["strip", "strips"], box: ["box", "boxes"], unit: ["tablet", "tablets"] };
export const unitLabel = (u: Unit, n: number) => UNIT_WORD[u][n === 1 ? 0 : 1];
