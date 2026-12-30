import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  server: {
    port: 3000,
    host: true,
    proxy: {
      '/api/focusnfe/homo': {
        target: 'https://homologacao.focusnfe.com.br',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/api\/focusnfe\/homo/, ''),
      },
      '/api/focusnfe/prod': {
        target: 'https://api.focusnfe.com.br',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/api\/focusnfe\/prod/, ''),
      },
      '/api/nuvemfiscal/sandbox': {
        target: 'https://api.sandbox.nuvemfiscal.com.br',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/api\/nuvemfiscal\/sandbox/, ''),
      },
      '/api/nuvemfiscal/prod': {
        target: 'https://api.nuvemfiscal.com.br',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/api\/nuvemfiscal\/prod/, ''),
      },
      '/api/nuvemfiscal/auth': {
        target: 'https://auth.nuvemfiscal.com.br',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/api\/nuvemfiscal\/auth/, ''),
      },
    },
  },
  build: {
    sourcemap: false,
    target: 'es2022',
  },
});
