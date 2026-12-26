import type { PerspectiveCamera, Vector3 } from 'three';
import { money } from './receipt.ts';
import type { Standing } from '../worker/board.ts';
import type { Tally } from './scoring.ts';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const POPS = 9;
/** "rank 12 of 340" */
export const place = ({ rank, total }: Standing) => `rank ${rank.toLocaleString('en-US')} of ${total.toLocaleString('en-US')}`;

/** Everything drawn over the room while playing. Text is only touched when it changes. */
export class Hud {
  private pops: { el: HTMLElement; at?: Vector3; age: number }[];
  private shown = new Map<string, string>();
  private next = 0;
  private said = 0;

  constructor() {
    this.pops = Array.from({ length: POPS }, () => { const el = document.createElement('b'); $('pops').append(el); return { el, age: 9 }; });
  }

  private set(id: string, text: string) {
    if (this.shown.get(id) === text) return;
    this.shown.set(id, text);
    $(id).textContent = text;
  }

  goals(tally: Tally) {
    this.shown.delete('goals');
    $('goals').replaceChildren(...tally.challenges.map(({ rule, have, done }) => {
      const li = document.createElement('li');
      li.textContent = rule.goal > 1 && !done ? `${rule.text} (${Math.min(have, rule.goal)}/${rule.goal})` : rule.text;
      li.classList.toggle('done', done);
      return li;
    }));
  }

  /** The one thing to do in a mini-challenge. */
  task(text: string) {
    if (this.shown.get('goals') === text) return;
    this.shown.set('goals', text);
    $('goals').replaceChildren(Object.assign(document.createElement('li'), { textContent: text }));
  }

  update(tally: Tally, clock: number, timer: string, late: boolean) {
    this.set('money', money(tally.score));
    this.set('combo', tally.multiplier > 1 ? `x${tally.multiplier.toFixed(1)}` : '');
    this.set('timer', timer);
    $('timer').classList.toggle('late', late);
    const raging = tally.raging(clock), full = raging ? (tally.rageUntil - clock) / 5000 : tally.meter;
    $('meter').style.transform = `scaleX(${full.toFixed(3)})`;
    $('rage').classList.toggle('ready', !raging && full >= 1);
    document.body.classList.toggle('raging', raging);
  }

  /** What the grab button would do right now. */
  hint(text: string) { this.set('hint', text); }

  say(text: string, small = '', seconds = 2.4) {
    $('say').firstElementChild!.textContent = text;
    $('say').lastElementChild!.textContent = small;
    $('say').classList.add('on');
    clearTimeout(this.said);
    this.said = window.setTimeout(() => $('say').classList.remove('on'), seconds * 1000);
  }

  /** A sum that floats up from the thing that earned it. */
  pop(amount: number, label: string, at?: Vector3) {
    const p = this.pops[this.next = (this.next + 1) % POPS];
    p.el.classList.toggle('loss', amount < 0);
    p.el.textContent = `${amount > 0 ? '+' : ''}${money(amount)}${label ? ` ${label}` : ''}`;
    p.el.style.fontSize = `${Math.min(30, 15 + Math.sqrt(Math.abs(amount)) * 0.28)}px`;
    p.at = at?.clone();
    p.age = 0;
  }

  frame(dt: number, camera: PerspectiveCamera) {
    this.pops.forEach((p, i) => {
      p.age += dt;
      const shown = p.age < 1.3, spot = p.at?.clone().project(camera), behind = !!spot && spot.z > 1;
      p.el.style.opacity = shown && !behind ? String(Math.min(1, (1.3 - p.age) * 2.5)) : '0';
      if (!shown) return;
      // Near the edge of the screen they slide in towards the middle.
      const x = spot ? Math.max(-0.75, Math.min(0.75, spot.x)) : 0, y = spot ? Math.max(-0.6, Math.min(0.6, spot.y)) : 0.35;
      p.el.style.transform = `translate(${((x + 1) / 2) * innerWidth}px, ${((1 - y) / 2) * innerHeight - p.age * 46 - (i % 3) * 14}px) translate(-50%, -50%)`;
    });
  }

  clear() { for (const p of this.pops) p.age = 9; this.hint(''); $('say').classList.remove('on'); }
}

export const fade = (dark: boolean) => new Promise<void>((done) => {
  $('fade').classList.toggle('on', dark);
  setTimeout(done, 260);
});
