// Draws the pixel room and the project cards of the profile README into out/, as pictures that move by themselves.
// `node draw.mjs` asks GitHub and Open-Meteo for what is true right now. No packages needed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { BIG, BLINK, BUS, CAT, CLOUD, GANA, GER, HORSE, JET, KHUUR, MUG, PLANT, SWORD, TINY, WIDE } from './art.mjs';

const WHO = 'Gvnone';
const W = 300, ROOM = 170, H = 194, FLOOR = 130; // in pixels of the drawing, one is 3 wide on the page

/* ---------- Painting ---------- */

const grid = (w, h) => ({ w, h, px: Array(w * h) });
const put = (g, x, y, c) => { if (c && x >= 0 && y >= 0 && x < g.w && y < g.h) g.px[y * g.w + x] = c; };
const box = (g, x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(g, i, j, typeof c === 'function' ? c(i, j) : c); };
const draw = (g, { ink, rows }, x, y) => rows.forEach((row, j) => [...row].forEach((k, i) => put(g, x + i, y + j, ink[k])));
const frame = (g, x, y, w, h, c) => { box(g, x, y, w, 1, c); box(g, x, y + h - 1, w, 1, c); box(g, x, y, 1, h, c); box(g, x + w - 1, y, 1, h, c); };

/** How wide a text is in the small font, with the gap after its last letter. */
const wide = (s) => [...s.toUpperCase()].reduce((n, l) => n + (WIDE[l] ?? 3) + 1, 0);
const tiny = (g, s, x, y, c) => [...s.toUpperCase()].forEach((l) => {
  const w = WIDE[l] ?? 3;
  [...(TINY[l] ?? '00000')].forEach((d, j) => { for (let i = 0; i < w; i++) if (parseInt(d, 32) >> (w - 1 - i) & 1) put(g, x + i, y + j, c); });
  x += w + 1;
});
const big = (g, s, x, y, c) => [...s.toUpperCase()].forEach((l, n) => (BIG[l] ?? '').match(/../g)?.forEach((d, j) => {
  for (let i = 0; i < 5; i++) if (parseInt(d, 8) >> (4 - i) & 1) put(g, x + n * 6 + i, y + j, c);
}));

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hex = (v) => '#' + v.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, k) => hex(rgb(a).map((n, i) => n + (rgb(b)[i] - n) * k));
/** Where a 4 by 4 pattern of dots changes colour: whatever fades, fades in dots. */
const dots = (x, y) => ([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const fade = (colours, k, x, y) => colours[Math.max(0, Math.min(colours.length - 1, Math.floor(k * (colours.length - 1) + dots(x, y))))];
/** The same numbers every time, so that two pictures of the same moment are equal. */
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

const chunk = (name, data) => {
  const body = Buffer.concat([Buffer.from(name), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4);
  size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, sum]);
};
/** A grid as a PNG inside the SVG. As shapes the room was 14 times as big. */
function svg({ w, h, px }, x = 0, y = 0) {
  const head = Buffer.alloc(13), rows = Buffer.alloc((w * 4 + 1) * h);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6], 8); // 8 bits, with see-through
  for (let i = 0; i < w * h; i++) if (px[i]) rows.set([...rgb(px[i]), 255], Math.floor(i / w) + 1 + i * 4);
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  return `<image x="${x}" y="${y}" width="${w}" height="${h}" href="data:image/png;base64,${png.toString('base64')}"/>`;
}

/* ---------- The light ---------- */

const AMBIENT = { day: [0.96, 0.96, 1], dusk: [0.66, 0.56, 0.68], night: [0.4, 0.43, 0.64] };
const LAMPS = [ // x, y, how far, and its colour
  [61, 88, 96, [0.95, 0.66, 0.3]],
  [143, 70, 84, [0.14, 0.42, 0.4]],
  [176, 34, 130, [0.62, 0.42, 0.2]],
];
/** A grid as it looks in the light of the room, in steps that fade in dots. With `spot` all of it gets the light of that one place. */
const lit = (g, time, spot, more = 0) => {
  const weak = { day: 0.22, dusk: 0.7, night: 1 }[time], seen = {};
  const out = grid(g.w, g.h);
  g.px.forEach((c, i) => {
    const [x, y] = spot ?? [i % g.w, Math.floor(i / g.w)];
    const steps = LAMPS.map(([lx, ly, far]) => Math.floor(Math.max(0, 1 - Math.hypot(x - lx, (y - ly) * 1.15) / far) * 4 + (spot ? 0.5 : dots(x, y))));
    out.px[i] = seen[c + steps] ??= hex(rgb(c).map((n, k) => n * (AMBIENT[time][k] + more + LAMPS.reduce((sum, l, j) => sum + l[3][k] * steps[j] / 4 * weak, 0))));
  });
  return out;
};

/* ---------- Outside ---------- */

