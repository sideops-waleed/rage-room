import { Vector3 } from 'three';
import { finish } from './api.ts';
import type { Music } from './audio.ts';
import type { Effects } from './effects.ts';
import { Level, type Lights, preload, type Twist } from './level.ts';
import type { Marks } from './marks.ts';
import { type Run, TOYS } from './modes.ts';
import type { Physics } from './physics.ts';
import type { Player } from './player.ts';
import { drawReceipt, exportReceipt, money } from './receipt.ts';
import type { View } from './render.ts';
import { PLANS, tallyOf } from './rooms/index.ts';
import { living } from './rooms/living.ts';
import type { RoomPlan } from './rooms/plan.ts';
import { save, saved } from './save.ts';
import { type Entry, EVENTS, Tally } from './scoring.ts';
import { labelOf } from './catalog.ts';
import type { Sound } from './sound.ts';
import type { Hands, Tool } from './tools.ts';
import { $, fade, Hud, place } from './ui.ts';

const SLOW = 0.35; // world speed while raging
const WALK_OUT = 14; // seconds to leave a room before being moved on

export type Stage = { view: View; physics: Physics; effects: Effects; marks: Marks; sound: Sound; music: Music; lights: Lights; player: Player; hands: Hands; kit: Tool[] };

/** Runs a game from the menu to the receipt, and the frame loop underneath it. */
export class Game {
  state: 'menu' | 'moving' | 'ready' | 'play' | 'over' | 'receipt' = 'moving';
  paused = false;
  level!: Level;
  run?: Run;
  tally = new Tally([], []);
  log: Entry[] = [];
  /** World speed, 1 being normal. */
  slow = 1;
  /** Seconds the world stands still after a blow lands. */
  hitPause = 0;
  tools: Tool[] = [];
  hud = new Hud();
  private stage: Stage;
  private text = '';
  private ticket?: string;
  private room = 0;
  private clock = 0;
  private left = Infinity;
  private waited = 0;
  private acted = false;
  private hardest = 0;
  private peak = 0;
  private stopped?: string;
  private time = 0;
  private lastTick = 0;
  private ragingNow = false;
  private pool = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    stage.hands.onSwing = (tool, charge) => { this.acted = true; stage.sound.whoosh(tool.time, tool.mass, 0.4 + 0.6 * charge); stage.music.swing(0.5 + 0.5 * charge); };
  }

  get active() { return this.state === 'ready' || this.state === 'play' || this.state === 'over'; }

  private screen(name: 'menu' | 'playing' | 'at-pause' | 'receipt') {
    const { classList } = document.body;
    classList.toggle('at-menu', name === 'menu');
    classList.toggle('at-receipt', name === 'receipt');
    classList.toggle('at-pause', name === 'at-pause');
    classList.toggle('playing', name === 'playing');
    classList.remove('raging');
  }

  /** Swaps the room. The old one stays up until everything for the next has arrived. */
  async enter(plan: RoomPlan, twist: Twist = {}) {
    const { view, physics, effects, marks, player, hands } = this.stage, { scene, camera } = view;
    await preload(plan);
    hands.reset();
    this.level?.dispose();
    effects.clear();
    marks.clear();
    physics.reset();
    const level = this.level = await Level.build(plan, { scene, ...this.stage }, twist);
    marks.depth = (at) => level.depth(at);
    level.onFeel = (energy, at) => this.feel(energy, at);
    level.onScore = (item, stage, at) => this.record(stage === 1 ? 'crack' : 'wreck', item.index, stage === 2 ? labelOf(item.id) : '', at);
    level.onWall = (at) => this.record('wall', 0, '', at);
    level.onEvent = (event, at) => {
      if (event === 'exit') return;
      if (event === 'clock') this.stopped ??= new Date().toLocaleTimeString('en-GB');
      this.record('event', event, EVENTS[event][0], at);
    };
    player.enter(new Vector3(plan.start.at[0], 0, plan.start.at[1]), plan.start.yaw);
    const things = level.group.children.filter((o) => o.type === 'Group');
    view.captureSurroundings(new Vector3(0, 1.5, 0), () => things.forEach((o) => (o.visible = false)), () => things.forEach((o) => (o.visible = true)));
    player.view(camera, 1);
    level.warm(() => view.render(0));
  }

  async menu() {
    const { hands, physics } = this.stage;
    if (this.level) await fade(true);
    this.state = 'moving';
    this.run = undefined;
    this.pause(false);
    this.screen('menu');
    this.slow = 1;
    physics.world.gravity = { x: 0, y: -9.81, z: 0 };
    physics.frail = 1;
    this.stage.music.scene(['menu']);
    await this.enter(living, { text: this.text });
    hands.show(false);
    this.state = 'menu';
    await fade(false);
  }

  /** Without a ticket from the scoreboard the run is played as usual, but not ranked. */
  async begin(run: Run, text: string, ticket?: string) {
    const { hands, kit } = this.stage;
    Object.assign(this, { run, text, ticket, room: -1, clock: 0, log: [], hardest: 0, peak: 0, stopped: undefined });
    this.tally = tallyOf(run);
    this.tools = run.tools.map((i) => kit[i]);
    this.choose(this.tools.includes(kit[1]) ? kit[1] : this.tools[0]);
    this.hud.clear();
    this.hud.goals(this.tally);
    this.screen('playing');
    await this.next();
    hands.show(true);
  }

  choose(tool?: Tool) {
    if (!tool || !this.tools.includes(tool)) return;
    this.stage.hands.equip(tool);
    $('tool').textContent = tool.name;
  }

  private async next() {
    const run = this.run!, { physics, player, hands } = this.stage, { twists } = run;
    this.state = 'moving';
    this.room++;
    const id = run.rooms[this.room % run.rooms.length], plan = PLANS[id];
    this.stage.music.scene([id, run.mode, `${run.mode}-${this.room + 1}`]);
    await fade(true);
    const gravity = twists.gravity ?? (run.mode === 'free' && this.moon ? -2.6 : -9.81);
    physics.world.gravity = { x: 0, y: gravity, z: 0 };
    physics.frail = twists.frail ?? 1;
    await this.enter(plan, { text: this.text, porcelain: twists.porcelain, dark: twists.dark, bounce: twists.bounce, slip: twists.ice ? 0.03 : undefined });
    if (this.run !== run) return;
    player.hold = twists.ice ? 0.13 : 1;
    this.log.push([Math.round(this.clock), 'room', this.room % run.rooms.length, '']);
    this.tally.add(this.log.at(-1)!);
    this.left = run.seconds;
    this.waited = 0;
    this.acted = false;
    if (run.mode === 'free') this.openWay(true);
    hands.show(true);
    this.state = 'ready';
    this.hud.say(plan.label, run.mode === 'free' ? 'No clock. The door leads to the next room.' : `Room ${this.room + 1} of ${run.rooms.length}. The clock starts with your first swing.`, 3.2);
    // The first frames of a new room are slow, so they pass in the dark.
    await new Promise((done) => setTimeout(done, 180));
    await fade(false);
    if (run.mode !== 'free' && this.room + 1 < run.rooms.length) void preload(PLANS[run.rooms[this.room + 1]]).catch(() => {});
  }

  /** Free Rage: gravity can be switched while playing, once earned. */
  moon = false;
  get canFloat() { return this.run?.mode === 'free' && saved.lifetime >= TOYS[2].price; }
  toggleMoon() {
    if (!this.canFloat) return;
    this.moon = !this.moon;
    this.stage.physics.world.gravity = { x: 0, y: this.moon ? -2.6 : -9.81, z: 0 };
    for (const { body } of this.stage.physics.movers.values()) if (body.isValid()) body.wakeUp();
    this.hud.say(this.moon ? 'Low gravity' : 'Normal gravity', '', 1.2);
  }

  private openWay(quiet = false) {
    this.level.openExit(quiet);
    const { exit } = this.level.shell;
    if (exit) this.stage.player.exit = exit;
  }

  private record(what: Entry[1], which: number | string, label: string, at?: Vector3) {
    if (this.state === 'ready') this.state = 'play';
    if (this.state !== 'play') return;
    const entry: Entry = [Math.round(this.clock), what, which, this.stage.physics.by], had = this.tally.challenges.filter((c) => c.done).length;
    const paid = this.tally.add(entry);
    this.log.push(entry);
    if (paid) this.hud.pop(paid, label, at);
    const done = this.tally.challenges.filter((c) => c.done);
    if (done.length > had) { this.hud.say('Challenge done', done.at(-1)!.rule.text, 1.8); this.stage.sound.chime(); }
    this.hud.goals(this.tally);
  }

  rage() {
    if (this.state !== 'play' || this.paused || this.tally.meter < 1 || this.tally.raging(this.clock)) return;
    this.stage.physics.by = '';
    this.record('rage', 0, '');
    this.hud.say('Rage', 'Everything pays double', 1.4);
    this.stage.sound.drop();
  }

  feel(energy: number, at: Vector3) {
    const { effects, view } = this.stage, near = 1 / (1 + at.distanceTo(view.camera.position) * 0.35);
    if (energy > 110) this.stage.music.duck(energy / 400);
    effects.shake = Math.min(1, effects.shake + Math.min(0.75, energy / 420) * near);
  }

  struck(energy: number, hold: number) {
    this.acted = true;
    this.stage.music.swing(Math.min(1, 0.5 + energy / 500));
    this.hitPause = Math.max(this.hitPause, hold);
    if (this.state === 'play' || this.state === 'ready') this.hardest = Math.max(this.hardest, energy);
  }

  pause(on: boolean) {
    if (on && !this.active) return;
    this.paused = on;
    $('gravity').hidden = !this.canFloat;
    if (this.run && this.state !== 'receipt') this.screen(on ? 'at-pause' : 'playing');
  }

  /** Ends the run and prints the bill. */
  finish() {
    const run = this.run;
    if (!run || this.state === 'receipt') return;
    this.state = 'receipt';
    this.paused = false;
    const { score } = this.tally, before = saved.best[run.board] ?? 0, record = run.mode !== 'free' && score > before, lifetime = saved.lifetime + score;
    const earned = TOYS.filter((t) => saved.lifetime < t.price && lifetime >= t.price);
    // Yesterday's daily boards are closed, so only today's is kept.
    const best = Object.fromEntries(Object.entries(saved.best).filter(([board]) => !board.startsWith('daily-') || board === run.board));
    if (run.board) best[run.board] = Math.max(before, score);
    save({ lifetime, best });
    const visited = [...new Set(this.log.filter((e) => e[1] === 'room').map((e) => PLANS[run.rooms[e[2] as number]].label))];
    const canvas = drawReceipt({ run, tally: this.tally, rooms: visited, seconds: this.clock / 1000, hardest: this.hardest, peak: this.peak, clock: this.stopped, best: Math.max(before, score), record });
    $('paper').replaceChildren(canvas);
    $('total').replaceChildren(Object.assign(document.createElement('b'), { textContent: money(score) }), document.createElement('br'),
      `${earned.length ? `Unlocked in Free Rage: ${earned.map((t) => t.name).join(', ')}. ` : ''}${record ? 'New personal best' : run.mode === 'free' ? `${money(lifetime)} of damage so far` : `Personal best ${money(Math.max(before, score))}`}`);
    void this.rank(run);
    this.screen('receipt');
    this.stage.hands.show(false);
    document.exitPointerLock?.();
    this.print(canvas);
    $('keep').onclick = () => exportReceipt(canvas, document.body.classList.contains('touch'));
    $('again').focus({ preventScroll: true });
  }

  /** Sends the run off and shows where it lands. */
  private async rank(run: Run) {
    const show = (big: string, small: string) => $('rank').replaceChildren(...(big ? [Object.assign(document.createElement('b'), { textContent: big })] : []), small);
    if (run.mode === 'free') { show('', ''); return; }
    if (!this.tally.score) { show('', 'Break something to get a rank.'); return; }
    if (!this.ticket) { show('', 'Not ranked: the scoreboard was out of reach when this run began. Your best is saved on this device.'); return; }
    show('', 'Checking your rank');
    const { ticket, log } = this, answer = await finish(ticket, log);
    if (this.run !== run || this.log !== log) return;
    if (answer === 'later') show('', 'The scoreboard is out of reach. Your run is saved and will be sent later.');
    else if (answer === 'refused') show('', 'The scoreboard did not accept this run, so it has no rank.');
    else show(`${place(answer)[0].toUpperCase()}${place(answer).slice(1)}`, answer.total < 50 ? 'Your best run against everyone worldwide.' : `Your best is in the top ${Math.ceil((answer.rank / answer.total) * 100)}% worldwide.`);
  }

  /** Feeds the paper out line by line. */
  private print(canvas: HTMLCanvasElement) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const paper = $('paper'), rows = 34;
    let row = 0;
    paper.style.overflow = 'hidden';
    const feed = () => {
      if (this.state !== 'receipt' || !canvas.isConnected) return;
      const full = canvas.getBoundingClientRect().height;
      row++;
      paper.style.height = `${(full * row) / rows}px`;
      this.stage.sound.tick(row % 5 === 0);
      if (row < rows) { setTimeout(feed, 45 + (row % 5 === 0 ? 70 : 0)); return; }
      paper.style.height = paper.style.overflow = '';
      this.stage.sound.play('paper-break', this.stage.sound.ears, 0.5);
    };
    feed();
  }

  /** One drawn frame. */
  frame(dt: number) {
    const { view, physics, player, hands, effects, sound, music } = this.stage, { camera } = view, busy = this.active && !this.paused, slowed = this.active && this.tally.raging(this.clock);
    if (this.ragingNow && !slowed) sound.slam();
    this.ragingNow = slowed;
    music.update(dt, busy ? Math.min(1, player.speed / 5) : 0, busy ? this.tally.chain : 0, slowed);
    if (this.paused || !this.level) return;
    if (this.active) this.rules(dt);
    this.hitPause = Math.max(0, this.hitPause - dt);
    const raging = this.active && this.tally.raging(this.clock);
    this.slow += ((raging ? SLOW : 1) - this.slow) * (1 - Math.exp(-dt * 9));
    if (Math.abs(this.slow - 1) < 0.01) this.slow = 1;
    sound.slow = this.slow;
    const held = this.hitPause > 0, pace = dt * (held ? 0.1 : this.slow), playing = this.active;
    physics.timeScale = held ? 0 : this.slow;
    // In slow motion the player keeps most of their own speed.
    const own = 1 + (1 / this.slow - 1) * 0.8;
    physics.update(dt, (h) => {
      this.level.step(h);
      if (!playing) return;
      player.step(h * own);
      player.view(camera, h * own);
      hands.lean();
      hands.step(h * own);
    });
    if (playing) { player.view(camera, 0); hands.lean(); hands.view(dt, held); } else this.drift(dt);
    this.level.update(pace);
    effects.update(pace, camera);
    sound.listen(camera);
    if (playing) { this.hud.frame(dt, camera); this.look(dt); }
    view.render(dt);
    view.adapt(dt);
  }

  private rules(dt: number) {
    const { sound, player } = this.stage, run = this.run!;
    this.waited += dt;
    this.peak = Math.max(this.peak, this.stage.music.energy);
    $('rage').style.transform = `translateX(-50%) scale(${saved.flashes ? 1 + this.stage.music.pulse * 0.07 : 1})`;
    if (this.state === 'ready' && (this.acted || this.waited > 5)) this.state = 'play';
    if (this.state === 'play') {
      this.clock += dt * 1000;
      this.left -= dt;
      this.tally.lapse(Math.round(this.clock)); // in whole milliseconds, like the log the scoreboard replays
      const tick = Math.ceil(this.left);
      if (tick <= 10 && tick > 0 && tick !== this.lastTick) { this.lastTick = tick; sound.tick(tick <= 3); }
      if (this.left <= 0) this.timeUp();
    }
    if (this.state === 'over') {
      if (this.room + 1 >= run.rooms.length) { if (this.waited > 2.6) { this.finish(); return; } } else if (this.level.left(player.body.translation()) || this.waited > WALK_OUT) { void this.next(); return; }
    }
    if (run.mode === 'free' && this.active && this.level.left(player.body.translation())) { void this.next(); return; }
    this.hud.update(this.tally, this.clock, this.state === 'over' ? 0 : this.left);
  }

  private timeUp() {
    this.state = 'over';
    this.waited = 0;
    this.tally.rageUntil = -1;
    this.stage.sound.bell();
    const last = this.room + 1 >= this.run!.rooms.length;
    this.hud.say('Time', last ? money(this.tally.score) : 'The door is open. Next room.', 3);
    if (!last) this.openWay();
  }

  /** Now and then checks what the grab button would do. */
  private look(dt: number) {
    if ((this.pool += dt) < 0.12) return;
    this.pool = 0;
    const { hands } = this.stage;
    if (hands.held) { this.hud.hint('Drop'); return; }
    const { target, body } = hands.facing();
    this.hud.hint(target?.use ? this.level.hint(body) || 'Switch' : body?.isDynamic() && body.mass() <= 40 && body.mass() > 0.05 ? 'Pick up' : '');
  }

  /** Behind the menu the camera wanders slowly about the room. */
  private drift(dt: number) {
    const { camera } = this.stage.view, t = this.time += dt * (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1);
    if (this.state !== 'menu') return;
    camera.position.set(-0.2 + Math.sin(t * 0.13) * 1.1, 1.5 + Math.sin(t * 0.1) * 0.12, 2.9);
    camera.lookAt(-1.1 + Math.sin(t * 0.09) * 0.5, 1.05, -2);
  }
}
