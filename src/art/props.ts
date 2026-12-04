// Objetos de cena: na mesa, no chão ou no céu.
import { W, darken, num as n } from './core';
import type { Ctx, Prop, Stage } from './types';

type Draw = (ctx: Ctx, x: number, y: number, k: number) => void;

// ---- objetos de mesa (y = tampo da mesa, k = escala ≈ 1 para pessoa de 70 px) ----

const TABLE: Partial<Record<Prop, Draw>> = {
  cake: ({ s, pal }, x, y, k) => {
    s.rrect(x - 12 * k, y - 12 * k, 24 * k, 12 * k, 2 * k, pal.tone('#f3dfc4'));
    s.rect(x - 12 * k, y - 8 * k, 24 * k, 3 * k, pal.tone('#c8553d'));
    s.rrect(x - 8 * k, y - 20 * k, 16 * k, 8 * k, 2 * k, pal.tone('#f7ead8'));
    s.ellipse(x, y, 16 * k, 2 * k, pal.tone('#d8d2c8'));
    s.circle(x, y - 22 * k, 2 * k, pal.tone('#c8553d'));
  },
  flowers: ({ s, pal, r }, x, y, k) => {
    for (let i = 0; i < 6; i++) {
      const fx = x + r.range(-7, 7) * k;
      const fy = y - r.range(16, 26) * k;
      s.line(x, y - 8 * k, fx, fy, pal.tone('#5f8a55'), 1.2 * k);
      s.circle(fx, fy, 3 * k, pal.tone(r.pick(['#e07a5f', '#f2a93b', '#f4c6cf', '#c8553d', '#ffffff'])));
    }
    s.path(`M${n(x - 5 * k)},${n(y)} L${n(x - 6 * k)},${n(y - 11 * k)} L${n(x + 6 * k)},${n(y - 11 * k)} L${n(x + 5 * k)},${n(y)} Z`, pal.tone('#7fa8b8'));
  },
  candles: ({ s, pal }, x, y, k) => {
    for (const dx of [-8, 0, 8]) {
      const h = (dx === 0 ? 16 : 11) * k;
      s.rect(x + dx * k - 2 * k, y - h, 4 * k, h, pal.tone('#f6efe2'));
      s.circle(x + dx * k, y - h - 15 * k, 18 * k, s.radial([[0, '#ffd27a', 0.55], [1, '#ffd27a', 0]]));
      s.ellipse(x + dx * k, y - h - 3 * k, 1.6 * k, 3 * k, '#ffcf6b');
    }
  },
  gift: ({ s, pal, r }, x, y, k) => {
    const c = pal.tone(r.pick(['#c8553d', '#12574d', '#3d5a80', '#7a5c8e']));
    s.rect(x - 9 * k, y - 15 * k, 18 * k, 15 * k, c);
    s.rect(x - 1.5 * k, y - 15 * k, 3 * k, 15 * k, pal.tone('#f2a93b'));
    s.rect(x - 10 * k, y - 17 * k, 20 * k, 4 * k, darken(c, 0.15));
    s.ellipse(x - 4 * k, y - 19 * k, 4 * k, 2.5 * k, pal.tone('#f2a93b'));
    s.ellipse(x + 4 * k, y - 19 * k, 4 * k, 2.5 * k, pal.tone('#f2a93b'));
  },
  phone: ({ s, pal }, x, y, k) => {
    s.rrect(x - 4 * k, y - 15 * k, 8 * k, 15 * k, 1.5 * k, pal.tone('#2b2f36'));
    s.rect(x - 3 * k, y - 13.5 * k, 6 * k, 11 * k, pal.night ? '#9fd3e8' : pal.tone('#8cc3d6'));
  },
  letter: ({ s, pal }, x, y, k) => {
    s.poly([[x - 14 * k, y], [x - 10 * k, y - 4 * k], [x + 14 * k, y - 4 * k], [x + 12 * k, y]], pal.tone('#f6f0e4'));
    s.rect(x - 10 * k, y - 12 * k, 15 * k, 9 * k, pal.tone('#efe4cf'), `transform="rotate(-8 ${n(x)} ${n(y)})"`);
    s.line(x - 8 * k, y - 9 * k, x + 2 * k, y - 10.5 * k, pal.tone('#8a8174'), 0.6 * k);
    s.line(x - 8 * k, y - 7 * k, x + 2 * k, y - 8.5 * k, pal.tone('#8a8174'), 0.6 * k);
  },
  paper: (ctx, x, y, k) => TABLE.letter!(ctx, x, y, k),
  book: ({ s, pal, r }, x, y, k) => {
    for (let i = 0; i < 3; i++) s.rect(x - 11 * k + i * k, y - (i + 1) * 4 * k, 20 * k, 4 * k, pal.tone(r.pick(['#12574d', '#c8553d', '#3d5a80', '#d4a373'])));
  },
  laptop: ({ s, pal }, x, y, k) => {
    s.poly([[x - 13 * k, y], [x + 13 * k, y], [x + 11 * k, y - 2 * k], [x - 11 * k, y - 2 * k]], pal.tone('#9aa1a8'));
    s.poly([[x - 10 * k, y - 2 * k], [x - 12 * k, y - 18 * k], [x + 10 * k, y - 18 * k], [x + 10 * k, y - 2 * k]], pal.tone('#3a3f47'));
    s.poly([[x - 9 * k, y - 3.5 * k], [x - 10.5 * k, y - 16.5 * k], [x + 8.5 * k, y - 16.5 * k], [x + 8.5 * k, y - 3.5 * k]], pal.night ? '#a8d8ea' : pal.tone('#9cc9d9'));
  },
  coffee: ({ s, pal }, x, y, k) => {
    for (const dx of [-6, 6]) {
      s.ellipse(x + dx * k, y, 6 * k, 1.5 * k, pal.tone('#e8e2d8'));
      s.path(`M${n(x + dx * k - 4 * k)},${n(y - 8 * k)} L${n(x + dx * k - 3 * k)},${n(y - 1)} L${n(x + dx * k + 3 * k)},${n(y - 1)} L${n(x + dx * k + 4 * k)},${n(y - 8 * k)} Z`, pal.tone('#f7f3ec'));
      s.stroke(`M${n(x + dx * k)},${n(y - 10 * k)} q2,-4 0,-7`, pal.tone('#ffffff'), 0.8 * k, 'opacity="0.6"');
    }
  },
  wine: ({ s, pal }, x, y, k) => {
    s.rrect(x - 3 * k, y - 22 * k, 6 * k, 22 * k, 2 * k, pal.tone('#3d4a32'));
    s.rect(x - 1.5 * k, y - 27 * k, 3 * k, 6 * k, pal.tone('#3d4a32'));
    for (const dx of [-9, 9]) {
      s.line(x + dx * k, y, x + dx * k, y - 7 * k, pal.tone('#e6eef0'), 0.8 * k);
      s.path(`M${n(x + dx * k - 3 * k)},${n(y - 14 * k)} Q${n(x + dx * k)},${n(y - 4 * k)} ${n(x + dx * k + 3 * k)},${n(y - 14 * k)} Z`, pal.tone('#8e3b46'));
    }
  },
  food: ({ s, pal, r }, x, y, k) => {
    for (const dx of [-12, 12]) {
      s.ellipse(x + dx * k, y - 1 * k, 9 * k, 2.5 * k, pal.tone('#f4efe6'));
      s.ellipse(x + dx * k, y - 2.5 * k, 5 * k, 2 * k, pal.tone(r.pick(['#d4a373', '#c8553d', '#93ad6c', '#e9c46a'])));
    }
    s.ellipse(x, y - 4 * k, 7 * k, 5 * k, pal.tone('#d08a4e'));
  },
  box: ({ s, pal }, x, y, k) => {
    s.rect(x - 14 * k, y - 18 * k, 28 * k, 18 * k, pal.tone('#c9a074'));
    s.rect(x - 14 * k, y - 18 * k, 28 * k, 4 * k, pal.tone('#b38a5f'));
    s.rect(x - 3 * k, y - 18 * k, 6 * k, 18 * k, pal.tone('#e3cfae'), 'opacity="0.6"');
  },
  map: ({ s, pal }, x, y, k) => {
    s.poly([[x - 16 * k, y], [x - 12 * k, y - 6 * k], [x + 16 * k, y - 6 * k], [x + 12 * k, y]], pal.tone('#efe2c2'));
    s.stroke(`M${n(x - 10 * k)},${n(y - 2 * k)} q6,-4 10,-1 t10,-2`, pal.tone('#c8553d'), 0.8 * k);
  },
  microscope: ({ s, pal }, x, y, k) => {
    s.rect(x - 8 * k, y - 3 * k, 16 * k, 3 * k, pal.tone('#3a3f47'));
    s.stroke(`M${n(x + 4 * k)},${n(y - 3 * k)} Q${n(x + 7 * k)},${n(y - 14 * k)} ${n(x)},${n(y - 20 * k)}`, pal.tone('#3a3f47'), 3 * k);
    s.rect(x - 4 * k, y - 26 * k, 5 * k, 14 * k, pal.tone('#e6e8ea'), `transform="rotate(-20 ${n(x)} ${n(y - 20 * k)})"`);
    s.rect(x - 7 * k, y - 10 * k, 12 * k, 2 * k, pal.tone('#9aa1a8'));
  },
  rings: ({ s, pal }, x, y, k) => {
    s.circle(x - 3 * k, y - 5 * k, 4 * k, 'none', `stroke="${pal.tone('#e2b84a')}" stroke-width="${n(1.6 * k)}"`);
    s.circle(x + 3 * k, y - 5 * k, 4 * k, 'none', `stroke="${pal.tone('#e2b84a')}" stroke-width="${n(1.6 * k)}"`);
  },
  clock: ({ s, pal }, x, y, k) => {
    s.circle(x, y - 10 * k, 9 * k, pal.tone('#f6f0e4'), `stroke="${pal.tone('#3a3f47')}" stroke-width="${n(1.5 * k)}"`);
    s.line(x, y - 10 * k, x, y - 16 * k, pal.tone('#3a3f47'), 1.2 * k);
    s.line(x, y - 10 * k, x + 4 * k, y - 8 * k, pal.tone('#3a3f47'), 1.2 * k);
  },
  medal: ({ s, pal }, x, y, k) => {
    s.poly([[x - 4 * k, y - 22 * k], [x, y - 10 * k], [x + 4 * k, y - 22 * k]], pal.tone('#3d5a80'));
    s.circle(x, y - 7 * k, 5 * k, pal.tone('#e2b84a'));
  },
};

