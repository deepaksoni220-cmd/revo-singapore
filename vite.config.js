import { defineConfig } from 'vite';
import { resolve } from 'path';
export default defineConfig({
  publicDir: 'public',
  server: { port: 5173, open: false },
  build: {
    outDir: 'dist', assetsDir: 'assets', sourcemap: true,
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), agency: resolve(__dirname, 'agency.html') } }
  },
});
