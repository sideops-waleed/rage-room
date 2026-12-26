/** How each kind of material behaves. Strength is the energy (J) needed to part one square metre of joint. */
export type Kind = {
  density: number; strength: number; reach: number; friction: number; bounce: number; fling: number; inside: number; roughness: number;
};

export const KINDS: Record<string, Kind> = {
  glass: { density: 2500, strength: 3e3, reach: 0.4, friction: 0.35, bounce: 0.15, fling: 6, inside: 0x9fc4b0, roughness: 0.08 },
  ceramic: { density: 2300, strength: 2.2e3, reach: 0.3, friction: 0.5, bounce: 0.1, fling: 5, inside: 0xe6dfd2, roughness: 0.85 },
  wood: { density: 620, strength: 6e3, reach: 0.27, friction: 0.55, bounce: 0.15, fling: 4, inside: 0xb98b57, roughness: 0.9 },
  plastic: { density: 1100, strength: 3.5e3, reach: 0.3, friction: 0.45, bounce: 0.2, fling: 5, inside: 0x262729, roughness: 0.6 },
  metal: { density: 2700, strength: 9e4, reach: 0.18, friction: 0.45, bounce: 0.2, fling: 3, inside: 0x8a8d90, roughness: 0.4 },
  stone: { density: 2600, strength: 8e3, reach: 0.25, friction: 0.6, bounce: 0.05, fling: 3, inside: 0xd9d5cc, roughness: 0.9 },
  fabric: { density: 90, strength: 3e3, reach: 0.4, friction: 0.8, bounce: 0.05, fling: 3, inside: 0xe2d3a8, roughness: 1 },
  paper: { density: 700, strength: 6e2, reach: 0.5, friction: 0.6, bounce: 0.02, fling: 3, inside: 0xe8e2d2, roughness: 1 },
  plaster: { density: 1200, strength: 3e3, reach: 0.25, friction: 0.7, bounce: 0.05, fling: 2.5, inside: 0xe9e6df, roughness: 1 },
};