// ---- objetos de chão (y = chão, k = escala) ----

const GROUND: Partial<Record<Prop, Draw>> = {
  bike: ({ s, pal }, x, y, k) => {
    const c = pal.tone('#12574d');
    const wr = 9 * k;
    s.circle(x - 13 * k, y - wr, wr, 'none', `stroke="${pal.tone('#2b2f36')}" stroke-width="${n(1.8 * k)}"`);
    s.circle(x + 13 * k, y - wr, wr, 'none', `stroke="${pal.tone('#2b2f36')}" stroke-width="${n(1.8 * k)}"`);
    s.stroke(`M${n(x - 13 * k)},${n(y - wr)} L${n(x - 2 * k)},${n(y - wr)} L${n(x + 7 * k)},${n(y - 20 * k)} L${n(x - 6 * k)},${n(y - 20 * k)} Z M${n(x - 2 * k)},${n(y - wr)} L${n(x - 7 * k)},${n(y - 23 * k)} M${n(x + 13 * k)},${n(y - wr)} L${n(x + 8 * k)},${n(y - 25 * k)}`, c, 1.8 * k);
    s.line(x - 10 * k, y - 23 * k, x - 4 * k, y - 23 * k, pal.tone('#2b2f36'), 2 * k);
    s.line(x + 6 * k, y - 25 * k, x + 11 * k, y - 26 * k, pal.tone('#2b2f36'), 1.6 * k);
  },
  suitcase: ({ s, pal, r }, x, y, k) => {
    const c = pal.tone(r.pick(['#c8553d', '#3d5a80', '#f2a93b', '#12574d']));
    s.rrect(x - 8 * k, y - 22 * k, 16 * k, 21 * k, 2.5 * k, c);
    s.stroke(`M${n(x - 3 * k)},${n(y - 22 * k)} v-4 h${n(6 * k)} v4`, pal.tone('#2b2f36'), 1.4 * k);
    s.circle(x - 5 * k, y - 0.5 * k, 1.5 * k, pal.tone('#2b2f36'));
    s.circle(x + 5 * k, y - 0.5 * k, 1.5 * k, pal.tone('#2b2f36'));
  },
  ambulance: (ctx, x, y, k) => vehicle(ctx, x, y, k, '#f4f1ea', 'ambulance'),
  police: (ctx, x, y, k) => vehicle(ctx, x, y, k, '#e9ecef', 'police'),
  car: (ctx, x, y, k) => vehicle(ctx, x, y, k, ctx.r.pick(['#c8553d', '#3d5a80', '#d4a373', '#7a8288']), 'car'),
  camper: (ctx, x, y, k) => vehicle(ctx, x, y, k, '#f1ece2', 'camper'),
  bus: (ctx, x, y, k) => vehicle(ctx, x, y, k, '#f2a93b', 'bus'),
  tram: (ctx, x, y, k) => vehicle(ctx, x, y, k, '#f0ebe0', 'tram'),
  tractor: ({ s, pal }, x, y, k) => {
    s.rect(x - 14 * k, y - 18 * k, 22 * k, 9 * k, pal.tone('#2a7a4a'));
    s.rect(x - 2 * k, y - 30 * k, 12 * k, 14 * k, pal.tone('#2a7a4a'));
    s.rect(x, y - 28 * k, 8 * k, 7 * k, pal.tone('#a9c9d6'));
    s.circle(x + 6 * k, y - 9 * k, 9 * k, pal.tone('#2b2f36'));
    s.circle(x - 11 * k, y - 5 * k, 5 * k, pal.tone('#2b2f36'));
  },
  camera: ({ s, pal }, x, y, k) => {
    s.line(x, y, x - 8 * k, y - 26 * k, pal.tone('#2b2f36'), 1.5 * k);
    s.line(x - 16 * k, y, x - 8 * k, y - 26 * k, pal.tone('#2b2f36'), 1.5 * k);
    s.line(x - 8 * k, y, x - 8 * k, y - 26 * k, pal.tone('#2b2f36'), 1.5 * k);
    s.rrect(x - 18 * k, y - 38 * k, 20 * k, 13 * k, 2 * k, pal.tone('#2b2f36'));
    s.rect(x + 2 * k, y - 35 * k, 7 * k, 7 * k, pal.tone('#3a3f47'));
    s.circle(x - 13 * k, y - 42 * k, 5 * k, pal.tone('#3a3f47'));
    s.circle(x - 3 * k, y - 42 * k, 5 * k, pal.tone('#3a3f47'));
  },
  mic: ({ s, pal }, x, y, k) => {
    s.line(x, y, x, y - 40 * k, pal.tone('#2b2f36'), 1.4 * k);
    s.line(x - 7 * k, y, x + 7 * k, y, pal.tone('#2b2f36'), 1.6 * k);
    s.rrect(x - 2.5 * k, y - 47 * k, 5 * k, 8 * k, 2.5 * k, pal.tone('#4a4f57'));
  },
  dog: ({ s, pal }, x, y, k) => {
    const c = pal.tone('#a0703e');
    s.rrect(x - 10 * k, y - 13 * k, 18 * k, 8 * k, 4 * k, c);
    for (const dx of [-8, -4, 3, 6]) s.rect(x + dx * k, y - 7 * k, 2 * k, 7 * k, c);
    s.circle(x + 9 * k, y - 15 * k, 4.5 * k, c);
    s.ellipse(x + 8 * k, y - 15 * k, 2 * k, 4 * k, pal.tone('#6e4a31'));
    s.line(x - 10 * k, y - 11 * k, x - 15 * k, y - 16 * k, c, 1.8 * k);
  },
  tent: ({ s, pal }, x, y, k) => {
    s.poly([[x - 24 * k, y], [x, y - 26 * k], [x + 24 * k, y]], pal.tone('#d07a3a'));
    s.poly([[x - 5 * k, y], [x, y - 20 * k], [x + 5 * k, y]], pal.tone('#5a3a22'));
  },
  fire: ({ s }, x, y, k) => {
    s.circle(x, y - 10 * k, 40 * k, s.radial([[0, '#ffb04a', 0.5], [1, '#ffb04a', 0]]));
    s.line(x - 9 * k, y, x + 9 * k, y - 3 * k, '#6e4a31', 2.5 * k);
    s.line(x - 9 * k, y - 3 * k, x + 9 * k, y, '#6e4a31', 2.5 * k);
    s.path(`M${n(x - 6 * k)},${n(y - 2 * k)} Q${n(x - 7 * k)},${n(y - 12 * k)} ${n(x)},${n(y - 20 * k)} Q${n(x + 7 * k)},${n(y - 12 * k)} ${n(x + 6 * k)},${n(y - 2 * k)} Z`, '#f2a93b');
    s.path(`M${n(x - 3 * k)},${n(y - 2 * k)} Q${n(x - 3 * k)},${n(y - 8 * k)} ${n(x)},${n(y - 12 * k)} Q${n(x + 3 * k)},${n(y - 8 * k)} ${n(x + 3 * k)},${n(y - 2 * k)} Z`, '#ffe08a');
  },
  xmastree: ({ s, pal, r }, x, y, k) => {
    s.rect(x - 2 * k, y - 6 * k, 4 * k, 6 * k, pal.tone('#6e4a31'));
    for (let i = 0; i < 3; i++) {
      const y0 = y - 5 * k - i * 12 * k;
      const w = (30 - i * 7) * k;
      s.poly([[x - w / 2, y0], [x + w / 2, y0], [x, y0 - 18 * k]], pal.tone('#2f6b4a'));
    }
    for (let i = 0; i < 9; i++) s.circle(x + r.range(-11, 11) * k, y - r.range(8, 36) * k, 1.4 * k, r.pick(['#ffd27a', '#c8553d', '#f6efe2']));
    s.circle(x, y - 46 * k, 2.5 * k, '#ffd27a');
  },
  signs: ({ s, pal, r }, x, y, k) => {
    for (let i = 0; i < 3; i++) {
      const sx = x + (i - 1) * 26 * k;
      const sy = y - r.range(52, 62) * k;
      s.line(sx, sy, sx, sy + 26 * k, pal.tone('#6e4a31'), 1.4 * k);
      s.rect(sx - 11 * k, sy - 12 * k, 22 * k, 13 * k, pal.tone(r.pick(['#f6efe2', '#f2a93b', '#e7f1ee'])));
      s.line(sx - 7 * k, sy - 7 * k, sx + 7 * k, sy - 7 * k, pal.tone('#c8553d'), 1.4 * k);
      s.line(sx - 7 * k, sy - 4 * k, sx + 4 * k, sy - 4 * k, pal.tone('#1f1b16'), 1 * k);
    }
  },
  flag: ({ s, pal, r }, x, y, k) => {
    s.line(x, y, x, y - 60 * k, pal.tone('#5b5f66'), 1.4 * k);
    const c = r.pick([['#1f1b16', '#c8553d', '#f2c94c'], ['#12574d', '#f6efe2', '#12574d'], ['#3d5a80', '#f6efe2', '#c8553d']]);
    for (let i = 0; i < 3; i++) s.rect(x, y - 60 * k + i * 5 * k, 22 * k, 5 * k, pal.tone(c[i]!));
  },
  boat: ({ s, pal }, x, y, k) => {
    s.path(`M${n(x - 18 * k)},${n(y - 6 * k)} L${n(x + 18 * k)},${n(y - 6 * k)} L${n(x + 13 * k)},${n(y)} L${n(x - 13 * k)},${n(y)} Z`, pal.tone('#f4efe6'));
    s.line(x, y - 6 * k, x, y - 44 * k, pal.tone('#6e4a31'), 1.2 * k);
    s.poly([[x + 1 * k, y - 43 * k], [x + 1 * k, y - 9 * k], [x + 20 * k, y - 9 * k]], pal.tone('#fbf8f2'));
    s.poly([[x - 1 * k, y - 36 * k], [x - 1 * k, y - 9 * k], [x - 13 * k, y - 9 * k]], pal.tone('#e9c46a'));
  },
  ferry: ({ s, pal }, x, y, k) => {
    s.path(`M${n(x - 40 * k)},${n(y - 10 * k)} L${n(x + 42 * k)},${n(y - 10 * k)} L${n(x + 34 * k)},${n(y)} L${n(x - 36 * k)},${n(y)} Z`, pal.tone('#f4efe6'));
    s.rect(x - 40 * k, y - 10 * k, 82 * k, 3 * k, pal.tone('#3d5a80'));
    s.rect(x - 20 * k, y - 22 * k, 40 * k, 12 * k, pal.tone('#f8f5ef'));
    for (let i = 0; i < 5; i++) s.rect(x - 17 * k + i * 7.5 * k, y - 19 * k, 4.5 * k, 4 * k, pal.tone('#5b6b70'));
    s.rect(x + 4 * k, y - 32 * k, 7 * k, 10 * k, pal.tone('#c8553d'));
  },
};

