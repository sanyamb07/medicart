// Lifestyle photographs for the OneTrueDose pages. Every file in
// public/img/people is a CC0 photograph listed, with its source, in
// docs/design/onetruedose-image-inventory.md. They show people using their own
// phone or laptop: never staff, pharmacists, premises or a medicine pack.
export type PhotoName = "moment" | "individuals" | "business" | "support";

const SIZE: Record<PhotoName, [number, number]> = {
  moment: [800, 600],
  individuals: [800, 600],
  business: [800, 755],
  support: [800, 800],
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
  const [w, h] = SIZE[name];
  return (
    <img
      src={`/img/people/${name}-800.webp`}
      srcSet={`/img/people/${name}-480.webp 480w, /img/people/${name}-800.webp 800w`}
      sizes={sizes}
      width={w}
      height={h}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`h-full w-full object-cover ${className}`}
    />
  );
}
