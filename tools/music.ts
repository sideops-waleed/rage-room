/**
 * Prepares the music and the list the page reads.
 *   node tools/music.ts ~/songs   converts trk-01.mp3, trk-02.wav … (needs ffmpeg) using the names in tracks.json
 *   node tools/music.ts           renders three short loops to play until there are songs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = new URL('../worker/assets/audio/', import.meta.url).pathname, folder = process.argv[2];
mkdirSync(OUT, { recursive: true });

if (folder) {
  const known = JSON.parse(readFileSync(new URL('./tracks.json', import.meta.url), 'utf8')) as { id: string }[];
  const files = readdirSync(folder).filter((f) => /^trk-\d\d.*\.(mp3|wav|m4a|ogg|webm|flac)$/i.test(f)).sort(), tracks = [];
  for (const f of files) {
    const track = known.find((t) => t.id.slice(0, 6) === f.slice(0, 6).toLowerCase());
    if (!track) { console.log(`${f}: no such number in tracks.json, skipped`); continue; }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(folder, f), '-vn', '-map_metadata', '-1', '-af', 'loudnorm=I=-18:TP=-1:LRA=11', '-ar', '44100', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', join(OUT, `${track.id}.m4a`)]);
    tracks.push({ ...track, file: `/audio/${track.id}.m4a`, license: 'Original audio, see CREDITS.md' });
    console.log(track.id);
  }
  if (!tracks.length) throw new Error(`No files named trk-01.mp3 and so on in ${folder}`);
  writeFileSync(join(OUT, 'tracks.json'), JSON.stringify(tracks, null, 2));
  process.exit();
}

// ---- loops

const RATE = 44100, TAU = Math.PI * 2;
let seed = 7;
const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return seed / 2147483648; };
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** A stretch of stereo sound whose tails wrap round, so it repeats without a seam. */
class Loop {
  left: Float32Array;
  right: Float32Array;
  beat: number;
  constructor(bpm: number, beats: number) {
    this.beat = 60 / bpm;
    this.left = new Float32Array(Math.round(this.beat * beats * RATE));
    this.right = new Float32Array(this.left.length);
  }
  /** Adds a sound at a beat. `sample` gets the seconds since it began. */
  add(beat: number, seconds: number, level: number, pan: number, sample: (t: number, i: number) => number) {
    const start = Math.round(beat * this.beat * RATE), n = Math.round(seconds * RATE), l = level * Math.sqrt((1 - pan) / 2), r = level * Math.sqrt((1 + pan) / 2);
    for (let i = 0; i < n; i++) {
      const s = sample(i / RATE, i) * Math.min(1, i / 40, (n - i) / 400), at = (start + i) % this.left.length;
      this.left[at] += s * l;
      this.right[at] += s * r;
    }
  }
  kick(beat: number, level = 1) { let p = 0; this.add(beat, 0.38, level * 0.62, 0, (t) => { p += (46 + 150 * Math.exp(-t * 38)) / RATE; return Math.tanh(Math.sin(TAU * p) * 1.8) * Math.exp(-t * 8) + noise() * Math.exp(-t * 400) * 0.4; }); }
  snare(beat: number, level = 1) { let low = 0; this.add(beat, 0.3, level, 0.08, (t) => { const n = noise(); low += (n - low) * 0.35; return (n - low * 0.85) * Math.exp(-t * 17) * 0.75 + Math.sin(TAU * 188 * t) * Math.exp(-t * 26) * 0.6; }); }
  hat(beat: number, level = 1, open = false, pan = 0.3) { let last = 0, soft = 0; this.add(beat, open ? 0.24 : 0.06, level, pan, (t) => { const n = noise(), high = n - last; last = n; soft += (high - soft) * 0.8; return soft * Math.exp(-t * (open ? 14 : 70)) * 0.95; }); }
  bass(beat: number, note: number, beats: number, level = 1, drive = 3) { const f = hz(note), s = beats * this.beat; let p = 0; this.add(beat, s, level * 0.5, 0, (t) => { p += (f * (1 + 0.6 * Math.exp(-t * 40))) / RATE; return Math.tanh(Math.sin(TAU * p) * drive + Math.sin(TAU * p * 2) * 0.35) * Math.exp(-t * 1.1) * 0.8; }); }
  saw(beat: number, note: number, beats: number, level = 1, cutoff = 0.12, pan = 0, attack = 0.02) {
    const f = hz(note), s = beats * this.beat;
    for (const [detune, side] of [[0.9955, -0.6], [1.0045, 0.6]]) {
      let p = Math.abs(noise()), a = 0, b = 0;
      this.add(beat, s + 0.25, level, Math.max(-1, Math.min(1, pan + side)), (t) => { p = (p + (f * detune) / RATE) % 1; a += (p * 2 - 1 - a) * cutoff; b += (a - b) * cutoff; return b * Math.min(1, t / attack) * Math.min(1, Math.max(0, (s + 0.25 - t) / 0.25)); });
    }
  }
  /** A plucked string. */
  pluck(beat: number, note: number, level = 1, pan = 0, ring = 0.996) { const size = Math.round(RATE / hz(note)), string = Float32Array.from({ length: size }, noise); this.add(beat, 1.6, level, pan, (_, i) => { const k = i % size, v = string[k]; string[k] = (v + string[(k + 1) % size]) * 0.5 * ring; return v; }); }
  /** Two clashing squares, like a cowbell. */
  bell(beat: number, note: number, level = 1, pan = 0) { const f = hz(note); this.add(beat, 0.34, level, pan, (t) => Math.tanh((Math.sin(TAU * f * t) + Math.sin(TAU * f * 1.482 * t)) * 2.4) * Math.exp(-t * 12) * 0.5); }
  riser(beat: number, beats: number, level = 1) { const s = beats * this.beat; let low = 0; this.add(beat, s, level, 0, (t) => { const k = t / s; low += (noise() - low) * (0.02 + k * k * 0.6); return low * k * k; }); }

