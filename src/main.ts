import { DefaultLoadingManager, type Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import * as api from './api.ts';
import { asset, ASSETS, loadModel, loadSurface } from './assets.ts';
import { Music } from './audio.ts';
import { Effects } from './effects.ts';
import { Game } from './game.ts';
import { Lights, preload } from './level.ts';
import { Marks } from './marks.ts';
import { daily, free, type Run, ranked, ROOMS, TOYS } from './modes.ts';
import { loadPhysics, Physics } from './physics.ts';
import { Player } from './player.ts';
import { money } from './receipt.ts';
import { View } from './render.ts';
import { save, saved } from './save.ts';
import { PLANS } from './rooms/index.ts';
import { Sound } from './sound.ts';
import { Hands, type Tool } from './tools.ts';
import { touchControls } from './touch.ts';
import { $, place } from './ui.ts';

const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
document.body.classList.toggle('touch', touch);

/** Moves a tool so the right hand's grip is the origin and its striking side faces +X. */
function grip({ model }: { model: Group }, height: number, turn = 0) {
  model.traverse((o) => { if (o instanceof Mesh) { o.geometry.rotateY(turn).translate(0, -height, 0); o.receiveShadow = true; o.frustumCulled = false; } });
  return model;
}

async function makeKit(): Promise<Tool[]> {
  const [bat, crowbar, sledge, axe, katana, mallet, cannon] = await Promise.all(['bat', 'crowbar', 'sledgehammer', 'axe', 'katana', 'mallet', 'launcher'].map((n) => loadModel(n)));
  // Its bright yellow handle would glow this close to a lamp.
  sledge.model.traverse((o) => { if (o instanceof Mesh) o.material.color.setScalar(0.62); });
  return [
    { name: 'Fists', mass: 3.5, speed: 8.5, time: 0.24, length: 0, half: 0, size: 0.06, smear: 0 },
    { name: 'Baseball bat', model: grip(bat, -0.1), mass: 1.1, speed: 22, time: 0.27, length: 0.58, half: 0.17, size: 0.035, left: 0.095, smear: 0xb98a5a },
    { name: 'Crowbar', model: grip(crowbar, -0.2, Math.PI / 2), mass: 2.2, speed: 16, time: 0.27, length: 0.4, half: 0.06, size: 0.03, bonus: { wood: 1.5, plastic: 1.4, metal: 2.2 }, smear: 0x8a8178 },
    { name: 'Sledgehammer', model: grip(sledge, -0.4), mass: 5, speed: 13, time: 0.42, length: 0.61, half: 0.02, size: 0.065, left: 0.24, smear: 0x9a968f },
    { name: 'Axe', model: grip(axe, -0.05, Math.PI / 2), mass: 2.4, speed: 16, time: 0.33, length: 0.39, half: 0.04, size: 0.03, left: 0.12, blade: true, bonus: { wood: 2 }, smear: 0xa39a90 },
    { name: 'Katana', model: grip(katana, -0.075, Math.PI), mass: 1.2, speed: 25, time: 0.21, length: 0.5, half: 0.24, size: 0.012, left: 0.13, blade: true, smear: 0xdfe6ee },
    { name: 'Giant mallet', model: grip(mallet, 0.3), mass: 11, speed: 12, time: 0.5, length: 0.65, half: 0.02, size: 0.155, left: 0.24, smear: 0xb5643c },
    { name: 'Bowling cannon', model: grip(cannon, 0), mass: 7, speed: 0, time: 0.4, length: 0.4, half: 0, size: 0.1, left: -0.26, shot: true, smear: 0 },
  ];
}

async function main() {
  let most = 0;
  DefaultLoadingManager.onProgress = (_, done, all) => {
    most = Math.max(most, done / all);
    if ($<HTMLButtonElement>('ranked').disabled) $('ranked-info').textContent = most < 1 ? `Loading the room, ${Math.round(most * 100)}%` : 'Setting up the room';
  };
  // Everything the first room needs is asked for at once, not after the physics engine. A failure shows up below, where it is used.
  const tools = makeKit();
  void Promise.all([tools, preload(PLANS.living), loadModel('hands'), ...['brown_leather', 'denim_fabric', 'marks'].map(loadSurface)]).catch(() => {});
  await loadPhysics();
  const physics = new Physics();
  if (touch) physics.maxBodies = 160;
  const view = new View($('view'), touch ? 'medium' : 'high'), { scene, camera } = view, sound = new Sound(), music = new Music(sound.context, sound.out);
  const [kit, limbs, leather, denim, marks] = await Promise.all([tools, loadModel('hands'), loadSurface('brown_leather'), loadSurface('denim_fabric'), Marks.load(scene, physics)]);
  const effects = new Effects(scene, physics, marks, touch ? 0.45 : 1);
  effects.onArc = (at) => sound.play('spark-break', at, 0.5);
  const lights = new Lights(scene, touch ? 3 : 4, touch ? 1024 : 2048), player = new Player(physics);
  const limb = (name: string, look: Awaited<ReturnType<typeof loadSurface>>, color: number) => {
    const mesh = limbs.model.getObjectByName(name) as Mesh;
    mesh.material = new MeshStandardMaterial({ ...look, color, envMapIntensity: 1.9 });
    return mesh;
  };
  const hands = new Hands(kit[1], { glove: limb('glove', leather, 0xe0cdb8), fist: limb('fist', leather, 0xe0cdb8), sleeve: limb('sleeve', denim, 0x767d8e), boot: limb('boot', leather, 0x6b5a50) }, physics, player, camera);
  const game = new Game({ view, physics, effects, marks, sound, music, lights, player, hands, kit });

  hands.onStrike = ({ point, direction, energy, target, broke: smashed, stopped, tool }) => {
    const { floor } = physics.room!, onFloor = point.y < 0.05, kind = target?.kind ?? (onFloor ? floor : 'plaster');
    if (!smashed) {
      sound.play(kind, point, Math.min(1, 0.25 + energy / 300));
      effects.burst(kind, point, direction.clone().negate(), 0.2 + energy / 900);
    }
    if (tool.model && tool.mass > 2 && (kind === 'metal' || tool.blade && !target)) effects.burst('metal', point, direction.clone().negate(), 0.5);
    if (!target || (!smashed && target.body.isFixed() && kind === 'plaster')) {
      effects.burst('dust', point, direction.clone().negate(), 0.3 + energy / 500);
      if (onFloor && floor === 'wood') marks.add('gouge', point, 0.14 + energy / 1800);
      else if (!onFloor || floor === 'stone') marks.add(energy > 150 && !tool.blade ? 'crater' : 'crack', point, 0.28 + energy / 700);
    }
    if (energy > 60) sound.thump(point, energy / 380);
    const local = direction.clone().transformDirection(camera.matrixWorldInverse), force = Math.min(1, energy / 420) * (stopped ? 1.3 : 0.6);
    effects.jolt(local.x, local.y, force * 2.2);
    game.feel(energy, point);
    game.struck(energy, 0.012 + Math.min(1, energy / 400) * 0.033 * (stopped || smashed ? 1 : 0.4));
  };
  hands.onShoot = (from, along) => { game.level.fire(from, along); effects.jolt(0, 1, 2.4); game.struck(0, 0); };
  physics.onImpact = ({ point, energy, kinds }) => {
    for (const kind of kinds) {
      sound.play(kind, point, Math.min(0.7, Math.sqrt(energy) * 0.16), 1.25 - Math.min(0.4, energy / 40));
      if (energy > 3) effects.burst(kind, point, new Vector3(0, 0.5, 0), Math.min(0.5, energy / 45));
    }
    if (energy > 12) { effects.burst('dust', point, new Vector3(0, 0.3, 0), Math.min(0.8, energy / 60)); sound.thump(point, energy / 160); }
    if (energy > 16) marks.add(point.y < 0.05 && physics.room!.floor === 'wood' ? 'gouge' : 'crack', point, 0.08 + Math.min(0.25, energy / 400));
  };

  // ---- controls

  const canvas = view.renderer.domElement, edge = { x: 0, y: 0 };
  /** Set where the browser will not hand over the mouse, as inside other apps. Then the free cursor steers, and turns on at the edges. */
  let loose = false;
  const locked = () => loose || document.pointerLockElement === canvas;
  /** Takes the mouse, or the whole screen on a phone. Browsers refuse the mouse for a second after Esc, hence the second try. */
  const capture = async () => {
    void sound.context.resume();
    music.wake();
    if (touch) {
      // iPhones allow neither of these; the page asks for landscape instead.
      await document.documentElement.requestFullscreen?.().catch(() => {});
      await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => {});
      return;
    }
    loose = false;
    for (const wait of [0, 1400]) {
      if (wait) await new Promise((done) => setTimeout(done, wait));
      try { await canvas.requestPointerLock(); return; } catch { /* tried again below */ }
    }
    loose = true;
  };
  const nextTool = () => game.choose(game.tools[(game.tools.indexOf(hands.tool) + 1) % game.tools.length]);
  if (touch) touchControls(player, hands, { nextTool, rage: () => game.rage(), pause: () => game.pause(true) });

  const keys = new Set<string>(), { intent } = player;
  const readKeys = () => {
    const on = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
    intent.x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    intent.z = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
    intent.run = !!on('ShiftLeft', 'ShiftRight');
    intent.jump = !!on('Space');
    intent.crouch = !!on('KeyC');
  };
  const playing = () => game.active && !game.paused;
  addEventListener('keydown', (e) => {
    if (!playing()) return;
    if (e.code === 'Escape' && loose) game.pause(true);
    keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyF') hands.kick();
      if (e.code === 'KeyE') hands.grab();
      if (e.code === 'KeyR') game.rage();
      if (e.code === 'KeyG') game.toggleMoon();
      game.choose(kit[Number(e.key) - 1]);
    }
    readKeys();
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); readKeys(); });
  addEventListener('blur', () => { keys.clear(); readKeys(); });
  addEventListener('mousemove', (e) => {
    const past = (at: number, size: number) => { const n = (at / size) * 2 - 1; return Math.sign(n) * Math.max(0, Math.abs(n) - 0.75) * 4; };
    edge.x = past(e.clientX, innerWidth);
    edge.y = past(e.clientY, innerHeight);
    if (!locked() || !playing()) return;
    const dx = e.movementX * 0.0021, dy = e.movementY * 0.0021;
    player.look(dx, dy);
    hands.aim(dx, dy);
  });
  document.addEventListener('mouseleave', () => { edge.x = edge.y = 0; });
  addEventListener('mousedown', (e) => { if (!locked() || !playing()) return; if (e.button === 0) hands.press(); if (e.button === 2) hands.grab(); });
  addEventListener('mouseup', (e) => { if (e.button === 0 && locked()) hands.release(); });
  addEventListener('wheel', (e) => { if (locked() && playing() && Math.abs(e.deltaY) > 4) nextTool(); }, { passive: true });
  addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', () => { if (!touch && !locked()) game.pause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { game.pause(true); music.sleep(); } else music.wake(); });
  addEventListener('click', () => { void sound.context.resume(); music.wake(); });

  // ---- menus

  const name = $<HTMLInputElement>('name'), text = $<HTMLInputElement>('text');
  name.value = saved.name;
  let ranks: NonNullable<Awaited<ReturnType<typeof api.mine>>> = {};
  /** Fetches the rank, which moves as others play, and any better score from another device. */
  const refresh = async () => {
    await api.flush();
    ranks = await api.mine() ?? {};
    save({ best: { ...saved.best, ...Object.fromEntries(Object.entries(ranks).filter(([board, s]) => s && s.best > (saved.best[board] ?? 0)).map(([board, s]) => [board, s!.best])) } });
    showMenu();
  };
  const showMenu = () => {
    const today = daily(), best = (board: string) => (saved.best[board] ? ` Your best: ${money(saved.best[board])}${ranks[board] ? `, ${place(ranks[board])}` : ''}.` : '');
    $('ranked-info').textContent = `Three rooms, 60 seconds each.${best('sprint-1')}`;
    $('daily-info').textContent = `Today: ${today.modifiers.map((m) => m.name).join(', ')}.${best(today.board)}`;
    const next = TOYS.find((t) => saved.lifetime < t.price);
    $('free-info').textContent = `No clock. ${next ? `${next.name} at ${money(next.price)} of lifetime damage (${money(saved.lifetime)} so far).` : `Everything unlocked. ${touch ? 'Switch gravity from the pause screen.' : 'G switches gravity.'}`}`;
  };
  type Start = (pass?: api.Ticket) => Run;
  let last: [Start, ('ranked' | 'daily')?] | undefined, starting = false;
  const play = async (make: Start, mode?: 'ranked' | 'daily') => {
    if (starting) return;
    save({ name: name.value.trim() });
    if (!saved.name) { $('oops').textContent = 'Type a name first. Other players never see it.'; name.focus(); return; }
    $('oops').textContent = '';
    last = [make, mode];
    starting = true;
    try {
      await Promise.all([capture(), (async () => {
        const pass = mode && await api.ticket(mode);
        await game.begin(make(pass), text.value.trim(), pass?.ticket);
      })()]);
    } finally { starting = false; }
    if (!touch && !locked()) game.pause(true);
  };
  $('ranked').onclick = () => play((pass) => ranked(pass?.seed ?? crypto.randomUUID()), 'ranked');
  $('daily').onclick = () => play((pass) => daily(pass?.board.slice('daily-'.length)), 'daily');
  $('rooms').replaceChildren(...ROOMS.map((id) => Object.assign(document.createElement('button'), { textContent: PLANS[id].label, disabled: true, onclick: () => play(() => free(id, saved.lifetime)) })));
  $('resume').onclick = async () => {
    $('resume').textContent = 'One moment';
    await capture();
    $('resume').textContent = 'Keep smashing';
    game.pause(false);
  };
  $('gravity').onclick = () => { game.toggleMoon(); $('resume').click(); };
  $('finish').onclick = () => game.finish();
  const home = async () => { await game.menu(); showMenu(); void refresh(); };
  $('quit').onclick = $('home').onclick = home;
  $('again').onclick = () => last && play(...last);
  addEventListener('online', () => void refresh());

  const data = $<HTMLDialogElement>('data'), code = $<HTMLInputElement>('code'), paste = $<HTMLInputElement>('paste'), tell = (words: string) => { $('told').textContent = words; };
  let sure = false;
  const ask = (on: boolean) => { sure = on; $('erase').textContent = on ? 'Press again to delete everything' : 'Delete my data'; };
  $('privacy').onclick = () => { code.value = api.saveCode(); tell(''); ask(false); data.showModal(); };
  $('shut').onclick = () => data.close();
  $('copy').onclick = async () => {
    code.select();
    try { await navigator.clipboard.writeText(code.value); tell('Copied.'); } catch { tell('Select the code and copy it yourself: this browser does not allow it here.'); }
  };
  $('use').onclick = async () => {
    if (!api.restore(paste.value)) { tell('That is not a save code. It starts with RAGE-.'); return; }
    paste.value = '';
    code.value = api.saveCode();
    tell('Code accepted. Your unlocks are back.');
    await refresh();
  };
  $('erase').onclick = async () => {
    if (!sure) { ask(true); tell('This deletes your name, scores and unlocks for good.'); return; }
    ask(false);
    try { await api.forget(); } catch { tell('The scoreboard could not be reached, so nothing was deleted. Try again later.'); return; }
    ranks = {};
    name.value = code.value = '';
    showMenu();
    tell('Deleted.');
  };

  const setting = (id: 'volume' | 'music' | 'shake' | 'flashes', apply: () => void) => {
    const input = $<HTMLInputElement>(id), box = input.type === 'checkbox';
    if (box) input.checked = saved[id] as boolean; else input.value = String(saved[id]);
    input.oninput = () => { save({ [id]: box ? input.checked : Number(input.value) }); apply(); };
    apply();
  };
  setting('volume', () => { sound.master.gain.value = saved.volume; });
  setting('music', () => { music.volume.gain.value = saved.music; });
  const track = $<HTMLSelectElement>('track'), language = $<HTMLSelectElement>('language'), names = new Intl.DisplayNames(['en'], { type: 'language' });
  const nameOf = (code: string) => ({ zxx: 'Instrumental', mul: 'Mixed' })[code] ?? names.of(code) ?? code;
  Object.assign(music, { choice: saved.track, language: saved.language });
  music.onChange = () => {
    const { list, now, choice, tracks } = music, codes = [...new Set(tracks.flatMap((t) => t.languages))];
    track.replaceChildren(...[['auto', 'Match the room'], ['shuffle', 'Shuffle'], ['off', 'Music off'], ...list.map((t) => [t.id, t.title])].map(([id, title]) => new Option(id === choice && now && (id === 'auto' || id === 'shuffle') ? `${title}: ${now.title}` : title, id, false, id === choice)));
    language.replaceChildren(new Option('Any language', ''), ...codes.map((c) => new Option(nameOf(c), c, false, c === music.language)));
    language.hidden = codes.length < 2;
    save({ track: now?.own ? 'auto' : choice });
  };
  track.onchange = () => music.choose(track.value);
  language.onchange = () => { save({ language: music.language = language.value }); music.choose(music.choice === 'off' ? 'off' : 'auto'); };
  $('prev').onclick = () => music.next(-1);
  $('next').onclick = () => music.next();
  $<HTMLInputElement>('own').onchange = (e) => { const input = e.target as HTMLInputElement; music.add(input.files ?? []); input.value = ''; };
  setting('shake', () => { effects.shaking = saved.shake; });
  setting('flashes', () => { effects.flashing = saved.flashes; });
  // The same settings can be changed while paused.
  new MutationObserver(() => { const place = document.body.classList.contains('at-pause') ? $('pause') : $('menu'); if ($('settings').parentElement !== place) place.insertBefore($('settings'), place === $('menu') ? $('note') : null); }).observe(document.body, { attributeFilter: ['class'] });

  api.connect(ASSETS);
  await home();
  let before = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - before) / 1000);
    before = now;
    if (loose && playing()) player.look(edge.x * dt * 2.6, edge.y * dt * 1.6);
    game.frame(dt);
  };
  view.renderer.setAnimationLoop(frame);
  void sound.prepare();
  // Songs only start loading once the first room can be played.
  music.load(asset).catch((err) => { console.warn(err); music.onChange(); });
  document.querySelectorAll<HTMLButtonElement>('#menu button').forEach((b) => (b.disabled = false));
  if (import.meta.env.DEV) Object.assign(window, { rage: { marks, physics, view, player, hands, effects, sound, music, kit, frame, game, runs: { ranked, daily, free }, get level() { return game.level; }, get props() { return game.level.props; } } });
}

main().catch((err) => { console.error(err); $('oops').textContent = 'The room could not load. Check your connection and refresh the page.'; });
