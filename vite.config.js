import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';

// build id for the session log: short commit (+ "*" when the working tree has uncommitted changes) and build date
const build = (() => {
  try {
    const rev = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    const dirty = execSync('git status --porcelain', { encoding: 'utf8' }).trim() ? '*' : '';
    return `${rev}${dirty} ${new Date().toISOString().slice(0, 16)}`;
  } catch { return 'unknown ' + new Date().toISOString().slice(0, 16); }
})();

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(build) },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 3000,
    assetsInlineLimit: 0,
  },
  server: { port: 5173 },
});
