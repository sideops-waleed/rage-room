// Converts the downloaded room textures to WebP for the web.
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const source = join(process.env.RAGE_ASSETS ?? '../_assets/rage-room', 'textures');
const out = 'worker/assets/textures';
mkdirSync(out, { recursive: true });
await Promise.all(readdirSync(source).filter((n) => !n.startsWith('.')).flatMap((id) => readdirSync(join(source, id)).filter((f) => f.endsWith('.jpg') && !f.startsWith('.')).map(async (file) => {
  const { size } = await sharp(join(source, id, file)).webp({ quality: 80 }).toFile(join(out, `${id}-${file.replace('.jpg', '.webp').toLowerCase()}`));
  console.log(`${id}/${file}: ${(size / 1024).toFixed(0)} KB`);
})));
