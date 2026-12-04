// Peças reutilizáveis: céu, nuvens, morros, prédios, árvores, pessoas e clima.
import { H, W, darken, lighten, mix, num as n } from './core';
import type { ArtSpec, Ctx, Pal } from './types';

// ---------- paleta ----------

export const C = {
  ink: '#1f1b16',
  paper: '#f7f3ec',
  brand: '#12574d',
  sun: '#f2a93b',
  grass: '#93ad6c',
  grassFar: '#aebf8c',
  leaf: '#5f8a55',
  leaf2: '#7ea35f',
  pine: '#3f6b4f',
  sand: '#e8d2a2',
  stone: '#cfa57c',
  road: '#8e8780',
  water: '#6ea4b4',
  roof: '#8d4c3d',
  wood: '#9a6b47',
  woodDark: '#6e4a31',
  glow: '#ffd98a',
  buildings: ['#e8c9a0', '#dba586', '#c98d6d', '#e6d8bb', '#bcc6b0', '#d8b48c', '#a9b8bf', '#e4bfa4', '#cdbb9a'],
  clothes: ['#12574d', '#f2a93b', '#c8553d', '#3d5a80', '#7a5c8e', '#e07a5f', '#2a9d8f', '#b5838d', '#557a46', '#457b9d', '#d4a373', '#8e3b46'],
  skin: ['#f1c9a5', '#e2ae87', '#c68a62', '#8d5a3b', '#f5d6bb', '#a86f4c'],
  hair: ['#2b2118', '#5a3a22', '#a0522d', '#d9b26a', '#1a1a1a', '#8c8c8c', '#3b2a1e'],
  pants: ['#2f3542', '#3d4b5c', '#4a3f35', '#5b5f66', '#283044'],
};

const SKIES = {
  morning: { top: '#a8c6d6', bot: '#f8dcbb', light: 0.9 },
  day: { top: '#8dbcd2', bot: '#e8f0ea', light: 1 },
  dusk: { top: '#4e5b8c', bot: '#f2a46b', light: 0.72 },
  night: { top: '#0f1b2e', bot: '#2b4260', light: 0.32 },
} as const;

const NIGHT_SHADE = '#18233a';

export function palette(spec: ArtSpec): Pal {
  const sky = SKIES[spec.time];
  let top: string = sky.top;
  let bot: string = sky.bot;
  let light: number = sky.light;
  const night = spec.time === 'night';
  const grey = night ? '#2a3240' : '#9aa2a8';
  if (spec.weather === 'cloudy') {
    top = mix(top, grey, 0.35);
    bot = mix(bot, grey, 0.25);
  } else if (spec.weather === 'rain') {
    top = mix(top, grey, 0.65);
    bot = mix(bot, grey, 0.5);
    light *= 0.85;
  } else if (spec.weather === 'storm') {
    top = mix(top, night ? '#121620' : '#3d4452', 0.8);
    bot = mix(bot, night ? '#2a3140' : '#7d8594', 0.7);
    light *= 0.7;
  } else if (spec.weather === 'snow') {
    top = mix(top, night ? '#2b3445' : '#c3cbd2', 0.6);
    bot = mix(bot, night ? '#3e4a5e' : '#eef1f3', 0.6);
  } else if (spec.weather === 'fog') {
    top = mix(top, '#d9dcd8', night ? 0.2 : 0.6);
    bot = mix(bot, '#e8e9e4', night ? 0.2 : 0.7);
  }
  const haze = bot;
  const dusk = spec.time === 'dusk';
  const hazeAmt = spec.weather === 'fog' ? 0.85 : 0.6;
  const tone = (c: string, depth = 0) => {
    let out = mix(c, haze, Math.min(1, depth * hazeAmt));
    if (night) out = mix(out, NIGHT_SHADE, 0.62 - depth * 0.12);
    else if (dusk) out = mix(out, '#6b4a6a', 0.22);
    else if (spec.time === 'morning') out = mix(out, '#f4d2b0', 0.1);
    if (light < 0.8 && !night) out = darken(out, (0.8 - light) * 0.35);
    return out;
  };
  return { skyTop: top, skyBot: bot, haze, light, night, dusk, glow: C.glow, tone };
}

// ---------- céu ----------

