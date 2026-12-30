import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Geliştirmede /api istekleri NestJS sunucusuna (varsayılan 3300) yönlenir.
// Üretimde web/dist çıktısı server/public altına kopyalanır ve NestJS sunar.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3300' },
  },
  build: {
    outDir: '../server/public',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
  },
  test: { include: ['test/**/*.test.ts'] },
} as never);
