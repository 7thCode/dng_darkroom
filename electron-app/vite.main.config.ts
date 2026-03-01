import { defineConfig } from 'vite';

// https://vitejs.dev/config
export default defineConfig({
  build: {
    rollupOptions: {
      external: [/\.node$/],
    },
  },
  resolve: {
    // Ensure .node files are treated as external
    conditions: ['node'],
  },
});
