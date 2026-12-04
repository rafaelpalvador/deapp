// Cenários: cada função desenha o fundo e devolve o "palco" (onde ficam pessoas e objetos).
import { H, W, darken, lighten, mix, num as n } from './core';
import {
  C, cloud, crowd, facade, ground, lampGlow, moon, palm, person, ridge, sky, skyline, tree,
} from './parts';
import { GROUND, TABLE, vehicle } from './props';
import type { Ctx, Setting, Stage } from './types';

type Draw = (ctx: Ctx) => Stage;

const has = (ctx: Ctx, p: string) => (ctx.spec.props as string[]).includes(p);

function snowCap(ctx: Ctx, y: number): void {
  if (ctx.spec.weather === 'snow') ctx.s.rect(0, y - 2, W, H - y + 2, ctx.pal.tone('#f4f6f7'), 'opacity="0.92"');
}

// ---------- interiores: utilidades ----------

function room(ctx: Ctx, wall: string, floorY: number, floor: string): void {
  const { s, pal } = ctx;
  const lit = pal.night ? 0.42 : pal.dusk ? 0.18 : 0;
  const w = mix(wall, '#2c2a3a', lit);
  s.rect(0, 0, W, floorY, s.linear([[0, darken(w, 0.06)], [1, w]]));
  const f = mix(floor, '#2c2a3a', lit * 0.8);
  s.rect(0, floorY, W, H - floorY, s.linear([[0, darken(f, 0.08)], [1, f]]));
  s.rect(0, floorY - 4, W, 4, darken(w, 0.18));
}

/** Janela mostrando o lado de fora (céu, telhados). */
function windowView(ctx: Ctx, x: number, y: number, w: number, h: number, frame = '#f4efe6', bars = true): void {
  const { s, pal, spec, r } = ctx;
  s.rect(x, y, w, h, s.linear([[0, pal.skyTop], [1, pal.skyBot]]));
  if (pal.night && spec.weather !== 'rain') {
    for (let i = 0; i < 6; i++) s.circle(x + r.range(3, w - 3), y + r.range(3, h * 0.5), 0.7, '#fff8e6', 'opacity="0.7"');
    if (w > 50) moon(ctx, x + w * 0.75, y + h * 0.25, Math.min(8, w * 0.08));
  } else if (!pal.night && spec.weather === 'clear') {
    s.circle(x + w * 0.7, y + h * 0.3, Math.min(9, w * 0.1), pal.dusk ? '#ffc66e' : '#fff7de', 'opacity="0.9"');
  }
  // telhados do outro lado da rua
  let rx = x;
  const roofCol = pal.tone('#a89484', 0.35);
  while (rx < x + w) {
    const bw = Math.min(r.range(14, 30), x + w - rx);
    const bh = r.range(h * 0.15, h * 0.42);
    s.rect(rx, y + h - bh, bw, bh, roofCol);
    if (pal.night && r.chance(0.6) && bw > 8) s.rect(rx + 3, y + h - bh + 4, 3, 3, pal.glow, 'opacity="0.8"');
    rx += bw;
  }
  if (spec.weather === 'rain' || spec.weather === 'storm') {
    const ls: string[] = [];
    for (let i = 0; i < w / 4; i++) ls.push(`M${n(x + r.range(0, w - 3))},${n(y + r.range(0, h - 8))} l1.5,6`);
    s.stroke(ls.join(' '), '#dfe7ee', 0.6, 'opacity="0.6"');
  } else if (spec.weather === 'snow') {
    for (let i = 0; i < w / 3; i++) s.circle(x + r.range(1, w - 1), y + r.range(1, h - 1), 0.9, '#ffffff');
  }
  const fr = pal.night ? darken(frame, 0.35) : frame;
  s.rect(x - 4, y - 4, w + 8, h + 8, 'none', `stroke="${fr}" stroke-width="5"`);
  if (bars) {
    s.rect(x + w / 2 - 1.5, y, 3, h, fr);
    s.rect(x, y + h * 0.42, w, 3, fr);
  }
  s.rect(x - 7, y + h + 3, w + 14, 4, darken(fr, 0.1));
}

function pendant(ctx: Ctx, x: number, y: number, color = '#2b2f36'): void {
  const { s, pal } = ctx;
  s.line(x, 0, x, y - 6, '#3a3530', 0.8);
  s.path(`M${n(x - 9)},${n(y)} Q${n(x)},${n(y - 14)} ${n(x + 9)},${n(y)} Z`, color);
  if (pal.night || pal.dusk || ctx.r.chance(0.5)) lampGlow(ctx, x, y + 8, 46, pal.night ? 0.55 : 0.3);
  s.ellipse(x, y, 5, 1.6, '#fff2c8');
}

function table(ctx: Ctx, cx: number, top: number, w: number, color = C.wood, legs = true): void {
  const { s, pal } = ctx;
  const c = pal.night ? darken(color, 0.3) : color;
  s.rect(cx - w / 2, top, w, 5, c);
  s.rect(cx - w / 2, top + 5, w, 2, darken(c, 0.25));
  if (legs) {
    s.rect(cx - w / 2 + 4, top + 7, 3, H - top, darken(c, 0.2));
    s.rect(cx + w / 2 - 7, top + 7, 3, H - top, darken(c, 0.2));
  }
}

function plant(ctx: Ctx, x: number, base: number, h: number): void {
  const { s, pal, r } = ctx;
  s.path(`M${n(x - h * 0.18)},${n(base - h * 0.32)} L${n(x + h * 0.18)},${n(base - h * 0.32)} L${n(x + h * 0.13)},${n(base)} L${n(x - h * 0.13)},${n(base)} Z`, pal.night ? '#6b4a3a' : '#b8673f');
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + r.range(-1.1, 1.1);
    const l = h * r.range(0.45, 0.75);
    const ex = x + Math.cos(a) * l;
    const ey = base - h * 0.32 + Math.sin(a) * l;
    s.path(`M${n(x)},${n(base - h * 0.32)} Q${n((x + ex) / 2 - 4)},${n((base - h * 0.32 + ey) / 2)} ${n(ex)},${n(ey)} Q${n((x + ex) / 2 + 4)},${n((base - h * 0.32 + ey) / 2)} ${n(x)},${n(base - h * 0.32)} Z`, pal.night ? '#355a45' : r.pick(['#5f8a55', '#7ea35f', '#4f7a4a']));
  }
}

function shelf(ctx: Ctx, x: number, y: number, w: number, rows: number): void {
  const { s, r, pal } = ctx;
  const wood = pal.night ? '#5a4030' : C.wood;
  for (let i = 0; i < rows; i++) {
    const yy = y + i * 20;
    s.rect(x, yy, w, 3, wood);
    let bx = x + 3;
    while (bx < x + w - 6) {
      const bw = r.range(3, 6);
      const bh = r.range(10, 16);
      const col = r.pick(['#c8553d', '#12574d', '#3d5a80', '#d4a373', '#7a5c8e', '#e9c46a', '#6f675d']);
      s.rect(bx, yy - bh, bw, bh, pal.night ? darken(col, 0.4) : col);
      bx += bw + 0.8;
      if (r.chance(0.12)) bx += 8;
    }
  }
}

function frame(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const { s, r, pal } = ctx;
  s.rect(x - 3, y - 3, w + 6, h + 6, pal.night ? '#5a4030' : '#b08a5a');
  const a = r.pick(['#8dbcd2', '#e8c9a0', '#93ad6c', '#e07a5f', '#3d5a80']);
  const b = r.pick(['#f2a93b', '#12574d', '#c8553d', '#f7f3ec']);
  s.rect(x, y, w, h, pal.tone(a));
  if (r.chance(0.5)) {
    s.circle(x + w * r.range(0.3, 0.7), y + h * 0.4, Math.min(w, h) * 0.2, pal.tone(b));
    s.rect(x, y + h * 0.65, w, h * 0.35, pal.tone(darken(a, 0.2)));
  } else {
    s.poly([[x, y + h], [x + w * 0.4, y + h * 0.3], [x + w * 0.7, y + h * 0.7], [x + w, y + h * 0.2], [x + w, y + h]], pal.tone(b));
  }
}

function sofa(ctx: Ctx, cx: number, base: number, w: number, color: string): void {
  const { s, pal } = ctx;
  const c = pal.night ? darken(color, 0.35) : color;
  s.rrect(cx - w / 2, base - 46, w, 30, 8, darken(c, 0.08));
  s.rrect(cx - w / 2 - 6, base - 30, 16, 26, 6, c);
  s.rrect(cx + w / 2 - 10, base - 30, 16, 26, 6, c);
  s.rrect(cx - w / 2 + 8, base - 24, w - 16, 18, 5, lighten(c, 0.06));
  s.rect(cx - w / 2, base - 5, 4, 5, '#3a3530');
  s.rect(cx + w / 2 - 4, base - 5, 4, 5, '#3a3530');
}

function floorLamp(ctx: Ctx, x: number, base: number): void {
  const { s, pal } = ctx;
  s.line(x, base, x, base - 80, '#3a3530', 1.6);
  s.path(`M${n(x - 12)},${n(base - 78)} L${n(x - 7)},${n(base - 96)} L${n(x + 7)},${n(base - 96)} L${n(x + 12)},${n(base - 78)} Z`, '#f1e3c2');
  if (pal.night || pal.dusk) lampGlow(ctx, x, base - 80, 80, 0.55);
}

// ---------- exteriores ----------

const street: Draw = (ctx) => {
  const { s, r, pal, spec } = ctx;
  sky(ctx, 150);
  skyline(ctx, 118, 0.6);
  const base = 182;
  let x = -r.range(0, 30);
  while (x < W) {
    const w = r.range(62, 96);
    const h = r.range(95, 135);
    facade(ctx, x, w, h, base, r.pick(C.buildings), { roof: r.pick(['flat', 'mansard', 'flat', 'gable'] as const), shop: r.chance(0.45) });
    x += w;
  }
  s.rect(0, base, W, 10, pal.tone('#c9c1b5'));
  s.rect(0, base + 10, W, H - base - 10, pal.tone(spec.weather === 'rain' ? '#6f6c6c' : C.road));
  if (spec.weather === 'rain') for (let i = 0; i < 6; i++) s.ellipse(r.range(0, W), r.range(205, 235), r.range(20, 50), 2, pal.night ? '#ffd98a' : '#b9c7d0', 'opacity="0.35"');
  for (let i = 0; i < 6; i++) s.rect(i * 90 + 20, 218, 40, 3, pal.tone('#e6e0d4'), 'opacity="0.7"');
  for (const lx of [r.range(30, 120), r.range(330, 440)]) {
    s.line(lx, base + 6, lx, base - 70, pal.tone('#2f3542'), 2);
    s.rrect(lx - 5, base - 78, 10, 8, 2, pal.tone('#2f3542'));
    if (pal.night || pal.dusk) lampGlow(ctx, lx, base - 70, 50, 0.6);
  }
  if (spec.season !== 'winter' || r.chance(0.5)) for (const tx of [r.range(150, 210), r.range(250, 310)]) tree(ctx, tx, base + 6, 70);
  snowCap(ctx, base + 2);
  return { floor: base + 8, x0: 40, x1: 440, scale: 62 };
};

