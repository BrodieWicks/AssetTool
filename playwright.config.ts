import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:8093",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: [
    {
      command: "npm run web -- --port 8093 --localhost",
      url: "http://localhost:8093",
      timeout: 120000,
      reuseExistingServer: !process.env.CI,
      env: {
        EXPO_PUBLIC_MODE: "mock",
        EXPO_PUBLIC_API_URL: "http://localhost:8789",
      },
    },
    {
      command: "npx tsx server/index.ts",
      url: "http://localhost:8789/health",
      timeout: 30000,
      reuseExistingServer: !process.env.CI,
      env: {
        SERVER_MODE: "local",
        AI_PROVIDER: "mock",
        PORT: "8789",
        ALLOWED_ORIGIN: "http://localhost:8093",
      },
    },
  ],
});
