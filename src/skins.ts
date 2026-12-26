import { CylinderGeometry, Mesh, MeshStandardMaterial } from 'three';
import { UNLOCKS } from './modes.ts';
import { saved } from './save.ts';
import type { Tool } from './tools.ts';

const meshOf = (tool: Tool) => { let found: Mesh | undefined; tool.model!.traverse((o) => { if (o instanceof Mesh) found ??= o; }); return found!; };

/** Splits a one-piece model at a height, so the blade can have a material of its own. */
function split(mesh: Mesh, height: number) {
  const { geometry } = mesh, { index } = geometry, y = geometry.attributes.position, low: number[] = [], high: number[] = [];
  for (let i = 0; i < index!.count; i += 3) { const t = [0, 1, 2].map((k) => index!.getX(i + k)); (t.every((v) => y.getY(v) > height) ? high : low).push(...t); }
  geometry.setIndex([...low, ...high]);
  geometry.addGroup(0, low.length, 0);
  geometry.addGroup(low.length, high.length, 1);
}

/** Earned looks for the tools. Returns a function that puts on whichever the player has chosen. */
export function wardrobe(kit: Tool[]) {
  const bat = meshOf(kit[1]), crowbar = meshOf(kit[2]), sledge = meshOf(kit[3]), katana = meshOf(kit[5]), plain = { bat: bat.material, sledge: sledge.material, katana: katana.material as MeshStandardMaterial }, smear = kit[5].smear;
  const chrome = new MeshStandardMaterial({ color: 0xeef2f6, metalness: 1, roughness: 0.07, envMapIntensity: 1.5 }), gold = new MeshStandardMaterial({ color: 0xffb63d, metalness: 1, roughness: 0.2, envMapIntensity: 1.5 });
  const neon = new MeshStandardMaterial({ color: 0x0a2a30, emissive: 0x18f0ff, emissiveIntensity: 3.2, roughness: 0.3 }), duct = new MeshStandardMaterial({ color: 0xa9adb0, metalness: 0.35, roughness: 0.42 });
  split(katana, 0.075);
  const tape = [[-0.03, 0.12], [0.13, 0.05], [0.27, 0.075]].map(([y, high]) => {
    const wrap = new Mesh(new CylinderGeometry(0.0165, 0.0175, high, 14), duct);
    wrap.position.y = y;
    wrap.rotation.z = 0.03;
    wrap.receiveShadow = true;
    wrap.frustumCulled = false;
    crowbar.parent!.add(wrap);
    return wrap;
  });
  return () => {
    const on = (id: string) => saved.skins.includes(id) && saved.lifetime >= UNLOCKS.find((u) => u.id === id)!.price;
    bat.material = on('chrome') ? chrome : plain.bat;
    sledge.material = on('gold') ? gold : plain.sledge;
    katana.material = [plain.katana, on('neon') ? neon : plain.katana];
    kit[5].smear = on('neon') ? 0x35e9ff : smear;
    for (const wrap of tape) wrap.visible = on('tape');
  };
}
