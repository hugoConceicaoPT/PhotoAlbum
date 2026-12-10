import { defineConfig, devices } from "@playwright/test";

// Browser + accessibility tests. Local only. Requires the Chromium browser (separate step):
//   npx playwright install chromium
// The tests start their own dev server (port 5180) with a stubbed Stack SDK and mocked API: see e2e/.
const PORT = 5180;

export default defineConfig({
  testDir: "./e2e/tests",
  outputDir: "./test-results",
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    {
      name: "mobile",
      // 390 px wide (Figma mobile frame); Chromium only, so no WebKit device preset.
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: "npx vite --config e2e/vite.e2e.config.ts",
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