  save(path: string) {
    let sum = 0;
    for (let i = 0; i < this.left.length; i++) sum += this.left[i] ** 2 + this.right[i] ** 2;
    const gain = 10 ** (-17 / 20) / Math.sqrt(sum / this.left.length / 2), data = new Int16Array(this.left.length * 2), most = 10 ** (-1.5 / 20);
    const limit = (v: number) => most * Math.tanh((v * gain) / most);
    for (let i = 0; i < this.left.length; i++) { data[i * 2] = limit(this.left[i]) * 32767; data[i * 2 + 1] = limit(this.right[i]) * 32767; }
    const head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + data.byteLength, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
    head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.byteLength, 40);
    writeFileSync(path, Buffer.concat([head, Buffer.from(data.buffer)]));
  }
}

/** Slow and dark, for the menu. */
function coldStorage() {
  const l = new Loop(76, 32);
  [[38, 50, 53, 57], [34, 50, 53, 58], [36, 48, 52, 55], [33, 49, 52, 57]].forEach(([root, ...chord], bar) => {
    for (const n of chord) l.saw(bar * 8, n, 7.6, 0.16, 0.05, 0, 1.6);
    l.bass(bar * 8, root, 7, 0.4, 1.2);
    l.kick(bar * 8, 0.8);
    l.kick(bar * 8 + 5.5, 0.45);
    l.snare(bar * 8 + 4, 0.22);
    [0, 1.5, 3, 4.5, 6].forEach((b, i) => l.pluck(bar * 8 + b, chord[i % 3] + 12, 0.26, i % 2 ? 0.5 : -0.5));
    for (let b = 0.5; b < 8; b++) l.hat(bar * 8 + b, 0.1, false, b % 2 > 1 ? 0.6 : -0.6);
  });
  return l;
}

