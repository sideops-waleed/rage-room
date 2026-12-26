// Downloads the CC0 source models and textures listed in assets.json from Poly Haven.
// Usage: node tools/fetch-assets.ts [target folder]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = process.argv[2] ?? process.env.RAGE_ASSETS ?? '../_assets/rage-room';
const list = JSON.parse(readFileSync(new URL('./assets.json', import.meta.url), 'utf8'));
const headers = { 'User-Agent': 'rage-room-asset-fetch/1.0' };

type Remote = { url: string; md5: string; size: number };
type Job = Remote & { path: string };

async function get(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function pool<T>(items: T[], size: number, run: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await run(item);
  }));
}

const jobs: Job[] = [];
await pool(Object.entries<string>(list.models), 4, async ([id, res]) => {
  const files = JSON.parse((await get(`https://api.polyhaven.com/files/${id}`)).toString());
  const gltf = files.gltf[res].gltf;
  jobs.push({ ...gltf, path: `models/${id}/${id}.gltf` });
  for (const [name, file] of Object.entries<Remote>(gltf.include)) jobs.push({ ...file, path: `models/${id}/${name}` });
});
await pool(Object.entries<string>(list.textures), 4, async ([id, res]) => {
  const files = JSON.parse((await get(`https://api.polyhaven.com/files/${id}`)).toString());
  for (const map of ['Diffuse', 'nor_gl', 'arm']) {
    if (files[map]?.[res]?.jpg) jobs.push({ ...files[map][res].jpg, path: `textures/${id}/${map}.jpg` });
  }
});

const md5 = (data: Buffer) => createHash('md5').update(data).digest('hex');
let fetched = 0;
await pool(jobs, 4, async (job) => {
  const target = join(root, job.path);
  if (existsSync(target) && md5(readFileSync(target)) === job.md5) return;
  const data = await get(job.url);
  if (md5(data) !== job.md5) throw new Error(`Checksum mismatch: ${job.path}`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  fetched += data.length;
});

const files = (readdirSync(root, { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && !f.name.startsWith('.') && f.name !== 'SHA256SUMS')
  .map((f) => relative(root, join(f.parentPath, f.name))).sort();
writeFileSync(join(root, 'SHA256SUMS'), files.map((f) =>
  `${createHash('sha256').update(readFileSync(join(root, f))).digest('hex')}  ${f}\n`).join(''));
console.log(`${jobs.length} files checked, ${(fetched / 1e6).toFixed(1)} MB downloaded`);