const square: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 150);
  const base = 170;
  let x = -10;
  while (x < W) {
    const w = r.range(55, 80);
    facade(ctx, x, w, r.range(85, 115), base, r.pick(C.buildings), { roof: r.pick(['gable', 'mansard'] as const), depth: 0.25, shop: r.chance(0.5) });
    x += w;
  }
  s.rect(0, base, W, H - base, s.linear([[0, pal.tone('#c9bba5', 0.2)], [1, pal.tone('#b6a68e')]]));
  for (let i = 0; i < 14; i++) s.line(0, base + i * 6 + i * i * 0.4, W, base + i * 6 + i * i * 0.4, pal.tone('#a8987f'), 0.5, 'opacity="0.5"');
  snowCap(ctx, base);
  return { floor: 222, x0: 30, x1: 450, scale: 72 };
};

const station: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  const wall = pal.tone('#d8cdb8');
  s.rect(0, 0, W, H, pal.night ? '#1c2434' : wall);
  // vidro do telhado em arco
  const glass = s.linear([[0, pal.skyTop], [1, pal.skyBot]]);
  s.path(`M-20,150 Q${W / 2},-70 ${W + 20},150 L${W + 20},0 L-20,0 Z`, glass, 'opacity="0.85"');
  const iron = pal.tone('#4a5560');
  s.stroke(`M-20,150 Q${W / 2},-70 ${W + 20},150`, iron, 5);
  s.stroke(`M-20,160 Q${W / 2},-40 ${W + 20},160`, iron, 2);
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const x = -20 + (W + 40) * t;
    const y = (1 - t) * (1 - t) * 150 + 2 * (1 - t) * t * -70 + t * t * 150;
    s.line(x, y, x, 160, iron, 1.2, 'opacity="0.8"');
  }
  // trem
  const ty = 190;
  s.rrect(-20, ty - 52, 300, 50, 10, pal.tone('#c8553d'));
  s.rect(-20, ty - 22, 300, 6, pal.tone('#f4efe6'));
  for (let i = 0; i < 9; i++) s.rrect(-6 + i * 32, ty - 46, 20, 16, 3, pal.night ? '#ffd98a' : pal.tone('#a9c9d6'));
  s.path(`M280,${ty - 52} Q330,${ty - 50} 336,${ty - 10} L280,${ty - 2} Z`, pal.tone('#c8553d'));
  // plataforma
  s.rect(0, ty - 2, W, H - ty + 2, pal.tone('#b9b1a4'));
  s.rect(0, ty - 2, W, 4, pal.tone('#f2c94c'));
  // placa e relógio
  s.rrect(330, 70, 80, 18, 2, pal.tone('#24466a'));
  s.rect(340, 77, 40, 3, '#ffffff', 'opacity="0.8"');
  s.circle(420, 110, 12, pal.tone('#f6f0e4'), `stroke="${pal.tone('#2b2f36')}" stroke-width="2"`);
  s.line(420, 110, 420, 102, '#2b2f36', 1.4);
  s.line(420, 110, 426, 112, '#2b2f36', 1.4);
  void r;
  return { floor: 228, x0: 40, x1: 440, scale: 76 };
};

const park: Draw = (ctx) => {
  const { s, r, pal, spec } = ctx;
  sky(ctx, 160);
  if (r.chance(0.5)) skyline(ctx, 150, 0.7, false);
  ridge(ctx, 160, 12, pal.tone(C.grassFar, 0.4));
  for (let i = 0; i < 9; i++) tree(ctx, r.range(0, W), 165, r.range(45, 70), 0.35);
  ground(ctx, 170, pal.tone(C.grass), pal.tone(C.grassFar, 0.2));
  s.path(`M${W * 0.4},170 Q${W * 0.55},200 ${W * 0.35},${H} L${W * 0.75},${H} Q${W * 0.7},200 ${W * 0.5},170 Z`, pal.tone('#d9c7a5'));
  if (r.chance(0.4)) s.ellipse(110, 190, 70, 10, pal.tone(C.water, 0.1));
  tree(ctx, 40, 210, 140);
  tree(ctx, 440, 215, 130);
  // banco
  const bx = r.range(280, 340);
  s.rect(bx, 200, 50, 4, pal.tone(C.wood));
  s.rect(bx, 190, 50, 3, pal.tone(C.wood));
  s.rect(bx + 4, 204, 2, 10, pal.tone('#3a3530'));
  s.rect(bx + 44, 204, 2, 10, pal.tone('#3a3530'));
  if (spec.season === 'autumn') for (let i = 0; i < 40; i++) s.ellipse(r.range(0, W), r.range(175, H), 2, 1, pal.tone(r.pick(['#c9803e', '#d79a3f', '#b5603a'])));
  snowCap(ctx, 170);
  return { floor: 222, x0: 80, x1: 400, scale: 68 };
};

const forest: Draw = (ctx) => {
  const { r, pal } = ctx;
  sky(ctx, 150);
  ridge(ctx, 140, 25, pal.tone(C.pine, 0.75));
  for (let i = 0; i < 18; i++) tree(ctx, r.range(0, W), 160, r.range(50, 80), 0.55, 'pine');
  ground(ctx, 165, pal.tone('#6f8f52'), pal.tone('#7f9a62', 0.3));
  for (let i = 0; i < 9; i++) tree(ctx, r.range(0, W), 185 + r.range(0, 8), r.range(80, 110), 0.2, r.chance(0.6) ? 'pine' : 'round');
  ctx.s.path(`M200,${H} Q230,200 250,175 L262,175 Q260,205 300,${H} Z`, pal.tone('#b8a17d'));
  tree(ctx, 30, 245, 190, 0, 'pine');
  tree(ctx, 455, 245, 170, 0, 'pine');
  snowCap(ctx, 168);
  return { floor: 226, x0: 120, x1: 360, scale: 64 };
};

const mountains: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 170);
  ridge(ctx, 120, 30, pal.tone('#7d8f7a', 0.8), 50);
  ridge(ctx, 150, 20, pal.tone(C.pine, 0.55), 40);
  // pilares de arenito (Sächsische Schweiz)
  const pillars = r.int(4, 7);
  for (let i = 0; i < pillars; i++) {
    const x = r.range(20, W - 40);
    const w = r.range(22, 46);
    const h = r.range(70, 140);
    const top = 200 - h;
    const col = pal.tone(C.stone, 0.25);
    s.path(`M${n(x)},200 L${n(x + 3)},${n(top + 8)} Q${n(x + w / 2)},${n(top - 6)} ${n(x + w - 3)},${n(top + 6)} L${n(x + w)},200 Z`, col);
    for (let j = 1; j < 5; j++) s.line(x + 2, top + (h * j) / 5, x + w - 2, top + (h * j) / 5 + r.range(-3, 3), pal.tone(darken(C.stone, 0.25), 0.25), 0.8);
    s.path(`M${n(x + 6)},${n(top + 4)} Q${n(x + w / 2)},${n(top - 10)} ${n(x + w - 6)},${n(top + 4)} Z`, pal.tone(C.pine, 0.2));
  }
  if (has(ctx, 'bridge')) {
    const y = 108;
    s.rect(120, y, 220, 6, pal.tone('#b48c64', 0.2));
    for (let i = 0; i < 6; i++) s.path(`M${130 + i * 36},${y + 6} q18,24 36,0 Z`, pal.tone('#b48c64', 0.2));
    for (let i = 0; i < 6; i++) s.rect(126 + i * 36, y + 6, 6, 90, pal.tone('#b48c64', 0.25));
  }
  if (ctx.spec.weather === 'fog' || r.chance(0.4)) s.rect(0, 170, W, 40, s.linear([[0, pal.haze, 0], [0.5, pal.haze, 0.6], [1, pal.haze, 0]]));
  ground(ctx, 200, pal.tone('#7b8a5a'), pal.tone('#8d9a6a', 0.2));
  if (has(ctx, 'hut')) hut(ctx, 360, 214);
  tree(ctx, 25, 245, 150, 0, 'pine');
  snowCap(ctx, 202);
  return { floor: 228, x0: 80, x1: 330, scale: 60 };
};

function hut(ctx: Ctx, x: number, base: number): void {
  const { s, pal } = ctx;
  s.rect(x - 34, base - 34, 68, 34, pal.tone('#8a5a3a'));
  for (let i = 1; i < 5; i++) s.line(x - 34, base - i * 7, x + 34, base - i * 7, pal.tone('#6e4a31'), 0.8);
  s.poly([[x - 42, base - 32], [x, base - 62], [x + 42, base - 32]], pal.tone('#5b3a2a'));
  s.rect(x - 6, base - 20, 12, 20, pal.tone('#3a2a1e'));
  s.rect(x + 14, base - 26, 10, 9, pal.night ? '#ffd98a' : pal.tone('#a9c9d6'));
  if (pal.night) lampGlow(ctx, x + 19, base - 22, 30, 0.5);
  s.rect(x + 18, base - 64, 7, 14, pal.tone('#6f675d'));
}

