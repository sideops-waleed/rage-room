import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const files = readdirSync('worker/assets', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => `${f.parentPath}/${f.name}`).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(file));

/** Fetches the physics engine alongside the page's own code instead of after it. */
const physicsEarly: Plugin = {
  name: 'physics-early',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle = {} }) => Object.values(bundle).flatMap((c) => c.type === 'chunk' && c.moduleIds.some((id) => id.includes('rapier3d-simd-compat'))
      ? [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${c.fileName}` }, injectTo: 'head' as const }] : []),
  },
};

export default defineConfig({
  plugins: [physicsEarly],
  base: './',
  define: { ASSET_VERSION: JSON.stringify(hash.digest('hex').slice(0, 10)) },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, license: { fileName: 'licenses.md' } },
  server: { host: true, port: 5173, strictPort: true },
});
