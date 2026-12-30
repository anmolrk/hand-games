// Browser tests: npm run test:e2e (builds, then serves dist/ with vite preview).
// Every test gets a fresh browser profile, so nothing the computer learned on localhost is kept.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4391;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180000,
  fullyParallel: true,
  workers: 3,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}/`, viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' },
  webServer: [
    {
      command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}/`,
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