const coast: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  const hz = 128;
  sky(ctx, hz);
  s.rect(0, hz, W, 70, s.linear([[0, pal.tone(lighten(C.water, 0.25), 0.2)], [1, pal.tone(C.water)]]));
  for (let i = 0; i < 12; i++) s.line(r.range(0, W), r.range(hz + 6, 190), r.range(0, W), 0, pal.tone('#ffffff'), 0.8, 'opacity="0"');
  for (let i = 0; i < 14; i++) {
    const x = r.range(0, W);
    const y = r.range(hz + 6, 190);
    s.line(x, y, x + r.range(10, 30), y, pal.tone(lighten(C.water, 0.45)), 1, 'opacity="0.6"');
  }
  if (!pal.night && ctx.spec.weather === 'clear' && ctx.spec.time !== 'day') s.rect(r.range(150, 330), hz + 2, 40, 60, s.linear([[0, '#ffd28a', 0.5], [1, '#ffd28a', 0]]));
  if (has(ctx, 'cliffs')) {
    const cx = r.chance(0.5) ? 0 : W - 170;
    s.path(`M${cx},${hz + 70} L${cx},${hz - 30} Q${cx + 50},${hz - 45} ${cx + 90},${hz - 30} L${cx + 170},${hz - 10} L${cx + 170},${hz + 70} Z`, pal.tone('#f2efe6', 0.1));
    s.path(`M${cx},${hz - 30} Q${cx + 50},${hz - 45} ${cx + 90},${hz - 30} L${cx + 170},${hz - 10} L${cx + 170},${hz - 4} L${cx},${hz - 22} Z`, pal.tone(C.leaf, 0.2));
    for (let i = 0; i < 6; i++) s.line(cx + 20 + i * 25, hz - 25, cx + 25 + i * 25, hz + 60, pal.tone('#d9d4c6', 0.1), 1);
  }
  if (has(ctx, 'lighthouse')) {
    const lx = r.chance(0.5) ? 70 : 400;
    s.poly([[lx - 9, 190], [lx - 6, 120], [lx + 6, 120], [lx + 9, 190]], pal.tone('#f4efe6'));
    for (const y of [130, 150, 170]) s.poly([[lx - 7.5, y + 10], [lx - 6.8, y], [lx + 6.8, y], [lx + 7.5, y + 10]], pal.tone('#c8553d'));
    s.rect(lx - 7, 110, 14, 10, pal.night ? '#ffe08a' : pal.tone('#2b2f36'));
    s.poly([[lx - 8, 110], [lx, 100], [lx + 8, 110]], pal.tone('#2b2f36'));
    if (pal.night || ctx.spec.weather === 'fog') s.poly([[lx, 115], [lx + 200, 95], [lx + 200, 135]], '#fff3c4', 'opacity="0.25"');
  }
  if (has(ctx, 'ferry')) GROUND.ferry!(ctx, r.range(160, 320), hz + 26, 1.1);
  if (has(ctx, 'boat')) GROUND.boat!(ctx, r.range(120, 360), hz + 40, 1);
  // dunas e praia
  s.path(`M0,200 Q${W * 0.25},180 ${W * 0.5},196 T${W},190 L${W},${H} L0,${H} Z`, pal.tone(C.sand));
  ridge(ctx, 205, 18, pal.tone('#d9bf8a'), 80);
  for (let i = 0; i < 30; i++) {
    const x = r.range(0, W);
    const y = r.range(188, 215);
    s.line(x, y, x + r.range(-4, 4), y - r.range(6, 14), pal.tone('#9aa86a'), 0.9);
  }
  for (let i = 0; i < 4; i++) {
    const x = r.range(40, W - 40);
    const y = r.range(30, 80);
    if (!pal.night) s.stroke(`M${n(x - 6)},${n(y)} q3,-3 6,0 q3,-3 6,0`, '#4a4f57', 1);
  }
  void cloud;
  return { floor: 230, x0: 60, x1: 420, scale: 66 };
};

const lake: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  const hz = 140;
  sky(ctx, hz);
  ridge(ctx, hz, 20, pal.tone(C.pine, 0.7), 50, hz + 2);
  for (let i = 0; i < 14; i++) tree(ctx, r.range(0, W), hz + 2, r.range(28, 45), 0.6, r.chance(0.5) ? 'pine' : 'round');
  s.rect(0, hz, W, 70, s.linear([[0, pal.tone(lighten(C.water, 0.2), 0.3)], [1, pal.tone(C.water)]]));
  for (let i = 0; i < 12; i++) {
    const x = r.range(0, W);
    const y = r.range(hz + 6, 205);
    s.line(x, y, x + r.range(10, 30), y, pal.tone(lighten(C.water, 0.45)), 1, 'opacity="0.6"');
  }
  if (has(ctx, 'boat') || r.chance(0.4)) GROUND.boat!(ctx, r.range(220, 380), hz + 30, 0.9);
  // margem com juncos e trapiche
  s.path(`M0,205 Q${W / 2},195 ${W},208 L${W},${H} L0,${H} Z`, pal.tone('#7e9a5c'));
  s.rect(60, 200, 120, 5, pal.tone(C.wood));
  for (let i = 0; i < 5; i++) s.rect(64 + i * 26, 205, 3, 14, pal.tone(C.woodDark));
  for (let i = 0; i < 30; i++) {
    const x = r.range(260, W);
    s.line(x, 212, x + r.range(-3, 3), 212 - r.range(10, 22), pal.tone('#5e7a45'), 1);
  }
  snowCap(ctx, 207);
  return { floor: 232, x0: 60, x1: 260, scale: 60 };
};

const river: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  const hz = 140;
  sky(ctx, hz);
  skyline(ctx, hz - 2, 0.6, false);
  ridge(ctx, hz + 4, 6, pal.tone(C.grassFar, 0.4));
  s.path(`M0,${hz + 20} Q${W / 2},${hz + 4} ${W},${hz + 22} L${W},210 Q${W / 2},190 0,212 Z`, pal.tone(C.water, 0.15));
  for (let i = 0; i < 6; i++) tree(ctx, r.range(0, W), hz + 10, r.range(30, 45), 0.4, 'poplar');
  s.path(`M0,212 Q${W / 2},190 ${W},210 L${W},${H} L0,${H} Z`, pal.tone(C.grass));
  return { floor: 228, x0: 80, x1: 400, scale: 64 };
};

const village: Draw = (ctx) => {
  const { s, r, pal, spec } = ctx;
  sky(ctx, 150);
  ridge(ctx, 140, 20, pal.tone(C.grassFar, 0.6), 70);
  // campos
  const fields = spec.season === 'summer' ? ['#e3c77a', '#b8c27a', '#d7b860'] : spec.season === 'autumn' ? ['#c9a46a', '#a88a5a', '#b9a070'] : ['#a3b97a', '#93ad6c', '#b4c48a'];
  for (let i = 0; i < 4; i++) s.path(`M-10,${150 + i * 8} Q${W / 2},${140 + i * 10 + r.range(-6, 6)} ${W + 10},${150 + i * 9} L${W + 10},${H} L-10,${H} Z`, pal.tone(r.pick(fields), 0.4 - i * 0.1));
  // casa de fazenda + celeiro
  const fx = r.range(240, 330);
  const fb = 182;
  s.rect(fx, fb - 50, 90, 50, pal.tone('#a33f2f'));
  s.poly([[fx - 6, fb - 48], [fx + 45, fb - 82], [fx + 96, fb - 48]], pal.tone('#5b3a2a'));
  s.rect(fx + 30, fb - 34, 30, 34, pal.tone('#6e2e22'));
  s.line(fx + 30, fb - 34, fx + 60, fb, pal.tone('#f4efe6'), 1.5);
  s.line(fx + 60, fb - 34, fx + 30, fb, pal.tone('#f4efe6'), 1.5);
  facade(ctx, fx - 80, 66, 48, fb, '#efe6d2', { roof: 'gable', floors: 2 });
  for (let i = 0; i < 4; i++) tree(ctx, r.range(0, 220), 180, r.range(50, 80), 0.25);
  ground(ctx, 192, pal.tone('#8fa865'));
  // cerca
  for (let i = 0; i < 24; i++) s.rect(i * 20 + 4, 196, 2.5, 16, pal.tone(C.wood));
  s.rect(0, 200, W, 2, pal.tone(C.wood));
  s.rect(0, 207, W, 2, pal.tone(C.wood));
  if (has(ctx, 'tractor')) GROUND.tractor!(ctx, 400, 186, 1);
  snowCap(ctx, 192);
  return { floor: 232, x0: 60, x1: 420, scale: 66 };
};

const castle: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 170);
  ridge(ctx, 150, 20, pal.tone(C.pine, 0.7));
  const cx = r.range(180, 300);
  s.path(`M${cx - 170},200 Q${cx},70 ${cx + 170},200 Z`, pal.tone('#6f8f52', 0.3));
  const st = pal.tone('#b9ab95', 0.2);
  const top = 92;
  s.rect(cx - 70, top + 10, 140, 50, st);
  for (let i = 0; i < 10; i++) s.rect(cx - 70 + i * 14, top + 4, 8, 8, st);
  for (const tx of [cx - 80, cx + 60]) {
    s.rect(tx, top - 20, 22, 80, st);
    s.poly([[tx - 3, top - 20], [tx + 11, top - 48], [tx + 25, top - 20]], pal.tone(C.roof, 0.2));
  }
  s.rect(cx - 8, top - 50, 20, 110, st);
  s.poly([[cx - 11, top - 50], [cx + 2, top - 80], [cx + 15, top - 50]], pal.tone(C.roof, 0.2));
  s.line(cx + 2, top - 80, cx + 2, top - 94, pal.tone('#3a3530', 0.2), 1);
  s.poly([[cx + 2, top - 94], [cx + 14, top - 90], [cx + 2, top - 86]], pal.tone('#c8553d', 0.2));
  for (let i = 0; i < 5; i++) s.rrect(cx - 60 + i * 26, top + 24, 6, 10, 3, pal.night ? '#ffd98a' : pal.tone('#4a4038', 0.2));
  s.path(`M${cx - 10},${top + 60} L${cx - 10},${top + 42} Q${cx},${top + 32} ${cx + 10},${top + 42} L${cx + 10},${top + 60} Z`, pal.tone('#3a2a1e', 0.2));
  for (let i = 0; i < 10; i++) tree(ctx, r.range(0, W), 205, r.range(40, 70), 0.25, 'pine');
  ground(ctx, 205, pal.tone('#7b9a5a'));
  s.path(`M${W / 2 - 30},${H} Q${W / 2},215 ${cx},${top + 60} L${cx + 6},${top + 60} Q${W / 2 + 20},215 ${W / 2 + 50},${H} Z`, pal.tone('#c9b48f'));
  snowCap(ctx, 206);
  return { floor: 232, x0: 60, x1: 420, scale: 60 };
};

