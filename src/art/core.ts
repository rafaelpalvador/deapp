// Núcleo do gerador de ilustrações: RNG determinístico, cores e montagem de SVG.
// TypeScript puro (sem DOM), para rodar igual no app, nos testes e nos scripts.

export const W = 480;
export const H = 240;

/** RNG determinístico (mulberry32) a partir de uma string. */
export class Rng {
  private a: number;
  constructor(seed: string) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) {
      h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    this.a = h >>> 0;
  }
  next(): number {
    let t = (this.a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)]!;
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
}

// ---------- cores ----------

function parse(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function fmt(c: [number, number, number]): string {
  return '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** Mistura a → b (t = 0 dá a, t = 1 dá b). */
export function mix(a: string, b: string, t: number): string {
  const x = parse(a);
  const y = parse(b);
  return fmt([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

export const darken = (c: string, t: number) => mix(c, '#000000', t);
export const lighten = (c: string, t: number) => mix(c, '#ffffff', t);

// ---------- SVG ----------

const n = (v: number) => (Math.round(v * 10) / 10).toString();

export class Svg {
  private defs: string[] = [];
  private body: string[] = [];
  private ids = 0;
  /** Espelha a cena na horizontal (variação); o texto continua legível. */
  mirror = false;

  add(s: string): void {
    this.body.push(s);
  }

  private id(): string {
    return 'g' + (this.ids++).toString(36);
  }

  /** Degradê linear vertical (ou horizontal) — devolve `url(#id)`. */
  linear(stops: [number, string, number?][], horizontal = false): string {
    const id = this.id();
    const dir = horizontal ? 'x1="0" y1="0" x2="1" y2="0"' : 'x1="0" y1="0" x2="0" y2="1"';
    const st = stops
      .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`)
      .join('');
    this.defs.push(`<linearGradient id="${id}" ${dir}>${st}</linearGradient>`);
    return `url(#${id})`;
  }

  radial(stops: [number, string, number?][]): string {
    const id = this.id();
    const st = stops
      .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`)
      .join('');
    this.defs.push(`<radialGradient id="${id}">${st}</radialGradient>`);
    return `url(#${id})`;
  }

  /** Filtro de desfoque — devolve `url(#id)`. */
  blur(sd: number): string {
    const id = this.id();
    this.defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`);
    return `url(#${id})`;
  }

  rect(x: number, y: number, w: number, h: number, fill: string, extra = ''): void {
    this.add(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`);
  }

  rrect(x: number, y: number, w: number, h: number, r: number, fill: string, extra = ''): void {
    this.rect(x, y, w, h, fill, `rx="${n(r)}"${extra ? ' ' + extra : ''}`);
  }

  circle(cx: number, cy: number, r: number, fill: string, extra = ''): void {
    this.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`);
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, fill: string, extra = ''): void {
    this.add(`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`);
  }

  path(d: string, fill: string, extra = ''): void {
    this.add(`<path d="${d}" fill="${fill}"${extra ? ' ' + extra : ''}/>`);
  }

  poly(pts: [number, number][], fill: string, extra = ''): void {
    this.add(`<polygon points="${pts.map(([x, y]) => n(x) + ',' + n(y)).join(' ')}" fill="${fill}"${extra ? ' ' + extra : ''}/>`);
  }

  line(x1: number, y1: number, x2: number, y2: number, stroke: string, w = 1, extra = ''): void {
    this.add(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${n(w)}" stroke-linecap="round"${extra ? ' ' + extra : ''}/>`);
  }

  stroke(d: string, stroke: string, w = 1, extra = ''): void {
    this.add(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"${extra ? ' ' + extra : ''}/>`);
  }

  /** Texto centrado em x (continua legível com a cena espelhada). */
  text(x: number, y: number, str: string, attrs: string): void {
    const flip = this.mirror ? ` transform="translate(${n(2 * x)},0) scale(-1,1)"` : '';
    this.add(`<text x="${n(x)}" y="${n(y)}" text-anchor="middle"${flip} ${attrs}>${str}</text>`);
  }

  group(open: string, fn: () => void): void {
    this.add(`<g ${open}>`);
    fn();
    this.add('</g>');
  }

  toString(): string {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
      `<defs>${this.defs.join('')}</defs>` +
      (this.mirror ? `<g transform="translate(${W},0) scale(-1,1)">` + this.body.join('') + '</g>' : this.body.join('')) +
      '</svg>'
    );
  }
}

export { n as num };
