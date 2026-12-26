import { InstancedMesh, Vector3 } from 'three';
import { finish } from './api.ts';
import type { Music } from './audio.ts';
import type { Effects } from './effects.ts';
import { Film } from './film.ts';
import { Level, type Lights, preload, type Twist } from './level.ts';
import type { Marks } from './marks.ts';
import { MINIS, type Run, UNLOCKS } from './modes.ts';
import { Photo } from './photo.ts';
import { type Physics, RAPIER } from './physics.ts';
import type { Player } from './player.ts';
import { drawReceipt, exportPicture, money, stopwatch } from './receipt.ts';
import type { View } from './render.ts';
import { PLANS, tallyOf } from './rooms/index.ts';
import { living } from './rooms/living.ts';
import { itemsOf, type RoomPlan } from './rooms/plan.ts';
import { save, saved } from './save.ts';
import { type Entry, EVENTS, Tally } from './scoring.ts';
import { labelOf, priceOf } from './catalog.ts';
import type { Sound } from './sound.ts';
import type { Hands, Tool } from './tools.ts';
import { $, fade, Hud, place } from './ui.ts';

const SLOW = 0.35; // world speed while raging
const WALK_OUT = 14; // seconds to leave a room before being moved on
const CALM = 3.2; // seconds without anything new before Domino Run is over
const RISE = 0.9, HANG = 2.1, SLAM = 2.6; // seconds into a gravity pulse at which things stop rising, are thrown down, and gravity is normal again
const LONGEST_FREEZE = 12, REWIND = 2.4; // seconds

