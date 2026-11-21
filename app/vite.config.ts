import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths, so a built copy works from any folder or inside a desktop wrapper.
  base: './',
  server: { port: 5173, strictPort: false },
  // Two pages: the game, and the look and screen lab (lab.html, L1).
  build: {
    rollupOptions: {
      input: { main: 'index.html', lab: 'lab.html' },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Several tests run a pet for minutes of game time; with every file running at once, 5 s was too tight (twelfth pass).
    testTimeout: 20000,
  },
});
