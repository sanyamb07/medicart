import { Baby, Car, Check, Droplets, HeartPulse, Wine, type LucideIcon } from "lucide-react";
import type { GuideInteraction, MedicineGuide } from "../../types";
import { titleCase } from "../../lib/categories";

type Safety = MedicineGuide["safety"][number];

const TOPICS: Record<Safety["topic"], { label: string; icon: LucideIcon }> = {
  alcohol: { label: "Alcohol", icon: Wine },
  pregnancy: { label: "Pregnancy", icon: Baby },
  breastfeeding: { label: "Breastfeeding", icon: Baby },
  driving: { label: "Driving", icon: Car },
  kidney: { label: "Kidney", icon: Droplets },
  liver: { label: "Liver", icon: HeartPulse },
};

const LEVELS: Record<Safety["level"], { label: string; cls: string }> = {
  safe: { label: "Usually safe", cls: "bg-emerald-50 text-emerald-800" },
  caution: { label: "Caution", cls: "bg-amber-50 text-amber-800" },
  consult: { label: "Ask your doctor", cls: "bg-amber-50 text-amber-800" },
  unsafe: { label: "Unsafe", cls: "bg-red-50 text-red-800" },
};

const SEVERITIES: Record<GuideInteraction["severity"], { label: string; cls: string }> = {
  severe: { label: "Severe", cls: "bg-red-50 text-red-800" },
  moderate: { label: "Moderate", cls: "bg-amber-50 text-amber-800" },
  minor: { label: "Mild", cls: "bg-ink-100 text-ink-700" },
};

function Tag({ label, cls }: { label: string; cls: string }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

function SafetyAdvice({ rows }: { rows: Safety[] }) {
  return (
    <ul className="space-y-4">
      {rows.map((r) => {
        const { label, icon: Icon } = TOPICS[r.topic];
        return (
          <li key={r.topic} className="flex gap-3">
            <Icon size={20} aria-hidden className="mt-0.5 shrink-0 text-ink-400" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-sans font-semibold text-ink-900">{label}</h3>
                <Tag {...LEVELS[r.level]} />
              </div>
              <p className="mt-1">{r.text}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Interactions({ rows }: { rows: GuideInteraction[] }) {
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.with}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-sans font-semibold text-ink-900">{r.with}</h3>
            <Tag {...SEVERITIES[r.severity]} />
          </div>
          <p className="mt-1">{r.text}</p>
        </li>
      ))}
    </ul>
  );
}

export interface GuideSection {
  id: string;
  title: string;
  body: React.ReactNode;
  tone?: "warn";
}

// The sections of a medicine's page, in reading order. Empty ones are left out.
export function guideSections(name: string, g: MedicineGuide): GuideSection[] {
  const product = titleCase(name);
  // A device's introduction already says what it does; safety rows are only
  // sent for medicines for people.
  const device = g.uses.length === 0;
  const animal = !device && g.safety.length === 0;
  const sections: (GuideSection | false)[] = [
    {
      id: "introduction",
      title: "Product introduction",
      body: (
        <div className="space-y-3">
          {g.intro.map((p) => (
            <p key={p}>{p}</p>
          ))}
          {g.notCovered.length > 0 && <p className="text-ink-900">This page does not cover: {g.notCovered.join(", ")}. Ask your pharmacist about it.</p>}
        </div>
      ),
    },
    g.warnings.length > 0 && {
      id: "warning",
      title: "Important warning",
      tone: "warn",
      body: (
        <div className="space-y-2">
          {g.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </div>
      ),
    },
    g.uses.length > 0 && {
      id: "uses",
      title: `Uses of ${product}`,
      body: (
        <ul className="list-disc space-y-1 pl-5">
          {g.uses.map((u) => (
            <li key={u.title}>{u.title}</li>
          ))}
        </ul>
      ),
    },
    g.uses.length > 0 && {
      id: "benefits",
      title: `Benefits of ${product}`,
      body: (
        <div className="space-y-4">
          {g.uses.map((u) => (
            <div key={u.title}>
              <h3 className="font-sans font-semibold text-ink-900">{u.title}</h3>
              <p className="mt-1">{u.text}</p>
            </div>
          ))}
        </div>
      ),
    },
    g.sideEffects.length > 0 && {
      id: "side-effects",
      title: `Side effects of ${product}`,
      body: (
        <>
          <p>
            {animal
              ? "Call your vet if the animal has any of these and they do not stop. This list is not complete."
              : "Many side effects are mild and go away as your body adjusts. Talk to your doctor if they last or worry you. This list is not complete."}
          </p>
          <ul className="mt-3 list-disc gap-x-8 space-y-1 pl-5 sm:columns-2">
            {g.sideEffects.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </>
      ),
    },
    { id: "how-to-use", title: `How to use ${product}`, body: <p>{g.howToUse}</p> },
    !device && {
      id: "how",
      title: `How ${product} works`,
      body: (
        <div className="space-y-3">
          {g.howItWorks.map((h) => (
            <p key={h.ingredient}>
              {g.howItWorks.length > 1 && <span className="font-semibold text-ink-900">{h.ingredient}: </span>}
              {h.text}
            </p>
          ))}
        </div>
      ),
    },
    g.safety.length > 0 && { id: "safety-advice", title: "Safety advice", body: <SafetyAdvice rows={g.safety} /> },
    g.tips.length > 0 && {
      id: "tips",
      title: "Quick tips",
      body: (
        <ul className="space-y-2">
          {g.tips.map((t) => (
            <li key={t} className="flex gap-2">
              <Check size={18} aria-hidden className="mt-1 shrink-0 text-brand-600" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      ),
    },
    g.interactions.length > 0 && {
      id: "interactions",
      title: "Interaction with drugs",
      body: (
        <>
          <p className="mb-4">These are the main ones, not all of them. Tell your doctor about every medicine and supplement you take.</p>
          <Interactions rows={g.interactions} />
        </>
      ),
    },
    g.lifestyle.length > 0 && { id: "lifestyle", title: "Interaction with lifestyle", body: <Interactions rows={g.lifestyle} /> },
  ];
  return sections.filter((s): s is GuideSection => s !== false);
}
