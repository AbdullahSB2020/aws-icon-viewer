import { defineConfig } from 'vitest/config'

// Kept apart from vite.config.ts so unit tests don't boot Tailwind or the
// diagram-save dev middleware.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
