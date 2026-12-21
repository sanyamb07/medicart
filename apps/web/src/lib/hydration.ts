/**
 * True while React attaches to prerendered HTML. The first render then has to
 * produce exactly what the build produced, before anything browser-specific
 * (screen size, saved lists, image load state) is applied.
 */
export const boot = { hydrating: false };
