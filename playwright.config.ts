import { defineConfig } from "@playwright/test";
const baseURL = process.env.E2E_ORIGIN || "http://127.0.0.1:3318";
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./outputs/e2e",
  workers: 1,
  timeout: 45000,
  use: { baseURL, channel: process.env.E2E_BROWSER || undefined },
  webServer: process.env.E2E_ORIGIN
    ? undefined
    : { command: "npm run start -- -p 3318 -H 127.0.0.1", url: baseURL + "/van-don", reuseExistingServer: false },
});
