/**
 * Scripted player for checking the real game. With `npm run dev` running, in the browser console:
 *   const { start } = await import('/test/play.ts'); const play = start(); play.aim(); play.smash(); play.walk(); play.report();
 */
type Game = any;

export function start(draw = false) {
  const { game } = (window as Game).rage;
  const R: Game = (window as Game).rage;
  R.view.renderer.setAnimationLoop(null);
  R.view.adapt = () => {};
  const render = R.view.render;
  const drawing = (on: boolean) => { R.view.render = on ? render : () => {}; };
  drawing(draw);
  let time = performance.now(), frames = 0, sunk = 0, deepest = 0, fastest = 0;
  let worst: unknown = null;
  const swings: Record<string, string> = {};
  const { player: P, hands, physics, kit } = R;
  /** Starts a run without the menu: a mode, or a room for Free Rage. */
  const begin = async (what: string, text = '') => { const { ranked, daily, free } = R.runs; await game.begin(what === 'ranked' ? ranked('test') : what === 'daily' ? daily() : free(what, 1e6), text); go(0.1); };

  const go = (seconds: number) => {
    // A hidden browser tab pauses the game; the script plays on.
    if (game.paused) game.pause(false);
    for (let t = 0; t < seconds; t += 1 / 60) {
      R.frame(time += 1000 / 60);
      frames++;
      for (const { body } of physics.movers.values()) {
        const p = body.worldCom(), v = body.linvel(), speed = Math.hypot(v.x, v.y, v.z);
        const { max, openings } = physics.room, away = openings.some((o: Game) => p.x > o.min.x && p.x < o.max.x && p.z > o.min.z && p.z < o.max.z);
        const depth = away ? 0 : Math.max(Math.abs(p.x) - max.x, Math.abs(p.z) - max.z, -p.y, p.y - max.y);
        fastest = Math.max(fastest, speed);
        if (depth > 0.03) sunk++;
        if (depth > deepest) { deepest = depth; worst = { at: [p.x, p.y, p.z].map((n) => +n.toFixed(2)), speed: +speed.toFixed(1), mass: +body.mass().toFixed(3), frame: frames }; }
      }
    }
  };
  const stand = (x: number, z: number) => {
    const { max } = physics.room, at = { x: Math.max(0.4 - max.x, Math.min(max.x - 0.4, x)), y: 0.9, z: Math.max(0.4 - max.z, Math.min(max.z - 0.4, z)) };
    P.body.setTranslation(at, true);
    P.body.setNextKinematicTranslation(at);
    go(0.35);
  };
  const look = (x: number, y: number, z: number) => {
    const c = R.view.camera.position;
    P.yaw = Math.atan2(c.x - x, c.z - z);
    P.pitch = Math.atan2(y - c.y, Math.hypot(x - c.x, z - c.z));
    go(0.05);
  };
  const swing = (angle: number) => {
    hands.press();
    go(0.45);
    hands.flick.set(Math.cos(angle), Math.sin(angle));
    hands.release();
    go(0.8);
  };
  const largest = (prop: Game) => prop.chunks.reduce((a: Game, b: Game) => (b.pieces.length > a.pieces.length ? b : a));

  /** Hits every object until only scraps are left, and notes how many swings that took. */
  const smash = (tool = 2, list = R.props) => {
    hands.equip(kit[tool]);
    list.forEach((prop: Game, index: number) => {
      const total = prop.type.hulls.length, left: number[] = [];
      while (left.length < 14 && largest(prop).pieces.length > Math.max(2, total * 0.15)) {
        const n = left.length, g = largest(prop).body.worldCom();
        stand(g.x + Math.sin(n * 2.4) * 0.9, g.z + Math.cos(n * 2.4) * 0.9);
        const at = largest(prop).body.worldCom();
        look(at.x, at.y, at.z);
        swing(n * 1.7);
        left.push(largest(prop).pieces.length);
      }
      swings[`${prop.type.id}#${index} ${kit[tool].name}`] = `${left.length} swings: ${[total, ...left].join(' > ')}`;
    });
  };
  /** Runs and jumps in changing directions through whatever is lying around. */
  const walk = (seconds = 20) => {
    let past = 0, low = 9;
    for (let i = 0; i * 0.4 < seconds; i++) {
      P.yaw = i * 2.1;
      Object.assign(P.intent, { z: -1, run: true, jump: i % 7 === 0 });
      go(0.4);
      const p = P.body.translation();
      past = Math.max(past, Math.abs(p.x) - physics.room.max.x + 0.28, Math.abs(p.z) - physics.room.max.z + 0.28);
      low = Math.min(low, P.feet);
    }
    Object.assign(P.intent, { z: 0, run: false, jump: false });
    return { pastWall: +past.toFixed(3), lowestFeet: +low.toFixed(3) };
  };
  /** Swings every tool at things from several distances and directions, and lists the swings that touched nothing. */
  const aim = (rounds = 3) => {
    const strike = hands.onStrike, missed: string[] = [];
    let hits = 0, total = 0, empty = 0;
    hands.onStrike = (s: unknown) => { hits++; strike(s); };
    for (let round = 0; round < rounds; round++) for (const tool of kit) for (const far of [0.65, 0.95, 1.3]) for (const [x, y] of [[0, 0], [1, 0], [-1, -0.1], [0, -1]]) {
      const parts = R.props.flatMap((prop: Game) => prop.chunks.filter((c: Game) => c.pieces.length > 5).map((c: Game) => ({ prop, body: c.body })));
      if (!parts.length) break;
      const { prop, body } = parts[total % parts.length], g = body.worldCom();
      hands.equip(tool);
      stand(g.x + Math.sin(total * 2.4) * far, g.z + Math.cos(total * 2.4) * far);
      look(g.x, g.y, g.z);
      hands.press();
      go(0.4);
      hits = 0;
      const inReach = !!hands.aimedAt;
      hands.flick.set(x, y);
      hands.release();
      go(0.6);
      total++;
      if (!inReach) empty++;
      else if (!hits) missed.push(`${tool.name} (${x}, ${y}) at ${prop.type.id}`);
    }
    hands.onStrike = strike;
    return { total, outOfReach: empty, missed };
  };
  /** How far a door or drawer has moved from shut: radians or metres. */
  const opened = (leaf: Game) => { const { joint: j } = leaf, a = j.body1(), b = j.body2(), q = (r: Game) => 2 * Math.atan2(r.y, r.w), p = a.translation(), o = b.translation(); return leaf.soft ? Math.hypot(p.x - o.x, p.z - o.z) : Math.abs(Math.atan2(Math.sin(q(b.rotation()) - q(a.rotation())), Math.cos(q(b.rotation()) - q(a.rotation())))); };
  /** Opens and shuts everything in the room by looking at it and pressing grab, as a player would. */
  const fixtures = () => R.level.leaves.map((leaf: Game) => {
    const shut = opened(leaf), { type, body } = leaf.prop, t = body.translation(), q = body.rotation(), sin = 2 * (q.x * q.z + q.w * q.y), cos = 1 - 2 * (q.x * q.x + q.y * q.y);
    // Middle of the front face, turned into the room.
    const hull = type.hulls.flatMap((h: Float32Array) => [...h]), range = [0, 1, 2].map((k) => { const v = hull.filter((_: number, i: number) => i % 3 === k); return [Math.min(...v), Math.max(...v)]; });
    const [x, y, z] = [(range[0][0] + range[0][1]) / 2, (range[1][0] + range[1][1]) / 2, range[2][1]], c = { x: t.x + x * cos + z * sin, y: t.y + y, z: t.z - x * sin + z * cos };
    stand(c.x + sin * 0.9, c.z + cos * 0.9);
    look(c.x, c.y, c.z);
    const hint = hands.facing().body === body, was = leaf.open;
    hands.grab();
    const held = !!hands.held;
    if (held) hands.drop();
    go(1.3);
    const after = opened(leaf);
    if (leaf.open !== was) { R.level.toggle(leaf); go(1.3); }
    return [type.id, leaf.locked ? 'locked' : '', `seen ${hint}`, held ? 'PICKED UP' : '', `${shut.toFixed(2)} > ${after.toFixed(2)} > ${opened(leaf).toFixed(2)} of ${leaf.far}`].filter(Boolean).join(', ');
  });
  /** Swings a tool at a spot from a little way off. */
  const hitAt = (tool: number, at: [number, number, number], from: [number, number]) => { hands.equip(kit[tool]); stand(...from); look(...at); swing(0); };
  /** Plays a whole run the way a person would: smash whatever is left, use rage when it is ready, leave by the door. */
  const play = async (what: string, tool = 3, seconds = 260) => {
    const rooms: Game[] = [], begun = performance.now(), start = time;
    let n = 0, seen: Game = null;
    await begin(what, 'MONDAY');
    game.choose(kit[tool]);
    while (game.state !== 'receipt' && time - start < seconds * 1000 && performance.now() - begun < 50_000) {
      if (game.state === 'moving') { await new Promise((done) => setTimeout(done, 50)); continue; }
      if (seen !== game.level) { seen = game.level; n = 0; rooms.push({ room: seen.plan?.label, score: game.tally.score }); }
      if (game.state === 'over') {
        const e = game.level.shell.exit?.end, c = P.body.translation();
        if (e) { P.yaw = Math.atan2(c.x - e.x, c.z - e.z); P.intent.z = -1; }
        go(0.5);
        P.intent.z = 0;
        continue;
      }
      if (game.tally.meter >= 1) game.rage();
      const list = R.props.filter((p: Game) => p.body.isValid()), prop = list[n++ * 7 % list.length], c = largest(prop).body?.isValid?.() ? largest(prop).body.worldCom() : prop.body.worldCom();
      stand(c.x + Math.sin(n) * 0.9, c.z + Math.cos(n) * 0.9);
      if (!game.active) continue;
      look(c.x, c.y, c.z);
      swing(n);
      await 0;
    }
    return { state: game.state, rooms, score: game.tally.score, entries: game.log.length, longest: game.tally.longest, rages: game.log.filter((e: Game) => e[1] === 'rage').length, goals: game.tally.challenges.map((c: Game) => `${c.rule.id} ${c.have}/${c.rule.goal}`), played: Math.round((time - start) / 1000), took: Math.round((performance.now() - begun) / 1000) };
  };
  /** Plays in real time and measures the gaps between frames, which is what a player feels. */
  const pace = (seconds: number, tool = 3) => new Promise((done) => {
    drawing(true);
    const list = R.props.filter((q: Game) => q.body.isValid()), gaps: number[] = [], work: number[] = [], begun = performance.now();
    let last = begun, next = begun, n = 0, down = 0;
    hands.equip(kit[tool]);
    const tick = (now: number) => {
      const gap = now - last;
      gaps.push(gap);
      last = now;
      if (now > next) {
        const g = list[n++ % list.length].body, { max } = physics.room;
        next = now + 850;
        if (g.isValid()) {
          const c = g.worldCom(), at = { x: Math.max(0.4 - max.x, Math.min(max.x - 0.4, c.x + Math.sin(n * 2.4) * 0.9)), y: 0.9, z: Math.max(0.4 - max.z, Math.min(max.z - 0.4, c.z + Math.cos(n * 2.4) * 0.9)) };
          P.body.setTranslation(at, true);
          P.body.setNextKinematicTranslation(at);
          P.yaw = Math.atan2(at.x - c.x, at.z - c.z);
          P.pitch = Math.atan2(c.y - 1.6, Math.hypot(at.x - c.x, at.z - c.z));
          hands.press();
          down = now;
        }
      }
      if (down && now > down + 380) { hands.flick.set(Math.cos(n), Math.sin(n)); hands.release(); down = 0; }
      const from = performance.now();
      R.frame(time += gap);
      work.push(performance.now() - from);
      if (now - begun < seconds * 1000) { requestAnimationFrame(tick); return; }
      drawing(draw);
      const sorted = gaps.slice(2).sort((a, b) => a - b), share = (q: number) => +sorted[Math.floor((sorted.length - 1) * q)].toFixed(1);
      done({ work: work.sort((a, b) => b - a).slice(0, 4).map((w) => +w.toFixed(1)), hidden: document.hidden, frames: sorted.length, median: share(0.5), p95: share(0.95), p99: share(0.99), worst: share(1), late: gaps.flatMap((g, i) => (i > 1 && g > 20 ? [`frame ${i}: ${g.toFixed(0)} ms`] : [])), bodies: physics.movers.size, calls: R.view.renderer.info.render.calls, quality: R.view.quality });
    };
    requestAnimationFrame(tick);
  });
  const report = () => ({ swings, frames, sunk, deepest: +deepest.toFixed(3), fastest: +fastest.toFixed(1), worst, bodies: physics.movers.size });
  const reset = () => { sunk = deepest = fastest = 0; worst = null; };
  /** Lays moments side by side, to judge movement from a still picture. Each step runs for that many frames, then is drawn. */
  const film = (columns: number, steps: ((() => void) | number)[]) => {
    const from = R.view.renderer.domElement as HTMLCanvasElement, sheet = document.createElement('canvas'), pen = sheet.getContext('2d')!;
    const w = Math.floor(innerWidth / columns), h = Math.round((w * from.height) / from.width), shots = steps.filter((s) => typeof s === 'number').length;
    Object.assign(sheet, { width: innerWidth, height: h * Math.ceil(shots / columns), id: 'film' });
    sheet.style.cssText = 'position:fixed;left:0;top:0;z-index:9;background:#000';
    document.getElementById('film')?.remove();
    let cell = 0;
    for (const step of steps) {
      if (typeof step !== 'number') { step(); continue; }
      drawing(false);
      if (step > 1) go((step - 1.5) / 60);
      drawing(true);
      go(0.5 / 60);
      pen.drawImage(from, (cell % columns) * w, Math.floor(cell / columns) * h, w - 2, h - 2);
      cell++;
    }
    drawing(draw);
    document.body.append(sheet);
  };
  return { begin, play, film, pace, hitAt, fixtures, opened, aim, R, go, stand, look, swing, smash, walk, report, reset, drawing };
}
