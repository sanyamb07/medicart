import { defineConfig, devices } from "@playwright/test";

// End-to-end tests against a running stack (web + API + database).
//   E2E_BASE_URL       storefront origin            (default http://localhost:5173)
//   E2E_API_URL        API origin                   (default http://localhost:8080)
//   E2E_ALLOW_ORDERS=1 enables tests that place real orders — only against a
//                      disposable database (CI does this; never production)
//   PW_CHROMIUM_PATH   optional local Chromium binary. Needed on Ubuntu 20.04,
//                      which Playwright 1.65 no longer downloads browsers for
//                      (CI uses ubuntu-latest and installs its own).
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
    locale: "en-IN",
    trace: "retain-on-failure",
    launchOptions: { executablePath },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 }, launchOptions: { executablePath } } },
    { name: "mobile", use: { ...devices["Pixel 5"], launchOptions: { executablePath } } },
  ],
});