const SKY = {
  day: ['#4f93dc', '#6ba9e6', '#8dc0ee', '#b5d8f4', '#d6eaf7'],
  dusk: ['#2c2a5e', '#58407c', '#a04f7c', '#e27a5c', '#f8b765'],
  night: ['#0a1030', '#0f1840', '#152250', '#1e2f62', '#2a3f74'],
};
const GREY = { day: ['#8b9bb0', '#9caabc', '#aebac8', '#c0c9d4'], dusk: ['#45425f', '#5b5470', '#7a6a80', '#9a8088'], night: ['#151b31', '#1b2239', '#232b44', '#2d3650'] };
/** What the weather code of Open-Meteo means for the window. */
export const sky = (code) => code <= 1 ? 'clear' : code === 2 ? 'clouds' : code === 3 ? 'grey' : code <= 48 ? 'fog'
  : code >= 95 ? 'storm' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : 'rain';

const VIEW = [56, 50];
/** What you see through one window: the sky and what stands in front of it, apart, so that the clouds fit in between. */
function outside(city, { code, time, cold }) {
  const [w, h] = VIEW, kind = sky(code), closed = !['clear', 'clouds'].includes(kind);
  const back = grid(w, h), front = grid(w, h);
  box(back, 0, 0, w, h, (x, y) => fade(closed ? GREY[time] : SKY[time], y / 42, x, y));
  if (!closed && time === 'night') {
    const roll = dice(city === 'antwerp' ? 7 : 21);
    for (let i = 0; i < 26; i++) put(back, Math.floor(roll() * w), Math.floor(roll() * 30), i % 4 ? '#7f92c8' : '#f4f6ff');
  }
  if (!closed) {
    const [cx, cy, r, c, edge] = time === 'night' ? [43, 11, 5, '#f6efd2', '#d8cda4'] : [42, time === 'day' ? 11 : 24, 5, '#ffe98a', '#ffc94f'];
    box(back, cx - r, cy - r, r * 2 + 1, r * 2 + 1, (x, y) => { const d = Math.hypot(x - cx, y - cy); return d < r - 0.7 ? c : d < r + 0.3 ? edge : undefined; });
    if (time === 'night') { put(back, 41, 9, edge); put(back, 44, 12, edge); put(back, 45, 12, edge); put(back, 42, 13, edge); }
  }
  const dim = (c) => time === 'day' ? (closed ? mix(c, '#8d9aab', 0.25) : c) : time === 'dusk' ? mix(c, '#4a2f58', 0.5) : mix(c, '#101a3c', 0.66);
  const lamp = time === 'day' ? '#4a5a78' : '#ffd678', white = cold || kind === 'snow';
  if (city === 'antwerp') {
    // the cathedral: one tower that was finished, one that never was
    const stone = dim('#c9b99a'), shade = dim('#9c8b72'), hole = time === 'day' ? dim('#5d5347') : '#e9a94e';
    for (let y = 3; y < h; y++) {
      const half = y < 8 ? 0 : y < 13 ? 1 : y < 20 ? 2 : y < 29 ? 3 : 4;
      for (let x = -half; x <= half; x++) put(front, 17 + x, y, x > 0 ? shade : stone);
      if (y > 13 && y % 4 < 2) put(front, 17, y, hole);
      if (y > 20 && y % 4 < 2) { put(front, 15, y, hole); put(front, 19, y, hole); }
    }
    box(front, 16, 5, 3, 1, stone); box(front, 13, 29, 9, 1, stone); box(front, 14, 20, 7, 1, stone);
    box(front, 26, 27, 7, 23, (x) => x > 29 ? shade : stone); box(front, 25, 26, 9, 1, stone);
    for (let y = 30; y < 40; y += 4) { box(front, 28, y, 1, 2, hole); box(front, 30, y, 1, 2, hole); }
    box(front, 21, 33, 6, 12, shade);
    // houses with stepped gables, and light behind some of the windows
    const roll = dice(5);
    [[-3, 36, 11, '#a5483a'], [8, 39, 9, '#d9b26a'], [17, 37, 10, '#7f8fa8'], [27, 40, 9, '#b4583f'], [36, 35, 11, '#cfc0a2'], [47, 38, 11, '#8a4a3c']].forEach(([x, y, n, c]) => {
      const wall = dim(c), side = dim(mix(c, '#20263c', 0.35)), top = white ? dim('#eef3fb') : side;
      const steps = Math.floor(n / 2) - 1;
      for (let s = 0; s < steps; s++) { box(front, x + s, y - s, n - s * 2, 1, wall); put(front, x + s, y - s - 1, top); put(front, x + n - 1 - s, y - s - 1, top); }
      put(front, x + steps, y - steps, top); box(front, x, y + 1, n, h - y, (i) => i === x + n - 1 ? side : wall);
      for (let j = y + 1; j < h - 1; j += 4) for (let i = x + 2; i < x + n - 2; i += 3) box(front, i, j, 2, 2, roll() > 0.4 ? lamp : dim('#39435e'));
    });
  } else {
    // the steppe south of Ulaanbaatar: blue hills one behind the other, a ger and a horse
    const hills = time === 'dusk' ? ['#8a6a9c', '#5f5688', '#413f70'] : ['#7fa3cf', '#5580b4', '#3a6396'].map(dim);
    [[25, 5, 0.1, 0], [30, 4, 0.16, 2], [35, 3, 0.13, 5]].forEach(([y, a, f, p], n) => {
      for (let x = 0; x < w; x++) {
        const top = Math.round(y - a * Math.sin(x * f + p) - a / 2 * Math.sin(x * f * 2.7 + p));
        box(front, x, top, 1, h - top, hills[n]);
        if (white) box(front, x, top, 1, 1 + (x * 7 + n) % 3, dim('#dfe8f6'));
      }
    });
    box(front, 0, 39, w, h - 39, (x, y) => fade((white ? ['#f4f7fd', '#dbe5f5', '#c3d2ea'] : ['#9fbf5e', '#86a84c', '#6d9040']).map(dim), (y - 39) / 11, x, y));
    const tint = (a) => ({ rows: a.rows, ink: Object.fromEntries(Object.entries(a.ink).map(([k, c]) => [k, mix(dim(c), c, time === 'night' ? 0.22 : 0)])) });
    draw(front, tint(GER), 5, 31);
    if (time !== 'day') { box(front, 16, 40, 2, 3, '#ffc35c'); box(front, 14, 33, 2, 1, '#ffc35c'); }
    draw(front, tint(HORSE), 37, 37);
  }
  return { back, front, kind };
}

