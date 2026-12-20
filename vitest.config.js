import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.js'],
    restoreMocks: true,
    coverage: {
      include: ['client/src/**/*.js', 'server/**/*.js', 'tools/**/*.js'],
    },
  },
});
