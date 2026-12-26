import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

function picture(w: number, h: number, flip: boolean, draw: Draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(canvas.getContext('2d')!, w, h);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = flip;
  texture.anisotropy = 8;
  return texture;
}

/** Sets text as large as fits in the box, wrapping at spaces. */
function fit(c: CanvasRenderingContext2D, text: string, font: (size: number) => string, x: number, y: number, w: number, h: number, largest: number, align: CanvasTextAlign = 'left') {
  for (let size = largest; size > 8; size *= 0.92) {
    c.font = font(size);
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && c.measureText(longer).width > w) { lines.push(line); line = word; } else line = longer;
    }
    lines.push(line);
    if (lines.length * size * 1.12 > h || lines.some((l) => c.measureText(l).width > w)) continue;
    c.textAlign = align;
    c.textBaseline = 'top';
    const top = y + (h - lines.length * size * 1.12) / 2, left = align === 'center' ? x + w / 2 : x;
    lines.forEach((l, i) => c.fillText(l, left, top + i * size * 1.12));
    return;
  }
}

/** Out-of-focus city at night, seen through the window. */
export const city = () => picture(1024, 640, true, (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#060a16'); sky.addColorStop(0.6, '#1a2138'); sky.addColorStop(0.85, '#4a3040'); sky.addColorStop(1, '#20161c');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  c.filter = 'blur(3px)';
  for (const [shade, low, high] of [['#141a2c', 0.3, 0.55], ['#0d1220', 0.42, 0.75]] as const) for (let x = -20; x < w;) {
    const bw = 40 + Math.random() * 90, top = h * (low + Math.random() * (high - low));
    c.fillStyle = shade;
    c.fillRect(x, top, bw, h);
    for (let wy = top + 10; wy < h; wy += 13) for (let wx = x + 7; wx < x + bw - 8; wx += 11) if (Math.random() < 0.3) { c.fillStyle = ['#ffd28a', '#fff0cc', '#9fc6ff'][Math.floor(Math.random() * 3)] + 'aa'; c.fillRect(wx, wy, 5, 6); }
    x += bw * (0.8 + Math.random() * 0.4);
  }
  c.filter = 'blur(1.5px)';
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) {
    c.fillStyle = ['#ff7a3a', '#ffc36a', '#ff4a4a', '#6ab0ff', '#fff2d8', '#4ae0a0'][Math.floor(Math.random() * 6)] + ['22', '44', '66'][i % 3];
    c.beginPath();
    c.arc(Math.random() * w, h * (0.62 + Math.random() * 0.36), 5 + Math.random() * 20, 0, 7);
    c.fill();
  }
});

const sans = (weight: number) => (s: number) => `${weight} ${s}px "Helvetica Neue", Arial, sans-serif`;

/** What the television or computer is showing. The player's own words become the headline. */
export const screen = (style: 'news' | 'work', text: string) => picture(1024, 576, false, (c, w, h) => {
  if (style === 'news') {
    const back = c.createRadialGradient(w * 0.6, h * 0.35, 20, w / 2, h / 2, w * 0.7);
    back.addColorStop(0, '#d8492c'); back.addColorStop(0.45, '#5a1528'); back.addColorStop(1, '#0d0a1e');
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 0.12;
    c.fillStyle = '#fff';
    for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(w * 0.6, h * 0.35); c.arc(w * 0.6, h * 0.35, w, i * 0.45, i * 0.45 + 0.16); c.fill(); }
    c.globalAlpha = 1;
    c.fillStyle = '#fff';
    fit(c, text || 'Local person has had enough', sans(800), 60, 50, w - 120, h * 0.56, 150);
    c.fillStyle = '#f5c518'; c.fillRect(0, h * 0.74, w * 0.36, 62);
    c.fillStyle = '#111'; fit(c, 'BREAKING NEWS', sans(900), 24, h * 0.74, w * 0.36 - 40, 62, 44);
    c.fillStyle = '#f4f4f4'; c.fillRect(0, h * 0.74 + 62, w, 54);
    c.fillStyle = '#1a1a1a'; fit(c, 'Neighbours report loud noises   ·   Experts say it feels great', sans(600), 24, h * 0.74 + 62, w - 48, 54, 30);
    c.fillStyle = '#d8232a'; c.fillRect(w - 150, 26, 120, 42);
    c.fillStyle = '#fff'; fit(c, 'LIVE', sans(800), w - 150, 28, 120, 42, 32, 'center');
  } else {
    c.fillStyle = '#eef1f5'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#26476f'; c.fillRect(0, 0, w, 54);
    c.fillStyle = '#fff'; fit(c, 'Inbox (4,281)', sans(600), 22, 0, 400, 54, 28);
    c.fillStyle = '#d9e0ea'; c.fillRect(0, 54, 230, h);
    ['Urgent', 'Quick question', 'Re: Re: Re: Fwd', 'Per my last email', 'Mandatory fun', 'Budget v19 FINAL', 'Can you hear me?'].forEach((s, i) => { c.fillStyle = i ? '#33445a' : '#b3261e'; fit(c, s, sans(i ? 500 : 700), 18, 70 + i * 62, 200, 44, 23); });
    c.fillStyle = '#1b2430'; fit(c, text || 'Got 5 minutes for a quick call?', sans(700), 262, 80, w - 300, h * 0.5, 96);
    c.fillStyle = '#b9c2ce';
    for (let i = 0; i < 5; i++) c.fillRect(262, h * 0.66 + i * 30, [640, 590, 660, 520, 300][i], 11);
  }
});