/** Fast and distorted, for smashing. */
function firstSwing() {
  const l = new Loop(144, 64), melody = [69, 72, 69, 67, 65, 67, 64, 62];
  for (let bar = 0; bar < 16; bar++) {
    const at = bar * 4, root = [38, 38, 34, 36][Math.floor(bar / 2) % 4], quiet = bar === 7 || bar === 15;
    for (const [b, len] of [[0, 0.7], [0.75, 0.7], [1.5, 1], [2.75, 0.5], [3.25, 0.7]]) l.bass(at + b, root + (b === 3.25 ? 3 : 0), len, 0.62, 5);
    if (!quiet) { for (const b of [0, 1.5, 2.5]) l.kick(at + b, 0.95); }
    l.snare(at + 1, 0.7);
    l.snare(at + 3, 0.75);
    if (quiet) { l.riser(at, 4, 0.7); for (let b = 2; b < 4; b += 0.25) l.snare(at + b, 0.2 + b * 0.1); }
    for (let b = 0; b < 4; b += 0.5) l.hat(at + b, 0.4, b % 1 === 0.5 && bar % 2 === 1, 0.35);
    for (const b of [1.75, 3.625, 3.75, 3.875]) l.hat(at + b, 0.28, false, -0.35);
    if (bar >= 4) for (const [i, b] of [0, 0.75, 1.5, 2, 2.75, 3.5].entries()) l.bell(at + b, melody[(i + bar * 3) % 8] + (bar >= 12 ? 12 : 0), 0.24, i % 2 ? 0.3 : -0.3);
    for (const n of [root + 24, root + 31, root + 36]) l.saw(at, n, bar % 2 ? 1.5 : 3.6, 0.1, bar >= 8 ? 0.32 : 0.14);
  }
  return l;
}

/** Plucked strings over a break, for the gallery. */
function museumHours() {
  const l = new Loop(118, 64), chords = [[40, 64, 67, 71], [36, 64, 67, 72], [43, 62, 67, 71], [35, 63, 66, 71]];
  for (let bar = 0; bar < 16; bar++) {
    const at = bar * 4, [root, ...c] = chords[bar % 4], up = [0, 1, 2, 1, 2, 0, 1, 2];
    for (let i = 0; i < 16; i++) if (bar < 14 || i < 8) l.pluck(at + i / 4, c[up[i % 8]] + (i % 8 > 4 ? 12 : 0), i % 4 ? 0.3 : 0.42, Math.sin(i) * 0.6, 0.993);
    for (const b of [0, 1.5, 2.25]) l.bass(at + b, root, b ? 0.7 : 1.3, 0.62, 2.6);
    if (bar >= 2) { for (const b of [0, 0.75, 2.5]) l.kick(at + b, 0.9); l.snare(at + 1, 0.65); l.snare(at + 3, 0.65); l.snare(at + 2.25, 0.16); l.snare(at + 3.75, 0.2); }
    for (let b = 0; b < 4; b += 0.5) l.hat(at + b, b % 1 ? 0.42 : 0.26, b === 3.5, 0.3);
    if (bar >= 8) for (const n of c) l.saw(at, n, 3.8, 0.11, 0.2, 0, 0.06);
    if (bar % 8 === 7) l.riser(at + 2, 2, 0.55);
  }
  return l;
}

const work = mkdtempSync(join(tmpdir(), 'loops-')), license = 'Original, rendered by tools/music.ts';
const loops = [
  { id: 'loop-menu', title: 'Cold Storage', mood: 'brooding', scenes: ['menu'], make: coldStorage },
  { id: 'loop-break', title: 'First Swing', mood: 'energetic', scenes: ['living', 'office', 'ranked', 'daily'], make: firstSwing },
  { id: 'loop-gallery', title: 'Museum Hours', mood: 'driving', scenes: ['antiques', 'ranked-3', 'free'], make: museumHours },
];
for (const { id, make } of loops) {
  make().save(join(work, `${id}.wav`));
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '160000', '-q', '127', join(work, `${id}.wav`), join(OUT, `${id}.m4a`)]);
  console.log(id);
}
if (process.env.KEEP) console.log(work); else rmSync(work, { recursive: true });
writeFileSync(join(OUT, 'tracks.json'), JSON.stringify(loops.map(({ id, title, mood, scenes }) => ({ id, title, languages: ['zxx'], mood, scenes, loop: true, file: `/audio/${id}.m4a`, license })), null, 2));
