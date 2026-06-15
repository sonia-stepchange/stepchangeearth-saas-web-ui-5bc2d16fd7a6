/// <reference types="node" />
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.test" });
import { defineConfig, devices } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

/**
 * Optional React Router basename (must match VITE_BASE_LOCATION when non-empty).
 * Example: PLAYWRIGHT_VITE_BASE_PATH=/tenant1
 */
const viteBase = (process.env.PLAYWRIGHT_VITE_BASE_PATH ?? "").replace(/\/$/, "");
const origin = process.env.PLAYWRIGHT_BASE_URL ?? "https://basic.dev.stepchange.earth/";
const baseURL = viteBase ? `${origin}${viteBase}` : origin;

const authFile = path.join(__dirname, "playwright", ".auth", "user.json");
const hasStorageState = fs.existsSync(authFile);
const willLoginViaEnv = Boolean(
  process.env.E2E_LOGIN_EMAIL?.trim() && process.env.E2E_LOGIN_PASSWORD
);
/** Use saved session from disk, or one created at global-setup from E2E_LOGIN_* env. */
const useAuthStorage = hasStorageState || willLoginViaEnv;

/** Set `PLAYWRIGHT_VIDEO=on` (or `1`) to record a `.webm` for each run (e.g. one test via `--grep`). */
const recordVideo =
  process.env.PLAYWRIGHT_VIDEO === "1" || process.env.PLAYWRIGHT_VIDEO === "on";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: path.join(__dirname, "e2e", "global-setup.ts"),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    ...(recordVideo ? { video: "on" as const } : {}),
  },
  projects: [
    {
      name: "chromium-public",
      testMatch: [
        /public-routes\.spec\.ts/,
        /protected-redirect\.spec\.ts/,
        /login-regression\.spec\.ts/,
        /regression\/login-additional\.spec\.ts/,
        /auth-refresh\.spec\.ts/,
        /regression\/setup-sanity\.spec\.ts/

      ],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium-authenticated",
      testMatch: [
        /regression\/authenticated-routes\.spec\.ts/,
        /regression\/home-dashboard\.spec\.ts/,
        /regression\/analyze\.spec\.ts/,
        /regression\/report\.spec\.ts/,
        /regression\/measure-dashboard\.spec\.ts/,
        /regression\/measure-import\.spec\.ts/,
        /regression\/loan-import\.spec\.ts/,
        /regression\/brsr-annotations-deferred\.spec\.ts/,
        /regression\/rbac-matrix-deferred\.spec\.ts/,
        /regression\/setup-sanity\.spec\.ts/,
        /regression\/login-check\.spec\.ts/,
        /regression\/bulkuploadentity\.spec\.ts/
      ],
      use: {
        ...devices["Desktop Chrome"],
        ...(useAuthStorage ? { storageState: authFile } : {}),
      },
    },
  ],
});