function vehicle(ctx: Ctx, x: number, y: number, k: number, color: string, kind: 'car' | 'ambulance' | 'police' | 'camper' | 'bus' | 'tram'): void {
  const { s, pal } = ctx;
  const body = pal.tone(color);
  const glass = pal.night ? '#6d88a6' : pal.tone('#a9c9d6');
  const len = kind === 'car' || kind === 'police' ? 48 : kind === 'bus' || kind === 'tram' ? 92 : 60;
  const hgt = kind === 'car' || kind === 'police' ? 14 : kind === 'bus' || kind === 'tram' ? 30 : 28;
  const x0 = x - (len / 2) * k;
  if (kind === 'car' || kind === 'police') {
    s.path(`M${n(x0 + 10 * k)},${n(y - 14 * k)} L${n(x0 + 16 * k)},${n(y - 24 * k)} L${n(x0 + 34 * k)},${n(y - 24 * k)} L${n(x0 + 40 * k)},${n(y - 14 * k)} Z`, body);
    s.path(`M${n(x0 + 15 * k)},${n(y - 15 * k)} L${n(x0 + 18 * k)},${n(y - 22 * k)} L${n(x0 + 32 * k)},${n(y - 22 * k)} L${n(x0 + 36 * k)},${n(y - 15 * k)} Z`, glass);
  }
  s.rrect(x0, y - (hgt + 4) * k + (kind === 'car' || kind === 'police' ? 10 * k : 0), len * k, (kind === 'car' || kind === 'police' ? hgt - 6 : hgt) * k, 3 * k, body);
  if (kind !== 'car' && kind !== 'police') {
    const wins = Math.floor(len / 12);
    for (let i = 0; i < wins; i++) s.rrect(x0 + (4 + i * 12) * k, y - (hgt) * k, 8 * k, 9 * k, 1.2 * k, glass);
  }
  if (kind === 'ambulance') {
    s.rect(x0, y - 14 * k, len * k, 3 * k, pal.tone('#c8553d'));
    s.rect(x0 + 34 * k, y - 34 * k, 8 * k, 3 * k, '#5aa0ff');
    s.circle(x0 + 38 * k, y - 34 * k, 10 * k, s.radial([[0, '#5aa0ff', 0.5], [1, '#5aa0ff', 0]]));
  }
  if (kind === 'police') {
    s.rect(x0, y - 12 * k, len * k, 3 * k, pal.tone('#1e5c8a'));
    s.rect(x0 + 21 * k, y - 27 * k, 8 * k, 3 * k, '#5aa0ff');
    s.circle(x0 + 25 * k, y - 27 * k, 10 * k, s.radial([[0, '#5aa0ff', 0.5], [1, '#5aa0ff', 0]]));
  }
  if (kind === 'camper') s.rect(x0, y - 16 * k, len * k, 4 * k, pal.tone('#e07a3a'));
  if (kind === 'tram') {
    s.rect(x0, y - 12 * k, len * k, 4 * k, pal.tone('#3d5a80'));
    s.line(x, y - (hgt + 4) * k, x - 8 * k, y - (hgt + 16) * k, pal.tone('#2b2f36'), 1 * k);
  }
  const wr = 5 * k;
  for (const wx of [x0 + 10 * k, x0 + (len - 10) * k]) {
    s.circle(wx, y - wr, wr, pal.tone('#2b2f36'));
    s.circle(wx, y - wr, wr * 0.45, pal.tone('#9aa1a8'));
  }
  if (pal.night) s.circle(x0 + len * k, y - 9 * k, 14 * k, s.radial([[0, '#fff3c4', 0.6], [1, '#fff3c4', 0]]));
}