/** Marker pen on the glass board; the background stays clear. */
export const board = (text: string) => picture(1024, 640, true, (c, w, h) => {
  c.fillStyle = 'rgba(214, 232, 230, 0.16)';
  c.fillRect(0, 0, w, h);
  const pen = (s: number) => `600 ${s}px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive`;
  c.lineCap = 'round';
  if (text) { c.fillStyle = '#e0261c'; fit(c, text, pen, 60, 60, w - 120, h - 120, 190, 'center'); return; }
  c.fillStyle = '#16255c'; fit(c, 'Q3 GOALS', pen, 50, 26, 440, 90, 78);
  ['1. Synergy', '2. More synergy', '3. Circle back', '4. Smile'].forEach((s, i) => fit(c, s, pen, 60, 130 + i * 72, 440, 66, 50));
  c.strokeStyle = '#ff5a48'; c.lineWidth = 7; c.beginPath(); c.moveTo(580, 180);
  [[640, 210], [700, 190], [760, 300], [820, 340], [880, 470], [950, 540]].forEach(([x, y]) => c.lineTo(x, y)); c.stroke();
  c.strokeStyle = '#16255c'; c.lineWidth = 4; c.beginPath(); c.moveTo(560, 120); c.lineTo(560, 560); c.lineTo(970, 560); c.stroke();
  c.fillStyle = '#ff5a48'; fit(c, 'morale', pen, 760, 170, 200, 60, 50);
});

/** The player's words as an old master would have lettered them. */
export const canvasText = (text: string) => picture(1024, 780, false, (c, w, h) => {
  const back = c.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.65);
  back.addColorStop(0, '#6e5128'); back.addColorStop(1, '#1c120a');
  c.fillStyle = back;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,220,150' : '0,0,0'},.05)`; c.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 60, 2); }
  c.fillStyle = '#ecd9a6';
  fit(c, text, (s) => `italic 600 ${s}px "Snell Roundhand", Georgia, serif`, 90, 90, w - 180, h - 180, 210, 'center');
});

export const sign = (text: string, ink: string, back: string) => picture(256, 96, true, (c, w, h) => {
  c.fillStyle = back; c.fillRect(0, 0, w, h);
  c.fillStyle = ink; fit(c, text, sans(800), 12, 8, w - 24, h - 16, 78, 'center');
});

/** A framed print: overlapping shapes in a few warm colours. */
/** A price tag on a string. */
export const tagPicture = () => picture(96, 128, true, (c) => {
  c.fillStyle = '#e8201a';
  c.strokeStyle = '#fff';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(48, 8); c.lineTo(88, 44); c.lineTo(88, 120); c.lineTo(8, 120); c.lineTo(8, 44);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(48, 34, 8, 0, 7);
  c.fill();
  c.lineWidth = 11;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(29, 62); c.lineTo(67, 102); c.moveTo(67, 62); c.lineTo(29, 102);
  c.stroke();
});
export const print = () => picture(384, 512, false, (c, w, h) => {
  c.fillStyle = '#e9dfca'; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'multiply';
  const inks = ['#d2593a', '#e2a53a', '#2f5d62', '#1f2a37', '#b9805a'];
  for (let i = 0; i < 6; i++) {
    c.fillStyle = inks[Math.floor(Math.random() * inks.length)];
    c.beginPath();
    const x = w * (0.25 + Math.random() * 0.5), y = h * (0.2 + Math.random() * 0.6), r = 50 + Math.random() * 90;
    if (Math.random() < 0.6) c.arc(x, y, r, 0, Math.random() < 0.5 ? 7 : Math.PI); else c.rect(x - r / 2, y - r, r, r * 2);
    c.fill();
  }
});

