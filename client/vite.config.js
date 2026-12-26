import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: process.env.VITE_STATIC_DEMO === 'true' ? '/pipelinedoctor/' : '/',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // The browser only talks to Vite; Vite passes API calls to Express.
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
  test: { environment: 'jsdom', setupFiles: './src/testSetup.js', testTimeout: 15000 },
});