// ---- objetos do céu / ambiente ----

function lights(ctx: Ctx, y0: number): void {
  const { s, r } = ctx;
  for (let row = 0; row < 2; row++) {
    const a = -20;
    const b = W + 20;
    const sag = 18 + row * 8;
    const y = y0 + row * 14;
    s.stroke(`M${a},${y} Q${W / 2},${y + sag * 2} ${b},${y}`, '#3a3530', 0.7, 'opacity="0.7"');
    for (let i = 1; i < 18; i++) {
      const t = i / 18;
      const x = a + (b - a) * t;
      const yy = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * (y + sag * 2) + t * t * y;
      const c = r.pick(['#ffd27a', '#ffe3a3', '#ffb86b']);
      s.circle(x, yy + 3, 6, s.radial([[0, c, 0.6], [1, c, 0]]));
      s.circle(x, yy + 3, 1.8, c);
    }
  }
}

function fireworks(ctx: Ctx): void {
  const { s, r } = ctx;
  for (let i = 0; i < 3; i++) {
    const cx = r.range(60, W - 60);
    const cy = r.range(30, 80);
    const c = r.pick(['#ffd27a', '#f4a3b5', '#9fd3e8', '#c9f0a0']);
    const rays: string[] = [];
    for (let j = 0; j < 16; j++) {
      const a = (j / 16) * Math.PI * 2;
      rays.push(`M${n(cx + Math.cos(a) * 6)},${n(cy + Math.sin(a) * 6)} L${n(cx + Math.cos(a) * 22)},${n(cy + Math.sin(a) * 22)}`);
    }
    s.stroke(rays.join(' '), c, 1.2, 'opacity="0.9"');
    s.circle(cx, cy, 28, s.radial([[0, c, 0.25], [1, c, 0]]));
  }
}

