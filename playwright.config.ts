import { defineConfig, devices } from '@playwright/test';

// The built site (build/site, from scripts/build-site.ts), as GitHub Pages serves it: plain files.
const PORT = 8894;

export default defineConfig({
  testDir: 'test/ui',
  use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${PORT}` },
  webServer: { command: `python3 -m http.server --bind 127.0.0.1 ${PORT} --directory build/site`, url: `http://127.0.0.1:${PORT}/viewer/`, reuseExistingServer: false },
});