const market: Draw = (ctx) => {
  const { s, r, pal, spec } = ctx;
  const xmas = spec.season === 'winter' || has(ctx, 'xmastree');
  sky(ctx, 150);
  let x = -10;
  while (x < W) {
    const w = r.range(60, 85);
    facade(ctx, x, w, r.range(90, 120), 160, r.pick(C.buildings), { roof: r.pick(['gable', 'mansard'] as const), depth: 0.35 });
    x += w;
  }
  s.rect(0, 160, W, H - 160, pal.tone('#bcae98'));
  const stalls = 4;
  for (let i = 0; i < stalls; i++) {
    const sx = 10 + i * 120 + r.range(-6, 6);
    const sw = 100;
    const top = 150;
    const a = xmas ? '#8e3b46' : r.pick(['#c8553d', '#12574d', '#3d5a80', '#f2a93b']);
    if (xmas) {
      s.rect(sx, top, sw, 52, pal.tone('#8a5a3a'));
      s.poly([[sx - 6, top + 2], [sx + sw / 2, top - 22], [sx + sw + 6, top + 2]], pal.tone('#5b3a2a'));
      if (spec.weather === 'snow' || r.chance(0.6)) s.poly([[sx + 8, top - 4], [sx + sw / 2, top - 22], [sx + sw - 8, top - 4]], pal.tone('#f4f6f7'));
      s.rect(sx + 6, top + 10, sw - 12, 26, pal.night || pal.dusk ? '#ffcf7a' : pal.tone('#e8c690'));
      for (let j = 0; j < 9; j++) s.circle(sx + 6 + j * 11, top + 4, 1.6, '#ffe08a');
    } else {
      for (let j = 0; j < 6; j++) s.rect(sx + (j * sw) / 6, top - 14, sw / 6, 14, pal.tone(j % 2 ? '#f6efe2' : a));
      for (let j = 0; j < 6; j++) s.path(`M${n(sx + (j * sw) / 6)},${top} q${n(sw / 12)},6 ${n(sw / 6)},0 Z`, pal.tone(j % 2 ? '#f6efe2' : a));
      s.rect(sx + 2, top, 2, 50, pal.tone('#6e4a31'));
      s.rect(sx + sw - 4, top, 2, 50, pal.tone('#6e4a31'));
      s.rect(sx, top + 30, sw, 20, pal.tone(C.wood));
      for (let j = 0; j < 9; j++) s.circle(sx + 8 + j * 10.5, top + 28, 4, pal.tone(r.pick(['#c8553d', '#f2a93b', '#93ad6c', '#e9c46a', '#7a5c8e'])));
    }
  }
  if (xmas) {
    GROUND.xmastree!(ctx, r.chance(0.5) ? 40 : 440, 205, 1.4);
  }
  snowCap(ctx, 203);
  return { floor: 228, x0: 40, x1: 440, scale: 64 };
};

const townhall: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 150);
  // Altes Rathaus: fachada longa com arcadas e torre
  const base = 175;
  const col = pal.tone('#e8dcc4');
  s.rect(40, base - 70, 400, 70, col);
  s.poly([[34, base - 70], [W / 2, base - 104], [446, base - 70]], pal.tone(C.roof));
  for (let i = 0; i < 6; i++) s.poly([[60 + i * 64, base - 70], [76 + i * 64, base - 92], [92 + i * 64, base - 70]], col);
  for (let i = 0; i < 14; i++) s.rect(52 + i * 28, base - 58, 10, 16, pal.night ? (r.chance(0.5) ? '#ffd98a' : '#3a4458') : pal.tone('#6f7a82'));
  for (let i = 0; i < 12; i++) s.path(`M${54 + i * 32},${base} L${54 + i * 32},${base - 22} Q${66 + i * 32},${base - 34} ${78 + i * 32},${base - 22} L${78 + i * 32},${base} Z`, pal.tone('#5b4d40'));
  const tx = r.range(200, 260);
  s.rect(tx, base - 150, 26, 80, col);
  s.circle(tx + 13, base - 130, 8, pal.tone('#f4efe6'), `stroke="${pal.tone('#2b2f36')}" stroke-width="1.5"`);
  s.path(`M${tx - 2},${base - 150} Q${tx + 13},${base - 175} ${tx + 28},${base - 150} Z`, pal.tone('#4f7a64'));
  s.line(tx + 13, base - 170, tx + 13, base - 190, pal.tone('#4f7a64'), 2);
  s.rect(0, base, W, H - base, pal.tone('#bcae98'));
  snowCap(ctx, base);
  return { floor: 228, x0: 30, x1: 450, scale: 70 };
};

const race: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 140);
  skyline(ctx, 132, 0.55);
  for (let i = 0; i < 8; i++) tree(ctx, r.range(0, W), 150, r.range(40, 60), 0.35);
  s.rect(0, 148, W, H - 148, pal.tone(C.grass, 0.2));
  s.path(`M${W * 0.35},148 L${W * 0.65},148 L${W + 60},${H} L-60,${H} Z`, pal.tone('#7d7a78'));
  s.line(W / 2, 150, W / 2, H, pal.tone('#f4efe6'), 1.5, 'stroke-dasharray="8 10"');
  // arco de chegada
  if (has(ctx, 'medal') || r.chance(0.5)) {
    s.rect(140, 70, 10, 90, pal.tone('#c8553d'));
    s.rect(330, 70, 10, 90, pal.tone('#c8553d'));
    s.rrect(130, 60, 220, 22, 4, pal.tone('#c8553d'));
    s.rect(200, 67, 80, 4, pal.tone('#ffffff'));
  }
  // grades com público
  crowd(ctx, 175, 1, 40, 0.15);
  s.rect(0, 175, W * 0.22, 3, pal.tone('#d8d2c8'));
  s.rect(W * 0.78, 175, W * 0.22, 3, pal.tone('#d8d2c8'));
  // corredores
  for (let i = 0; i < Math.max(2, ctx.spec.people); i++) {
    const x = r.range(150, 330);
    const y = r.range(185, 232);
    const h = 30 + (y - 180) * 0.9;
    runner(ctx, x, y, h);
  }
  return { floor: 230, x0: 0, x1: 0, scale: 66, ownsPeople: true };
};

function runner(ctx: Ctx, x: number, base: number, h: number): void {
  const { s, r, pal } = ctx;
  const c = pal.tone(r.pick(C.clothes));
  const skin = pal.tone(r.pick(C.skin));
  const legs = pal.tone(r.pick(C.pants));
  s.line(x, base - h * 0.45, x - h * 0.18, base, legs, h * 0.08);
  s.line(x, base - h * 0.45, x + h * 0.16, base - h * 0.15, legs, h * 0.08);
  s.line(x + h * 0.16, base - h * 0.15, x + h * 0.1, base, legs, h * 0.07);
  s.rrect(x - h * 0.1, base - h * 0.8, h * 0.2, h * 0.4, h * 0.06, c);
  s.line(x - h * 0.06, base - h * 0.72, x - h * 0.2, base - h * 0.52, skin, h * 0.06);
  s.line(x + h * 0.06, base - h * 0.72, x + h * 0.2, base - h * 0.62, skin, h * 0.06);
  s.circle(x + h * 0.02, base - h * 0.9, h * 0.09, skin);
  s.rect(x - h * 0.07, base - h * 0.7, h * 0.14, h * 0.09, '#ffffff');
}

const airport: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 190);
  ground(ctx, 150, pal.tone('#9a9a92', 0.3));
  s.rect(0, 150, W, 4, pal.tone('#c9c1b5', 0.3));
  // avião na pista
  const px = r.range(120, 320);
  const pc = pal.tone('#f4f4f2', 0.2);
  s.path(`M${px - 90},132 L${px + 70},128 Q${px + 100},130 ${px + 70},142 L${px - 90},142 Z`, pc);
  s.poly([[px - 10, 136], [px + 30, 136], [px - 30, 160]], pal.tone('#d9dbdd', 0.2));
  s.poly([[px - 80, 132], [px - 66, 132], [px - 92, 100]], pc);
  s.rect(px - 92, 108, 12, 6, pal.tone('#12574d', 0.2));
  for (let i = 0; i < 14; i++) s.circle(px - 60 + i * 9, 134, 1.6, pal.tone('#3a3f47', 0.2));
  // janelão do terminal
  s.rect(0, 0, W, 18, pal.tone('#d8d8d2'));
  s.rect(0, 170, W, H - 170, pal.tone('#d8d1c4'));
  for (let i = 0; i <= 8; i++) s.rect(i * 60 - 2, 0, 5, 172, pal.tone('#4a5560'));
  s.rect(0, 166, W, 6, pal.tone('#4a5560'));
  // painel de voos
  s.rrect(300, 26, 120, 40, 2, '#1d2533');
  for (let i = 0; i < 4; i++) s.rect(306, 32 + i * 8, r.range(60, 100), 3, i === 1 ? '#f2c94c' : '#e8e8e0', 'opacity="0.8"');
  return { floor: 230, x0: 40, x1: 300, scale: 72 };
};

const flight: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  s.rect(0, 0, W, H, s.linear([[0, pal.skyTop], [1, pal.skyBot]]));
  for (let i = 0; i < 10; i++) cloud(ctx, r.range(-20, W + 20), r.range(150, 230), r.range(1.4, 2.6), pal.night ? '#3a4a63' : pal.dusk ? '#f3c6a5' : '#ffffff', 0.95);
  // janela do avião em primeiro plano
  const wall = pal.tone('#e9e6df');
  s.path(`M0,0 H${W} V${H} H0 Z M150,40 Q150,20 175,20 H305 Q330,20 330,40 V200 Q330,220 305,220 H175 Q150,220 150,200 Z`, wall, 'fill-rule="evenodd"');
  s.rrect(150, 20, 180, 200, 25, 'none', `stroke="${pal.tone('#cfcac0')}" stroke-width="8"`);
  if (pal.night) moon(ctx, 280, 60, 10);
  else if (ctx.spec.weather === 'clear') s.circle(280, 70, 12, '#fff7de');
  return { floor: 300, x0: 0, x1: 0, scale: 60, ownsPeople: true };
};

const tropical: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  const hz = 135;
  sky(ctx, hz);
  // prédios de Boa Viagem ao longe
  for (let i = 0; i < 14; i++) {
    const x = 220 + i * 18 + r.range(-4, 4);
    const h = r.range(30, 70);
    s.rect(x, hz - h, 14, h, pal.tone('#e8e2d6', 0.55));
  }
  s.rect(0, hz, W, 60, s.linear([[0, pal.tone('#7ec4c4', 0.2)], [1, pal.tone('#3d9aa6')]]));
  for (let i = 0; i < 12; i++) {
    const x = r.range(0, W);
    const y = r.range(hz + 6, 190);
    s.line(x, y, x + r.range(10, 30), y, '#ffffff', 1, 'opacity="0.5"');
  }
  s.path(`M0,186 Q${W / 2},178 ${W},190 L${W},${H} L0,${H} Z`, pal.tone('#efd9a6'));
  s.path(`M0,186 Q${W / 2},178 ${W},190`, 'none', `stroke="#ffffff" stroke-width="3" opacity="0.6"`);
  palm(ctx, 50, 236, 150);
  palm(ctx, 110, 220, 110);
  palm(ctx, 430, 232, 140);
  if (has(ctx, 'boat')) GROUND.boat!(ctx, 300, hz + 26, 0.8);
  return { floor: 230, x0: 150, x1: 400, scale: 66 };
};

