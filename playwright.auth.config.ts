import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/auth-e2e",
  workers: 1,
  use: { baseURL: "http://localhost:8094", trace: "off", screenshot: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command: "npm run web -- --port 8094 --localhost",
    url: "http://localhost:8094",
    timeout: 120000,
    env: {
      EXPO_PUBLIC_MODE: "supabase",
      EXPO_PUBLIC_SUPABASE_URL: "https://synthetic.supabase.co",
      EXPO_PUBLIC_SUPABASE_ANON_KEY: "synthetic-public-key",
      EXPO_PUBLIC_API_URL: "https://synthetic-api.invalid",
    },
  },
});
