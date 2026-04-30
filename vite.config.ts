import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri talks to the dev server on a fixed port.
// Don't change unless you also update src-tauri/tauri.conf.json.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    target: 'es2022',
    sourcemap: !!process.env.TAURI_DEBUG,
  },
});