const sertao: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 160);
  ridge(ctx, 140, 30, pal.tone('#b78a5e', 0.6), 90);
  ground(ctx, 160, pal.tone('#c99a62'), pal.tone('#d8b07a', 0.3));
  for (let i = 0; i < 6; i++) {
    const x = r.range(0, W);
    const y = r.range(170, 220);
    const h = 20 + (y - 160) * 0.9;
    cactus(ctx, x, y, h);
  }
  for (let i = 0; i < 4; i++) {
    const x = r.range(0, W);
    const y = r.range(170, 230);
    ctx.s.stroke(`M${n(x)},${n(y)} l-8,-10 M${n(x)},${n(y)} l6,-12 M${n(x)},${n(y)} l-2,-16 M${n(x - 4)},${n(y - 8)} l-6,-4`, pal.tone('#7a5c3e'), 1.1);
  }
  // casinha de taipa
  const hx = r.range(300, 400);
  s.rect(hx, 152, 50, 26, pal.tone('#e3c9a0', 0.15));
  s.poly([[hx - 4, 154], [hx + 25, 140], [hx + 54, 154]], pal.tone('#b5603a', 0.15));
  s.rect(hx + 20, 162, 10, 16, pal.tone('#6e4a31', 0.15));
  return { floor: 230, x0: 60, x1: 280, scale: 64 };
};

function cactus(ctx: Ctx, x: number, base: number, h: number): void {
  const c = ctx.pal.tone('#5f8a5a');
  const w = h * 0.16;
  ctx.s.rrect(x - w / 2, base - h, w, h, w / 2, c);
  ctx.s.rrect(x - w * 2, base - h * 0.7, w * 0.8, h * 0.35, w * 0.4, c);
  ctx.s.rect(x - w * 2, base - h * 0.4, w * 1.6, w * 0.7, c);
  ctx.s.rrect(x + w * 1.2, base - h * 0.85, w * 0.8, h * 0.4, w * 0.4, c);
  ctx.s.rect(x + w * 0.4, base - h * 0.5, w * 1.6, w * 0.7, c);
}

const vienna: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 160);
  // Riesenrad
  const rx = r.chance(0.5) ? 360 : 120;
  const rr = 62;
  const cy = 100;
  const steel = pal.tone('#8a3a3a', 0.25);
  s.circle(rx, cy, rr, 'none', `stroke="${steel}" stroke-width="2.4"`);
  s.circle(rx, cy, rr - 6, 'none', `stroke="${steel}" stroke-width="1"`);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    s.line(rx, cy, rx + Math.cos(a) * rr, cy + Math.sin(a) * rr, steel, 0.7);
    s.rrect(rx + Math.cos(a) * rr - 5, cy + Math.sin(a) * rr - 2, 10, 8, 1.5, pal.tone('#c8553d', 0.25));
  }
  s.poly([[rx - 30, 175], [rx, cy], [rx + 30, 175]], 'none', `stroke="${steel}" stroke-width="3"`);
  // cúpula e torre gótica
  const dx = rx > 240 ? 150 : 330;
  s.rect(dx - 40, 110, 80, 60, pal.tone('#e8dcc4', 0.3));
  s.path(`M${dx - 30},110 Q${dx},60 ${dx + 30},110 Z`, pal.tone('#6a9a8a', 0.3));
  s.rect(dx - 3, 64, 6, 12, pal.tone('#6a9a8a', 0.3));
  for (const c of [dx - 52, dx + 42]) s.rect(c, 80, 10, 90, pal.tone('#e8dcc4', 0.3));
  const gx = dx + (rx > 240 ? -110 : 110);
  s.poly([[gx - 14, 170], [gx - 10, 60], [gx, 20], [gx + 10, 60], [gx + 14, 170]], pal.tone('#b9a98f', 0.4));
  // palácio baixo
  s.rect(0, 150, W, 30, pal.tone('#efe4cc', 0.15));
  for (let i = 0; i < 24; i++) s.rect(6 + i * 20, 156, 8, 14, pal.night ? (r.chance(0.6) ? '#ffd98a' : '#3a4458') : pal.tone('#7b8a8f', 0.15));
  s.rect(0, 178, W, H - 178, pal.tone('#cdbf9f'));
  for (let i = 0; i < 6; i++) tree(ctx, i * 90 + r.range(0, 30), 190, 40, 0.1, 'poplar');
  snowCap(ctx, 180);
  return { floor: 228, x0: 40, x1: 440, scale: 66 };
};

const observatory: Draw = (ctx) => {
  const { s, r } = ctx;
  s.rect(0, 0, W, H, s.linear([[0, '#0b1426'], [1, '#2b3e5e']]));
  for (let i = 0; i < 120; i++) s.circle(r.range(0, W), r.range(0, 170), r.range(0.3, 1.4), '#fff8e6', `opacity="${n(r.range(0.3, 1))}"`);
  s.path(`M0,120 Q${W / 2},40 ${W},110`, 'none', `stroke="#c9d6f0" stroke-width="40" opacity="0.07"`);
  ridge(ctx, 185, 18, '#1a2436', 70);
  const ox = r.range(120, 340);
  s.rect(ox - 40, 150, 80, 45, '#d6d2c8', 'opacity="0.75"');
  s.path(`M${ox - 44},152 Q${ox},100 ${ox + 44},152 Z`, '#e6e2d8', 'opacity="0.8"');
  s.rect(ox - 4, 114, 8, 38, '#1a2436');
  s.rect(0, 195, W, H - 195, '#141c2c');
  lampGlow(ctx, ox, 175, 30, 0.4);
  return { floor: 232, x0: 60, x1: 420, scale: 60 };
};

const churchExt: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 160);
  const cx = r.range(160, 320);
  const col = pal.tone('#e3d6be');
  const dome = has(ctx, 'lantern');
  s.rect(cx - 60, 110, 120, 80, col);
  s.poly([[cx - 66, 112], [cx, 76], [cx + 66, 112]], pal.tone(C.roof));
  if (dome) {
    s.path(`M${cx - 30},76 Q${cx},20 ${cx + 30},76 Z`, pal.tone('#6a9a8a'));
  } else {
    s.rect(cx - 14, 30, 28, 82, col);
    s.poly([[cx - 18, 32], [cx, -4], [cx + 18, 32]], pal.tone('#4f7a64'));
    s.circle(cx, 52, 6, pal.tone('#f4efe6'), `stroke="${pal.tone('#2b2f36')}" stroke-width="1"`);
  }
  s.circle(cx, 130, 12, pal.night ? '#ffd98a' : pal.tone('#7a8aa8'));
  for (const dx of [-40, 40]) s.path(`M${cx + dx - 6},175 L${cx + dx - 6},140 Q${cx + dx},130 ${cx + dx + 6},140 L${cx + dx + 6},175 Z`, pal.night ? '#ffd98a' : pal.tone('#6f7a82'));
  s.path(`M${cx - 12},190 L${cx - 12},160 Q${cx},148 ${cx + 12},160 L${cx + 12},190 Z`, pal.tone('#5b3a2a'));
  for (let i = 0; i < 4; i++) tree(ctx, r.chance(0.5) ? r.range(0, cx - 80) : r.range(cx + 80, W), 195, r.range(70, 100), 0.1, r.chance(0.5) ? 'poplar' : 'round');
  ground(ctx, 190, pal.tone(C.grass));
  s.path(`M${cx - 12},190 L${cx + 12},190 L${cx + 40},${H} L${cx - 40},${H} Z`, pal.tone('#cdbf9f'));
  snowCap(ctx, 190);
  return { floor: 230, x0: 40, x1: 440, scale: 64 };
};

const factory: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 160);
  for (let i = 0; i < 3; i++) {
    const x = 40 + i * 140;
    s.rect(x, 90, 130, 90, pal.tone('#a58a78', 0.2));
    for (let j = 0; j < 4; j++) s.poly([[x + j * 32, 90], [x + j * 32 + 16, 72], [x + j * 32 + 32, 90]], pal.tone('#7b8a8f', 0.2));
    for (let j = 0; j < 5; j++) s.rect(x + 8 + j * 24, 110, 14, 20, pal.night ? '#ffd98a' : pal.tone('#5b6b70', 0.2));
  }
  const ch = r.range(60, 420);
  s.rect(ch, 20, 16, 160, pal.tone('#9a6b57', 0.3));
  for (let i = 0; i < 3; i++) s.rect(ch - 1, 30 + i * 14, 18, 3, pal.tone('#f4efe6', 0.3));
  if (r.chance(0.6)) cloud(ctx, ch + 30, 18, 1, '#d8d8d2', 0.7);
  s.rect(0, 180, W, H - 180, pal.tone('#a9a39a'));
  s.rect(0, 178, W, 4, pal.tone('#6f675d'));
  for (let i = 0; i < 30; i++) s.line(i * 16, 165, i * 16, 182, pal.tone('#4a4f57'), 1.2);
  s.line(0, 167, W, 167, pal.tone('#4a4f57'), 1);
  return { floor: 230, x0: 40, x1: 440, scale: 66 };
};

const road: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  sky(ctx, 150);
  ridge(ctx, 145, 18, pal.tone(C.grassFar, 0.6), 80);
  for (let i = 0; i < 7; i++) tree(ctx, r.range(0, W), 150, r.range(30, 50), 0.45, r.chance(0.4) ? 'poplar' : 'round');
  ground(ctx, 152, pal.tone(C.grass), pal.tone(C.grassFar, 0.25));
  s.path(`M-10,195 Q${W / 2},175 ${W + 10},185 L${W + 10},220 Q${W / 2},212 -10,232 Z`, pal.tone('#7d7a78'));
  s.stroke(`M-10,214 Q${W / 2},194 ${W + 10},202`, pal.tone('#f4efe6'), 1.4, 'stroke-dasharray="10 12"');
  const veh = (['camper', 'car', 'bus', 'ambulance', 'police', 'tractor', 'bike'] as const).filter((p) => has(ctx, p));
  if (!veh.length) vehicle(ctx, r.range(160, 320), 205, 1.3, r.pick(['#c8553d', '#3d5a80', '#d4a373']), 'car');
  snowCap(ctx, 152);
  return { floor: 205, x0: 60, x1: 160, scale: 58 };
};

