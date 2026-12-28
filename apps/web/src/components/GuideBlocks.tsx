import { Fragment, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

// Draws the longer guides (src/content/guides/*.json): headings, paragraphs,
// lists, tables, notes and text to copy. Inline marks are limited to **bold**,
// *italic* and [link](address); everything else is shown as plain text, so
// the content can never add markup of its own.

export type Block = {
  h2?: string; h3?: string; p?: string; note?: string; copy?: string;
  ul?: string[]; ol?: string[]; check?: string[];
  table?: { head: string[]; rows: string[][] };
};

const LINK = "text-brand-700 underline underline-offset-2";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/).map((s, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(s);
    if (link) {
      return link[2].startsWith("/")
        ? <Link key={i} to={link[2]} className={LINK}>{link[1]}</Link>
        : <a key={i} href={link[2]} className={LINK} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
    }
    if (/^\*\*[^*]+\*\*$/.test(s)) return <strong key={i} className="font-semibold text-ink-900">{inline(s.slice(2, -2))}</strong>;
    if (/^\*[^*]+\*$/.test(s)) return <em key={i}>{s.slice(1, -1)}</em>;
    return <Fragment key={i}>{s}</Fragment>;
  });
}

const plain = (s: string) => s.replace(/\*+/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  // On a phone each row becomes a small card, with the column name above the value.
  return (
    <table className="mt-4 block w-full border-collapse text-sm leading-relaxed sm:table">
      <thead className="sr-only sm:not-sr-only sm:table-header-group">
        <tr>{head.map((h, i) => <th key={i} scope="col" className="border-b-2 border-ink-100 py-2 pr-4 text-left font-semibold text-ink-900">{inline(h)}</th>)}</tr>
      </thead>
      <tbody className="block sm:table-row-group">
        {rows.map((r, i) => (
          <tr key={i} className="block border-b border-ink-100 py-3 sm:table-row sm:py-0">
            {r.map((c, j) => c === "" ? <td key={j} className="hidden sm:table-cell" /> : (
              <td key={j} className="block py-1 align-top text-ink-700 sm:table-cell sm:py-2.5 sm:pr-4">
                <span aria-hidden className="block text-xs text-ink-500 sm:hidden">{plain(head[j])}</span>
                {inline(c)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CopyText({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const copy = () => {
    if (!navigator.clipboard) return setState("failed");
    navigator.clipboard.writeText(text).then(() => setState("done"), () => setState("failed"));
  };
  return (
    <div className="mt-4 rounded-xl border border-ink-100">
      <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-4 py-1">
        <span role="status" className="text-sm text-ink-600">
          {state === "done" ? "Copied" : state === "failed" ? "Select the text below to copy it" : "Text to copy"}
        </span>
        <button type="button" onClick={copy} className="min-h-11 px-2 text-sm font-semibold text-brand-700 hover:underline">Copy</button>
      </div>
      <pre className="whitespace-pre-wrap break-words px-4 py-3 font-sans text-sm leading-relaxed text-ink-700">{text}</pre>
    </div>
  );
}

const LIST = "mt-3 space-y-1.5 leading-relaxed text-ink-700";

export default function GuideBlocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((b, i) => {
    if (b.h2) return <h2 key={i} className="mt-9 text-xl font-semibold text-ink-900">{b.h2}</h2>;
    if (b.h3) return <h3 key={i} className="mt-6 font-semibold text-ink-900">{b.h3}</h3>;
    if (b.p) return <p key={i} className="mt-3 leading-relaxed text-ink-700">{inline(b.p)}</p>;
    if (b.note) return <p key={i} className="mt-4 rounded-xl bg-brand-50 px-4 py-3 leading-relaxed text-ink-700">{inline(b.note)}</p>;
    if (b.ul) return <ul key={i} className={`${LIST} list-disc pl-5`}>{b.ul.map((l) => <li key={l}>{inline(l)}</li>)}</ul>;
    if (b.ol) return <ol key={i} className={`${LIST} list-decimal pl-5`}>{b.ol.map((l) => <li key={l}>{inline(l)}</li>)}</ol>;
    if (b.check) return (
      <ul key={i} className={LIST}>
        {b.check.map((l) => <li key={l} className="flex gap-2.5"><span aria-hidden className="mt-1 h-4 w-4 shrink-0 rounded border border-ink-500" />{inline(l)}</li>)}
      </ul>
    );
    if (b.table) return <Table key={i} {...b.table} />;
    if (b.copy) return <CopyText key={i} text={b.copy} />;
    return null;
  });
}
