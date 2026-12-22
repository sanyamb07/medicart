// Cloudflare Pages Function: /files/products/IMP-0000/<name>.webp on the
// site's own address, so the main photo of a page needs no second connection
// (to api.onetruedose.com) before it can start. Only the main photo uses it
// (VITE_PHOTO_PROXY, components/product/bits.tsx): each request counts
// against the Workers free plan's 100,000 a day, and if it fails the browser
// asks the API directly.
const API = "https://api.onetruedose.com";
const PHOTO = /^IMP-\d{4}\/[a-z0-9-]+\.webp$/;

export async function onRequestGet({ params, request, waitUntil }) {
  const path = [].concat(params.path ?? []).join("/");
  if (!PHOTO.test(path)) return new Response("Not found", { status: 404 });
  // Kept in this Cloudflare location's cache, so the US server is asked only
  // once per photo and location. (The cache does nothing on *.pages.dev
  // previews, only on the real domain.)
  const cache = caches.default;
  const key = new Request(`${new URL(request.url).origin}/files/products/${path}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const upstream = await fetch(`${API}/files/products/${path}`, { cf: { cacheEverything: true, cacheTtl: 604800 } });
  if (!upstream.ok) return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
  const res = new Response(upstream.body, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
  waitUntil(cache.put(key, res.clone()));
  return res;
}
