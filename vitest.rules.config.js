import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.js'],
    environment: 'node',
    poolOptions: {
      threads: {
        singleThread: true
      }
    }
  },
});
