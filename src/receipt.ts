import { NAMES, type Run } from './modes.ts';
import type { Tally } from './scoring.ts';
import { labelOf } from './catalog.ts';

const WIDTH = 400, PAD = 26, FONT = 'ui-monospace, Menlo, Consolas, monospace', MOST_LINES = 14;
export const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
/** Milliseconds as minutes, seconds and tenths. */
export const stopwatch = (ms: number) => `${Math.floor(ms / 60_000)}:${((Math.floor(ms / 100) % 600) / 10).toFixed(1).padStart(4, '0')}`;

export type Facts = { run: Run; tally: Tally; rooms: string[]; seconds: number; hardest: number; peak: number; clock?: string; best: string; record: boolean; /** Speed Clear, once the room is done. */ cleared?: string };

/** Draws the bill on thermal paper. It never carries the player's name or anything they typed. */
export function drawReceipt({ run, tally, rooms, seconds, hardest, peak, clock, best, record, cleared }: Facts): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, rows: ((y: number) => number)[] = [];
  const ink = '#2a2723', inside = WIDTH - PAD * 2;
  const text = (s: string, size = 15, weight = 400, align: 'left' | 'center' = 'left') => rows.push((y) => { c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.fillText(s, align === 'center' ? WIDTH / 2 : PAD, y + size); return size * 1.45; });
  const pair = (left: string, right: string, size = 15, weight = 400) => rows.push((y) => {
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = 'right';
    c.fillText(right, WIDTH - PAD, y + size);
    c.textAlign = 'left';
    const room = inside - c.measureText(right).width - 10;
    let s = left;
    while (s.length > 1 && c.measureText(s).width > room) s = `${s.slice(0, -2).trimEnd()}…`;
    c.fillText(s, PAD, y + size);
    return size * 1.45;
  });
  const gap = (h: number) => rows.push(() => h), rule = () => rows.push((y) => { c.font = `15px ${FONT}`; c.textAlign = 'left'; c.fillText('-'.repeat(Math.floor(inside / c.measureText('-').width)), PAD, y + 11); return 20; });

  const now = new Date();
  gap(26);
  text('RAGE ROOM', 38, 800, 'center');
  text('DEMOLITION SERVICES', 14, 400, 'center');
  gap(6);
  text(`${now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}  ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`, 14, 400, 'center');
  rule();
  pair('SERVICE', NAMES[run.mode].toUpperCase());
  for (const m of run.modifiers) pair(`  ${m.name}`, m.text, 13);
  (rooms.length > 3 ? [`${rooms.length} rooms`] : rooms).forEach((name, i) => pair(i ? '' : 'LOCATION', name, 13));
  pair('TIME ON SITE', `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`);
  rule();
  const lines = [...tally.lines].sort((a, b) => b[1].total - a[1].total), shown = lines.slice(0, MOST_LINES), rest = lines.slice(MOST_LINES);
  for (const [label, { count, total }] of shown) pair(count > 1 ? `${count} x ${label}` : label, money(total));
  if (rest.length) pair(`${rest.reduce((s, [, l]) => s + l.count, 0)} other items`, money(rest.reduce((s, [, l]) => s + l.total, 0)));
  if (!lines.length) text('Nothing was harmed.', 15, 400, 'center');
  rule();
  pair('TOTAL', money(tally.score), 27, 800);
  rule();
  if (cleared) pair('CLEARED IN', cleared, 15, 700);
  if (tally.best) pair('PRICIEST WRECK', labelOf(tally.best.id), 13);
  pair('LONGEST COMBO', `${tally.longest} hits`, 13);
  pair('HARDEST HIT', `${Math.round(hardest)} J`, 13);
  pair('PEAK ENERGY', `${Math.round(peak * 100)}%`, 13);
  if (tally.challenges.length) pair('CHALLENGES', `${tally.challenges.filter((x) => x.done).length} of ${tally.challenges.length}`, 13);
  if (clock) pair('CLOCK STOPPED AT', clock, 13);
  if (best) { gap(8); text(record ? '*** NEW PERSONAL BEST ***' : `PERSONAL BEST ${best}`, 15, 700, 'center'); }
  gap(14);
  rows.push((y) => {
    // Bars from the total, so every bill looks different.
    let n = (Math.round(tally.score) * 7919 + 104729) >>> 0;
    for (let x = PAD + 24; x < WIDTH - PAD - 24;) { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; const w = 1 + (n >>> 29) / 2; c.fillRect(x, y, w, 46); x += w + 1.5 + ((n >>> 25) & 3); }
    return 56;
  });
  text('NO REFUNDS. NO EXCHANGES.', 13, 400, 'center');
  text('PLEASE RAGE AGAIN', 13, 400, 'center');
  gap(28);

  c.font = `15px ${FONT}`;
  // One dry run to learn the length, then the real one at double sharpness.
  const height = Math.ceil(rows.reduce((y, row) => y + row(y), 0));
  Object.assign(canvas, { width: WIDTH * 2, height: height * 2 });
  c.scale(2, 2);
  c.fillStyle = '#f4f0e6';
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(WIDTH, 0);
  c.lineTo(WIDTH, height - 8);
  for (let x = WIDTH, i = 0; x > 0; x -= 8, i++) c.lineTo(x - 8, height - (i % 2 ? 8 : 0));
  c.fill();
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(90,70,40,${Math.random() * 0.05})`; c.fillRect(Math.random() * WIDTH, Math.random() * height, 2, 2); }
  c.fillStyle = ink;
  rows.reduce((y, row) => y + row(y), 0);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Receipt. Total ${money(tally.score)}.`);
  return canvas;
}

/** Saves the picture, or opens the phone's own share sheet. */
export async function exportPicture(canvas: HTMLCanvasElement, share: boolean, name = 'rage-room-receipt.png') {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) return;
  const file = new File([blob], name, { type: 'image/png' });
  if (share && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }).catch(() => {}); return; }
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
