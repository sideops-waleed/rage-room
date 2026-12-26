export type Track = { id: string; title: string; file: string; languages: string[]; mood: string; scenes: string[]; license: string; loop?: boolean; /** Picked from the player's own device; never leaves it. */ own?: boolean };

/** How lively things are, 0 to 1: jumps up with action and sinks back over a few seconds. */
export function wave(energy: number, { dt, speed, swing, combo }: { dt: number; speed: number; swing: number; combo: number }) {
  const drive = Math.min(1, speed * 0.45 + Math.min(0.45, combo * 0.06) + swing * 0.65);
  return energy + (drive - energy) * Math.min(1, dt * (drive > energy ? 4.2 : 0.32));
}

/** Three levels: muffled and low, opening up, then everything. */
export function tone(energy: number): { cutoff: number; gain: number } {
  if (energy < 0.35) return { cutoff: 650 + (energy / 0.35) * 350, gain: 0.78 };
  if (energy < 0.7) return { cutoff: 1000 + ((energy - 0.35) / 0.35) * 5000, gain: 0.95 };
  return { cutoff: 6000 + ((energy - 0.7) / 0.3) * 14000, gain: 1.06 };
}

const suits = (t: Track, scenes: string[]) => t.scenes.filter((s) => scenes.includes(s)).length;
/** The track that suits the scene best. What is playing carries on if nothing suits better. */
export function pick(tracks: Track[], scenes: string[], now?: Track, random = Math.random): Track | undefined {
  const best = Math.max(...tracks.map((t) => suits(t, scenes))), top = tracks.filter((t) => suits(t, scenes) === best);
  return now && top.includes(now) ? now : top[Math.floor(random() * top.length)];
}

const SLOWED = 0.6, FADE = 0.3;

/** Streams one track at a time and bends it to what the player does. */
export class Music {
  tracks: Track[] = [];
  now?: Track;
  energy = 0.15;
  /** How hard the beat is hitting this moment, 0 to 1. */
  pulse = 0;
  /** 'auto' follows the room, 'shuffle', 'off', or a track id. */
  choice = 'auto';
  language = '';
  onChange = () => {};
  volume: GainNode;
  private element = new Audio();
  private context: AudioContext;
  private filter: BiquadFilterNode;
  private level: GainNode;
  private ducked: GainNode;
  private cut: GainNode;
  private meter: AnalyserNode;
  private bins = new Uint8Array(4);
  private usual = 0;
  private swinging = 0;
  private rate = 1;
  private scenes = ['menu'];
  private swap = 0;

  constructor(context: AudioContext, out: AudioNode) {
    this.context = context;
    const { element } = this, gain = () => context.createGain();
    // Files come from another address; without this the browser would silence them.
    element.crossOrigin = 'anonymous';
    element.preservesPitch = false;
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 0.8;
    this.meter = context.createAnalyser();
    this.meter.fftSize = 256;
    this.meter.smoothingTimeConstant = 0.2;
    // Only the loud part of the range, so a kick stands out from the bass under it.
    [this.meter.minDecibels, this.meter.maxDecibels] = [-32, -8];
    [this.level, this.ducked, this.cut, this.volume] = [gain(), gain(), gain(), gain()];
    const source = context.createMediaElementSource(element);
    source.connect(this.meter);
    source.connect(this.filter).connect(this.level).connect(this.ducked).connect(this.cut).connect(this.volume).connect(out);
    element.addEventListener('ended', () => this.next());
    // A file that will not load is passed over, once per file.
    element.addEventListener('error', () => { if (this.now) { this.tracks = this.tracks.filter((t) => t !== this.now); if (this.tracks.length) this.next(); else this.onChange(); } });
  }

  async load(asset: (path: string) => string) {
    const list: Track[] = await fetch(asset('/audio/tracks.json')).then((r) => { if (!r.ok) throw new Error(`Music list: ${r.status}`); return r.json(); });
    this.tracks.push(...list.map((t) => ({ ...t, file: asset(t.file) })));
    this.choose(this.choice);
  }

  get list() { return this.tracks.filter((t) => (this.now?.own ? t.own : t.own || !this.language || t.languages.includes(this.language))); }