export function sky(ctx: Ctx, horizon = H): void {
  const { s, pal, spec, r } = ctx;
  s.rect(0, 0, W, horizon + 2, s.linear([[0, pal.skyTop], [1, pal.skyBot]]));
  const clearish = spec.weather === 'clear' || spec.weather === 'cloudy';
  if (pal.night) {
    if (spec.weather === 'clear' || spec.weather === 'cloudy') {
      for (let i = 0; i < 45; i++) {
        s.circle(r.range(0, W), r.range(0, horizon * 0.75), r.range(0.4, 1.3), '#fff8e6', `opacity="${n(r.range(0.3, 0.9))}"`);
      }
      const mx = r.range(60, W - 60);
      const my = r.range(28, 60);
      s.circle(mx, my, 34, s.radial([[0, '#fff3d6', 0.35], [1, '#fff3d6', 0]]));
      moon(ctx, mx, my, 13);
    }
  } else if (clearish) {
    const sx = spec.time === 'morning' ? r.range(40, 160) : spec.time === 'dusk' ? r.range(280, 420) : r.range(80, 400);
    const sy = spec.time === 'day' ? r.range(30, 55) : Math.min(horizon - 18, r.range(horizon - 70, horizon - 30));
    const sc = pal.dusk ? '#ffc66e' : spec.time === 'morning' ? '#fff0c8' : '#fff7de';
    s.circle(sx, sy, pal.dusk ? 70 : 55, s.radial([[0, sc, 0.7], [0.4, sc, 0.25], [1, sc, 0]]));
    s.circle(sx, sy, pal.dusk ? 20 : 15, sc);
  }
  if (spec.weather !== 'clear') {
    const count = spec.weather === 'cloudy' ? 5 : spec.weather === 'fog' ? 2 : 7;
    const cc = cloudColor(pal, spec);
    for (let i = 0; i < count; i++) cloud(ctx, r.range(-20, W + 20), r.range(10, horizon * 0.55), r.range(0.7, 1.6), cc, r.range(0.55, 0.9));
  } else if (!pal.night && r.chance(0.6)) {
    for (let i = 0; i < 2; i++) cloud(ctx, r.range(0, W), r.range(15, 60), r.range(0.5, 1), lighten(pal.skyBot, 0.5), 0.6);
  }
}

function cloudColor(pal: Pal, spec: ArtSpec): string {
  if (spec.weather === 'storm') return pal.night ? '#252b38' : '#59606d';
  if (spec.weather === 'rain') return pal.night ? '#2d3545' : '#8a929b';
  if (pal.night) return '#3a4a63';
  if (pal.dusk) return '#f3c6a5';
  return '#ffffff';
}

export function moon(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.s.path(`M${n(x)},${n(y - r)} A${n(r)},${n(r)} 0 1 0 ${n(x)},${n(y + r)} A${n(r * 0.78)},${n(r)} 0 1 1 ${n(x)},${n(y - r)} Z`, '#f6ecd0');
}

export function cloud(ctx: Ctx, x: number, y: number, sc: number, color: string, op: number): void {
  const { s, r } = ctx;
  const parts: string[] = [];
  const w = 60 * sc;
  const k = r.int(3, 5);
  for (let i = 0; i < k; i++) {
    const cx = x - w / 2 + (w * (i + 0.5)) / k;
    const rr = (10 + r.range(0, 9)) * sc * (i === 0 || i === k - 1 ? 0.75 : 1);
    parts.push(`<circle cx="${n(cx)}" cy="${n(y - rr * 0.3)}" r="${n(rr)}"/>`);
  }
  parts.push(`<rect x="${n(x - w / 2)}" y="${n(y - 4 * sc)}" width="${n(w)}" height="${n(10 * sc)}" rx="${n(5 * sc)}"/>`);
  s.add(`<g fill="${color}" opacity="${n(op)}">${parts.join('')}</g>`);
}

// ---------- relevo ----------

