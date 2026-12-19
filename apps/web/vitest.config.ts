import { defineProject } from 'vitest/config';

// Unit tests of the app live next to the code; browser tests (e2e/) run with Playwright.
export default defineProject({
  test: { name: 'web', environment: 'happy-dom', include: ['src/**/*.test.{ts,tsx}'] },
});
