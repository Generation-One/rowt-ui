import { defineConfig } from 'vitest/config';

// Vite is only Vitest's engine here: the dashboard itself is still bundled by esbuild (build.js).
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    // build.js bakes ROWT_API_ENDPOINT into the bundle; the tests set it with vi.stubEnv.
    unstubEnvs: true,
  },
});
