// Counter-line geometry for the "Dispensary Counter" hero (design preview).
// A photo is composed with a level counter edge at a known fraction of its
// height (lineAt). The stage shows it with object-fit: cover at a chosen
// aspect ratio and vertical anchor; this returns where that edge lands in the
// stage, so real HTML cards can stand on it at every breakpoint.

/** seat: how far above the edge (fraction of image height) objects stand, mid-depth on the counter top. */
export type StageImage = { src: string; ratio: number; lineAt: number; seat?: number };
export type StageStep = { minWidth: number; image: StageImage; stageRatio: number; anchorY: number };

/** Counter edge as a percentage of the stage height. Ratios are width / height. */
export function counterLinePercent(imgRatio: number, stageRatio: number, lineAt: number, anchorY: number): number {
  if (stageRatio <= imgRatio) return lineAt * 100; // fitted to height: no vertical crop
  const ih = 1 / imgRatio; // image height for a stage width of 1
  const ch = 1 / stageRatio;
  const offset = (ih - ch) * anchorY;
  return ((lineAt * ih - offset) / ch) * 100;
}

/** Scoped CSS: per-breakpoint stage ratio, image anchor and the --line variable. */
export function counterStageCss(id: string, steps: StageStep[]): string {
  return steps
    .map((s) => {
      const line = counterLinePercent(s.image.ratio, s.stageRatio, s.image.lineAt, s.anchorY).toFixed(2);
      const scale = s.stageRatio <= s.image.ratio ? 1 : s.stageRatio / s.image.ratio;
      const seat = ((s.image.seat ?? 0) * scale * 100).toFixed(2);
      const rule = `#${id}{--line:${line}%;--seat:${seat}%}#${id} [data-stage]{aspect-ratio:${s.stageRatio}}#${id} [data-stage] img{object-position:50% ${Math.round(s.anchorY * 100)}%}`;
      return s.minWidth > 0 ? `@media (min-width:${s.minWidth}px){${rule}}` : rule;
    })
    .join("");
}
