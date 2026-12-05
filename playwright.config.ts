import { defineConfig, devices } from '@playwright/test'

// Override with E2E_PORT to run beside a dev server you already have on 5273.
const PORT = Number(process.env.E2E_PORT ?? 5273)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // --strictPort: fail loudly instead of Vite drifting to another port while
    // Playwright waits on this one.
    command: `pnpm dev --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // Reuse a dev server you already have running; CI always starts its own.
    reuseExistingServer: !process.env.CI,
  },
})
