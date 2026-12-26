import { BatchedMesh, BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Group, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, Vector2, Vector3 } from 'three';
import type { Collider } from '@dimforge/rapier3d-simd-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glassLook, surfaceMaterial } from '../assets.ts';
import { Pane, ShardPool } from '../panes.ts';
import { type Physics, RAPIER } from '../physics.ts';
import { city, sign, stars } from '../pictures.ts';
import { type Hole, type RoomPlan, roofOf, type Wall } from './plan.ts';

const COAT = 0.018, BACK = 0.022; // thickness of the wall covering, and how far behind its face the brick lies
const THICK = 0.3, HALL = 1.5; // wall thickness and length of the passage behind the door
const UP = new Vector3(0, 1, 0);

/** Places things on a wall by distance along it, height, and distance out from it. */
export function onWall(plan: RoomPlan, wall: Wall) {
  const { width, depth } = plan.size, turn = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[wall];
  const long = wall === 'n' || wall === 's' ? width : depth, back = (wall === 'n' || wall === 's' ? depth : width) / 2;
  const rotation = new Quaternion().setFromAxisAngle(UP, turn);
  return {
    turn, long, rotation,
    /** Turns a position along the wall in room terms (x or z) into one measured left to right as seen from inside. */
    along: (at: number) => (wall === 's' || wall === 'w' ? -at : at),
    point: (u: number, y: number, out: number) => new Vector3(u, y, out - back).applyQuaternion(rotation),
  };
}

export type Shell = {
  group: Group;
  panels: Pane[];
  windows: Pane[];
  /** Overhead, where the roof is glass. */
  roof: Pane[];
  /** The passage behind the exit door: a steel shutter, and a light at its end. */
  exit?: { min: Vector3; max: Vector3; end: Vector3; light: MeshBasicMaterial; sign: MeshBasicMaterial; shutter: { mesh: Mesh; collider: Collider } };
};

