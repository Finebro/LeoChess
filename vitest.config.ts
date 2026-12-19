import { defineConfig } from 'vitest/config';

// One test run for every package and app (unit tests only; browser e2e lives in apps/web/e2e).
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*'],
    coverage: { provider: 'v8', include: ['packages/*/src/**', 'apps/web/src/**'] },
  },
});
