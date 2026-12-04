import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/cc-tracker-V14/react-app/' : '/',
  plugins: [react(), tailwindcss()],
  server: { port: 5173, host: true },
  publicDir: '../assets',
  build: { outDir: 'dist', emptyOutDir: true },
}));
