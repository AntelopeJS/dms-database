import { defineConfig } from "@playwright/test";

const MINUTE = 60_000;
const CI = Boolean(process.env.CI);

/**
 * The journeys of `specs/`, one test each. Each worker owns one stack (a MongoDB replica set, the backend and the
 * dashboard on free ports); CI runs two workers in each `--shard`, since a journey mostly waits and leaves most of a
 * 4 vCPU runner idle; `fullyParallel` lets a shard take single journeys rather than whole features. `pnpm e2e:build`
 * builds once; this config starts nothing itself.
 * A merge-queue run retries a failed journey once and reports a pass on retry as flaky (`flaky-reporter.ts`); every
 * other run, a pull request's included, never retries.
 */
export default defineConfig({
  testDir: "specs",
  globalSetup: "./global-setup.ts",
  fullyParallel: true,
  workers: CI ? 2 : 1,
  retries: process.env.GITHUB_EVENT_NAME === "merge_group" ? 1 : 0,
  forbidOnly: CI,
  timeout: 15 * MINUTE,
  reporter: CI
    ? [
        ["list"],
        ["./flaky-reporter.ts"],
        ["github"],
        ["html", { open: "never", outputFolder: "playwright-report" }],
        ["json", { outputFile: "playwright-report/results.json" }],
      ]
    : "list",
  use: { trace: "retain-on-failure" },
  projects: [{ name: "chromium" }],
});
