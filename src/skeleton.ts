/** The player's body at rest: facing -Z, feet on the ground, arms held away from the sides. Shared by the sculptor and the game. */
export type V3 = [number, number, number];
export const JOINTS = {
  pelvis: [0, 0.93, 0], waist: [0, 1.09, 0], neck: [0, 1.45, 0.012], head: [0, 1.54, 0.004],
  shoulder: [0.176, 1.4, 0.01], elbow: [0.381, 1.202, 0.01], wrist: [0.57, 1.02, 0.01],
  hip: [0.098, 0.91, 0], knee: [0.112, 0.49, -0.012], ankle: [0.122, 0.105, 0.03],
} satisfies Record<string, V3>;
export type Joint = keyof typeof JOINTS;

/** Each bone runs from one joint to the next and moves the cloth within about `r` of it. Paired bones exist on both sides, right first. */
export const BONES: { from: Joint; to: Joint; r: number; side: number }[] = [
  { from: 'pelvis', to: 'waist', r: 0.15, side: 0 }, { from: 'waist', to: 'neck', r: 0.15, side: 0 }, { from: 'neck', to: 'head', r: 0.06, side: 0 },
  ...[1, -1].flatMap((side) => [
    { from: 'shoulder', to: 'elbow', r: 0.062, side }, { from: 'elbow', to: 'wrist', r: 0.05, side },
    { from: 'hip', to: 'knee', r: 0.085, side }, { from: 'knee', to: 'ankle', r: 0.065, side },
  ] as const),
];
/** A joint on one side of the body; -1 is the left. */
export const joint = (name: Joint, side = 1): V3 => { const [x, y, z] = JOINTS[name]; return [x * (side || 1), y, z]; };

const FALLOFF = 0.055;
/** The four bones that move a point of the cloth, and how much each one does. */
export function weights(x: number, y: number, z: number): { bone: number[]; share: number[] } {
  const near = BONES.map(({ from, to, r, side }, i) => {
    if (side * x < -0.012) return { i, d: Infinity };
    const a = joint(from, side), b = joint(to, side), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
    return { i, d: Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - r };
  }).sort((a, b) => a.d - b.d).slice(0, 4);
  const share = near.map(({ d }) => Math.max(0, 1 - (d - near[0].d) / FALLOFF) ** 2), sum = share.reduce((a, b) => a + b, 0);
  return { bone: near.map((n) => n.i), share: share.map((s) => s / sum) };
}
