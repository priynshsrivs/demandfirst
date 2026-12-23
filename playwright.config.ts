import { defineConfig, devices } from "@playwright/test";

// Runs against the built site, served with the strict security headers.
//   npm run build && npm run test:e2e
//   npm run test:devices     two browsers sharing one live session (needs the internet)
const PORT = 4174,
  ci = !!process.env.CI;
const desktop = (
  name: "Desktop Chrome" | "Desktop Firefox" | "Desktop Safari",
  width: number,
  height: number,
  colorScheme: "light" | "dark",
) => ({ ...devices[name], viewport: { width, height }, colorScheme });
const phone = (name: "Pixel 7" | "iPhone 15", width: number, height: number, colorScheme: "light" | "dark") => ({
  ...devices[name],
  viewport: { width, height },
  colorScheme,
});

export default defineConfig({
  testDir: "tests",
  testMatch: /.*\.e2e\.ts/,
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: ci ? 3 : 7,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: ci ? [["github"], ["list"], ["html", { open: "never" }]] : [["dot"]],
  use: {
    baseURL: `http://localhost:${PORT}/demandfirst/`,
    serviceWorkers: "block",
    trace: ci ? "retain-on-failure" : "off",
  },
  webServer: {
    command: `node scripts/serve.ts ${PORT} --headers`,
    url: `http://localhost:${PORT}/demandfirst/`,
    reuseExistingServer: !ci,
  },
  projects: [
    { name: "chrome-1280-light", testIgnore: /live/, use: desktop("Desktop Chrome", 1280, 800, "light") },
    { name: "chrome-1920-dark", testIgnore: /live/, use: desktop("Desktop Chrome", 1920, 1080, "dark") },
    { name: "chrome-768-light", testIgnore: /live/, use: desktop("Desktop Chrome", 768, 1024, "light") },
    { name: "chrome-360-dark", testIgnore: /live/, use: phone("Pixel 7", 360, 740, "dark") },
    { name: "firefox-1280-dark", testIgnore: /live/, use: desktop("Desktop Firefox", 1280, 800, "dark") },
    { name: "webkit-1280-light", testIgnore: /live/, use: desktop("Desktop Safari", 1280, 800, "light") },
    { name: "webkit-390-light", testIgnore: /live/, use: phone("iPhone 15", 390, 844, "light") },
    { name: "two-devices", testMatch: /live\/.*\.e2e\.ts/, use: desktop("Desktop Chrome", 1366, 768, "light") },
  ],
});
