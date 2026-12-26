import { type PerspectiveCamera, Vector3 } from 'three';

type Voice = { low: number; high: number; modes: number; ring: number; noise: number; dull: number; shards: number; spread: number };

// Pitch range (Hz), ringing time (s), noise level and how many bits scatter when the material breaks.
const VOICES: Record<string, Voice> = {
  glass: { low: 1900, high: 9000, modes: 9, ring: 0.16, noise: 0.5, dull: 0.9, shards: 42, spread: 0.75 },
  ceramic: { low: 900, high: 5200, modes: 8, ring: 0.06, noise: 0.6, dull: 0.7, shards: 26, spread: 0.55 },
  wood: { low: 120, high: 1100, modes: 8, ring: 0.05, noise: 0.8, dull: 0.25, shards: 12, spread: 0.35 },
  plastic: { low: 220, high: 2400, modes: 7, ring: 0.03, noise: 0.7, dull: 0.4, shards: 14, spread: 0.4 },
  metal: { low: 260, high: 6200, modes: 12, ring: 0.55, noise: 0.3, dull: 0.7, shards: 5, spread: 0.3 },
  stone: { low: 180, high: 2600, modes: 7, ring: 0.03, noise: 0.9, dull: 0.35, shards: 16, spread: 0.45 },
  fabric: { low: 60, high: 300, modes: 3, ring: 0.02, noise: 1, dull: 0.09, shards: 5, spread: 0.25 },
  paper: { low: 900, high: 5000, modes: 2, ring: 0.004, noise: 1, dull: 0.5, shards: 14, spread: 0.3 },
  plaster: { low: 90, high: 700, modes: 5, ring: 0.03, noise: 1, dull: 0.2, shards: 22, spread: 0.6 },
  spark: { low: 2600, high: 9000, modes: 3, ring: 0.004, noise: 1, dull: 0.95, shards: 16, spread: 0.16 },
};

/** Impact sounds built from damped resonances, so no two hits are quite the same. */
export class Sound {
  context = new AudioContext();
  master = this.context.createGain();
  /** Everything leaves through here, music included, so nothing distorts. */
  out = this.context.createDynamicsCompressor();
  /** World speed; everything sounds lower in slow motion. */
  slow = 1;
  /** Where the player is. */
  ears = new Vector3();
  private bank = new Map<string, AudioBuffer[]>();
  private playing = 0;
  private wet = this.context.createGain();
  private static: AudioBuffer;