// ---------- interiores ----------

const home: Draw = (ctx) => {
  const { s, r } = ctx;
  const wall = r.pick(['#efe2cc', '#e4d8c6', '#dfe6dc', '#f0dfd0']);
  room(ctx, wall, 180, '#c79a6c');
  windowView(ctx, r.range(250, 320), 34, 100, 96);
  shelf(ctx, 30, 70, 90, 3);
  frame(ctx, 160, 52, 36, 28);
  sofa(ctx, 150, 214, 150, r.pick(['#3d5a80', '#12574d', '#b5838d', '#d4a373']));
  s.ellipse(240, 228, 150, 12, ctx.pal.night ? '#4a3a3a' : '#c8553d', 'opacity="0.35"');
  plant(ctx, 440, 200, 60);
  floorLamp(ctx, 50, 210);
  table(ctx, 330, 196, 70);
  return { floor: 226, x0: 80, x1: 300, scale: 80, table: { x: 330, y: 196, w: 60 } };
};

const kitchen: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#f1e6d2', '#e3ece4', '#f4e2cf']), 170, '#b9a58c');
  // azulejos e armários
  s.rect(0, 92, 200, 50, pal.night ? '#5a5f6a' : '#e9eff0');
  for (let i = 0; i < 20; i++) for (let j = 0; j < 5; j++) s.rect(i * 10, 92 + j * 10, 9.5, 9.5, pal.night ? '#6a707a' : '#f6f9f9', 'opacity="0.6"');
  s.rect(0, 30, 200, 52, pal.tone('#e6d9c2'));
  for (let i = 0; i < 4; i++) s.rect(4 + i * 49, 34, 45, 44, pal.tone('#efe4d0'), `stroke="${pal.tone('#cbb89c')}" stroke-width="1"`);
  s.rect(0, 142, 200, 40, pal.tone('#d9c8ae'));
  s.rect(0, 140, 204, 5, pal.tone('#8a7a6a'));
  s.circle(150, 136, 8, pal.tone('#3a3f47'));
  windowView(ctx, 250, 40, 90, 80);
  s.add(`<g opacity="0.9">`);
  plant(ctx, 360, 138, 26);
  s.add('</g>');
  s.rect(240, 132, 120, 6, pal.tone('#f4efe6'));
  pendant(ctx, 330, 70, '#c8553d');
  return { floor: 228, x0: 230, x1: 450, scale: 82, table: { x: 330, y: 190, w: 120 }, seat: { x0: 270, x1: 390, y: 194, h: 78 }, front: () => table(ctx, 330, 190, 140) };
};

const bedroom: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#e6e0f0', '#efe2cc', '#dfe6dc']), 175, '#b9946a');
  windowView(ctx, 300, 40, 90, 90);
  const quilt = pal.night ? '#4a5a7a' : r.pick(['#3d5a80', '#e07a5f', '#12574d']);
  s.rect(40, 150, 220, 40, pal.tone('#8a6a4a'));
  s.rrect(40, 100, 24, 90, 4, pal.tone('#8a6a4a'));
  s.rrect(66, 132, 50, 20, 8, pal.tone('#f6f1e8'));
  s.rrect(60, 145, 200, 32, 6, quilt);
  s.rect(270, 160, 30, 30, pal.tone(C.wood));
  s.path('M276,160 L285,135 L294,160 Z', '#f1e3c2');
  if (pal.night || pal.dusk) lampGlow(ctx, 285, 145, 50, 0.5);
  frame(ctx, 140, 60, 50, 36);
  return { floor: 226, x0: 300, x1: 450, scale: 80, table: { x: 285, y: 160, w: 30 } };
};

const cafe: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#e9d3b4', '#e2c8a8', '#d9c3a3']), 176, '#8a6448');
  windowView(ctx, 18, 30, 150, 110, '#3a4a3e', false);
  s.text(93, 62, 'Café', `font-family="Georgia,serif" font-size="16" font-style="italic" fill="${pal.night ? '#d8c9a0' : '#f4efe6'}" opacity="0.85"`);
  // balcão e máquina
  s.rect(300, 118, 180, 60, pal.tone('#6e4a31'));
  s.rect(296, 114, 184, 6, pal.tone('#3a2a1e'));
  s.rrect(330, 86, 40, 28, 3, pal.tone('#c9ccd0'));
  s.rect(338, 92, 24, 6, pal.tone('#2b2f36'));
  s.rrect(390, 94, 50, 20, 3, pal.tone('#e8dcc4'));
  // lousa
  s.rrect(320, 26, 120, 50, 3, pal.tone('#2f3a34'));
  for (let i = 0; i < 4; i++) s.line(330, 38 + i * 10, 330 + r.range(50, 100), 38 + i * 10, '#e8e4da', 1.2, 'opacity="0.7"');
  shelf(ctx, 200, 50, 80, 2);
  pendant(ctx, 120, 52);
  pendant(ctx, 250, 62);
  return { floor: 230, x0: 120, x1: 290, scale: 84, table: { x: 200, y: 196, w: 100 }, seat: { x0: 150, x1: 250, y: 200, h: 82 }, front: () => table(ctx, 200, 196, 110) };
};

const restaurant: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#c98d6d', '#a7564a', '#d9b48c']), 170, '#6e4a31');
  for (let i = 0; i < 4; i++) frame(ctx, 40 + i * 110, 50, 50, 36);
  s.rect(0, 120, W, 50, pal.tone(darken('#a7564a', 0.2)), 'opacity="0.35"');
  pendant(ctx, 140, 60, '#e2b84a');
  pendant(ctx, 340, 60, '#e2b84a');
  const front = () => {
    s.rect(60, 190, 360, 8, pal.tone('#f6f1e8'));
    s.rect(70, 198, 340, 30, pal.tone('#efe8dc'));
    if (pal.night || pal.dusk) for (const x of [160, 320]) TABLE_CANDLE(ctx, x, 190);
  };
  return { floor: 222, x0: 80, x1: 400, scale: 82, table: { x: 240, y: 190, w: 300 }, seat: { x0: 100, x1: 380, y: 194, h: 80 }, front };
};

function TABLE_CANDLE(ctx: Ctx, x: number, y: number): void {
  ctx.s.rect(x - 2, y - 12, 4, 12, '#f6efe2');
  lampGlow(ctx, x, y - 14, 26, 0.6);
  ctx.s.ellipse(x, y - 15, 1.5, 3, '#ffcf6b');
}

const office: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#e6e8e4', '#dfe4e8', '#ece6da']), 176, '#9aa1a8');
  for (let i = 0; i < 3; i++) windowView(ctx, 30 + i * 150, 30, 110, 100, '#d8dcdf', false);
  for (let i = 0; i < 2; i++) {
    const x = 90 + i * 220;
    s.rect(x - 70, 176, 140, 6, pal.tone('#f4f2ee'));
    s.rect(x - 66, 182, 4, 40, pal.tone('#7b8a8f'));
    s.rect(x + 62, 182, 4, 40, pal.tone('#7b8a8f'));
    s.rrect(x - 24, 140, 48, 32, 2, pal.tone('#2b2f36'));
    s.rect(x - 21, 143, 42, 26, pal.night ? '#a8d8ea' : pal.tone('#9cc9d9'));
    s.rect(x - 3, 172, 6, 4, pal.tone('#2b2f36'));
  }
  plant(ctx, 455, 220, 60);
  void r;
  return { floor: 232, x0: 60, x1: 420, scale: 84, table: { x: 300, y: 176, w: 60 } };
};

const classroom: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#efe6d2', '#e3ece4']), 176, '#b48a5e');
  s.rrect(120, 30, 240, 90, 3, pal.tone('#2f4a3e'));
  s.rect(116, 120, 248, 5, pal.tone('#8a7a6a'));
  const words = ['der', 'die', 'das', 'ich', 'du', 'wir', 'Haus', 'gehen', 'weil', 'dass'];
  for (let i = 0; i < 3; i++) s.text(160 + i * 75, 62 + (i % 2) * 22, r.pick(words), 'font-family="Georgia,serif" font-size="15" fill="#f1efe6" opacity="0.85"');
  s.line(140, 100, 330, 100, '#f1efe6', 1, 'opacity="0.5"');
  windowView(ctx, 400, 40, 60, 90);
  // mesas e alunos
  for (let row = 0; row < 2; row++) {
    const y = 180 + row * 30;
    for (let i = 0; i < 4; i++) {
      const x = 70 + i * 115 + row * 20;
      person(ctx, x, y + 2, 60 + row * 14, { bust: true });
      s.rect(x - 34, y - 2, 68, 5, pal.tone(C.wood));
    }
  }
  return { floor: 240, x0: 0, x1: 0, scale: 80, ownsPeople: true, table: { x: 150, y: 208, w: 60 } };
};

const hospital: Draw = (ctx) => {
  const { s, pal, r } = ctx;
  room(ctx, r.pick(['#dfeee8', '#e6efef']), 178, '#c9d2cf');
  windowView(ctx, 300, 30, 110, 90, '#e8ecec');
  s.rect(40, 30, 6, 160, pal.tone('#c9d2cf'));
  s.path('M46,30 Q80,40 70,100 Q90,150 75,190 L46,190 Z', pal.tone('#a9cfc4'), 'opacity="0.8"');
  // cama
  s.rect(120, 150, 170, 14, pal.tone('#f6f8f8'));
  s.rrect(120, 140, 50, 14, 6, pal.tone('#ffffff'));
  s.rrect(165, 140, 125, 22, 6, pal.tone('#9fc5d6'));
  s.rect(116, 112, 6, 90, pal.tone('#9aa1a8'));
  s.rect(288, 135, 6, 67, pal.tone('#9aa1a8'));
  s.rect(120, 164, 170, 4, pal.tone('#9aa1a8'));
  // soro e monitor
  s.line(320, 200, 320, 90, pal.tone('#9aa1a8'), 1.6);
  s.rrect(312, 92, 16, 22, 4, '#e6f3f7', 'opacity="0.9"');
  s.rrect(70, 80, 40, 30, 3, pal.tone('#2b2f36'));
  s.stroke('M74,96 h8 l3,-8 l4,14 l3,-6 h14', '#5ee08a', 1.2);
  s.rrect(220, 40, 30, 30, 3, pal.tone('#ffffff'));
  s.rect(232, 44, 6, 22, pal.tone('#c8553d'));
  s.rect(224, 52, 22, 6, pal.tone('#c8553d'));
  return { floor: 230, x0: 300, x1: 450, scale: 84, table: { x: 380, y: 170, w: 40 } };
};

