import { BufferAttribute, Color, CustomBlending, type Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, OneFactor, OneMinusSrcAlphaFactor, RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { PropData } from './destruction.ts';
import { tiling } from './pictures.ts';

/** Models, textures and music live on their own server; the page itself is static. */
export const ASSETS: string = import.meta.env.VITE_ASSETS ?? `http://${location.hostname}:8787`;
declare const ASSET_VERSION: string;
/** Browsers keep these files for a year; the version, made from the files themselves, changes when any of them does. */
export const asset = (path: string) => `${ASSETS}${path}?v=${ASSET_VERSION}`;

export type Model = { model: Group; cut?: Object3D; data: PropData };
export type Surface = { map: Texture; normalMap: Texture; roughnessMap: Texture; aoMap: Texture };

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const textures = new TextureLoader();
const models = new Map<string, Promise<Model>>(), surfaces = new Map<string, Promise<Surface>>();

/** Loads each file once. A failed load is forgotten, so the next try starts afresh. */
function once<T>(kept: Map<string, Promise<T>>, id: string, load: () => Promise<T>): Promise<T> {
  let found = kept.get(id);
  if (!found) { found = load(); kept.set(id, found); found.catch(() => kept.delete(id)); }
  return found;
}

/**
 * Full light-bending glass is too slow for phones. This draws a thin dark tint over what is behind it and adds
 * reflections at full strength on top, which is how clear glass mostly looks.
 */
export const glassLook = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, roughness: 0.03 } as const;
const clearGlass = (from: MeshStandardMaterial) =>
  new MeshStandardMaterial({ ...glassLook, name: from.name, map: from.map, color: from.color.clone().multiplyScalar(0.1), opacity: 0.3, envMapIntensity: 1.5 });
/** Seen through its bottle, a drink reads as a dark solid with a wet shine. */
const drink = (from: MeshStandardMaterial, depth: number) => new MeshStandardMaterial({ name: from.name, color: from.color.clone().multiplyScalar(depth), roughness: 0.12 });

/** Turns the plain materials stored with a model into the ones the game draws. */
async function finish(m: MeshStandardMaterial, data: PropData): Promise<MeshStandardMaterial> {
  if (data.liquid?.includes(m.name)) return drink(m, m instanceof MeshPhysicalMaterial ? 0.06 : 0.7);
  // Picture and clock glass comes as see-through metal, which draws black.
  if (m.transparent && /_glass$/i.test(m.name)) { m.map = null; m.color.set(0xffffff); return clearGlass(m); }
  if (m.name.startsWith('glass') || (m instanceof MeshPhysicalMaterial && m.transmission > 0)) return clearGlass(m);
  if (m.name.startsWith('~')) {
    Object.assign(m, await loadSurface(m.name.slice(1)));
    m.roughness = Math.min(1, m.roughness * 1.7);
  }
  if (/_bulb$|_arm_01_light$/.test(m.name)) { m.emissive.set(0xffd2a0); m.emissiveMap = null; m.userData.glow = 7; }
  // Parts that show a picture made in the game.
  m.userData.shows = /screen$/.test(m.name) ? 'screen' : /_canvas$/.test(m.name) ? 'canvas' : /_artwork$/.test(m.name) ? 'print' : undefined;
  if (m.userData.glow) m.emissiveIntensity = m.userData.glow;
  for (const map of [m.map, m.normalMap, m.roughnessMap]) if (map) map.anisotropy = 4;
  return m;
}

export const loadModel = (id: string) => once(models, id, async () => {
  const { scene } = await gltf.loadAsync(asset(`/props/${id}.glb`));
  scene.updateMatrixWorld(true);
  const data = scene.userData as PropData, meshes: Mesh[] = [], finished = new Map<MeshStandardMaterial, Promise<MeshStandardMaterial>>();
  scene.traverse((o) => { if (o instanceof Mesh) meshes.push(o); });
  await Promise.all(meshes.map(async (o) => {
    // Undo the compressed vertex format so pieces can be mixed freely.
    const g = o.geometry;
    for (const name of Object.keys(g.attributes)) {
      const a = g.attributes[name], out = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
      g.setAttribute(name, new BufferAttribute(out, a.itemSize));
    }
    g.applyMatrix4(o.matrixWorld);
    const m = o.material as MeshStandardMaterial;
    if (!finished.has(m)) finished.set(m, finish(m, data));
    o.material = await finished.get(m)!;
  }));
  scene.traverse((o) => { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); });
  const cut = scene.getObjectByName('pieces');
  if (cut) scene.remove(cut);
  return { model: scene, cut, data };
});

export const loadSurface = (id: string) => once(surfaces, id, async (): Promise<Surface> => {
  if (['checker', 'subway', 'slab', 'concrete'].includes(id)) return tiling(id);
  const [map, normalMap, arm] = await Promise.all(['diffuse', 'nor_gl', 'arm'].map((n) => textures.loadAsync(asset(`/textures/${id}-${n}.webp`))));
  map.colorSpace = SRGBColorSpace;
  for (const t of [map, normalMap, arm]) { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; }
  return { map, normalMap, roughnessMap: arm, aoMap: arm };
});

/** `gain` lifts surfaces that were photographed dark. */
export const surfaceMaterial = async (id: string, color = 0xffffff, extra = {}, gain = 1) => new MeshStandardMaterial({ ...(await loadSurface(id)), aoMapIntensity: 0.6, color: new Color(color).multiplyScalar(gain), ...extra });

/** Hands a room's pictures back to the graphics chip's memory. They load again from the kept copy when next drawn. */
export function release(root: Object3D) {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of [o.material].flat() as MeshStandardMaterial[]) for (const t of [m.map, m.normalMap, m.roughnessMap, m.emissiveMap]) t?.dispose();
  });
}