/** Clouds, rain, snow, fog and lightning, as moving parts: `behind` the houses or in front of them. */
function weather(kind, time, seed) {
  const [w, h] = VIEW, roll = dice(seed);
  const ink = { day: ['#ffffff', '#d5e1ef'], dusk: ['#e9a58c', '#a8688a'], night: ['#45558a', '#323f6c'] }[time];
  const clouds = { clear: 0, fog: 0, clouds: 3 }[kind] ?? 4, dark = !['clear', 'clouds'].includes(kind);
  let behind = '', before = '';
  for (let i = 0; i < clouds; i++) {
    const g = grid(21, 6), tone = dark ? ink.map((c) => mix(c, time === 'night' ? '#2d3650' : '#7f8a9c', 0.45)) : ink;
    draw(g, { ink: { w: tone[0], s: tone[1] }, rows: CLOUD }, 0, 0);
    behind += `<g class="drift" style="animation-duration:${60 + i * 17}s;animation-delay:-${(i * 27 + seed) % 60}s">${svg(g, 0, 2 + i * 6)}</g>`;
  }
  const falls = kind === 'snow' ? [['snow', 20, 1], ['snow slow', 14, 1]] : ['rain', 'storm'].includes(kind) ? [['rain', 30, 3]] : [];
  for (const [name, many, long] of falls) {
    const g = grid(w, h * 2);
    for (let i = 0; i < many; i++) {
      const x = Math.floor(roll() * w), y = Math.floor(roll() * (h - long));
      for (const top of [0, h]) box(g, x, y + top, 1, long, name === 'rain' ? (time === 'day' ? '#4f78b4' : '#86a5dc') : '#ffffff');
    }
    before += `<g class="${name}">${svg(g, 0, -h)}</g>`;
  }
  if (kind === 'storm') before += `<path class="flash" fill="#fff" d="M0 0h${w}v${h}H0z"/>`;
  if (kind === 'fog') for (let i = 0; i < 2; i++) {
    const g = grid(w * 2, h), c = { day: '#dfe5ec', dusk: '#a58c98', night: '#4a5675' }[time];
    box(g, 0, 0, w * 2, h, (x, y) => 0.25 + 0.3 * Math.sin(y * 0.28 + i * 3) + 0.1 * Math.sin(x * Math.PI / 28 * (1 + i)) > dots(x, y) ? c : undefined);
    before += `<g class="fog" style="animation-duration:${70 + i * 40}s">${svg(g)}</g>`;
  }
  return { behind, before };
}

/* ---------- The room ---------- */

const ORANGE = ['#f0a04a', '#dd7430', '#b3521f', '#7c3517'];
const KEY = ['#######', '#.....#', '#.###.#', '#.#.#.#', '#.#...#', '#.#####']; // the hammer pattern on Mongolian furniture
const pattern = (g, x, y, w, c) => box(g, x, y, w, 6, (i, j) => KEY[j - y][(i - x) % 8] === '#' ? c : undefined);

// a pile of books, one for each language: name, colour, x, y and width
const BOOKS = [['TYPESCRIPT', '#3178c6', 11, 99, 47], ['JAVA', '#c9742c', 14, 92, 41], ['PYTHON', '#3d8b5f', 12, 85, 44], ['SQL', '#8f4fae', 16, 78, 36]];