function balloons(ctx: Ctx): void {
  const { s, r, pal } = ctx;
  for (let i = 0; i < 6; i++) {
    const x = r.range(20, W - 20);
    const y = r.range(20, 70);
    const c = pal.tone(r.pick(['#c8553d', '#f2a93b', '#3d5a80', '#e07a5f', '#2a9d8f']));
    s.stroke(`M${n(x)},${n(y + 9)} q3,10 -2,22`, pal.tone('#6f675d'), 0.6);
    s.ellipse(x, y, 7, 9, c);
    s.ellipse(x - 2, y - 3, 1.5, 2.5, '#ffffff', 'opacity="0.5"');
  }
}

function lanterns(ctx: Ctx): void {
  const { s, r } = ctx;
  for (let i = 0; i < 7; i++) {
    const x = 30 + i * 70 + r.range(-10, 10);
    const y = r.range(20, 50);
    s.circle(x, y, 16, s.radial([[0, '#ffc66e', 0.5], [1, '#ffc66e', 0]]));
    s.rrect(x - 5, y - 6, 10, 12, 4, r.pick(['#f2a93b', '#e07a5f', '#ffd27a']));
  }
}

function plane(ctx: Ctx): void {
  const { s, r, pal } = ctx;
  const x = r.range(260, 400);
  const y = r.range(30, 60);
  const c = pal.tone('#f4f4f2');
  s.stroke(`M${n(x - 120)},${n(y + 18)} L${n(x - 20)},${n(y + 2)}`, '#ffffff', 2, 'opacity="0.5"');
  s.path(`M${n(x - 24)},${n(y)} L${n(x + 20)},${n(y - 4)} Q${n(x + 28)},${n(y - 3)} ${n(x + 20)},${n(y + 1)} L${n(x - 24)},${n(y + 4)} Z`, c);
  s.poly([[x - 2, y], [x + 6, y - 2], [x - 8, y + 12]], c);
  s.poly([[x - 20, y], [x - 16, y], [x - 25, y - 9]], c);
}

