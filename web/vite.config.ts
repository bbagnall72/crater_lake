import { defineConfig } from 'vite';

const env = (globalThis as any).process.env;
const build = env.BUILD_COMMIT ? `${env.BUILD_BRANCH} ${env.BUILD_COMMIT.slice(0, 7)}` : 'local build';

export default defineConfig({
  base: './', // the page is served from /crater_lake/, not from the root of the site
  define: {
    __BUILD__: JSON.stringify(`${build}, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`),
    __LOG_URL__: JSON.stringify(env.LOG_URL ?? ''), // from log-service/publish.mjs
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000, // the physics engine is most of the size
    rollupOptions: { input: ['index.html', 'log.html'] },
  },
});