function furniture() {
  const g = grid(W, ROOM);
  box(g, 0, 0, W, FLOOR, (x, y) => x % 20 === 0 ? '#3b5488' : y < 4 ? '#3d568a' : '#46619a');
  box(g, 0, 98, W, 1, '#6f8bc2'); box(g, 0, 99, W, FLOOR - 99, (x) => x % 10 === 0 ? '#2f4674' : '#385183');
  box(g, 0, 125, W, 1, '#5d78b0'); box(g, 0, 126, W, 4, '#2c406c');
  // the floor
  box(g, 0, FLOOR, W, ROOM - FLOOR, (x, y) => {
    const row = Math.floor((y - FLOOR) / 8);
    return (y - FLOOR) % 8 === 7 || (x + row * 37) % 62 === 0 ? '#6b4128' : (x * 3 + row * 11) % 23 === 0 && y % 3 === 0 ? '#8a5636' : '#96603d';
  });
  box(g, 0, FLOOR, W, 1, '#4f3020');
  // the rug
  box(g, 84, 147, 124, 19, '#8f2f2a'); frame(g, 84, 147, 124, 19, '#e0a548'); frame(g, 86, 149, 120, 15, '#c9503a');
  for (let x = 94; x < 196; x += 12) box(g, x, 153, 7, 7, (i, j) => { const d = Math.abs(i - x - 3) + Math.abs(j - 156); return d === 3 ? '#e0a548' : d < 2 ? '#3c6cc0' : undefined; });
  for (let y = 147; y < 166; y += 2) { put(g, 83, y, '#e9d8b4'); put(g, 208, y, '#e9d8b4'); }
  // windows
  for (const x of [10, 226]) {
    box(g, x - 1, 7, 66, 60, '#2b3350'); box(g, x, 8, 64, 58, '#e7dfd0'); frame(g, x + 3, 11, 58, 52, '#9c9384'); box(g, x + 4, 12, 56, 50, '#3a4a70');
    box(g, x, 65, 64, 1, '#a89f8f'); box(g, x - 3, 66, 70, 2, '#f4ecdc'); box(g, x - 3, 68, 70, 1, '#8f8676');
    box(g, x - 3, 67, 70, 9, '#0d0f16'); frame(g, x - 3, 67, 70, 9, '#2e3448'); // what the window shows
  }
  // the chest on the left and the one on the right
  for (const [x, w] of [[8, 62], [232, 62]]) {
    box(g, x, 107, w, 30, '#1f1724'); box(g, x + 1, 108, w - 2, 28, ORANGE[1]); box(g, x + 1, 108, w - 2, 2, ORANGE[0]); box(g, x + 1, 134, w - 2, 2, ORANGE[2]);
    pattern(g, x + 4, 112, w - 7, ORANGE[3]);
    for (const d of [x + 4, x + w / 2 + 1]) {
      box(g, d, 120, w / 2 - 5, 13, ORANGE[2]); box(g, d + 1, 121, w / 2 - 7, 11, '#2f7f86'); frame(g, d + 2, 122, w / 2 - 9, 9, '#58b0a8');
      const cx = d + w / 4 - 3 | 0; box(g, cx, 125, 3, 3, '#f0c04e');
    }
    box(g, x + 3, 137, 4, 2, '#1f1724'); box(g, x + w - 7, 137, 4, 2, '#1f1724');
  }
  for (const [, c, x, y, w] of BOOKS) { box(g, x, y, w, 8, '#1a1a2a'); box(g, x + 1, y + 1, w - 2, 6, c); box(g, x + 1, y + 6, w - 2, 1, mix(c, '#000000', 0.3)); }
  // the desk, with a chair's worth of room in front of it
  for (const x of [90, 190]) { box(g, x, 108, 6, 35, '#1f1724'); box(g, x + 1, 108, 4, 34, ORANGE[2]); box(g, x + 1, 108, 1, 34, ORANGE[1]); }
  box(g, 86, 103, 114, 14, '#1f1724'); box(g, 87, 104, 112, 3, ORANGE[0]); box(g, 87, 107, 112, 9, ORANGE[1]); box(g, 87, 115, 112, 1, ORANGE[2]);
  pattern(g, 90, 108, 106, ORANGE[3]);
  // the screen
  box(g, 138, 97, 11, 5, '#1b2034'); box(g, 128, 101, 31, 2, '#39415f'); box(g, 96, 38, 95, 60, '#151a2c'); box(g, 97, 39, 93, 58, '#39415f'); box(g, 97, 39, 93, 1, '#5a6488');
  box(g, 100, 42, 87, 51, '#0b1a1c');
  // the name board
  box(g, 88, 9, 124, 21, '#0d0f16'); frame(g, 88, 9, 124, 21, '#2e3448'); box(g, 110, 0, 1, 9, '#1d2334'); box(g, 189, 0, 1, 9, '#1d2334');
  box(g, 90, 11, 120, 17, '#15161c');
  draw(g, KHUUR, 73, 103);
  draw(g, MUG, 192, 97);
  box(g, 118, 103, 44, 3, '#1a2034'); for (let y = 0; y < 2; y++) for (let x = 0; x < 20; x++) put(g, 120 + x * 2 + y, 103 + y, '#8d97b5'); // the keyboard
  draw(g, JET, 232, 92); box(g, 252, 105, 8, 2, '#39415f');
  draw(g, PLANT, 279, 91);
  return g;
}

