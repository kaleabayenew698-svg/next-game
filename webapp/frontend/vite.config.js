import { defineConfig } from 'vite';
import path from 'path';

// Minimal Vite config for the webapp frontend
export default defineConfig({
  root: process.cwd(),
  publicDir: 'public',
  server: {
    host: true, // listen on all addresses (0.0.0.0)
    hmr: {
      overlay: false // disable the error overlay to avoid blocking dev flow on transient parse errors
    }
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  }
});
