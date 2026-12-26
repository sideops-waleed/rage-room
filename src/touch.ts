import { UNLOCKS } from './modes.ts';
import type { Player } from './player.ts';
import type { Hands } from './tools.ts';

const REACH = 48; // thumb travel (px) for full walking speed; further than 1.5 times this runs
const TURN = 0.0055; // radians per pixel

type Actions = { nextTool: () => void; rage: () => void; pause: () => void; power: (id: string) => void };

/** Phone controls. Every finger keeps the job it started with, so looking, walking and swinging never mix. */
export function touchControls(player: Player, hands: Hands, { nextTool, rage, pause, power }: Actions) {
  const { intent } = player;
  const stick = document.getElementById('stick')!, knob = stick.firstElementChild as HTMLElement;

  const track = (id: string, on: { down?: (x: number, y: number) => void; move?: (dx: number, dy: number, x: number, y: number) => void; up?: () => void }) => {
    const zone = document.getElementById(id)!;
    let finger: number | undefined, x = 0, y = 0;
    zone.addEventListener('pointerdown', (e) => {
      if (finger !== undefined) return;
      e.preventDefault();
      finger = e.pointerId;
      zone.setPointerCapture(finger);
      ({ clientX: x, clientY: y } = e);
      on.down?.(x, y);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== finger) return;
      on.move?.(e.clientX - x, e.clientY - y, e.clientX, e.clientY);
      ({ clientX: x, clientY: y } = e);
    });
    const end = (e: PointerEvent) => { if (e.pointerId === finger) { finger = undefined; on.up?.(); } };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  };

  let baseX = 0, baseY = 0;
  track('walk', {
    down: (x, y) => { baseX = x; baseY = y; stick.style.cssText = `display:block;left:${x}px;top:${y}px`; knob.style.transform = ''; },
    move: (_dx, _dy, x, y) => {
      const far = Math.hypot(x - baseX, y - baseY), fit = far > REACH ? REACH / far : 1;
      const kx = (x - baseX) * fit, ky = (y - baseY) * fit;
      intent.x = kx / REACH;
      intent.z = ky / REACH;
      intent.run = far > REACH * 1.5;
      knob.style.transform = `translate(${kx}px, ${ky}px)`;
    },
    up: () => { intent.x = intent.z = 0; intent.run = false; stick.style.display = ''; },
  });
  track('look', { move: (dx, dy) => player.look(dx * TURN, dy * TURN) });
  track('swing', { down: () => hands.press(), move: (dx, dy) => hands.aim(dx * TURN, dy * TURN), up: () => hands.release() });
  track('grab', { down: () => hands.grab() });
  track('kick', { down: () => hands.kick() });
  track('jump', { down: () => { intent.jump = true; }, up: () => { intent.jump = false; } });
  track('crouch', { down: () => { intent.crouch = !intent.crouch; document.getElementById('crouch')!.classList.toggle('on', intent.crouch); } });
  track('swap', { down: nextTool });
  track('fury', { down: rage });
  track('stop', { down: pause });
  for (const { id, key } of UNLOCKS) if (key) track(id, { down: () => power(id) });
}
