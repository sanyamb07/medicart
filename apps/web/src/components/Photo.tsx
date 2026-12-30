// Lifestyle photographs for the OneTrueDose pages. Every file in
// public/img/photos comes from Pexels (Pexels License: free commercial use, no
// attribution required) and is listed, with its page, photographer and
// placement, in docs/design/onetruedose-image-inventory.md.
// Rules: people are shown at home or at an ordinary counter, never presented as
// OneTrueDose staff, customers or suppliers, and no stock photo stands in for a
// real medicine pack, maker logo or premises.
export type PhotoName =
  | "hero"
  | "individuals"
  | "business"
  | "support"
  | "about"
  | "guides"
  | "cat-antibiotics"
  | "cat-cold-immunity"
  | "cat-diabetes-care"
  | "cat-digestive-care"
  | "cat-pain-relief"
  | "cat-skin-care"
  | "cat-vitamins-supplements";

// Aspect ratio of the cropped file and the widths encoded for it.
const SPEC: Record<PhotoName, { ratio: [number, number]; widths: number[] }> = {
  hero: { ratio: [4, 5], widths: [480, 800, 1200] },
  individuals: { ratio: [16, 9], widths: [480, 800, 1200] },
  business: { ratio: [16, 9], widths: [480, 800, 1200] },
  support: { ratio: [1, 1], widths: [480, 800, 1200] },
  about: { ratio: [2, 1], widths: [480, 800, 1200, 1600] },
  guides: { ratio: [2, 1], widths: [480, 800, 1200, 1600] },
  "cat-antibiotics": { ratio: [1, 1], widths: [160, 480, 800] },
  "cat-cold-immunity": { ratio: [1, 1], widths: [160, 480, 800] },
  "cat-diabetes-care": { ratio: [1, 1], widths: [160, 480, 800] },
  "cat-digestive-care": { ratio: [1, 1], widths: [160, 480, 800] },
  "cat-pain-relief": { ratio: [1, 1], widths: [160, 480, 800] },
  "cat-skin-care": { ratio: [1, 1], widths: [160, 480, 800] },
  "cat-vitamins-supplements": { ratio: [1, 1], widths: [160, 480, 800] },
};

export function Photo({
  name,
  alt,
  sizes = "(min-width: 1024px) 40vw, 90vw",
  className = "",
  eager = false,
}: {
  name: PhotoName;
  alt: string;
  sizes?: string;
  className?: string;
  eager?: boolean;
}) {
  const { ratio, widths } = SPEC[name];
  const base = widths.includes(800) ? 800 : widths[widths.length - 1];
  const src = (w: number) => `/img/photos/${name}-${w}.webp`;
  return (
    <img
      src={src(base)}
      srcSet={widths.map((w) => `${src(w)} ${w}w`).join(", ")}
      sizes={sizes}
      width={base}
      height={Math.round((base * ratio[1]) / ratio[0])}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      className={`h-full w-full object-cover ${className}`}
    />
  );
}