  constructor() {
    const limiter = this.out;
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    this.master.connect(limiter).connect(this.context.destination);
    // A hard, bare room: a few early echoes and a short tail.
    const rate = this.context.sampleRate, echo = this.context.createBuffer(2, rate * 0.7, rate), { wet } = this, room = this.context.createConvolver();
    for (let c = 0; c < 2; c++) {
      const out = echo.getChannelData(c);
      let soft = 0;
      for (let i = 0; i < out.length; i++) { const t = i / rate; soft += (Math.random() * 2 - 1 - soft) * (0.75 - t * 0.7); out[i] = t < 0.006 ? 0 : soft * Math.exp(-t * 9) * 0.5; }
      for (const t of [0.009, 0.014, 0.021, 0.027]) out[Math.floor((t + c * 0.0017) * rate)] += 0.8 - t * 12;
    }
    room.buffer = echo;
    this.master.connect(room).connect(wet).connect(limiter);
    this.static = this.context.createBuffer(1, rate, rate);
    this.static.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; });
    this.master.gain.value = 0.8;
  }

  /** Prepares the sounds a little at a time so loading never stutters. */
  async prepare() {
    for (const [name, voice] of Object.entries(VOICES)) {
      this.bank.set(name, Array.from({ length: 4 }, () => this.render(voice, false)));
      if (voice.shards) this.bank.set(`${name}-break`, Array.from({ length: 4 }, () => this.render(voice, true)));
      await new Promise((r) => setTimeout(r));
    }
  }

  private render(v: Voice, breaking: boolean): AudioBuffer {
    const rate = this.context.sampleRate, seconds = breaking ? v.spread + v.ring * 5 + 0.1 : v.ring * 6 + 0.08;
    const buffer = this.context.createBuffer(1, Math.ceil(rate * seconds), rate), out = buffer.getChannelData(0);
    const strike = (at: number, level: number, pitch: number, ring: number) => {
      const start = Math.floor(at * rate);
      for (let m = 0; m < v.modes; m++) {
        const f = v.low * (v.high / v.low) ** (Math.random() ** 1.2) * pitch;
        if (f > rate / 2.2) continue;
        const decay = Math.exp(-1 / (rate * ring * (0.4 + Math.random()) * Math.sqrt(v.low / f + 0.15)));
        const k = 2 * decay * Math.cos((2 * Math.PI * f) / rate), end = Math.min(out.length, start + Math.ceil(rate * ring * 6));
        let a = Math.sin((2 * Math.PI * f) / rate) * (level / Math.sqrt(v.modes)) * (0.4 + Math.random()), b = 0;
        for (let i = start; i < end; i++) { const y = k * a - decay * decay * b; b = a; a = y; out[i] += b; }
      }
      let smooth = 0;
      const burst = Math.floor(rate * (0.012 + ring * 0.25));
      for (let i = 0; i < burst && start + i < out.length; i++) {
        smooth += (Math.random() * 2 - 1 - smooth) * v.dull;
        out[start + i] += smooth * v.noise * level * (1 - i / burst) ** 3;
      }
    };
    strike(0, 1, 1, v.ring);
    if (breaking) {
      strike(0.004 + Math.random() * 0.01, 0.9, 0.7, v.ring);
      for (let i = 0; i < v.shards; i++) {
        const t = Math.random() ** 1.7;
        strike(0.01 + t * v.spread, 0.5 * (1 - t) ** 1.5 + 0.05, 0.8 + Math.random() * 1.1, v.ring * (0.4 + Math.random() * 0.8));
      }
    }
    let peak = 0;
    for (const x of out) peak = Math.max(peak, Math.abs(x));
    for (let i = 0; i < out.length; i++) out[i] *= 0.9 / (peak || 1);
    return buffer;
  }

  /** How much the walls throw back: tiles ring, carpet does not. */
  echo(amount: number) { this.wet.gain.value = amount; }

  listen(camera: PerspectiveCamera) {
    this.ears.copy(camera.position);
    const l = this.context.listener, p = camera.position, d = camera.getWorldDirection(new Vector3());
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = d.x; l.forwardY.value = d.y; l.forwardZ.value = d.z;
    } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(d.x, d.y, d.z, 0, 1, 0); }
  }

  /** Air rushing past a swung tool: higher and thinner for light ones. */
  whoosh(seconds: number, mass: number, power: number) {
    const { context } = this, now = context.currentTime, source = context.createBufferSource(), band = context.createBiquadFilter(), gain = context.createGain();
    const top = 2300 / Math.sqrt(mass + 0.4);
    source.buffer = this.static;
    band.type = 'bandpass';
    band.Q.value = 1.6;
    band.frequency.setValueAtTime(top * 0.25, now);
    band.frequency.exponentialRampToValueAtTime(top, now + seconds * 0.6);
    band.frequency.exponentialRampToValueAtTime(top * 0.3, now + seconds * 1.25);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.55 * power, now + seconds * 0.58);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds * 1.3);
    source.connect(band).connect(gain).connect(this.master);
    source.start(now, Math.random() * 0.4, seconds * 1.4);
  }

  /** Filtered air that follows something: a scrape, or gas escaping. */
  private air(at: Vector3, seconds: number, from: number, to: number, level: number) {
    const { context } = this, now = context.currentTime, source = context.createBufferSource(), band = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = this.static;
    source.loop = true;
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(from, now);
    band.frequency.exponentialRampToValueAtTime(to, now + seconds);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(level, now + Math.min(0.08, seconds / 3));
    gain.gain.setValueAtTime(level, now + seconds * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    const panner = new PannerNode(context, { panningModel: 'equalpower', refDistance: 1.8, positionX: at.x, positionY: at.y, positionZ: at.z });
    source.connect(band).connect(gain).connect(panner).connect(this.master);
    source.start(now, Math.random() * 0.5);
    source.stop(now + seconds);
    return panner;
  }

  /** A drawer on its runners, a door on its hinges, a shutter going up. */
  slide(at: Vector3, seconds: number) { this.air(at, seconds, 420, 760, 0.16); }

  /** Gas bursting out of something that flies about. */
  hiss(body: { isValid(): boolean; translation(): { x: number; y: number; z: number } }, seconds: number) {
    const panner = this.air(new Vector3(), seconds, 5200, 2600, 0.7), follow = setInterval(() => {
      if (!body.isValid()) return;
      const p = body.translation();
      panner.positionX.value = p.x; panner.positionY.value = p.y; panner.positionZ.value = p.z;
    }, 40);
    setTimeout(() => clearInterval(follow), seconds * 1000);
  }

  /** The low thud felt in the chest when something heavy lands. */
  thump(at: Vector3, power: number) {
    const { context } = this, now = context.currentTime, tone = context.createOscillator(), gain = context.createGain();
    tone.frequency.setValueAtTime(120, now);
    tone.frequency.exponentialRampToValueAtTime(38, now + 0.13);
    gain.gain.setValueAtTime(Math.min(1, power), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    const panner = new PannerNode(context, { panningModel: 'equalpower', refDistance: 1.8, positionX: at.x, positionY: at.y, positionZ: at.z });
    tone.connect(gain).connect(panner).connect(this.master);
    tone.start(now);
    tone.stop(now + 0.25);
  }

  private note(kind: OscillatorType, from: number, to: number, level: number, start: number, seconds: number, out: AudioNode = this.master) {
    const { context } = this, at = context.currentTime + start, tone = context.createOscillator(), gain = context.createGain();
    tone.type = kind;
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(to, at + seconds);
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    tone.connect(gain).connect(out);
    tone.start(at);
    tone.stop(at + seconds);
  }
  private from(at: Vector3, near = 1.8) {
    const panner = new PannerNode(this.context, { panningModel: 'equalpower', refDistance: near, positionX: at.x, positionY: at.y, positionZ: at.z });
    panner.connect(this.master);
    return panner;
  }
  /** Strings struck by accident: each a little out of tune, sagging as it dies. */
  strings(at: Vector3, lowest: number, count: number, seconds: number, level: number) {
    const place = this.from(at);
    for (let i = 0; i < count; i++) {
      const f = lowest * 2 ** ([0, 5, 10, 15, 19, 24, 27, 31][i % 8] / 12) * (0.955 + Math.random() * 0.09) * this.slow ** 0.6;
      this.note('sawtooth', f * 1.03, f * 0.97, level * 0.5, i * 0.013, seconds * (0.5 + Math.random() * 0.5), place);
      this.note('triangle', f * 2.01, f * 1.96, level, i * 0.013, seconds * 0.6, place);
    }
  }
  /** An amplifier picking up itself: a rising squeal over a crackle. */
  howl(at: Vector3) {
    const place = this.from(at, 2.4);
    for (const [f, start] of [[620, 0], [1240, 0.12], [1870, 0.3]] as const) this.note('sawtooth', f * (0.9 + Math.random() * 0.2), f * 1.5, 0.11, start, 1.7, place);
    for (let i = 0; i < 7; i++) setTimeout(() => this.play('spark-break', at, 0.35), i * 140 + Math.random() * 90);
  }
  /** A till that has lost its mind. */
  beeps(at: Vector3, count: number) { const place = this.from(at, 2.4); for (let i = 0; i < count; i++) this.note('square', i % 5 === 4 ? 2100 : 1650, 1640, 0.12, i * 0.075, 0.055, place); }
  /** Thin metal left to ring. */
  crash(at: Vector3, level: number) { this.air(at, 1.5, 9500, 6200, level); this.play('metal', at, level * 1.6, 2.2); }

  /** Clock, printer and buttons. */
  tick(strong = false) { this.note('square', strong ? 1500 : 1050, strong ? 1200 : 900, 0.07, 0, 0.03); }
  bell() { for (const t of [0, 0.16, 0.32]) this.note('triangle', 1180, 1170, 0.3, t, 0.5); }
  chime() { [660, 880, 1320].forEach((f, i) => this.note('triangle', f, f, 0.2, i * 0.08, 0.35)); }
  /** Everything winds down into slow motion. */
  drop() { this.note('sine', 210, 32, 0.8, 0, 1); this.note('sawtooth', 420, 46, 0.09, 0, 0.7); }

  /** The hit that ends slow motion. */
  slam() { this.note('sine', 88, 30, 1, 0, 0.9); this.note('triangle', 160, 40, 0.4, 0, 0.18); }

  play(name: string, at: Vector3, volume: number, pitch = 1) {
    const list = this.bank.get(name);
    if (!list || this.playing > 28 || volume < 0.015) return;
    const source = this.context.createBufferSource(), gain = this.context.createGain();
    source.buffer = list[Math.floor(Math.random() * list.length)];
    source.playbackRate.value = pitch * (0.9 + Math.random() * 0.2) * this.slow ** 0.6;
    gain.gain.value = Math.min(1.2, volume);
    const panner = new PannerNode(this.context, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1.6, positionX: at.x, positionY: at.y, positionZ: at.z });
    source.connect(gain).connect(panner).connect(this.master);
    this.playing++;
    source.onended = () => { this.playing--; panner.disconnect(); };
    source.start();
  }
}