/** Desenha os adereços pedidos em volta do palco montado pelo cenário. */
export function drawProps(ctx: Ctx, st: Stage, props: Prop[]): void {
  const { r } = ctx;
  const k = st.scale / 70;
  const tableProps = props.filter((p) => TABLE[p]);
  const groundProps = props.filter((p) => GROUND[p] && !['boat', 'ferry'].includes(p));
  if (tableProps.length) {
    const t = st.table;
    if (t) {
      tableProps.forEach((p, i) => TABLE[p]!(ctx, t.x - t.w / 2 + (t.w * (i + 0.5)) / tableProps.length, t.y, k * 1.1));
    } else {
      // sem mesa: objetos pousados no primeiro plano
      tableProps.forEach((p, i) => TABLE[p]!(ctx, W * 0.12 + i * 34 * k, st.floor + 6, k * 1.25));
    }
  }
  groundProps.forEach((p, i) => {
    const big = ['ambulance', 'police', 'car', 'camper', 'bus', 'tram', 'tractor'].includes(p);
    const x = big ? r.range(W * 0.55, W * 0.75) : W * (0.82 - i * 0.12);
    GROUND[p]!(ctx, x, st.floor + (big ? 4 : 2), k * (big ? 1.25 : 1));
  });
}

export function drawSkyProps(ctx: Ctx, props: Prop[]): void {
  if (props.includes('fireworks')) fireworks(ctx);
  if (props.includes('balloons')) balloons(ctx);
  if (props.includes('plane')) plane(ctx);
}

export function drawOverlayProps(ctx: Ctx, props: Prop[]): void {
  if (props.includes('lights')) lights(ctx, 8);
  if (props.includes('lantern')) lanterns(ctx);
}

export { GROUND, TABLE, vehicle };