export type Stage = { view: View; physics: Physics; effects: Effects; marks: Marks; sound: Sound; music: Music; lights: Lights; player: Player; hands: Hands; kit: Tool[]; /** Puts the chosen looks on the tools. */ wear: () => void };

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
  film: Film;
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
  private spent = 0;
  private quiet = 0;
  private worth = 0;
  private cleared = false;
  private pulsing = 0;
  private froze = 0;
  private back?: { move: (share: number) => void; age: number };
  photo?: Photo;

  constructor(stage: Stage) {
    this.stage = stage;
    this.film = new Film(stage.view.scene, stage.physics, stage.player, stage.hands);
    stage.hands.onSkip = () => this.film.land(true);
    stage.hands.onSpend = () => {
      this.spent++;
      this.quiet = 0;
      if (this.run?.swings) stage.hands.tied = this.spent >= this.run.swings;
    };
    stage.hands.onShow = (what, at) => {
      const shown = saved.shots && this.active && !stage.physics.frozen && this.film.start(what, at, stage.view.camera);
      if (what === 'critical') this.hud.say('Critical hit', '', 1.1);
      stage.player.still = shown;
      return shown;
    };
    stage.hands.onSwing = (tool, charge) => { this.acted = true; stage.sound.whoosh(tool.time, tool.mass, 0.4 + 0.6 * charge); stage.music.swing(0.5 + 0.5 * charge); };
  }

  get active() { return this.state === 'ready' || this.state === 'play' || this.state === 'over'; }

  private screen(name: 'menu' | 'playing' | 'at-pause' | 'receipt' | 'at-photo') {
    const { classList } = document.body;
    classList.toggle('at-menu', name === 'menu');
    classList.toggle('at-receipt', name === 'receipt');
    classList.toggle('at-pause', name === 'at-pause');
    classList.toggle('at-photo', name === 'at-photo');
    classList.toggle('playing', name === 'playing');
    classList.remove('raging');
  }

  /** Swaps the room. The old one stays up until everything for the next has arrived. */
  async enter(plan: RoomPlan, twist: Twist = {}, stay?: { at: Vector3; yaw: number }) {
    const { view, physics, effects, marks, sound, player, hands } = this.stage, { scene, camera } = view;
    await preload(plan);
    this.cut();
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
    // Whoever stands where a table comes back starts at the door instead.
    const clear = stay && !physics.world.intersectionWithShape(stay.at.clone().setY(1), { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(0.5, 0.3));
    if (clear) player.enter(stay.at.setY(0), stay.yaw); else player.enter(new Vector3(plan.start.at[0], 0, plan.start.at[1]), plan.start.yaw);
    const things = level.group.children.filter((o) => o.type === 'Group' || o instanceof InstancedMesh);
    view.captureSurroundings(new Vector3(0, 1.5, 0), () => things.forEach((o) => (o.visible = false)), () => things.forEach((o) => (o.visible = true)));
    player.view(camera, 1);
    level.warm(() => view.render(0));
    sound.echo(plan.echo ?? 0.3);
  }

  async menu() {
    const { hands, physics } = this.stage;
    if (this.level) await fade(true);
    this.state = 'moving';
    this.run = this.back = undefined;
    this.pulsing = 0;
    this.pause(false);
    this.screen('menu');
    this.slow = 1;
    physics.world.gravity = { x: 0, y: -9.81, z: 0 };
    physics.frail = 1;
    this.stage.music.scene(['menu']);
    await this.enter(living, { text: this.text });
    hands.show(false);
    this.stage.view.render(0);
    this.state = 'menu';
    await fade(false);
  }

  /** Without a ticket from the scoreboard the run is played as usual, but not ranked. */
  async begin(run: Run, text: string, ticket?: string) {
    const { hands, kit } = this.stage;
    Object.assign(this, { run, text, ticket, room: -1, clock: 0, log: [], hardest: 0, peak: 0, stopped: undefined, spent: 0, quiet: 0, cleared: false, worth: 0 });
    if (run.share) this.worth = run.rooms.flatMap((id) => itemsOf(PLANS[id])).reduce((sum, id) => sum + priceOf(id), 0);
    const own = UNLOCKS.filter((u) => u.key && this.can(u.id));
    $('powers').textContent = own.map((u) => `${u.key} ${u.name}`).join('   ');
    for (const u of UNLOCKS) if (u.key) $(u.id).hidden = !own.includes(u);
    this.tally = tallyOf(run);
    this.tools = run.tools.map((i) => kit[i]);
    this.choose(this.tools.includes(kit[1]) ? kit[1] : this.tools[0]);
    this.hud.clear();
    this.hud.goals(this.tally);
    this.screen('playing');
    await this.next();
    hands.show(true);
  }

  /** Ends a shot from outside and gives the player their eyes back. */
  private cut() { this.film.stop(this.stage.view.camera); this.stage.player.still = false; }

  choose(tool?: Tool) {
    if (!tool || !this.tools.includes(tool) || this.film.kind) return;
    this.stage.hands.equip(tool);
    $('tool').textContent = tool.name;
  }

  /** The next room, or the same one as good as new. */
  private async next(again = false) {
    const run = this.run!, { physics, player, hands } = this.stage, { twists } = run;
    this.state = 'moving';
    if (!again) this.room++;
    $('fade').classList.toggle('white', again && saved.flashes);
    const id = run.rooms[this.room % run.rooms.length], plan = PLANS[id];
    this.stage.music.scene([id, run.mode, `${run.mode}-${this.room + 1}`]);
    await fade(true);
    this.pulsing = this.froze = 0;
    this.back = undefined;
    physics.world.gravity = this.gravity;
    physics.frail = twists.frail ?? 1;
    await this.enter(plan, { text: this.text, porcelain: twists.porcelain, dark: twists.dark, bounce: twists.bounce, slip: twists.ice ? 0.03 : undefined }, again ? { at: new Vector3().copy(player.body.translation() as Vector3), yaw: player.yaw } : undefined);
    if (this.run !== run) return;
    player.hold = twists.ice ? 0.13 : 1;
    this.log.push([Math.round(this.clock), 'room', this.room % run.rooms.length, '']);
    this.tally.add(this.log.at(-1)!);
    this.left = run.seconds;
    this.waited = 0;
    this.acted = false;
    if (run.mode === 'free') this.openWay(true);
    if (run.marked) this.level.tag(run.marked);
    hands.show(true);
    this.state = 'ready';
    if (!again) this.hud.say(plan.label, run.rooms.length === 1 ? MINIS.find((m) => m.id === run.mode)!.text : run.mode === 'free' ? 'No clock. The door leads to the next room.' : `Room ${this.room + 1} of ${run.rooms.length}. The clock starts with your first swing.`, 3.2);
    // The first frames of a new room are slow, so they pass in the dark.
    await new Promise((done) => setTimeout(done, 180));
    await fade(false);
    if (run.mode !== 'free' && this.room + 1 < run.rooms.length) void preload(PLANS[run.rooms[this.room + 1]]).catch(() => {});
  }

  // ---- powers, for Free Rage only

  private moon = false;
  private get gravity() { return { x: 0, y: this.run?.twists.gravity ?? (this.run?.mode === 'free' && this.moon ? -2.6 : -9.81), z: 0 }; }
  private can(id: string) { return this.run?.mode === 'free' && saved.lifetime >= UNLOCKS.find((u) => u.id === id)!.price; }
  private get loose() { return [...this.stage.physics.movers.values()].map((m) => m.body).filter((b) => b.isValid() && b.isDynamic()); }

  power(id: string) {
    const { physics, sound } = this.stage;
    if (!this.can(id) || !this.active || this.paused || this.film.kind) return;
    if (id === 'photo') this.shoot(true);
    if (id === 'freeze') this.freeze(!physics.frozen);
    if (id === 'rewind') this.rewind();
    if (id === 'moon') {
      this.moon = !this.moon;
      if (!this.pulsing) physics.world.gravity = this.gravity;
      for (const body of this.loose) body.wakeUp();
      this.hud.say(this.moon ? 'Low gravity' : 'Normal gravity', '', 1.2);
    }
    if (id === 'pulse' && !this.pulsing && !physics.frozen) {
      this.acted = true;
      this.pulsing = 1e-3;
      physics.world.gravity = { x: 0, y: 1.4, z: 0 };
      for (const body of this.loose) { body.wakeUp(); body.setAngvel(new Vector3().randomDirection().multiplyScalar(0.7), true); }
      sound.drop();
    }
  }

  /** Everything loose rises, hangs in the air, and is slammed down. */
  private pulse(h: number) {
    if (!this.pulsing) return;
    const { physics, sound, effects } = this.stage, before = this.pulsing, now = this.pulsing += h, past = (t: number) => before < t && now >= t;
    if (past(RISE)) physics.world.gravity = { x: 0, y: 0, z: 0 };
    if (now > RISE && now < HANG) for (const body of this.loose) if (body !== physics.carried) { const v = body.linvel(); body.setLinvel({ x: v.x * 0.94, y: v.y * 0.94, z: v.z * 0.94 }, true); }
    if (past(HANG)) {
      physics.world.gravity = { x: 0, y: -45, z: 0 };
      for (const body of this.loose) if (body !== physics.carried) { const v = body.linvel(); body.setLinvel({ x: v.x, y: -7, z: v.z }, true); physics.sent.set(body.handle, 'Gravity Pulse'); }
      sound.slam();
      effects.shake = 1;
    }
    if (now >= SLAM) { this.pulsing = 0; physics.world.gravity = this.gravity; }
  }

  private freeze(on: boolean) {
    const { physics, sound, effects } = this.stage;
    this.froze = 0;
    this.acted = true;
    if (on) { sound.drop(); this.hud.say('Time stands still', 'Hit and throw what you like. It all lands at once.', 2.4); } else { sound.slam(); effects.shake = 1; }
    physics.freeze(on);
  }

  private rewind() {
    const { physics, hands, sound } = this.stage;
    if (physics.frozen) physics.freeze(false);
    hands.reset();
    hands.show(false);
    this.state = 'moving';
    this.back = { move: this.level.rewinder(), age: 0 };
    this.hud.hint('');
    this.hud.say('Rewind', '', 1.8);
    sound.drop();
  }

  /** Photo Mode: the moment stands still and the camera goes around it. */
  shoot(on: boolean) {
    const { view, player, physics } = this.stage;
    if (on === !!this.photo) return;
    this.level.censor(on);
    this.paused = on;
    if (on) { this.photo = new Photo(view.camera, player.yaw, physics.room!); this.film.portrait(true, view.camera); } else { this.photo!.end(view.camera); this.photo = undefined; this.film.portrait(false, view.camera); }
    this.screen(on ? 'at-photo' : 'playing');
  }
  /** Draws once more first: a browser forgets the picture as soon as it has been shown. */
  snap() { const { view } = this.stage; view.render(0); return exportPicture(view.renderer.domElement, document.body.classList.contains('touch'), 'rage-room-photo.png'); }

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
    if (paid) { this.hud.pop(paid, label, at); this.quiet = 0; }
    if (paid < 0) this.hud.say('Not tagged', money(paid), 1);
    const done = this.tally.challenges.filter((c) => c.done);
    if (done.length > had) { this.hud.say('Challenge done', done.at(-1)!.rule.text, 1.8); this.stage.sound.chime(); }
    if (this.tally.challenges.length) this.hud.goals(this.tally);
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
    if (this.photo || (on && !this.active)) return;
    this.paused = on;
    if (this.run && this.state !== 'receipt') this.screen(on ? 'at-pause' : 'playing');
  }

  /** Ends the run and prints the bill. */
  finish() {
    const run = this.run;
    if (!run || this.state === 'receipt') return;
    this.state = 'receipt';
    this.paused = false;
    this.cut();
    const { score } = this.tally, before = saved.best[run.board] ?? 0, timed = !!run.share, result = timed ? Math.round(this.clock) : score, show = timed ? stopwatch : money;
    const record = timed ? this.cleared && (!before || result < before) : !!run.board && score > before, top = record ? result : before, lifetime = saved.lifetime + Math.max(0, score);
    const earned = UNLOCKS.filter((t) => saved.lifetime < t.price && lifetime >= t.price);
    // Yesterday's daily boards are closed, so only today's is kept.
    const best = Object.fromEntries(Object.entries(saved.best).filter(([board]) => !board.startsWith('daily-') || board === run.board));
    if (top) best[run.board] = top;
    save({ lifetime, best, skins: [...saved.skins, ...earned.filter((u) => u.skin).map((u) => u.id)] });
    this.stage.wear();
    const visited = [...new Set(this.log.filter((e) => e[1] === 'room').map((e) => PLANS[run.rooms[e[2] as number]].label))];
    const canvas = drawReceipt({ run, tally: this.tally, rooms: visited, seconds: this.clock / 1000, hardest: this.hardest, peak: this.peak, clock: this.stopped, best: top ? show(top) : '', record, cleared: this.cleared ? stopwatch(this.clock) : undefined });
    $('paper').replaceChildren(canvas);
    $('total').replaceChildren(Object.assign(document.createElement('b'), { textContent: this.cleared ? stopwatch(this.clock) : money(score) }), document.createElement('br'),
      `${earned.length ? `Unlocked: ${earned.map((t) => t.name).join(', ')}. ` : ''}${record ? 'New personal best' : top ? `Personal best ${show(top)}` : timed ? 'The room was not cleared, so there is no time' : `${money(lifetime)} of damage so far`}`);
    void this.rank(run);
    this.screen('receipt');
    this.stage.hands.show(false);
    document.exitPointerLock?.();
    this.print(canvas);
    $('keep').onclick = () => exportPicture(canvas, document.body.classList.contains('touch'));
    $('again').focus({ preventScroll: true });
  }

  /** Sends the run off and shows where it lands. */
  private async rank(run: Run) {
    const show = (big: string, small: string) => $('rank').replaceChildren(...(big ? [Object.assign(document.createElement('b'), { textContent: big })] : []), small);
    if (run.mode !== 'ranked' && run.mode !== 'daily') { show('', ''); return; }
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
    if (this.photo) { this.photo.frame(dt, camera, player.intent); view.render(dt); return; }
    if (this.paused || !this.level) return;
    if (this.back) { this.unsmash(dt); return; }
    if (this.active) this.rules(dt);
    this.hitPause = Math.max(0, this.hitPause - dt);
    const raging = this.active && this.tally.raging(this.clock);
    const { film } = this, shot = !!film.kind;
    this.slow += ((shot ? film.slow : raging ? SLOW : 1) - this.slow) * (1 - Math.exp(-dt * (shot ? 24 : 9)));
    if (Math.abs(this.slow - 1) < 0.01) this.slow = 1;
    sound.slow = this.slow;
    const held = this.hitPause > 0, { frozen } = physics, pace = frozen ? 0 : dt * (held ? 0.1 : this.slow), playing = this.active;
    physics.timeScale = held ? 0 : this.slow;
    // In slow motion the player keeps most of their own speed.
    const own = shot ? 1 : 1 + (1 / this.slow - 1) * 0.8;
    physics.update(dt, (h) => {
      if (!frozen) { this.level.step(h); this.pulse(h); }
      if (!playing) return;
      player.step(h * own);
      player.view(camera, h * own);
      hands.lean();
      hands.step(h * own);
    });
    if (playing) {
      player.view(camera, 0);
      hands.lean();
      hands.view(dt * (film.kind ? film.slow : 1), held);
      if (film.kind && !film.frame(dt, camera)) { this.cut(); player.view(camera, 0); hands.lean(); hands.view(0, held); }
      $('aim').style.setProperty('--ring', String(hands.sweet));
      $('aim').classList.toggle('sweet', hands.sweet === 2);
    } else this.drift(dt);
    this.level.update(pace);
    effects.steady = film.kind ? 0.25 : 1;
    effects.update(pace, camera);
    sound.listen(camera);
    if (playing) { this.hud.frame(dt, camera); this.look(dt); }
    view.render(dt);
    view.adapt(dt);
  }

  private rules(dt: number) {
    const { sound, player } = this.stage, run = this.run!;
    // The clock stands still while the player is shown from outside.
    if (this.film.kind) return;
    this.waited += dt;
    this.quiet += dt;
    if (this.stage.physics.frozen && (this.froze += dt) > LONGEST_FREEZE) this.freeze(false);
    this.peak = Math.max(this.peak, this.stage.music.energy);
    $('rage').style.transform = `translateX(-50%) scale(${saved.flashes ? 1 + this.stage.music.pulse * 0.07 : 1})`;
    if (this.state === 'ready' && (this.acted || this.waited > 5)) this.state = 'play';
    if (this.state === 'play') {
      this.clock += dt * 1000;
      this.left -= dt;
      this.tally.lapse(Math.round(this.clock)); // in whole milliseconds, like the log the scoreboard replays
      const tick = Math.ceil(this.left);
      if (tick <= 10 && tick > 0 && tick !== this.lastTick) { this.lastTick = tick; sound.tick(tick <= 3); }
      if (this.left <= 0) this.timeUp(); else this.task();
    }
    if (this.state === 'over') {
      if (this.room + 1 >= run.rooms.length) { if (this.waited > 2.6) { this.finish(); return; } } else if (this.level.left(player.body.translation()) || this.waited > WALK_OUT) { void this.next(); return; }
    }
    if (run.mode === 'free' && this.active && this.level.left(player.body.translation())) { void this.next(); return; }
    const left = this.state === 'over' ? 0 : this.left, blows = run.swings && Math.max(0, run.swings - this.spent);
    this.hud.update(this.tally, this.clock, blows !== undefined ? String(blows) : run.share ? stopwatch(this.clock) : Number.isFinite(left) ? String(Math.max(0, Math.ceil(left))) : '', blows !== undefined ? blows <= 2 : left <= 10);
  }

  /** Mini-challenges: says what is left to do, and ends once it is done. */
  private task() {
    const { swings, marked, share } = this.run!;
    if (swings) {
      this.hud.task('Blows left at the top. Kicks, throws and balls count too.');
      if (this.spent >= swings && this.quiet > CALM) this.timeUp('Out of blows');
    }
    if (marked) { const { tagged } = this.level; this.hud.task(`${tagged} red ${tagged === 1 ? 'tag' : 'tags'} left. Anything else costs you.`); if (!tagged) this.timeUp('All tags gone'); }
    if (share) {
      const part = this.tally.worth / this.worth;
      this.hud.task(`${Math.floor(part * 100)}% of the room's value gone. ${share * 100}% clears it.`);
      if (part >= share) { this.cleared = true; this.timeUp('Cleared'); }
    }
  }

  /** Plays the damage backwards, then swaps in a new room behind a flash. */
  private unsmash(dt: number) {
    const { view, effects } = this.stage, back = this.back!, before = back.age;
    back.age += dt / REWIND;
    back.move(Math.min(1, back.age));
    effects.update(0, view.camera);
    view.render(dt);
    if (before < 1 && back.age >= 1) void this.next(true);
  }

  private timeUp(words = 'Time') {
    this.state = 'over';
    this.waited = 0;
    this.tally.rageUntil = -1;
    this.stage.sound.bell();
    const last = this.room + 1 >= this.run!.rooms.length;
    this.hud.say(words, last ? (this.cleared ? stopwatch(this.clock) : money(this.tally.score)) : 'The door is open. Next room.', 3);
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
