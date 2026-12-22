import { defineConfig } from "@playwright/test";

const PORT = 4410;

// The suite plays the production build in the installed Chrome.
export default defineConfig({
  testDir: "e2e",
  // Bouts run in real time: too many at once and the frames, not the game, decide who wins.
  workers: 3,
  fullyParallel: true,
  // On a starved machine an answer can reach the bout too late. A second look tells
  // that from a real break, and Playwright still reports the first as flaky.
  retries: 1,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    // --ignore-lock also keeps Astro from detaching the server when an AI agent runs this.
    command: `npm run build && npm run preview -- --port ${PORT} --ignore-lock`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
  },
});
