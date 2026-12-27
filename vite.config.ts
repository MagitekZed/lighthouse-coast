/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';

// The real app entry is index.html at the project root.
// The /spikes folder holds throwaway Canvas-2D prototypes and is intentionally
// NOT part of the build graph — it is excluded so it can never ship.
export default defineConfig({
  // Relative, so a build works from any folder it is served from.
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      input: 'index.html',
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
  },
});
