import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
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
      // Opening the TLS connection to the API while the JS bundle downloads
      // saves one round trip on the first catalogue request — on a far-away
      // edge (Sydney → origin) that is the most expensive one.
      out = out.replace(
        "<!--API_PRECONNECT-->",
        /^https?:\/\//.test(apiBase) ? `<link rel="preconnect" href="${apiBase.match(/^https?:\/\/[^/]+/)![0]}" crossorigin />` : "",
      );
      return out;
    },
  };

  return {
    plugins: [react(), html],
    build: {
      target: "es2020",
      // Vendor code changes far less often than app code; separate chunks
      // stay in browser and edge caches across deploys.
      rollupOptions: {
        output: {
          manualChunks: {
            react: ["react", "react-dom", "react-router-dom"],
            query: ["@tanstack/react-query"],
          },
        },
      },
    },
  };
});
