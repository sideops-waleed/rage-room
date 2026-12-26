import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, type Scene, Vector3 } from 'three';
import { loadSurface } from './assets.ts';
import type { Physics } from './physics.ts';

const TILES = { crater: [0, 1], crack: [2], gouge: [3], splash: [4, 5], scorch: [6], drops: [7] };
const MAX = 260;
const OUT = new Vector3(0, 0, 1);

/** Dents, cracks, burns and stains on the walls, floor and ceiling. The oldest fade out of use first. */
export class Marks {
  private mesh: InstancedMesh;
  private tile = new InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  private next = -1;
  private physics: Physics;
  private places: Vector3[] = [];
  /** How far behind the wall's face its surface lies at a spot, where covering has come off. */
  depth: (at: Vector3) => number = () => 0;

  private constructor(maps: Awaited<ReturnType<typeof loadSurface>>, scene: Scene, physics: Physics) {
    this.physics = physics;
    const geometry = new PlaneGeometry(1, 1).setAttribute('tile', this.tile);
    const material = new MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.roughnessMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    material.onBeforeCompile = (shader) => {
      const pick = ['vMapUv', 'vNormalMapUv', 'vRoughnessMapUv'].map((uv) => `${uv} = ${uv} * vec2(0.25, 0.5) + tile;`).join('\n');
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tile;').replace('#include <uv_vertex>', `#include <uv_vertex>\n${pick}`);
    };
    this.mesh = new InstancedMesh(geometry, material, MAX);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.setColorAt(0, new Color(1, 1, 1));
    scene.add(this.mesh);
  }

  static async load(scene: Scene, physics: Physics) { return new Marks(await loadSurface('marks'), scene, physics); }

  /** Leaves a mark if the point is on the room itself; marks on furniture would float once it breaks. */
  add(kind: keyof typeof TILES, at: Vector3, size: number, colour = 0xffffff, turn = Math.random() * Math.PI * 2): boolean {
    const { room } = this.physics;
    if (!room) return false;
    let gap = 0.09, normal: Vector3 | undefined;
    const place = at.clone(), sunk = this.depth(at);
    for (const axis of ['x', 'y', 'z'] as const) for (const [face, sign] of [[room.min, 1], [room.max, -1]] as const) {
      const away = Math.abs(at[axis] - face[axis]);
      if (away >= gap) continue;
      gap = away;
      normal = new Vector3();
      normal[axis] = sign;
      place.copy(at);
      place[axis] = face[axis] + sign * (0.0015 - sunk);
    }
    if (!normal) return false;
    const i = this.next = (this.next + 1) % MAX, tiles = TILES[kind], tile = tiles[Math.floor(Math.random() * tiles.length)];
    const facing = new Quaternion().setFromUnitVectors(OUT, normal).multiply(new Quaternion().setFromAxisAngle(OUT, turn));
    this.mesh.setMatrixAt(i, new Matrix4().compose(place, facing, new Vector3(size, size, 1)));
    this.mesh.setColorAt(i, new Color(colour));
    this.tile.setXY(i, (tile % 4) / 4, tile < 4 ? 0.5 : 0);
    this.places[i] = place;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.mesh.instanceMatrix.needsUpdate = this.tile.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
    return true;
  }

  /** Removes marks that lost the surface they were on. */
  prune(keep: (at: Vector3) => boolean) {
    this.places.forEach((at, i) => { if (!keep(at)) this.mesh.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0)); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() { this.mesh.count = 0; this.next = -1; this.places = []; }
}
