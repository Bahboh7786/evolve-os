import { defineConfig } from 'vite';

// https://vitejs.dev/config
export default defineConfig({
  build: {
    rollupOptions: {
      // Native modules must be "external" — never bundled — so their
      // internal file paths (and the compiled .node binary) stay intact.
      external: ['better-sqlite3'],
    },
  },
});