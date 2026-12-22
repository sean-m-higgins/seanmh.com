import { defineConfig } from "@playwright/test";

const port = Number(process.env.PORT ?? 4324);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2, // they share one GPU
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${port}`,
    channel: "chrome",
    launchOptions: {
      args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist", "--mute-audio"],
    },
  },
  // Always our own fresh production build. A port already in use is an error, not a server to borrow
  webServer: {
    // --ignore-lock: a foreground server of our own, even when Astro would background it for an agent
    command: `npm run build && npm run preview -- --port ${port} --ignore-lock`,
    port,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