/** Breaks a text into lines of at most `n` pixels in the small font. */
const wrap = (s, n) => s.split(/\s+/).reduce((lines, word) => {
  const longer = `${lines.at(-1)} ${word}`.trim();
  return wide(longer) <= n ? [...lines.slice(0, -1), longer] : [...lines, word];
}, ['']).filter(Boolean);

// Everything moves in steps of a pixel. Clouds that glide make a browser draw the whole room again 60 times a second.
const STYLE = `
image{image-rendering:pixelated}
.drift{animation:drift steps(79) infinite}@keyframes drift{from{transform:translateX(-22px)}to{transform:translateX(57px)}}
.rain{animation:fall .6s steps(25) infinite}.snow{animation:fall 7s steps(50) infinite}.slow{animation-duration:12s}@keyframes fall{to{transform:translateY(50px)}}
.fog{animation:fog steps(56) infinite}@keyframes fog{to{transform:translateX(-56px)}}
.flash{opacity:0;animation:flash 9s steps(1) infinite}@keyframes flash{62%{opacity:.75}63%{opacity:0}65%{opacity:.5}66%{opacity:0}}
.one{animation:swap 12s steps(1) infinite}.two{opacity:0;animation:swap 12s -6s steps(1) infinite}@keyframes swap{0%{opacity:1}50%{opacity:0}}
.blink{opacity:0;animation:blink 5s steps(1) infinite}@keyframes blink{94%{opacity:1}97%{opacity:0}}
.cursor{animation:swap 1.2s steps(1) infinite}
.a{animation:swap 1.6s steps(1) infinite}.b{opacity:0;animation:swap 1.6s -.8s steps(1) infinite}
.z{opacity:0;animation:z 4s steps(8) infinite}@keyframes z{0%{opacity:0;transform:translate(0,4px)}20%{opacity:1}80%{opacity:1}to{opacity:0;transform:translate(5px,-9px)}}
.breath{animation:breath 4s steps(1) infinite}@keyframes breath{50%{transform:translateY(1px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

/** The whole picture. `now` is what is true right now, see `look`. */
export function room(now) {
  const time = now.antwerp.time, parts = [], clips = [], keep = (id, d) => clips.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
  const inside = lit(furniture(), time);
  // what gives light itself is painted after the light fell
  const LED = ['#ffb547', '#7a4a10'];
  for (let y = 12; y < 28; y += 2) for (let x = 91; x < 210; x += 2) put(inside, x, y, '#1e1d20');
  for (const [name, x, label] of [['antwerp', 10, 'ANTWERP'], ['ulaanbaatar', 226, 'ULAANBAATAR']]) {
    const s = `${label} ${Math.round(now[name].temp) || 0}°`; // `|| 0` because -0.4 rounds to -0
    tiny(inside, s, x + Math.floor((65 - wide(s)) / 2), 69, LED[0]);
  }
  for (const [name, , x, y] of BOOKS) tiny(inside, name, x + 3, y + 1, '#fff7e6'); // not in dots, or nobody can read them
  // the lamp on the chest: always there, and lit when it gets dark
  const on = time !== 'day';
  box(inside, 60, 105, 9, 2, '#2a2438'); box(inside, 64, 92, 1, 13, '#2a2438');
  for (let y = 0; y < 9; y++) { const half = 3 + Math.floor(y / 2); box(inside, 64 - half, 84 + y, half * 2 + 1, 1, on ? (y > 5 ? '#fff0bd' : '#ffd678') : (y > 5 ? '#e2cfa4' : '#cdb888')); }
  // the bar at the bottom
  box(inside, 0, ROOM - 1, W, 1, '#07080c');
  parts.push(`<path fill="#0b0d12" d="M0 ${ROOM}h${W}v${H - ROOM}H0z"/>`, svg(inside));

  for (const [city, x] of [['antwerp', 14], ['ulaanbaatar', 230]]) {
    const view = outside(city, now[city]), air = weather(view.kind, now[city].time, x);
    keep(city, 'M0 0h27v24H0zM29 0h27v24H29zM0 26h27v24H0zM29 26h27v24H29z');
    parts.push(`<g transform="translate(${x} 12)"><g clip-path="url(#${city})">${svg(view.back)}${air.behind}${svg(view.front)}${air.before}</g>`,
      `<path fill="${{ day: '#e7dfd0', dusk: '#a88f90', night: '#6f6a78' }[time]}" d="M27 0h2v50h-2zM0 24h56v2H0z"/></g>`);
  }

  // the name board: two texts that take turns
  ['GANDUULGA GANSUKH', 'FULL-STACK DEVELOPER'].forEach((s, i) => {
    const g = grid(W, ROOM), x = 90 + Math.floor((120 - s.length * 6 + 1) / 2);
    big(g, s, x, 17, LED[1]); big(g, s, x, 16, LED[0]);
    parts.push(`<g class="${i ? 'two' : 'one'}">${svg(g)}</g>`);
  });

  // the screen: the latest public commits, going round
  const lines = now.commits.flatMap(({ repo, text }) => [['#ffb547', repo], ...wrap(text, 84).map((s) => ['#7df0a0', s]), ['', '']]);
  const long = Math.max(lines.length * 7, 49), text = grid(W, long * 2);
  for (const top of [0, long]) lines.forEach(([c, s], i) => tiny(text, s, 102, top + i * 7, c));
  keep('screen', 'M100 43h87v49h-87z');
  parts.push(`<g clip-path="url(#screen)"><g style="animation:up ${Math.round(long * 0.16)}s steps(${long}) infinite">${svg(text, 0, 44)}</g></g><path class="cursor" fill="#7df0a0" d="M183 88h3v2h-3z"/>`);

  // steam, Gana and the cat
  for (const [name, rows] of [['a', ['.s..', 's...', '.s.s', '..s.']], ['b', ['s...', '.s.s', 's.s.', '.s..']]]) {
    const g = grid(4, 4); draw(g, { ink: { s: time === 'day' ? '#dfe7f5' : '#8f97b8' }, rows }, 0, 0); parts.push(`<g class="${name}">${svg(g, 193, 92)}</g>`);
  }
  const still = (a, x, y, spot) => { const g = grid(a.rows[0].length, a.rows.length); draw(g, a, 0, 0); return svg(lit(g, time, spot, time === 'night' ? 0.25 : 0.05), x, y); }; // a little more light on who lives here
  const shadow = (x, y, w) => `<path fill="#120c18" opacity=".35" d="M${x} ${y}h${w}v1h${-w}zM${x + 2} ${y + 1}h${w - 4}v1h${4 - w}z"/>`;
  parts.push(shadow(207, 143, 18), still(GANA, 200, 100, [214, 115]), `<g class="blink">${still(BLINK, 200, 113, [214, 115])}</g>`);
  parts.push(shadow(117, 160, 24), still(CAT, 114, 147, [128, 150]));
  [['z', 0], ['z', 2]].forEach(([, wait]) => { const g = grid(3, 5); tiny(g, 'Z', 0, 0, '#dfe6ff'); parts.push(`<g class="z" style="animation-delay:${wait}s">${svg(g, 145, 138)}</g>`); });

  // the numbers
  const bar = grid(W, H);
  [[now.total, 'contributions', 'in a year'], [now.active, 'active', 'days'], [now.best, 'best streak', 'days'], [now.streak, 'streak now', 'days']].forEach(([n, label, unit], i) => {
    const x = 10 + i * 76; big(bar, String(n), x, 174, '#ffb547'); tiny(bar, unit, x + String(n).length * 6 + 2, 176, '#8b93a7'); tiny(bar, label, x, 184, '#8b93a7');
  });
  parts.push(svg(bar));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 3}" height="${H * 3}" shape-rendering="crispEdges"><style>${STYLE}
@keyframes up{to{transform:translateY(-${long}px)}}</style><defs>${clips.join('')}<clipPath id="all"><rect width="${W}" height="${H}" rx="4"/></clipPath></defs><g clip-path="url(#all)">${parts.join('')}</g></svg>\n`;
}