/** Brick walls with a covering that breaks off, openings with frames, a floor and a ceiling. */
export async function buildShell(plan: RoomPlan, physics: Physics, group: Group): Promise<Shell> {
  const { width: w, depth: d, height: h } = plan.size, { world } = physics, SKY = plan.ceiling.glass ? 2.5 : 0; // things can fly out through a glass roof
  const [brick, steel, floor, ceiling, trim, ...covers] = await Promise.all([
    surfaceMaterial('red_brick', 0xb9a08f), surfaceMaterial('metal_plate', 0x9a9da1, { metalness: 0.9 }), surfaceMaterial(plan.floor.surface, plan.floor.color, {}, plan.floor.gain), surfaceMaterial(plan.ceiling.surface, plan.ceiling.color, {}, plan.ceiling.gain),
    plan.trim.surface ? surfaceMaterial(plan.trim.surface, plan.trim.color) : new MeshStandardMaterial({ color: plan.trim.color, roughness: 0.45 }),
    ...plan.walls.map((b) => surfaceMaterial(b.surface, b.color, {}, b.gain)),
  ]);
  const dark = new MeshStandardMaterial({ color: 0x2b2825, roughness: 0.95 });
  const fixed = new Map<Material, BufferGeometry[]>();
  /** Adds a still piece of the building; pieces of one material are drawn together. */
  const put = (material: Material, geometry: BufferGeometry, at: Vector3, turn = new Quaternion(), tile = 1) => {
    const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const [a, b] = Math.abs(n.getX(i)) > 0.5 ? [p.getZ(i), p.getY(i)] : Math.abs(n.getY(i)) > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv.setXY(i, a / tile, b / tile);
    }
    if (!fixed.has(material)) fixed.set(material, []);
    fixed.get(material)!.push(geometry.applyMatrix4(new Matrix4().compose(at, turn, new Vector3(1, 1, 1))));
  };
  const solid = (size: Vector3, at: Vector3, turn = new Quaternion()) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setTranslation(at.x, at.y, at.z).setRotation(turn).setFriction(0.8));

  const openings: { min: Vector3; max: Vector3 }[] = [];
  const box = (a: Vector3, b: Vector3) => ({ min: a.clone().min(b), max: a.clone().max(b) });
  physics.room = { min: new Vector3(-w / 2, 0, -d / 2), max: new Vector3(w / 2, h + SKY, d / 2), floor: plan.floor.kind, openings };

  put(floor, new PlaneGeometry(w + 0.1, d + 0.1).rotateX(-Math.PI / 2), new Vector3(), undefined, plan.floor.tile);
  solid(new Vector3(w * 2, 2, d * 2), new Vector3(0, -1, 0));
  solid(new Vector3(w * 2, 2, d * 2), new Vector3(0, h + 1 + (plan.ceiling.tiles ? 0.12 : SKY), 0));

  // One picture of every whole panel per material, and a pool for the bits.
  const sheets = covers.map((material, i) => {
    const cells = Math.ceil((2 * (w + d)) / 1.2) * 3 + 40, mesh = new BatchedMesh(cells, cells * 4, cells * 6, material);
    mesh.receiveShadow = true;
    mesh.frustumCulled = mesh.sortObjects = false;
    group.add(mesh);
    return { mesh, pool: new ShardPool(plan.walls[i].kind === 'wood' ? 260 : 520, material, group) };
  });
  const panels: Pane[] = [], windows: Pane[] = [], roof: Pane[] = [];
  const glass = new MeshStandardMaterial({ ...glassLook, color: 0x0b1512, opacity: 0.12, envMapIntensity: 1.6 });
  const splinters = new ShardPool(plan.ceiling.glass ? 1500 : 480, glass, group);
  let exit: Shell['exit'];

  for (const wall of ['n', 's', 'w', 'e'] as Wall[]) {
    const { long, rotation, along, point } = onWall(plan, wall), holes = plan.holes.filter((o) => o.wall === wall).map((o) => ({ ...o, u: along(o.at) }));
    const edges = [...new Set([-long / 2, long / 2, ...holes.flatMap((o) => [o.u - o.width / 2, o.u + o.width / 2])])].sort((a, b) => a - b);
    edges.slice(1).forEach((right, i) => {
      const left = edges[i], hole = holes.find((o) => o.u > left && o.u < right);
      const spans = hole ? [[0, hole.sill], [hole.sill + hole.height, h]].filter(([a, b]) => b - a > 0.01) : [[0, h]];
      for (const [low, high] of spans) {
        const size = new Vector2(right - left, high - low), middle = new Vector2((left + right) / 2, (low + high) / 2);
        solid(new Vector3(size.x, size.y, THICK), point(middle.x, middle.y, -BACK - THICK / 2), rotation);
        const g = new PlaneGeometry(size.x, size.y).translate(middle.x, middle.y, 0);
        put(brick, g, point(0, 0, -BACK), rotation, 1.5);
        // Wall covering in panels, split where the material changes.
        const across = Math.max(1, Math.round(size.x / 1.25)), wide = size.x / across;
        plan.walls.forEach((band, b) => {
          const bottom = Math.max(low, b ? plan.walls[b - 1].to : 0), top = Math.min(high, band.to);
          if (top - bottom < 0.01) return;
          const rows = Math.max(1, Math.round((top - bottom) / 1.4)), tall = (top - bottom) / rows;
          for (let row = 0; row < rows; row++) for (let k = 0; k < across; k++) {
            const u = left + wide * (k + 0.5), y = bottom + tall * (row + 0.5);
            panels.push(new Pane({ kind: band.kind, width: wide, height: tall, thickness: COAT, position: point(u, y, -COAT / 2), rotation, material: covers[b], tile: band.tile, origin: new Vector2(u, y),
              tough: band.tough, sheet: sheets[b].mesh }, physics, sheets[b].pool, group));
          }
        });
      }
      if (hole?.kind !== 'door') put(trim, new BoxGeometry(right - left, 0.1, 0.016), point((left + right) / 2, 0.05, 0.008), rotation);
      put(trim, new BoxGeometry(right - left, 0.07, 0.03), point((left + right) / 2, h - 0.035, 0.015), rotation);
    });
    if (holes.some((o) => o.kind === 'window')) {
      const wide = long + 10, map = city();
      map.wrapS = RepeatWrapping;
      map.repeat.x = wide / 9;
      const view = new Mesh(new PlaneGeometry(wide, 5.6), new MeshBasicMaterial({ map, color: new Color(1.5, 1.5, 1.5) }));
      view.position.copy(point(0, 1.5, -3));
      view.quaternion.copy(rotation);
      group.add(view);
    }
    for (const o of holes) {
      openings.push(box(point(o.u - o.width / 2, o.sill - 0.05, 0.1), point(o.u + o.width / 2, o.sill + o.height, -40)));
      frame(o, o.u, point, rotation);
    }
  }

  function frame(o: Hole, u: number, point: (u: number, y: number, out: number) => Vector3, turn: Quaternion) {
    const { width: ow, height: oh, sill } = o, deep = THICK + BACK, mid = sill + oh / 2;
    // Lining of the opening and the moulding around it.
    for (const s of [-1, 1]) {
      put(trim, new BoxGeometry(0.016, oh, deep), point(u + s * (ow / 2 - 0.008), mid, -deep / 2), turn);
      put(trim, new BoxGeometry(0.08, oh + 0.08, 0.022), point(u + s * (ow / 2 + 0.034), mid + (o.kind === 'door' ? 0.04 : 0), 0.011), turn);
    }
    put(trim, new BoxGeometry(ow, 0.016, deep), point(u, sill + oh - 0.008, -deep / 2), turn);
    put(trim, new BoxGeometry(ow + 0.15, 0.08, 0.024), point(u, sill + oh + 0.034, 0.012), turn);
    if (o.kind === 'window') {
      put(trim, new BoxGeometry(ow + 0.22, 0.032, deep + 0.09), point(u, sill - 0.004, (0.09 - deep) / 2), turn);
      const bar = 0.05, half = (ow - bar * 3) / 2, tall = oh - bar * 2 - 0.02;
      for (const s of [-1, 0, 1]) put(trim, new BoxGeometry(bar, oh, 0.05), point(u + s * (ow - bar) / 2, mid, -0.14), turn);
      for (const y of [sill + bar / 2 + 0.012, sill + oh - bar / 2]) put(trim, new BoxGeometry(ow, bar, 0.05), point(u, y, -0.14), turn);
      for (const s of [-1, 1]) windows.push(new Pane({ kind: 'glass', width: half, height: tall, thickness: 0.005, position: point(u + s * (half + bar) / 2, mid + 0.006, -0.14), rotation: turn, material: glass, tough: 8 }, physics, splinters, group));
      return;
    }
    // A short passage behind the door, dark until the way out opens.
    for (const s of [-1, 1]) {
      put(dark, new BoxGeometry(0.02, oh, HALL), point(u + s * (ow / 2 + 0.01), mid, -deep - HALL / 2), turn);
      solid(new Vector3(0.3, oh, HALL), point(u + s * (ow / 2 + 0.15), mid, -deep - HALL / 2), turn);
    }
    put(dark, new BoxGeometry(ow, 0.02, HALL), point(u, oh + 0.01, -deep - HALL / 2), turn);
    put(floor, new PlaneGeometry(ow, HALL + deep).rotateX(-Math.PI / 2), point(u, 0.001, -(deep + HALL) / 2), turn, plan.floor.tile);
    solid(new Vector3(ow + 0.6, oh, 0.3), point(u, mid, -deep - HALL - 0.15), turn);
    const light = new MeshBasicMaterial({ color: 0x000000 }), end = new Mesh(new PlaneGeometry(ow, oh), light);
    end.position.copy(point(u, mid, -deep - HALL + 0.01));
    end.quaternion.copy(turn);
    const lit = new MeshBasicMaterial({ map: sign('EXIT', '#eafff2', '#0b6b3a'), color: 0x333333 }), plate = new Mesh(new PlaneGeometry(0.36, 0.135), lit);
    plate.position.copy(point(u, oh + 0.2, 0.034));
    plate.quaternion.copy(turn);
    put(dark, new BoxGeometry(0.39, 0.165, 0.03), point(u, oh + 0.2, 0.016), turn);
    const slats = mergeGeometries(Array.from({ length: 16 }, (_, i) => new CylinderGeometry(oh / 32, oh / 32, ow - 0.01, 8).rotateZ(Math.PI / 2).scale(1, 1, 0.45).translate(0, (i + 0.5) * (oh / 16), 0)));
    const shutter = new Mesh(slats, steel), shut = new Group();
    shut.position.copy(point(u, 0, -deep - 0.06));
    shut.quaternion.copy(turn);
    shut.add(shutter);
    group.add(end, plate, shut);
    const collider = solid(new Vector3(ow, oh, 0.05), point(u, mid, -deep - 0.06), turn);
    exit = { ...box(point(u - ow / 2, 0, 0.4), point(u + ow / 2, oh, -deep - HALL + 0.3)), end: point(u, 0, -deep - HALL + 0.3), light, sign: lit, shutter: { mesh: shutter, collider } };
  }

  const over = plan.ceiling;
  if (over.tiles) {
    // A metal grid with loose panels, and a dark gap above them.
    const nx = Math.round(w / over.tiles), nz = Math.round(d / over.tiles), cx = w / nx, cz = d / nz, flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2), bars = new MeshStandardMaterial({ color: 0xd8dad8, roughness: 0.5 });
    const pool = new ShardPool(220, ceiling, group), tiles = new BatchedMesh(nx * nz, nx * nz * 4, nx * nz * 6, ceiling);
    tiles.frustumCulled = tiles.sortObjects = false;
    tiles.receiveShadow = true;
    group.add(tiles);
    put(dark, new PlaneGeometry(w, d).rotateX(Math.PI / 2), new Vector3(0, h + 0.11, 0));
    for (let i = 0; i <= nx; i++) put(bars, new BoxGeometry(0.024, 0.012, d), new Vector3(-w / 2 + i * cx, h - 0.002, 0));
    for (let k = 0; k <= nz; k++) put(bars, new BoxGeometry(w, 0.012, 0.024), new Vector3(0, h - 0.002, -d / 2 + k * cz));
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const at = new Vector3(-w / 2 + (i + 0.5) * cx, h + 0.006, -d / 2 + (k + 0.5) * cz);
      panels.push(new Pane({ kind: 'plaster', width: cx - 0.02, height: cz - 0.02, thickness: 0.012, position: at, rotation: flat, material: ceiling, tile: over.tile, origin: new Vector2(at.x, at.z), tough: 14, sheet: tiles }, physics, pool, group));
    }
  } else if (over.glass) {
    // Steel bars with a pane in every gap, under the night sky.
    const [nx, nz] = roofOf(plan), cx = w / nx, cz = d / nz, flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    const bar = (size: Vector3, at: Vector3) => { put(trim, new BoxGeometry(size.x, size.y, size.z), at); solid(size, at); };
    for (let i = 0; i <= nx; i++) bar(new Vector3(0.06, 0.11, d), new Vector3(-w / 2 + i * cx, h + 0.03, 0));
    for (let k = 0; k <= nz; k++) bar(new Vector3(w, 0.07, 0.05), new Vector3(0, h + 0.03, -d / 2 + k * cz));
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) roof.push(new Pane({ kind: 'glass', width: cx - 0.06, height: cz - 0.05, thickness: 0.006, position: new Vector3(-w / 2 + (i + 0.5) * cx, h + 0.04, -d / 2 + (k + 0.5) * cz), rotation: flat, material: glass, tough: 7 }, physics, splinters, group));
    const night = new Mesh(new PlaneGeometry(70, 70).rotateX(Math.PI / 2), new MeshBasicMaterial({ map: stars(), color: new Color(1.6, 1.6, 1.6) }));
    night.position.y = h + 11;
    group.add(night);
  } else put(ceiling, new PlaneGeometry(w, d).rotateX(Math.PI / 2), new Vector3(0, h, 0), undefined, over.tile);

  if (plan.rug) {
    const { at, size, surface, tile, color } = plan.rug, cloth = await surfaceMaterial(surface, color, { roughness: 1 });
    put(cloth, new BoxGeometry(size[0], 0.012, size[1]), new Vector3(at[0], 0.006, at[1]), undefined, tile);
  }
  for (const [material, parts] of fixed) {
    const mesh = new Mesh(mergeGeometries(parts), material);
    mesh.receiveShadow = true;
    mesh.castShadow = material === trim;
    group.add(mesh);
  }
  return { group, panels, windows, roof, exit };
}