const counter: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#e3e1d8', '#dfe4e8']), 176, '#9a9690');
  for (let i = 0; i < 3; i++) {
    const x = 70 + i * 140;
    s.rect(x - 50, 60, 100, 70, pal.tone('#cfd8dc'), 'opacity="0.7"');
    s.rect(x - 52, 58, 104, 4, pal.tone('#7b8a8f'));
    s.rrect(x - 14, 36, 28, 16, 2, '#1d2533');
    s.text(x, 48, String(r.int(100, 480)), 'font-family="monospace" font-size="11" fill="#f2c94c"');
    person(ctx, x + r.range(-15, 15), 132, 60, { bust: true });
  }
  s.rect(0, 130, W, 46, pal.tone('#b9b3a6'));
  s.rect(0, 128, W, 4, pal.tone('#7b8a8f'));
  // cadeiras de espera
  for (let i = 0; i < 6; i++) s.rrect(20 + i * 30, 200, 24, 6, 2, pal.tone('#3d5a80'));
  return { floor: 232, x0: 200, x1: 460, scale: 84, table: { x: 210, y: 130, w: 60 } };
};

const court: Draw = (ctx) => {
  const { s, pal } = ctx;
  room(ctx, '#d9c3a3', 180, '#7a5a40');
  for (let i = 0; i < 12; i++) s.rect(i * 40, 0, 2, 180, pal.tone('#b89a76'), 'opacity="0.5"');
  // águia (emblema) simplificada
  s.circle(240, 50, 22, pal.tone('#e2b84a'), 'opacity="0.9"');
  s.text(240, 60, '§', `font-family="Georgia,serif" font-size="28" fill="${pal.tone('#3a2a1e')}"`);
  s.rect(110, 96, 260, 64, pal.tone('#5b3a2a'));
  s.rect(104, 92, 272, 8, pal.tone('#3a2a1e'));
  for (const x of [190, 240, 290]) person(ctx, x, 100, 64, { bust: true, cloth: '#1f1b16' });
  s.rect(110, 100, 260, 60, pal.tone('#5b3a2a'));
  s.rect(0, 196, W, 8, pal.tone('#6e4a31'));
  return { floor: 236, x0: 30, x1: 450, scale: 80, table: { x: 240, y: 196, w: 120 } };
};

const church: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  const stone = pal.tone('#d8cdb8');
  s.rect(0, 0, W, H, pal.night ? '#2a2a36' : stone);
  for (let i = 0; i < 5; i++) {
    const x = 20 + i * 100;
    s.path(`M${x},200 L${x},70 Q${x + 40},10 ${x + 80},70 L${x + 80},200`, 'none', `stroke="${pal.tone('#b8aa92')}" stroke-width="6"`);
  }
  // vitral central
  const gx = W / 2;
  s.path(`M${gx - 34},140 L${gx - 34},60 Q${gx},10 ${gx + 34},60 L${gx + 34},140 Z`, pal.tone('#2f3a5a'));
  for (let i = 0; i < 18; i++) s.circle(gx + r.range(-28, 28), r.range(40, 135), r.range(4, 9), r.pick(['#c8553d', '#3d5a80', '#f2c94c', '#2a9d8f', '#7a5c8e']), `opacity="${pal.night ? 0.45 : 0.75}"`);
  s.circle(gx, 120, 120, s.radial([[0, '#ffe2a8', pal.night ? 0.15 : 0.3], [1, '#ffe2a8', 0]]));
  s.rect(0, 190, W, H - 190, pal.tone('#a8987f'));
  // bancos
  for (let row = 0; row < 3; row++) {
    const y = 196 + row * 14;
    s.rect(10, y, 180 + row * 6, 8, pal.tone('#6e4a31'));
    s.rect(W - 190 - row * 6, y, 180 + row * 6, 8, pal.tone('#6e4a31'));
  }
  if (has(ctx, 'candles') || has(ctx, 'flowers')) void 0;
  return { floor: 206, x0: 180, x1: 300, scale: 58, table: { x: 240, y: 186, w: 60 } };
};

const hall: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  s.rect(0, 0, W, H, pal.tone('#7a4a3a'));
  // tubos de órgão
  for (let i = 0; i < 26; i++) {
    const h = 60 + Math.sin((i / 25) * Math.PI) * 50;
    s.rrect(110 + i * 10, 20 + (110 - h), 7, h, 3, pal.tone('#d8c08a'));
  }
  s.rect(0, 130, W, 30, pal.tone('#e8dcc4'));
  // orquestra
  for (let i = 0; i < 12; i++) person(ctx, 30 + i * 38 + r.range(-6, 6), 160, 34, { bust: true, cloth: '#1f1b16' });
  s.rect(0, 158, W, 6, pal.tone('#5b3a2a'));
  lampGlow(ctx, W / 2, 120, 220, 0.25);
  crowd(ctx, 205, 2, 56, 0);
  return { floor: 240, x0: 0, x1: 0, scale: 70, ownsPeople: true };
};

const stage: Draw = (ctx) => {
  const { s, r } = ctx;
  s.rect(0, 0, W, H, s.linear([[0, '#141824'], [1, '#2a2438']]));
  // feixes de luz
  const cols = ['#ffd27a', '#f4a3b5', '#9fd3e8', '#ffffff'];
  for (let i = 0; i < 5; i++) {
    const x = 40 + i * 100 + r.range(-20, 20);
    const c = r.pick(cols);
    s.poly([[x - 6, 0], [x + 6, 0], [x + r.range(-40, 40) + 50, 160], [x + r.range(-40, 40) - 50, 160]], c, 'opacity="0.13"');
    s.circle(x, 4, 8, c, 'opacity="0.9"');
  }
  s.rect(0, 150, W, 20, '#3a3040');
  s.rect(0, 148, W, 3, '#5a4a60');
  // banda
  const band = Math.max(2, Math.min(4, ctx.spec.people || 3));
  for (let i = 0; i < band; i++) {
    const x = 120 + (i * 240) / Math.max(1, band - 1);
    person(ctx, x, 150, 74);
  }
  if (has(ctx, 'mic') || true) GROUND.mic!(ctx, 120 + 8, 150, 1);
  if (has(ctx, 'piano')) {
    s.path('M300,150 L300,122 L370,118 Q390,118 380,130 L380,150 Z', '#141418');
  }
  if (has(ctx, 'guitar')) s.ellipse(250, 120, 8, 10, '#b5603a');
  s.rect(60, 135, 40, 15, '#2b2f36');
  crowd(ctx, 210, 2, 60, 0);
  return { floor: 240, x0: 0, x1: 0, scale: 70, ownsPeople: true };
};

const lab: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, '#e6eef0', 176, '#b9c2c4');
  windowView(ctx, 340, 30, 110, 80, '#e8ecec');
  shelf(ctx, 30, 70, 120, 2);
  s.rect(0, 160, W, 8, pal.tone('#2f3a40'));
  s.rect(0, 168, W, 40, pal.tone('#cfd8dc'));
  for (let i = 0; i < 6; i++) {
    const x = 180 + i * 26;
    const c = r.pick(['#5ec4b6', '#f2a93b', '#c8553d', '#7a5c8e', '#9fd3e8']);
    if (i % 2) {
      s.path(`M${x - 3},130 L${x - 3},145 L${x - 10},160 L${x + 10},160 L${x + 3},145 L${x + 3},130 Z`, pal.tone('#eef6f8'), 'opacity="0.9"');
      s.path(`M${x - 7},153 L${x - 10},160 L${x + 10},160 L${x + 7},153 Z`, pal.tone(c));
    } else {
      s.rrect(x - 4, 128, 8, 32, 3, pal.tone('#eef6f8'), 'opacity="0.9"');
      s.rect(x - 4, 145, 8, 15, pal.tone(c));
    }
  }
  return { floor: 232, x0: 40, x1: 320, scale: 82, table: { x: 100, y: 160, w: 80 } };
};

const gallery: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, '#f2efe8', 182, '#c9b49a');
  const k = r.int(3, 4);
  for (let i = 0; i < k; i++) {
    const w = r.range(50, 80);
    const h = r.range(40, 70);
    const x = 30 + (i * (W - 60)) / k + r.range(0, 20);
    frame(ctx, x, 50 + r.range(0, 20), w, h);
    s.poly([[x + w / 2 - 6, 0], [x + w / 2 + 6, 0], [x + w + 10, 140], [x - 10, 140]], '#fff6dc', `opacity="${pal.night ? 0.12 : 0.18}"`);
  }
  return { floor: 232, x0: 40, x1: 440, scale: 80 };
};

const library: Draw = (ctx) => {
  room(ctx, '#d9c3a3', 190, '#7a5a40');
  for (let i = 0; i < 4; i++) shelf(ctx, 10 + i * 120, 40, 105, 7);
  pendant(ctx, 240, 120, '#12574d');
  return { floor: 236, x0: 60, x1: 420, scale: 80, table: { x: 240, y: 196, w: 180 }, seat: { x0: 150, x1: 330, y: 200, h: 80 }, front: () => table(ctx, 240, 196, 200, '#8a6448') };
};

const train: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  s.rect(0, 0, W, H, pal.tone('#d8d2c4'));
  // janela com paisagem passando
  const wx = 60;
  const wy = 40;
  const ww = 360;
  const wh = 100;
  s.rect(wx, wy, ww, wh, s.linear([[0, pal.skyTop], [1, pal.skyBot]]));
  s.path(`M${wx},${wy + 70} Q${wx + 100},${wy + 50} ${wx + 200},${wy + 68} T${wx + ww},${wy + 62} L${wx + ww},${wy + wh} L${wx},${wy + wh} Z`, pal.tone(C.grassFar, 0.3));
  for (let i = 0; i < 6; i++) {
    const x = wx + r.range(10, ww - 10);
    s.circle(x, wy + 72, r.range(6, 12), pal.tone(C.leaf, 0.3));
  }
  for (let i = 0; i < 8; i++) s.line(wx + r.range(0, ww), wy + r.range(60, 95), wx + r.range(0, ww), wy + r.range(60, 95), pal.tone('#ffffff'), 0.5, 'opacity="0.3"');
  if (pal.night) for (let i = 0; i < 8; i++) s.circle(wx + r.range(10, ww - 10), wy + r.range(55, 90), 1.2, '#ffd98a');
  s.rrect(wx - 6, wy - 6, ww + 12, wh + 12, 14, 'none', `stroke="${pal.tone('#9aa1a8')}" stroke-width="8"`);
  s.rect(wx + ww / 2 - 3, wy, 6, wh, pal.tone('#9aa1a8'));
  // mesinha e bancos
  s.rrect(20, 130, 60, 110, 10, pal.tone('#3d5a80'));
  s.rrect(400, 130, 60, 110, 10, pal.tone('#3d5a80'));
  if (pal.night) lampGlow(ctx, 240, 20, 120, 0.4);
  return { floor: 232, x0: 100, x1: 380, scale: 90, table: { x: 240, y: 160, w: 160 }, seat: { x0: 110, x1: 370, y: 172, h: 90 }, front: () => s.rect(140, 160, 200, 8, pal.tone('#e8e2d6')) };
};

