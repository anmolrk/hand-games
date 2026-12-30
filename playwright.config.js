// Browser tests: npm run test:e2e (builds, then serves dist/ with vite preview, and the test build
// dist-e2e/, with simulated hands, for e2e/ux.spec.js).
// Every test gets a fresh browser profile, so nothing the computer learned on localhost is kept.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4391;
export const FAKE_PORT = 4393;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180000,
  fullyParallel: true,
  workers: 3,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}/`, viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' },
  webServer: [
    {
      command: `npm run build && npx vite preview --port ${PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: false,
      timeout: 90000,
    },
    // the same game built for tests: simulated hand points instead of the hand model (never the site)
    {
      command: `npm run build:e2e && npx vite preview --outDir dist-e2e --port ${FAKE_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${FAKE_PORT}/`,
      reuseExistingServer: false,
      timeout: 90000,
    },
    // another site that frames the game, for the iframe test
    { command: 'node e2e/host.js', url: 'http://127.0.0.1:4392/', reuseExistingServer: false },
  ],
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1280, height: 900 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 900 } } },
  ],
});
