import { useEffect, useState } from "react";
import { COUNTRIES } from "../lib/countries";

// Country names come from the runtime (Intl.DisplayNames), which names some
// countries differently in Node (prerender) and in browsers, so the full list
// is drawn after hydration; the prerendered page holds only the chosen one.
export default function CountrySelect({ value, onChange }: { value: string; onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const shown = ready ? COUNTRIES : COUNTRIES.filter((c) => c.code === value);
  return (
    <select required className="input" value={value} onChange={onChange}>
      <option value="">Choose…</option>
      {shown.map((c) => (
        <option key={c.code} value={c.code}>{c.name}</option>
      ))}
    </select>
  );
}
