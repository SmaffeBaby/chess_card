import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    host: '0.0.0.0', port: 5173, strictPort: true,
    watch: { usePolling: process.env.CHOKIDAR_USEPOLLING === 'true' },
    hmr: process.env.DEV_HTTPS === 'true' ? { protocol: 'wss', host: 'localhost', clientPort: 3443 } : undefined,
    proxy: { '/api': { target: process.env.API_PROXY_TARGET || 'http://localhost:3000', ws: true } },
  },
});