const stairwell: Draw = (ctx) => {
  const { s, pal } = ctx;
  room(ctx, '#e6dcc8', 200, '#a8987f');
  // degraus em diagonal
  for (let i = 0; i < 12; i++) {
    const x = 200 + i * 22;
    const y = 200 - i * 14;
    s.rect(x, y, 22, 200 - y + 4, pal.tone('#b9a98f'));
    s.rect(x, y, 22, 3, pal.tone('#8a7a6a'));
  }
  s.line(200, 165, 470, 0, pal.tone('#6e4a31'), 3);
  for (let i = 0; i < 12; i++) s.line(205 + i * 22, 196 - i * 14 - 30, 205 + i * 22, 196 - i * 14, pal.tone('#6e4a31'), 1);
  // caixas de correio e porta
  for (let i = 0; i < 6; i++) s.rect(30 + (i % 3) * 26, 100 + Math.floor(i / 3) * 18, 22, 14, pal.tone('#c9a074'));
  s.rect(120, 80, 60, 120, pal.tone('#7a5a40'));
  s.circle(170, 140, 2.5, pal.tone('#e2b84a'));
  if (pal.night) lampGlow(ctx, 150, 30, 120, 0.45);
  s.circle(150, 20, 6, '#fff2c8');
  return { floor: 228, x0: 20, x1: 200, scale: 82 };
};

const party: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  const barn = ctx.spec.season === 'summer' || r.chance(0.5);
  if (barn) {
    s.rect(0, 0, W, H, pal.tone('#8a5a3a'));
    for (let i = 0; i < 16; i++) s.rect(i * 32, 0, 2, H, pal.tone('#6e4a31'));
    s.poly([[0, 0], [W / 2, -40], [W, 0], [W, 30], [W / 2, -10], [0, 30]], pal.tone('#5b3a2a'));
  } else {
    room(ctx, r.pick(['#efe2cc', '#e8d3c8']), 180, '#b9946a');
    windowView(ctx, 40, 40, 90, 80);
  }
  s.rect(0, 180, W, H - 180, pal.tone(barn ? '#9a7a5a' : '#b9946a'));
  s.add('<g>');
  const lit = { ...ctx, pal: { ...pal, night: pal.night } };
  void lit;
  s.add('</g>');
  // mesa comprida com toalha
  s.rect(40, 186, 400, 8, pal.tone('#f6f1e8'));
  s.path('M40,194 L440,194 L436,214 L44,214 Z', pal.tone('#efe8dc'));
  const guests = Math.max(3, Math.min(6, ctx.spec.people));
  for (let i = 0; i < guests; i++) person(ctx, 80 + (i * 320) / Math.max(1, guests - 1), 190, 96, { bust: true });
  s.rect(40, 186, 400, 8, pal.tone('#f6f1e8'));
  if (!(ctx.spec.props as string[]).includes('lights')) {
    for (let i = 0; i < 16; i++) {
      const x = 15 + i * 30;
      const y = 14 + Math.sin((i / 15) * Math.PI) * 18;
      s.circle(x, y, 7, s.radial([[0, '#ffd27a', 0.7], [1, '#ffd27a', 0]]));
      s.circle(x, y, 2, '#ffe3a3');
    }
  }
  return { floor: 240, x0: 0, x1: 0, scale: 70, ownsPeople: true, table: { x: 240, y: 186, w: 320 } };
};

const ballroom: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  s.rect(0, 0, W, H, pal.tone('#efe2c4'));
  for (let i = 0; i < 6; i++) {
    const x = 10 + i * 82;
    s.rect(x, 20, 50, 130, pal.tone('#e6d6b0'));
    s.path(`M${x + 6},150 L${x + 6},50 Q${x + 25},28 ${x + 44},50 L${x + 44},150 Z`, pal.night ? '#2b3a5a' : pal.tone('#a9c0d0'));
  }
  s.rect(0, 150, W, H - 150, s.linear([[0, pal.tone('#c9a074')], [1, pal.tone('#8a6448')]]));
  for (const cx of [140, 340]) {
    s.line(cx, 0, cx, 30, '#8a7a5a', 1);
    lampGlow(ctx, cx, 40, 80, 0.5);
    for (let i = 0; i < 9; i++) s.circle(cx - 24 + i * 6, 40 + Math.sin(i / 8 * Math.PI) * 8, 2.4, '#fff2c8');
    s.circle(cx, 30, 4, '#e2b84a');
  }
  // casais dançando
  const pairs = Math.max(2, Math.min(4, Math.ceil(ctx.spec.people / 2) || 3));
  for (let i = 0; i < pairs; i++) {
    const x = 70 + (i * 340) / Math.max(1, pairs - 1) + r.range(-10, 10);
    const y = 205 + r.range(-8, 14);
    person(ctx, x - 8, y, 78, { cloth: '#1f1b16', hair: 'short' });
    person(ctx, x + 8, y, 72, { cloth: r.pick(['#c8553d', '#7a5c8e', '#f2a93b', '#2a9d8f', '#f4efe6']), hair: 'bun' });
  }
  return { floor: 240, x0: 0, x1: 0, scale: 76, ownsPeople: true };
};

const attic: Draw = (ctx) => {
  const { s, pal } = ctx;
  s.rect(0, 0, W, H, pal.tone('#7a5a40'));
  s.poly([[0, 0], [160, 0], [0, 140]], pal.tone('#5b3a2a'));
  s.poly([[W, 0], [W - 160, 0], [W, 140]], pal.tone('#5b3a2a'));
  for (let i = 0; i < 6; i++) s.line(i * 30, 0, 0, 140 - i * 26, pal.tone('#4a3022'), 3);
  s.circle(W / 2, 70, 30, s.linear([[0, pal.skyTop], [1, pal.skyBot]]));
  s.circle(W / 2, 70, 30, 'none', `stroke="${pal.tone('#4a3022')}" stroke-width="5"`);
  s.line(W / 2 - 30, 70, W / 2 + 30, 70, pal.tone('#4a3022'), 3);
  s.line(W / 2, 40, W / 2, 100, pal.tone('#4a3022'), 3);
  s.poly([[W / 2 - 20, 80], [W / 2 + 20, 80], [W / 2 + 120, 240], [W / 2 - 80, 240]], '#fff3cc', 'opacity="0.12"');
  s.rect(0, 190, W, H - 190, pal.tone('#8a6a4a'));
  TABLE.box!(ctx, 70, 206, 1.6);
  TABLE.box!(ctx, 110, 210, 1.2);
  TABLE.box!(ctx, 400, 210, 1.8);
  s.rect(330, 150, 50, 56, pal.tone('#d8d0c0'), 'opacity="0.9"');
  return { floor: 230, x0: 150, x1: 330, scale: 76 };
};

const desk: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, r.pick(['#efe2cc', '#e3ece4', '#e8e0d6']), 140, '#c79a6c');
  windowView(ctx, 280, 24, 140, 100);
  shelf(ctx, 30, 60, 120, 2);
  // mesa grande em primeiro plano
  s.rect(0, 160, W, 80, pal.tone(C.wood));
  s.rect(0, 160, W, 4, pal.tone(lighten(C.wood, 0.15)));
  // luminária de mesa
  s.line(80, 160, 70, 110, pal.tone('#2b2f36'), 2);
  s.line(70, 110, 100, 96, pal.tone('#2b2f36'), 2);
  s.path('M92,92 L116,100 L106,112 Z', pal.tone('#12574d'));
  if (pal.night || pal.dusk) lampGlow(ctx, 110, 130, 80, 0.6);
  plant(ctx, 440, 160, 40);
  return { floor: 300, x0: 0, x1: 0, scale: 130, ownsPeople: true, table: { x: 270, y: 186, w: 240 } };
};

const workshop: Draw = (ctx) => {
  const { s, r, pal } = ctx;
  room(ctx, '#bfb7a8', 176, '#8e8780');
  s.rect(40, 40, 200, 90, pal.tone('#a58a68'));
  for (let i = 0; i < 9; i++) {
    const x = 56 + i * 20;
    s.line(x, 50, x, 50 + r.range(20, 50), pal.tone('#3a3f47'), r.range(2, 4));
  }
  for (let i = 0; i < 4; i++) s.circle(60 + i * 50, 110, 8, 'none', `stroke="${pal.tone('#2b2f36')}" stroke-width="2.4"`);
  windowView(ctx, 300, 30, 130, 80, '#9aa1a8');
  s.rect(260, 150, 200, 8, pal.tone('#6e4a31'));
  s.rect(270, 158, 6, 60, pal.tone('#3a3f47'));
  s.rect(444, 158, 6, 60, pal.tone('#3a3f47'));
  if (!has(ctx, 'bike')) GROUND.bike!(ctx, 160, 222, 1.6);
  if (!has(ctx, 'car') && r.chance(0.3)) vehicle(ctx, 360, 232, 1.3, '#d4a373', 'car');
  return { floor: 232, x0: 220, x1: 440, scale: 82, table: { x: 360, y: 150, w: 120 } };
};

export const SETTING_DRAW: Record<Setting, Draw> = {
  street, square, station, park, forest, mountains, coast, lake, village, castle, market, townhall, race,
  airport, flight, tropical, sertao, vienna, observatory, church_ext: churchExt, factory, road, river,
  home, kitchen, bedroom, cafe, office, classroom, hospital, counter, court, church, hall, stage, lab,
  gallery, train, stairwell, party, ballroom, attic, desk, workshop, library, restaurant,
};

export const INTERIOR = new Set<Setting>([
  'home', 'kitchen', 'bedroom', 'cafe', 'office', 'classroom', 'hospital', 'counter', 'court', 'church', 'hall',
  'stage', 'lab', 'gallery', 'train', 'stairwell', 'party', 'ballroom', 'attic', 'desk', 'workshop', 'library',
  'restaurant', 'flight',
]);

