import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const files = readdirSync('worker/assets', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => `${f.parentPath}/${f.name}`).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(file));

export default defineConfig({
  base: './',
  define: { ASSET_VERSION: JSON.stringify(hash.digest('hex').slice(0, 10)) },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, license: { fileName: 'licenses.md' } },
  server: { host: true, port: 5173, strictPort: true },
});
