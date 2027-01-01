import { defineConfig } from '@playwright/test'

// Browser tests against the production build and the hosted Supabase project of .env.
//   npm run test:e2e
// They use the Edge browser that comes with Windows. E2E_BROWSER chooses another one: chrome if it is
// installed, or chromium, firefox or webkit (the engine of Safari) after "npx playwright install <name>".
const browser = process.env.E2E_BROWSER ?? 'msedge'
const engine = browser === 'chromium' || browser === 'firefox' || browser === 'webkit' ? { browserName: browser } as const : { channel: browser }

// E2E_URL tests the dashboard at another address. At the one that a phone in the same Wi-Fi uses, browsers
// offer less than on localhost (src/lib/browser.ts), so a mistake can show up only there.
const address = process.env.E2E_URL ?? 'http://localhost:4173'

const screens = {
  desktop: { width: 1366, height: 768 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
}

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  outputDir: 'test-results',
  reporter: [['list'], ['html', { open: 'never' }]],
  // Generous, because a busy laptop can need half a minute only to start a browser. Speed is measured by
  // "npm run measure", not here.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  // The files run side by side, the tests of one file in their order.
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: address,
    ...engine,
    locale: 'en-KE',
    timezoneId: 'Africa/Nairobi',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: screens.desktop } },
    // The demonstration and the layout of every page, on smaller screens.
    { name: 'tablet', testMatch: 'layout.spec.ts', use: { viewport: screens.tablet, hasTouch: true } },
    { name: 'phone', testMatch: ['layout.spec.ts', 'demonstration.spec.ts'], use: { viewport: screens.phone, hasTouch: true } },
  ],
  webServer: {
    command: 'npx vite preview',
    url: address,
    reuseExistingServer: true,
    timeout: 30_000,
  },
})
