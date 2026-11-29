import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    proxy: {
      '/detect': 'http://127.0.0.1:8000',
      '/healthz': 'http://127.0.0.1:8000',
    },
  },
});