/* ---------- The contributions of this year ---------- */

const LEVELS = { NONE: '#22252f', FIRST_QUARTILE: '#6b4412', SECOND_QUARTILE: '#b06f18', THIRD_QUARTILE: '#f09c2c', FOURTH_QUARTILE: '#ffdf9a' };
/** One light a day, a column a week from Sunday on, like GitHub's own table. `days` is the whole year, also what is still to come. */
export function table(days) {
  const g = grid(W, 65), left = 22, top = 23, first = new Date(days[0].date).getUTCDay();
  const total = days.reduce((n, d) => n + d.contributionCount, 0), year = days[0].date.slice(0, 4);
  box(g, 0, 0, W, 65, '#0b0d12');
  big(g, year, 8, 5, '#ffb547'); tiny(g, `${total}`, 36, 7, '#dfe3ee'); tiny(g, total === 1 ? 'contribution' : 'contributions', 38 + wide(`${total}`), 7, '#8b93a7');
  days.forEach(({ date, contributionLevel }, i) => {
    const x = left + Math.floor((first + i) / 7) * 5, y = top + (first + i) % 7 * 5;
    box(g, x, y, 4, 4, LEVELS[contributionLevel]);
    if (date.endsWith('-01')) tiny(g, new Date(date).toLocaleString('en', { month: 'short', timeZone: 'UTC' }), x + (i ? 5 : 0), 16, '#8b93a7');
  });
  ['Mon', 'Wed', 'Fri'].forEach((s, i) => tiny(g, s, 20 - wide(s), top + 5 + i * 10, '#8b93a7'));
  tiny(g, 'less', 231, 7, '#8b93a7'); Object.values(LEVELS).forEach((c, i) => box(g, 248 + i * 5, 7, 4, 4, c)); tiny(g, 'more', 275, 7, '#8b93a7');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 65" width="${W * 3}" height="195" style="image-rendering:pixelated"><defs><clipPath id="c"><rect width="${W}" height="65" rx="4"/></clipPath></defs><g clip-path="url(#c)">${svg(g)}</g></svg>\n`;
}

/* ---------- The project cards ---------- */

const PICTURES = {
  life(g) {
    box(g, 0, 0, 46, 40, (x, y) => x % 2 || y % 2 ? '#0d0f16' : '#1c1f2b');
    draw(g, SWORD, 11, 4); tiny(g, 'HP', 4, 32, '#8b93a7'); box(g, 13, 32, 29, 5, '#3a1420'); box(g, 13, 32, 17, 5, '#e0453a'); box(g, 13, 32, 17, 1, '#ff8a70');
  },
  bemoz(g) {
    const view = outside('antwerp', { code: 1, time: 'dusk', cold: true });
    box(g, 0, 0, 46, 40, (x, y) => fade(SKY.dusk, y / 34, x, y));
    view.front.px.forEach((c, i) => put(g, i % 56, Math.floor(i / 56) - 12, c));
    box(g, 0, 35, 46, 5, (x, y) => dots(x, y) < 0.6 ? '#dfe5f5' : '#b9c4e0'); draw(g, GER, 14, 24); box(g, 25, 33, 2, 3, '#ffd678');
  },
  charcade(g) {
    box(g, 0, 0, 46, 40, '#0d0f16');
    for (const d of [0, 1]) { box(g, 16 + d * 12, 3, 2, 34, '#3f6fd0'); box(g, 6, 13 + d * 12, 34, 2, '#3f6fd0'); }
    const X = ['#.....#', '##...##', '.##.##.', '..###..', '.##.##.', '##...##', '#.....#'], O = ['.#####.', '##...##', '#.....#', '#.....#', '#.....#', '##...##', '.#####.'];
    [[0, 0, X], [1, 1, X], [2, 2, X], [2, 0, O], [1, 2, O]].forEach(([i, j, rows]) => draw(g, { ink: { '#': rows === X ? '#ffb547' : '#dfe8fa' }, rows }, 7 + i * 12 + (i ? 1 : 0), 4 + j * 12));
  },
  freight(g) {
    box(g, 0, 0, 46, 40, (x, y) => fade(SKY.day, y / 40, x, y));
    const cloud = { ink: { w: '#ffffff', s: '#cfe0f0' }, rows: CLOUD };
    draw(g, cloud, 24, 4); draw(g, cloud, -6, 30); draw(g, cloud, 31, 33); draw(g, JET, 1, 13);
  },
  trip(g) { // four by bus instead of alone in a car
    box(g, 0, 0, 46, 40, (x, y) => fade(SKY.day, y / 30, x, y));
    draw(g, { ink: { w: '#ffffff', s: '#cfe0f0' }, rows: CLOUD }, 25, 2);
    for (let x = 0; x < 46; x++) { const top = Math.round(20 - 4 * Math.sin(x * 0.13 + 1)); box(g, x, top, 1, 33 - top, (i, j) => fade(['#8fc46a', '#6fa84e', '#568a3e'], (j - top) / 13, i, j)); }
    box(g, 0, 33, 46, 7, '#4a5068'); box(g, 0, 33, 46, 1, '#8b93a7'); for (let x = 2; x < 46; x += 9) box(g, x, 37, 5, 1, '#e8e2c8');
    draw(g, BUS, 5, 19);
  },
  cair(g) { // the CO2 in a room: too high, and down again once the window is open
    box(g, 0, 0, 46, 40, '#0d0f16');
    for (let x = 3; x < 43; x += 2) { put(g, x, 15, '#e0453a'); put(g, x, 25, '#c98a2c'); }
    for (let x = 3; x < 43; x++) {
      const y = Math.round(x < 24 ? 31 - 20 * ((x - 3) / 21) ** 1.3 : 11 + 20 * (1 - Math.exp(-(x - 24) / 6))), c = y < 15 ? '#ff6a5c' : y < 25 ? '#ffb547' : '#5fd28a';
      box(g, x, y, 1, 2, c); box(g, x, y + 2, 1, 35 - y, (i, j) => dots(i, j) > 0.72 ? c : undefined);
    }
    tiny(g, 'CO2', 4, 4, '#dfe3ee'); box(g, 3, 37, 40, 1, '#3a4258');
  },
};
const CARDS = {
  life: ['Life tracker', ['A habit tracker that plays like a game:', 'every habit you tick is a blow against', 'the boss of the week.'], 'TypeScript, Expo, React Native'],
  bemoz: ['bemoz.be', ['The website of the Mongolian students', 'and young people in Belgium. I run it', 'as their IT member.'], 'TypeScript, Next.js'],
  charcade: ['Charcade', ['Board games in the browser, against', 'friends or an AI, made in a team of five.', 'Play a round on duulga.dev.'], 'Java, Spring Boot, React'],
  freight: ['Air freight', ['Plans cargo flights and keeps a 747', 'in balance, made in a team of two.', 'Load the plane on duulga.dev.'], 'Java, Spring Boot, React'],
  trip: ['Together Sustainable', ['Students go to events together, and the', 'app counts the CO2 they save. Made in a', 'team of four. Try it on duulga.dev.'], 'Java, Spring Boot, PostgreSQL'],
  cair: ['cAir', ['Sensors watch the air in every room and', 'warn when it gets bad. Made in a team', 'of five. Open a window on duulga.dev.'], 'Java, Spring Boot, PostgreSQL'],
};
export function card(name) {
  const [title, lines, tools] = CARDS[name], g = grid(46, 40), head = grid(140, 7);
  PICTURES[name](g); big(head, title, 0, 0, '#ffb547');
  const words = (s, y, c, font) => `<text x="160" y="${y}" fill="${c}" font-size="12.5" font-family="${font}">${s}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 144" width="430" height="144"><rect x=".5" y=".5" width="429" height="143" rx="9.5" fill="#0d0f16" stroke="#2e3448"/>`
    + `<g style="image-rendering:pixelated"><g transform="translate(10 12) scale(3)">${svg(g)}</g><g transform="translate(160 18) scale(2)">${svg(head)}</g></g>`
    + lines.map((s, i) => words(s, 54 + i * 18, '#dfe3ee', 'system-ui,-apple-system,Segoe UI,Helvetica,Arial,sans-serif')).join('')
    + words(tools, 124, '#8b93a7', 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace').replace('12.5', '11') + '</svg>\n';
}

/* ---------- What is true right now ---------- */

/** Numbers from GitHub's days, oldest first. Today may still be empty without ending the streak. */
export function count(days) {
  let run = 0, best = 0;
  const runs = days.map((n) => { run = n ? run + 1 : 0; best = Math.max(best, run); return run; });
  return { total: days.reduce((a, b) => a + b, 0), active: days.filter(Boolean).length, best, streak: runs.at(-1) || runs.at(-2) || 0 };
}
/** First lines only, and never one from a private repo, whoever's token this runs with. */
export const shown = (items) => items.filter((i) => i.repository.private === false && i.repository.name !== WHO).slice(0, 6)
  .map((i) => ({ repo: i.repository.name, text: i.commit.message.split('\n')[0] }));
export const place = ({ current: c, daily: d }) => {
  const near = [d.sunrise[0], d.sunset[0]].some((t) => Math.abs(Date.parse(t) - Date.parse(c.time)) < 40 * 60e3);
  return { code: c.weather_code, temp: c.temperature_2m, cold: c.temperature_2m <= 0, time: near ? 'dusk' : c.is_day ? 'day' : 'night' };
};

async function look() {
  const ask = async (url, options) => {
    for (let n = 1; ; n++) {
      try {
        const r = await fetch(url, { ...options, signal: AbortSignal.timeout(20e3) });
        if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
        return await r.json();
      } catch (e) { if (n === 3) throw e; await new Promise((done) => setTimeout(done, n * 5e3)); }
    }
  };
  const headers = { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'pixel-room' };
  const days = 'contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel}}}';
  const now = new Date().toLocaleString('en', { year: 'numeric', timeZone: 'Europe/Brussels' });
  const query = `{user(login:"${WHO}"){last:contributionsCollection{${days}}year:contributionsCollection(from:"${now}-01-01T00:00:00Z",to:"${now}-12-31T23:59:59Z"){${days}}}}`;
  const [places, github, commits] = await Promise.all([
    ask('https://api.open-meteo.com/v1/forecast?latitude=51.22,47.92&longitude=4.40,106.92&current=temperature_2m,weather_code,is_day&daily=sunrise,sunset&forecast_days=1&timezone=auto'),
    ask('https://api.github.com/graphql', { method: 'POST', headers, body: JSON.stringify({ query }) }),
    // only Gana's own repos: anybody can push a commit in Gana's name to a repo of theirs
    ask(`https://api.github.com/search/commits?q=user:${WHO}+author:${WHO}+is:public&sort=author-date&order=desc&per_page=30`, { headers }),
  ]);
  const [last, year] = ['last', 'year'].map((k) => github.data.user[k].contributionCalendar.weeks.flatMap((w) => w.contributionDays));
  return { antwerp: place(places[0]), ulaanbaatar: place(places[1]), ...count(last.map((d) => d.contributionCount)), year, commits: shown(commits.items) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const now = await look();
  mkdirSync('out', { recursive: true });
  writeFileSync('out/room.svg', room(now));
  writeFileSync('out/year.svg', table(now.year));
  for (const name in CARDS) writeFileSync(`out/${name}.svg`, card(name));
  console.log(now.antwerp, now.ulaanbaatar, `${now.total} contributions, ${now.commits.length} commits`);
}