  /** Browsers only start sound after a click, so every click asks again. */
  wake() { if (this.choice !== 'off' && this.now && this.element.paused) this.element.play().catch(() => {}); }
  sleep() { this.element.pause(); }

  /** The room changed. */
  scene(scenes: string[]) {
    this.scenes = scenes;
    if (this.choice === 'auto') this.change(pick(this.list, scenes, this.now));
  }

  choose(choice: string) {
    const track = this.tracks.find((t) => t.id === choice);
    this.choice = track || choice === 'off' || choice === 'shuffle' ? choice : 'auto';
    if (this.now?.own && !track) this.now = undefined;
    const { list } = this;
    this.change(choice === 'off' ? undefined : track ?? (this.choice === 'shuffle' ? list[Math.floor(Math.random() * list.length)] : pick(list, this.scenes, this.now)));
  }

  next(step = 1) {
    const { list } = this;
    if (!list.length || this.choice === 'off') return;
    const at = this.now ? list.indexOf(this.now) : -1, jump = this.choice === 'shuffle' && list.length > 1 ? 1 + Math.floor(Math.random() * (list.length - 1)) : step;
    const track = list[(at + jump + list.length) % list.length];
    if (this.tracks.some((t) => t.id === this.choice)) this.choice = track.id;
    this.change(track, true);
  }

  /** Adds songs from the player's device and starts the first. */
  add(files: Iterable<File>) {
    const songs = [...files].map((f, i): Track => ({ id: `own-${this.tracks.length + i}`, title: f.name.replace(/\.\w+$/, ''), file: URL.createObjectURL(f), languages: [], mood: '', scenes: [], license: '', own: true }));
    this.tracks.push(...songs);
    if (songs.length) this.choose(songs[0].id);
  }

  private change(track?: Track, again = false) {
    const { element, cut, context } = this;
    if (track === this.now && !again) { this.onChange(); return; }
    const playing = !!this.now && !element.paused;
    this.now = track;
    this.onChange();
    cut.gain.setTargetAtTime(0, context.currentTime, FADE / 4);
    clearTimeout(this.swap);
    const start = () => {
      if (!track) { element.pause(); return; }
      if (element.src === track.file) element.currentTime = 0; else element.src = track.file;
      element.loop = this.choice !== 'shuffle' && (!!track.loop || (this.choice === track.id && !track.own));
      cut.gain.setTargetAtTime(1, context.currentTime, FADE / 2);
      element.play().catch(() => {});
    };
    // Straight away when silent: a phone only allows sound that starts inside the tap.
    if (playing) this.swap = window.setTimeout(start, FADE * 1000); else start();
  }

  swing(strength: number) { this.swinging = Math.max(this.swinging, strength); }

  /** Makes room for a big smash. */
  duck(strength: number) {
    const { gain } = this.ducked, t = this.context.currentTime, s = Math.min(1, strength);
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(0.7 - s * 0.1, t, 0.006);
    gain.setTargetAtTime(1, t + 0.06 + s * 0.04, 0.06);
  }

  update(dt: number, speed: number, combo: number, slow: boolean) {
    const { element, context } = this, t = context.currentTime;
    this.energy = wave(this.energy, { dt, speed, swing: this.swinging, combo });
    this.swinging *= Math.exp(-dt * 3);
    // Winds down like a record, then slams back at full strength.
    if (!slow && this.rate < 1) this.energy = 1;
    this.rate = slow ? Math.max(SLOWED, this.rate - (dt * (1 - SLOWED)) / 0.15) : 1;
    if (element.playbackRate !== this.rate) element.playbackRate = this.rate;
    const { cutoff, gain } = slow ? { cutoff: 420, gain: 0.85 } : tone(this.energy);
    this.filter.frequency.setTargetAtTime(cutoff, t, slow ? 0.15 : 0.08);
    this.level.gain.setTargetAtTime(gain, t, slow ? 0.12 : 0.08);
    this.meter.getByteFrequencyData(this.bins);
    const low = (this.bins[0] + this.bins[1]) / 510;
    this.usual += (low - this.usual) * Math.min(1, dt * 1.5);
    this.pulse = Math.max(this.pulse * Math.exp(-dt * 9), Math.min(1, Math.max(0, low - this.usual) * 5));
  }
}
