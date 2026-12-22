// Cloudflare Pages Function: /files/products/IMP-0000/<name>.webp on the
// site's own address, so the main photo of a page needs no second connection
// (to api.onetruedose.com) before it can start. Only the main photo uses it
// (VITE_PHOTO_PROXY, components/product/bits.tsx): each request counts
// against the Workers free plan's 100,000 a day, and if it fails the browser
// asks the API directly.
const API = "https://api.onetruedose.com";
const PHOTO = /^IMP-\d{4}\/[a-z0-9-]+\.webp$/;

export async function onRequestGet({ params }) {
  const path = [].concat(params.path ?? []).join("/");
  if (!PHOTO.test(path)) return new Response("Not found", { status: 404 });
  // Cached at this edge for a week, like the API's own answer.
  const upstream = await fetch(`${API}/files/products/${path}`, { cf: { cacheEverything: true, cacheTtl: 604800 } });
  if (!upstream.ok) return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