/** Linha de morros suaves de y ≈ base até o fim da tela. */
export function ridge(ctx: Ctx, base: number, amp: number, color: string, step = 60, bottom = H): void {
  const { s, r } = ctx;
  const pts: [number, number][] = [];
  for (let x = -step; x <= W + step; x += step) pts.push([x, base - r.range(0, amp)]);
  const p0 = pts[0]!;
  let d = `M${n(p0[0])},${n(bottom)} L${n(p0[0])},${n(p0[1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1]!;
    const [x, y] = pts[i]!;
    d += ` Q${n(px)},${n(py)} ${n((px + x) / 2)},${n((py + y) / 2)}`;
  }
  d += ` L${n(W + step)},${n(bottom)} Z`;
  s.path(d, color);
}

export function ground(ctx: Ctx, y: number, color: string, far?: string): void {
  ctx.s.rect(0, y, W, H - y, far ? ctx.s.linear([[0, far], [1, color]]) : color);
}

// ---------- vegetação ----------

export function foliage(ctx: Ctx): string {
  switch (ctx.spec.season) {
    case 'autumn': return ctx.r.pick(['#c9803e', '#d79a3f', '#b5603a', '#a7743c']);
    case 'spring': return ctx.r.pick(['#86b067', '#9cbd6c', '#7aa65a']);
    case 'winter': return '#7d7368';
    default: return ctx.r.pick([C.leaf, C.leaf2, '#6b9358']);
  }
}

export function tree(ctx: Ctx, x: number, base: number, h: number, depth = 0, kind: 'round' | 'pine' | 'poplar' = 'round'): void {
  const { s, r, pal, spec } = ctx;
  const trunk = pal.tone(C.woodDark, depth);
  if (kind === 'pine') {
    const col = pal.tone(spec.season === 'winter' && spec.weather === 'snow' ? '#56705f' : C.pine, depth);
    s.rect(x - h * 0.03, base - h * 0.2, h * 0.06, h * 0.2, trunk);
    for (let i = 0; i < 3; i++) {
      const y0 = base - h * (0.15 + i * 0.25);
      const w = h * (0.42 - i * 0.1);
      s.poly([[x - w / 2, y0], [x + w / 2, y0], [x, y0 - h * 0.42]], col);
      if (spec.weather === 'snow') s.poly([[x - w * 0.18, y0 - h * 0.27], [x + w * 0.18, y0 - h * 0.27], [x, y0 - h * 0.42]], pal.tone('#ffffff', depth));
    }
    return;
  }
  s.path(`M${n(x - h * 0.04)},${n(base)} L${n(x - h * 0.02)},${n(base - h * 0.55)} L${n(x + h * 0.02)},${n(base - h * 0.55)} L${n(x + h * 0.04)},${n(base)} Z`, trunk);
  if (spec.season === 'winter') {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + r.range(-0.9, 0.9);
      const y0 = base - h * r.range(0.35, 0.6);
      s.line(x, y0, x + Math.cos(a) * h * 0.3, y0 + Math.sin(a) * h * 0.35, trunk, Math.max(0.8, h * 0.02));
    }
    if (spec.weather === 'snow') s.ellipse(x, base - h * 0.7, h * 0.18, h * 0.05, pal.tone('#ffffff', depth), 'opacity="0.8"');
    return;
  }
  const col = pal.tone(foliage(ctx), depth);
  const hl = pal.tone(lighten(foliage(ctx), 0.15), depth);
  if (kind === 'poplar') {
    s.ellipse(x, base - h * 0.6, h * 0.13, h * 0.42, col);
    return;
  }
  const rr = h * 0.27;
  s.circle(x - rr * 0.55, base - h * 0.55, rr * 0.8, col);
  s.circle(x + rr * 0.55, base - h * 0.58, rr * 0.85, col);
  s.circle(x, base - h * 0.78, rr, col);
  s.circle(x - rr * 0.3, base - h * 0.85, rr * 0.5, hl, 'opacity="0.55"');
  if (spec.season === 'spring' && r.chance(0.5)) {
    for (let i = 0; i < 8; i++) s.circle(x + r.range(-rr, rr), base - h * r.range(0.5, 0.95), 1.6, pal.tone('#f4c6cf', depth));
  }
}

export function palm(ctx: Ctx, x: number, base: number, h: number, depth = 0): void {
  const { s, pal, r } = ctx;
  const lean = r.range(-0.25, 0.25) * h;
  const tx = x + lean;
  const ty = base - h;
  s.stroke(`M${n(x)},${n(base)} Q${n(x + lean * 0.2)},${n(base - h * 0.5)} ${n(tx)},${n(ty)}`, pal.tone('#8b6a4a', depth), h * 0.045);
  const col = pal.tone('#4f8a55', depth);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + (i / 6) * Math.PI + r.range(-0.15, 0.15);
    const ex = tx + Math.cos(a) * h * 0.42;
    const ey = ty + Math.sin(a) * h * 0.22 + h * 0.12;
    const mx = tx + Math.cos(a) * h * 0.22;
    const my = ty + Math.sin(a) * h * 0.3 - h * 0.03;
    s.path(`M${n(tx)},${n(ty)} Q${n(mx)},${n(my - h * 0.05)} ${n(ex)},${n(ey)} Q${n(mx)},${n(my + h * 0.03)} ${n(tx)},${n(ty)} Z`, col);
  }
  s.circle(tx, ty + 2, h * 0.035, pal.tone('#6d4c2f', depth));
}

export function bush(ctx: Ctx, x: number, base: number, w: number, depth = 0): void {
  const col = ctx.pal.tone(foliage(ctx), depth);
  ctx.s.ellipse(x, base - w * 0.25, w * 0.5, w * 0.3, col);
  ctx.s.ellipse(x + w * 0.25, base - w * 0.2, w * 0.3, w * 0.22, ctx.pal.tone(darken(foliage(ctx), 0.1), depth));
}

// ---------- prédios ----------

export interface FacadeOpts {
  roof?: 'gable' | 'flat' | 'mansard';
  floors?: number;
  depth?: number;
  door?: boolean;
  shop?: boolean;
}

/** Fachada de prédio (estilo Gründerzeit) com janelas; acesas à noite. */
export function facade(ctx: Ctx, x: number, w: number, h: number, base: number, color: string, o: FacadeOpts = {}): void {
  const { s, r, pal } = ctx;
  const depth = o.depth ?? 0;
  const col = pal.tone(color, depth);
  const top = base - h;
  s.rect(x, top, w, h, col);
  const roofCol = pal.tone(C.roof, depth);
  if (o.roof === 'gable') s.poly([[x - 2, top], [x + w / 2, top - w * 0.35], [x + w + 2, top]], roofCol);
  else if (o.roof === 'mansard') s.poly([[x - 2, top], [x + 6, top - 14], [x + w - 6, top - 14], [x + w + 2, top]], roofCol);
  else s.rect(x - 2, top - 3, w + 4, 4, pal.tone(darken(color, 0.25), depth));
  const floors = o.floors ?? Math.max(2, Math.round(h / 26));
  const cols = Math.max(1, Math.round(w / 22));
  const fh = h / (floors + 0.6);
  const cw = w / cols;
  const winW = Math.min(cw * 0.45, 12);
  const winH = fh * 0.55;
  const dark = pal.tone(darken(color, 0.45), depth);
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const wx = x + cw * (c + 0.5) - winW / 2;
      const wy = top + fh * (f + 0.35);
      if (o.shop && f === floors - 1) continue;
      const lit = pal.night ? r.chance(0.45) : false;
      s.rect(wx, wy, winW, winH, lit ? mix(pal.glow, '#ffffff', 0.1) : dark, depth < 0.3 ? 'rx="1"' : '');
      if (!lit && !pal.night && depth < 0.3) s.rect(wx, wy, winW, winH * 0.35, lighten(dark, 0.25), 'opacity="0.5"');
    }
    if (depth < 0.3 && f > 0) s.rect(x, top + fh * (f + 0.2), w, 1.2, pal.tone(lighten(color, 0.2), depth), 'opacity="0.7"');
  }
  if (o.shop) {
    const sy = base - fh * 0.95;
    s.rect(x + 3, sy, w - 6, fh * 0.95, pal.night ? mix(pal.glow, '#c98c4a', 0.3) : pal.tone('#5b6b70', depth));
    s.rect(x + 1, sy - 5, w - 2, 5, pal.tone(r.pick(C.clothes), depth));
  } else if (o.door !== false && depth < 0.3) {
    s.rrect(x + w / 2 - 5, base - 16, 10, 16, 1.5, pal.tone(C.woodDark, depth));
  }
}

/** Silhueta de cidade ao fundo (inclui torres de Leipzig). */
export function skyline(ctx: Ctx, base: number, depth: number, landmarks = true): void {
  const { s, r, pal } = ctx;
  const col = pal.tone('#8e9aa3', depth);
  let x = -10;
  while (x < W + 10) {
    const w = r.range(18, 40);
    const h = r.range(18, 48);
    s.rect(x, base - h, w, h + 2, col);
    if (pal.night) for (let i = 0; i < 3; i++) if (r.chance(0.6)) s.rect(x + r.range(3, w - 5), base - h + r.range(4, h - 6), 2, 2, pal.glow, 'opacity="0.8"');
    x += w - 2;
  }
  if (landmarks) {
    const tx = r.range(60, 160);
    s.rect(tx, base - 95, 22, 95, col); // City-Hochhaus
    s.path(`M${n(tx)},${n(base - 95)} Q${n(tx + 11)},${n(base - 104)} ${n(tx + 22)},${n(base - 95)} Z`, col);
    const cx = r.range(300, 420);
    s.rect(cx, base - 70, 10, 70, col);
    s.poly([[cx - 2, base - 70], [cx + 5, base - 92], [cx + 12, base - 70]], col);
  }
}

// ---------- pessoas ----------

export interface PersonOpts {
  depth?: number;
  hair?: 'short' | 'long' | 'bun' | 'none';
  cloth?: string;
  umbrella?: boolean;
  /** Só tronco e cabeça (sentado atrás de mesa ou na plateia). */
  bust?: boolean;
  arm?: 'up' | 'wave' | 'none';
  child?: boolean;
}

export function person(ctx: Ctx, x: number, base: number, h: number, o: PersonOpts = {}): void {
  const { s, r, pal } = ctx;
  const depth = o.depth ?? 0;
  const cloth = pal.tone(o.cloth ?? r.pick(C.clothes), depth);
  const skin = pal.tone(r.pick(C.skin), depth);
  const hairC = pal.tone(r.pick(C.hair), depth);
  const pants = pal.tone(r.pick(C.pants), depth);
  const hair = o.hair ?? r.pick(['short', 'short', 'long', 'bun', 'long'] as const);
  const hw = h * 0.17;
  // sentado/plateia: só ombros e cabeça acima da linha de base
  const shoulder = base - h * (o.bust ? 0.46 : 0.78);
  const hip = base - h * 0.42;
  if (!o.bust) {
    s.rrect(x - hw * 0.8, hip - 2, hw * 0.72, base - hip + 2, hw * 0.25, pants);
    s.rrect(x + hw * 0.08, hip - 2, hw * 0.72, base - hip + 2, hw * 0.25, pants);
  }
  const hr = h * 0.095;
  const hy = shoulder - hr * 1.15;
  if (hair === 'long') s.rrect(x - hr * 1.12, hy - hr * 0.6, hr * 2.24, hr * 2.5, hr * 0.9, hairC);
  const bottom = o.bust ? base : hip + h * 0.04;
  s.path(
    `M${n(x - hw)},${n(bottom)} L${n(x - hw * 0.95)},${n(shoulder + hw * 0.4)} Q${n(x - hw * 0.95)},${n(shoulder)} ${n(x - hw * 0.5)},${n(shoulder)} L${n(x + hw * 0.5)},${n(shoulder)} Q${n(x + hw * 0.95)},${n(shoulder)} ${n(x + hw * 0.95)},${n(shoulder + hw * 0.4)} L${n(x + hw)},${n(bottom)} Z`,
    cloth,
  );
  if (o.arm === 'up' || o.arm === 'wave') {
    const ax = x + hw * 0.85;
    s.line(ax, shoulder + hw * 0.3, ax + hw * 0.6, shoulder - h * (o.arm === 'up' ? 0.25 : 0.15), cloth, hw * 0.45);
    s.circle(ax + hw * 0.62, shoulder - h * (o.arm === 'up' ? 0.27 : 0.17), hw * 0.24, skin);
  }
  s.rect(x - hr * 0.35, hy + hr * 0.6, hr * 0.7, hr * 0.7, skin);
  s.circle(x, hy, hr, skin);
  if (hair !== 'none') s.path(`M${n(x - hr * 1.05)},${n(hy + hr * 0.1)} A${n(hr * 1.05)},${n(hr * 1.1)} 0 0 1 ${n(x + hr * 1.05)},${n(hy + hr * 0.1)} Q${n(x)},${n(hy - hr * 0.45)} ${n(x - hr * 1.05)},${n(hy + hr * 0.1)} Z`, hairC);
  if (hair === 'bun') s.circle(x + hr * 0.2, hy - hr * 1.05, hr * 0.45, hairC);
  if (o.umbrella) {
    const uc = pal.tone(r.pick(['#c8553d', '#12574d', '#f2a93b', '#3d5a80']), depth);
    s.line(x + hw * 0.6, shoulder + hw, x + hw * 0.6, hy - hr * 2.2, pal.tone('#333333', depth), 1);
    s.path(`M${n(x + hw * 0.6 - h * 0.32)},${n(hy - hr * 1.6)} Q${n(x + hw * 0.6)},${n(hy - hr * 5)} ${n(x + hw * 0.6 + h * 0.32)},${n(hy - hr * 1.6)} Z`, uc);
  }
}

/** Várias pessoas lado a lado, ordenadas por profundidade. */
export function people(ctx: Ctx, count: number, x0: number, x1: number, base: number, h: number, extra: PersonOpts = {}): void {
  const { r, spec } = ctx;
  if (count <= 0) return;
  const umbrella = !ctx.inside && (spec.weather === 'rain' || spec.props.includes('umbrella'));
  const slots: number[] = [];
  const span = (x1 - x0) / count;
  for (let i = 0; i < count; i++) slots.push(x0 + span * (i + 0.5) + r.range(-span * 0.2, span * 0.2));
  // pares se aproximam: parece conversa
  for (const x of slots) {
    const hh = h * r.range(0.9, 1.08) * (extra.child ? 0.6 : 1);
    person(ctx, x, base + r.range(-2, 2), hh, { ...extra, umbrella: umbrella && r.chance(0.7) });
  }
}

/** Plateia/multidão vista de trás: cabeças e ombros. */
export function crowd(ctx: Ctx, base: number, rows: number, h: number, depth = 0): void {
  const { r } = ctx;
  for (let row = 0; row < rows; row++) {
    const y = base + row * h * 0.35;
    const k = Math.round(W / (h * 0.45));
    for (let i = 0; i < k; i++) {
      person(ctx, (i + r.range(0.1, 0.9)) * (W / k), y, h * r.range(0.9, 1.1), { bust: true, depth: Math.max(0, depth - row * 0.1) });
    }
  }
}

// ---------- clima ----------

export function weather(ctx: Ctx): void {
  const { s, r, spec, pal } = ctx;
  if (ctx.inside) return;
  if (spec.weather === 'rain' || spec.weather === 'storm') {
    const col = pal.night ? '#9fb3cc' : '#e9eef2';
    const lines: string[] = [];
    for (let i = 0; i < 110; i++) {
      const x = r.range(-20, W);
      const y = r.range(-10, H);
      const l = r.range(8, 16);
      lines.push(`M${n(x)},${n(y)} l${n(l * 0.25)},${n(l)}`);
    }
    s.stroke(lines.join(' '), col, 0.8, 'opacity="0.55"');
    if (spec.weather === 'storm') {
      const x = r.range(80, 400);
      s.add(`<g opacity="0.95">`);
      s.stroke(`M${n(x)},0 l-10,40 l12,-2 l-14,46 l9,-3 l-12,40`, '#fff6c8', 2.4);
      s.add('</g>');
      s.rect(0, 0, W, H, '#ffffff', 'opacity="0.06"');
    }
  } else if (spec.weather === 'snow') {
    for (let i = 0; i < 120; i++) s.circle(r.range(0, W), r.range(0, H), r.range(0.8, 2.2), '#ffffff', `opacity="${n(r.range(0.5, 0.95))}"`);
  } else if (spec.weather === 'fog') {
    s.rect(0, 0, W, H, s.linear([[0, pal.haze, 0.1], [0.55, pal.haze, 0.55], [1, pal.haze, 0.35]]));
    for (let i = 0; i < 4; i++) s.ellipse(r.range(0, W), r.range(110, 220), r.range(120, 220), r.range(10, 22), pal.haze, 'opacity="0.45"');
  }
}

/** Vinheta e luz: deixa as cenas coesas. */
export function finish(ctx: Ctx): void {
  const { s, pal } = ctx;
  if (pal.dusk) s.rect(0, 0, W, H, s.linear([[0, '#ffb070', 0], [1, '#ffb070', 0.12]]));
  s.rect(0, 0, W, H, s.radial([[0.55, '#000000', 0], [1, '#000000', pal.night ? 0.35 : 0.14]]));
}

export function lampGlow(ctx: Ctx, x: number, y: number, r: number, op = 0.5): void {
  ctx.s.circle(x, y, r, ctx.s.radial([[0, '#ffdca0', op], [1, '#ffdca0', 0]]));
}