/** Surfaces drawn here instead of photographed: colour, bumps and shine for one repeat. */
export function tiling(id: string) {
  const size = 512, [cols, rows] = { checker: [2, 2], subway: [2, 4], slab: [1, 1], concrete: [1, 1] }[id]!, w = size / cols, h = size / rows, gap = id === 'subway' ? 7 : id === 'concrete' ? 0 : 4;
  const canvas = () => { const el = document.createElement('canvas'); el.width = el.height = size; return el.getContext('2d')!; }, [colour, bumps, shine] = [canvas(), canvas(), canvas()];
  let a = 7;
  const random = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  colour.fillStyle = id === 'subway' ? '#b9b3a8' : '#8f8c86'; colour.fillRect(0, 0, size, size);
  bumps.fillStyle = '#8080ff'; bumps.fillRect(0, 0, size, size);
  shine.fillStyle = '#ffe600'; shine.fillRect(0, 0, size, size); // red: open to light, green: rough, blue: metal
  for (let row = 0; row < rows; row++) for (let k = -1; k < cols; k++) {
    const shift = id === 'subway' && row % 2 ? w / 2 : 0, x = k * w + shift + gap / 2, y = row * h + gap / 2, [tw, th] = [w - gap, h - gap], tone = 1 - random() * 0.05;
    const base = id === 'checker' ? ((k + row) & 1 ? [28, 28, 30] : [236, 232, 222]) : id === 'subway' ? [240, 238, 230] : id === 'slab' ? [214, 217, 220] : [150, 147, 141];
    colour.fillStyle = `rgb(${base.map((c) => Math.round(c * tone)).join(',')})`; colour.fillRect(x, y, tw, th);
    shine.fillStyle = id === 'concrete' ? '#ffbe00' : id === 'slab' ? '#ff6e00' : '#ff3200'; shine.fillRect(x, y, tw, th);
    if (!gap) continue;
    for (const [side, bx, by, bw, bh] of [['#5080e0', x, y, 5, th], ['#b080e0', x + tw - 5, y, 5, th], ['#80b0e0', x, y, tw, 5], ['#8050e0', x, y + th - 5, tw, 5]] as const) { bumps.fillStyle = side; bumps.fillRect(bx, by, bw, bh); }
  }
  // Wear: soft blotches everywhere, and specks and hairline cracks in concrete.
  for (let i = 0; i < (id === 'concrete' ? 260 : 50); i++) { colour.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '30,24,16'},${id === 'concrete' ? 0.05 : 0.02})`; colour.beginPath(); colour.ellipse(random() * size, random() * size, 12 + random() * 60, 8 + random() * 34, random() * 3, 0, 7); colour.fill(); }
  if (id === 'concrete') {
    for (let i = 0; i < 2600; i++) { const [x, y] = [random() * size, random() * size]; colour.fillStyle = `rgba(20,18,16,${random() * 0.25})`; colour.fillRect(x, y, 1.5, 1.5); bumps.fillStyle = `rgb(${110 + random() * 36},${110 + random() * 36},250)`; bumps.fillRect(x, y, 2, 2); }
    colour.strokeStyle = 'rgba(30,26,22,.5)';
    for (let i = 0; i < 3; i++) { let [x, y] = [random() * size, random() * size]; colour.beginPath(); colour.moveTo(x, y); for (let k = 0; k < 9; k++) colour.lineTo(x += random() * 40 - 12, y += random() * 40 - 16); colour.stroke(); }
  }
  const [map, normalMap, arm] = [colour, bumps, shine].map((c) => { const t = new CanvasTexture(c.canvas); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; return t; });
  map.colorSpace = SRGBColorSpace;
  return { map, normalMap, roughnessMap: arm, aoMap: arm };
}

/** A clear night above a glass roof. */
export const stars = () => picture(1024, 1024, true, (c, w, h) => {
  const sky = c.createRadialGradient(w * 0.7, h * 0.3, 20, w / 2, h / 2, w * 0.8);
  sky.addColorStop(0, '#2c3f66'); sky.addColorStop(1, '#070b18');
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(255,255,${200 + Math.random() * 55},${Math.random() ** 2})`; const s = 1 + Math.random() ** 6 * 4; c.fillRect(Math.random() * w, Math.random() * h, s, s); }
  c.fillStyle = '#f6f2e2'; c.beginPath(); c.arc(w * 0.7, h * 0.3, 44, 0, 7); c.fill();
});
