/**
 * Scripted player for checking the real game. With `npm run dev` running, in the browser console:
 *   const { start } = await import('/test/play.ts'); const play = start(); play.aim(); play.smash(); play.walk(); play.report();
 */
type Game = any;

export function start(draw = false, shots = false) {
  const { game } = (window as Game).rage;
  const R: Game = (window as Game).rage;
  R.view.renderer.setAnimationLoop(null);
  R.view.adapt = () => {};
  if (!shots) game.film.start = () => false;
  const render = R.view.render;
  const drawing = (on: boolean) => { R.view.render = on ? render : () => {}; };
  drawing(draw);
  let time = performance.now(), frames = 0, sunk = 0, deepest = 0, fastest = 0;
  let worst: unknown = null;
  const swings: Record<string, string> = {};
  const { player: P, hands, physics, kit } = R;
  /** Starts a run without the menu: a mode, a room for Free Rage, or a short game and its room as 'speed diner'. */
  const begin = async (what: string, text = '') => {
    const { ranked, daily, free, marathon, mini } = R.runs, [mode, room] = what.split(' ');
    await game.begin(room ? mini(mode, room, 'test') : what === 'ranked' ? ranked('test') : what === 'marathon' ? marathon('test') : what === 'daily' ? daily() : free(what, 1e6), text);
    go(0.1);
  };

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

  /** Plays on and lays the pictures out side by side over the page; `every` is seconds between them. */
  const strip = (count: number, every: number, columns = 3) => {
    document.getElementById('strip')?.remove();
    const source = R.view.renderer.domElement as HTMLCanvasElement, sheet = document.createElement('canvas'), w = innerWidth / columns, h = (w * innerHeight) / innerWidth;
    sheet.id = 'strip';
    sheet.width = innerWidth * 2;
    sheet.height = innerHeight * 2;
    sheet.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99;background:#222';
    drawing(true);
    for (let i = 0; i < count; i++) { go(every); sheet.getContext('2d')!.drawImage(source, (i % columns) * w * 2, Math.floor(i / columns) * h * 2, w * 2 - 4, h * 2 - 4); }
    document.body.append(sheet);
  };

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
  const play = async (what: string, tool = 3, seconds = 260, patience = 50) => {
    const rooms: Game[] = [], begun = performance.now(), start = time;
    let n = 0, seen: Game = null, slowest = { ms: 0, bodies: 0, room: '', at: 0 };
    // Lets the page answer between blows, also while its tab is hidden.
    const breathe = () => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0); });
    await begin(what, 'MONDAY');
    game.choose(kit[tool]);
    while (game.state !== 'receipt' && time - start < seconds * 1000 && performance.now() - begun < patience * 1000) {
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
      const from = performance.now();
      swing(n);
      const ms = Math.round(performance.now() - from);
      if (ms > slowest.ms) slowest = { ms, bodies: physics.movers.size, room: seen.plan?.label, at: Math.round((time - start) / 1000) };
      await breathe();
    }
    return { slowest, state: game.state, rooms, score: game.tally.score, entries: game.log.length, longest: game.tally.longest, rages: game.log.filter((e: Game) => e[1] === 'rage').length, goals: game.tally.challenges.map((c: Game) => `${c.rule.id} ${c.have}/${c.rule.goal}`), played: Math.round((time - start) / 1000), took: Math.round((performance.now() - begun) / 1000) };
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
  /** Draws objects side by side on their own, to judge the models. */
  const gallery = async (ids: string[], columns = 8) => {
    const { Box3, Color, DirectionalLight, PerspectiveCamera, Scene, Vector3 } = await import('three'), { loadModel } = await import('/src/assets.ts' as string);
    const renderer = R.view.renderer, from = renderer.domElement as HTMLCanvasElement, scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.01, 50), sun = new DirectionalLight(0xffffff, 3);
    scene.background = new Color(0x8b9099);
    scene.environment = R.view.scene.environment;
    sun.position.set(2, 3, 4);
    scene.add(sun);
    const rows = Math.ceil(ids.length / columns), cell = Math.floor(Math.min(innerWidth / columns, innerHeight / rows)), sheet = document.createElement('canvas'), pen = sheet.getContext('2d')!;
    Object.assign(sheet, { width: cell * columns * 2, height: cell * rows * 2, id: 'film' });
    sheet.style.cssText = `position:fixed;left:0;top:0;z-index:99;background:#000;width:${cell * columns}px`;
    document.getElementById('film')?.remove();
    pen.font = '22px sans-serif';
    for (const [i, id] of ids.entries()) {
      const { model } = await loadModel(id), shown = model.clone(), box = new Box3().setFromObject(shown), middle = box.getCenter(new Vector3()), size = box.getSize(new Vector3()), far = size.length() * 1.95;
      camera.position.set(middle.x + far * 0.45, middle.y + far * 0.32, middle.z + far * 0.84);
      camera.lookAt(middle);
      scene.add(shown);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      const side = from.height, x = (i % columns) * cell * 2, y = Math.floor(i / columns) * cell * 2;
      camera.aspect = 1;
      pen.drawImage(from, 0, 0, from.width, side, x, y, cell * 2, cell * 2);
      pen.fillStyle = '#fff';
      pen.fillText(`${id} ${size.y.toFixed(2)}`, x + 6, y + 24);
      scene.remove(shown);
    }
    document.body.append(sheet);
  };
  /** What a frame costs in the middle of a smash, for when the window is covered and `pace` cannot be trusted. Times in milliseconds. */
  const cost = async (room: string, seconds = 6, tool = 3) => {
    await begin(room);
    const { renderer } = R.view, gl = renderer.getContext(), pixel = new Uint8Array(4), think: number[] = [], paint: number[] = [];
    let spent = 0;
    // Reading a pixel back waits for the graphics chip, which finish() alone may not.
    R.view.render = (dt: number) => { const t = performance.now(); render.call(R.view, dt); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); spent = performance.now() - t; };
    const list = [...R.props];
    hands.equip(kit[tool]);
    for (let i = 0; i < seconds * 60; i++) {
      const beat = i % 45, prop = list[Math.floor(i / 45) * 7 % list.length];
      if (beat === 0 && prop.body.isValid()) {
        const c = prop.body.worldCom(), { max } = physics.room, at = { x: Math.max(0.4 - max.x, Math.min(max.x - 0.4, c.x + 0.8)), y: 0.9, z: Math.max(0.4 - max.z, Math.min(max.z - 0.4, c.z + 0.5)) };
        P.body.setTranslation(at, true); P.body.setNextKinematicTranslation(at);
        P.yaw = Math.atan2(at.x - c.x, at.z - c.z); P.pitch = Math.atan2(c.y - 1.6, Math.hypot(at.x - c.x, at.z - c.z));
        hands.press();
      }
      if (beat === 26) hands.release();
      const t = performance.now();
      R.frame(time += 1000 / 60);
      think.push(performance.now() - t - spent); paint.push(spent);
    }
    drawing(draw);
    const at = (list: number[], share: number) => +[...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)].toFixed(1), both = think.map((t, i) => t + paint[i]), slow = both.map((t, i) => ({ t, i })).sort((a, b) => b.t - a.t).slice(0, 5).map(({ i }) => `#${i} ${Math.round(think[i])}+${Math.round(paint[i])}`);
    return `${room}: whole frame ${at(both, 0.5)} usual, ${at(both, 0.95)} at 95%, slowest (thinking+drawing) ${slow.join(', ')}; thinking ${at(think, 0.5)} / ${at(think, 0.95)}; drawing ${at(paint, 0.5)} / ${at(paint, 0.95)}; ${physics.movers.size} bodies, quality ${R.view.quality}`;
  };
  /** Rough treatment, room by room: things thrown out of the window, every door hit, everything else hit hard. Returns what crashed. */
  const abuse = async (rooms: string[], blows = 60) => {
    const { Vector3 } = await import('three'), crashed: string[] = [];
    for (const room of rooms) try {
      await begin(room);
      const out = physics.room.openings.filter((o: Game) => o.min.y > 0.3), list = [...R.props], leaves = [...R.level.leaves];
      for (let i = 0; i < blows; i++) {
        const prop = list[Math.floor(Math.random() * list.length)], leaf = leaves[i % Math.max(1, leaves.length)];
        if (out.length && i % 3 === 0 && prop.body.isValid()) { const o = out[i % out.length]; prop.body.setTranslation({ x: (o.min.x + o.max.x) / 2, y: o.min.y - 2.6, z: (o.min.z + o.max.z) / 2 }, true); }
        for (const p of [prop, leaf?.prop]) if (p?.body.isValid()) { const c = p.body.worldCom(); physics.strike({ kind: p.type.kind, body: p.body, hit: (a: Game, b: Game, e: number) => p.hit(Math.floor(Math.random() * p.type.hulls.length), a, b, e) }, new Vector3(c.x, c.y, c.z), new Vector3(Math.random() - 0.5, 0.2, Math.random() - 0.5).normalize(), 200 + Math.random() * 1500); }
        if (leaf) R.level.toggle(leaf);
        go(0.15);
      }
      go(3);
    } catch (err) { crashed.push(`${room}: ${(err as Error).stack?.split('\n').filter((l) => !l.includes('wasm')).slice(0, 7).join(' < ')}`); break; }
    return crashed.length ? crashed : `${rooms.join(', ')}: no crash`;
  };
  /** Enters a room, waits, and reports what fell over, broke or moved by itself. Then draws it from above and from the corners. */
  const tour = async (room: string, views = true) => {
    const t0 = performance.now();
    await begin(room);
    const loaded = Math.round(performance.now() - t0), before = R.props.map((p: Game) => { const c = p.body.worldCom(); return [c.x, c.y, c.z]; }), plan = R.level.plan;
    const wanted = plan.things.map((t: Game) => t);
    go(2.5);
    const moved: string[] = [], broken: string[] = [], tilted: string[] = [];
    R.props.forEach((p: Game, i: number) => {
      const c = p.body.worldCom(), q = p.body.rotation(), far = Math.hypot(c.x - before[i][0], c.y - before[i][1], c.z - before[i][2]), name = `${p.type.id}#${i}`;
      if (p.broken) broken.push(name);
      if (far > 0.04 && !['robot-vacuum', 'drone', 'ceiling-fan'].includes(p.type.id)) moved.push(`${name} ${far.toFixed(2)}`);
      if (1 - 2 * (q.x * q.x + q.z * q.z) < 0.98) tilted.push(name);
      // Where the plan put it, for things standing on the floor.
      const w = wanted[i];
      if (!w.in && !w.hang && !w.hinge) { const t = p.body.translation(), off = Math.hypot(t.x - w.at[0], t.z - w.at[2]); if (off > 0.05 && !['robot-vacuum', 'drone'].includes(w.prop)) moved.push(`${name} pushed ${off.toFixed(2)}`); if (Math.abs(t.y - w.at[1]) > 0.05 && w.prop !== 'drone') moved.push(`${name} dropped ${(t.y - w.at[1]).toFixed(2)}`); }
    });
    const awake = [...physics.movers.values()].filter((m: Game) => !m.body.isSleeping()).length;
    const answer = { room, loaded, props: R.props.length, items: R.level.items.length, bodies: physics.movers.size, awake, score: game.tally.score, broken, tilted, moved };
    if (!views) return answer;
    const { camera } = R.view, { width, depth, height } = plan.size, source = R.view.renderer.domElement as HTMLCanvasElement, sheet = document.createElement('canvas'), w = innerWidth, h = innerHeight;
    Object.assign(sheet, { width: w * 2, height: h * 2, id: 'film' });
    sheet.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99;background:#222';
    document.getElementById('film')?.remove();
    hands.show(false);
    R.view.render = render;
    const e = 0.5, corners: [number, number, number, number][] = [[-width / 2 + e, depth / 2 - e, 0.6, -0.8], [width / 2 - e, depth / 2 - e, -0.6, -0.8], [0, -depth / 2 + e, 0, 1.5]];
    const fov = camera.fov;
    const { info } = R.view.renderer;
    info.autoReset = false;
    const cost: string[] = [];
    [null, ...corners].forEach((v, i) => {
      info.reset();
      if (v) { camera.fov = 86; camera.position.set(v[0], Math.min(height - 0.5, 2.1), v[1]); camera.lookAt(v[2], 0.7, v[3]); } else { camera.fov = 40; camera.position.set(0, Math.max(depth, width / 1.78) / 0.728 + 0.6, 0.01); camera.up.set(0, 0, -1); camera.lookAt(0, 0, 0); camera.up.set(0, 1, 0); }
      camera.updateProjectionMatrix();
      const t = performance.now();
      R.view.render(0.016);
      R.view.renderer.getContext().finish();
      cost.push(`${info.render.calls} calls, ${Math.round(info.render.triangles / 1000)}k triangles, ${Math.round(performance.now() - t)} ms`);
      sheet.getContext('2d')!.drawImage(source, (i % 2) * w, Math.floor(i / 2) * h, w - 3, h - 3);
    });
    info.autoReset = true;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    drawing(draw);
    hands.show(true);
    document.body.append(sheet);
    return { ...answer, cost };
  };
  return { tour, abuse, cost, gallery, strip, begin, play, film, pace, hitAt, fixtures, opened, aim, R, go, stand, look, swing, smash, walk, report, reset, drawing };
}
