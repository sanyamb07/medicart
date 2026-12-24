import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig(({ mode, command, isSsrBuild }) => {
  const env = loadEnv(mode, ".", "VITE_");
  const brand = env.VITE_BRAND_NAME || "MediCart";
  const catalogueOnly = env.VITE_CATALOGUE_ONLY === "true";
  const apiBase = env.VITE_API_BASE_URL ?? "";

  // A production build must never point at a developer machine. Building with
  // VITE_REQUIRE_PUBLIC_API=true (the deploy script does) fails the build
  // instead of shipping a site that silently calls http://localhost:8080.
  if (command === "build" && env.VITE_REQUIRE_PUBLIC_API === "true") {
    if (!/^https:\/\//.test(apiBase) || /localhost|127\.0\.0\.1/.test(apiBase)) {
      throw new Error(`VITE_API_BASE_URL must be a public https URL for this build (got "${apiBase}")`);
    }
    if (!env.VITE_SITE_URL || !/^https:\/\//.test(env.VITE_SITE_URL)) {
      throw new Error("VITE_SITE_URL must be set to the public https site URL for this build");
    }
  }

  // index.html is static, so its title, description and the API preconnect
  // are filled in here at build time.
  const html: Plugin = {
    name: "site-html",
    transformIndexHtml(src) {
      const title = catalogueOnly
        ? `${brand} — Medicine Information Catalogue`
        : brand === "MediCart"
          ? "MediCart — Medicines &amp; Health Products Delivered (Demo)"
          : `${brand} — Medicines &amp; Health Products`;
      const description = catalogueOnly
        ? `Search medicines by brand or salt and see pack and composition details. ${brand} is an information catalogue and does not sell or ship medicines.`
        : "Search medicines by brand or salt, compare prices against MRP, upload prescriptions for pharmacist review, and get health essentials delivered. MediCart is a demonstration platform.";
      let out = src.replace("%SITE_TITLE%", title).replace("%SITE_DESCRIPTION%", description);
      // OneTrueDose carries its own palette (index.css, html[data-brand="otd"])
      // and mark; MediCart keeps the original ones.
      if (brand === "OneTrueDose") {
        out = out
          .replace("<html ", '<html data-brand="otd" ')
          .replace('href="/favicon.svg"', 'href="/favicon-otd.svg"')
          .replace('<meta name="theme-color" content="#176b55" />', '<meta name="theme-color" content="#0f4c3b" />');
      }
      // Opening the TLS connection to the API while the JS bundle downloads
      // saves one round trip on the first catalogue request — on a far-away
      // edge (Sydney → origin) that is the most expensive one.
      out = out.replace(
        "<!--API_PRECONNECT-->",
        // Twice: photos and JSON requests use separate connections (without
        // and with CORS).
        /^https?:\/\//.test(apiBase)
          ? ["", " crossorigin"].map((cors) => `<link rel="preconnect" href="${apiBase.match(/^https?:\/\/[^/]+/)![0]}"${cors} />`).join("\n    ")
          : "",
      );
      // Google Search Console ownership (only when a real token is supplied).
      const token = env.VITE_GSC_VERIFICATION;
      if (token) {
        if (!/^[\w-]+$/.test(token)) throw new Error("VITE_GSC_VERIFICATION must be the token only, not the whole meta tag");
        out = out.replace("</head>", `  <meta name="google-site-verification" content="${token}" />\n  </head>`);
      }
      return out;
    },
  };

  // Cloudflare turns a plain preload link into an Early Hint, so the browser
  // asks for the stylesheet while the page is still on its way. The preload
  // and the stylesheet must both go without `crossorigin`, or it loads twice.
  // The page is readable before any script runs, so scripts are asked for at
  // the end of it: in the head they share a slow connection with the
  // stylesheet and hold back the first paint (0.3 s on slow 4G). Fonts are
  // not preloaded for the same reason; the fallbacks have the same widths.
  const paintFirst: Plugin = {
    name: "paint-first",
    transformIndexHtml: {
      order: "post",
      handler: (src) => {
        const scripts: string[] = [];
        const rest = src.replace(/[ \t]*<(?:script type="module"[^>]*><\/script>|link rel="modulepreload"[^>]*>)\n?/g, (tag) => {
          scripts.push(tag.trim());
          return "";
        });
        return rest
          .replace("</body>", () => `  ${scripts.join("\n    ")}\n  </body>`)
          .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, '<link rel="preload" as="style" href="$1">\n    <link rel="stylesheet" href="$1">');
      },
    },
  };

  return {
    plugins: [react(), html, ...(command === "build" ? [paintFirst] : [])],
    build: {
      target: "es2020",
      // Read (and removed) by scripts/prerender.mjs.
      manifest: !isSsrBuild,
      // A folder per release (deploy-frontend.sh): a bad copy of a file in the
      // CDN can then never be picked up by a later release.
      assetsDir: env.VITE_ASSETS_DIR || "assets",
      // Vendor code changes far less often than app code; separate chunks
      // stay in browser and edge caches across deploys.
      rollupOptions: isSsrBuild
        ? {}
        : {
            output: {
              manualChunks: {
                react: ["react", "react-dom", "react-router-dom"],
                query: ["@tanstack/react-query"],
                // One file instead of a request per icon.
                icons: ["lucide-react"],
              },
            },
          },
    },
  };
});
