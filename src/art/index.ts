// Ilustrações procedurais das cenas: tudo gerado em código (SVG), sem arquivos de imagem.
import { Rng, Svg } from './core';
import { finish, palette, people, weather } from './parts';
import { drawOverlayProps, drawProps, drawSkyProps } from './props';
import { INTERIOR, SETTING_DRAW } from './settings';
import { PROPS, SEASONS, SETTINGS, TIMES, WEATHERS, type ArtSpec, type Ctx, type Prop } from './types';

export type { ArtSpec, Setting, Prop } from './types';
export { SETTINGS, PROPS };

const SKY_FIRST = new Set<Prop>(['fireworks', 'balloons', 'plane']);

/** Gera o SVG de uma cena. Mesma especificação + mesma semente = mesma imagem. */
export function renderSceneArt(spec: ArtSpec, seed: string): string {
  const s = new Svg();
  const r = new Rng(seed);
  const inside = INTERIOR.has(spec.setting);
  s.mirror = r.chance(0.5);
  const ctx: Ctx = { s, r, spec, pal: palette(spec), inside };
  // adereços de céu precisam vir antes do cenário só nos exteriores
  const st = SETTING_DRAW[spec.setting](ctx);
  if (!inside) drawSkyProps(ctx, spec.props.filter((p) => SKY_FIRST.has(p)));
  if (st.seat && spec.people > 0) {
    people(ctx, Math.min(spec.people, 4), st.seat.x0, st.seat.x1, st.seat.y, st.seat.h, { bust: true });
  }
  st.front?.();
  if (!st.ownsPeople && !st.seat && spec.people > 0) {
    const kids = spec.props.includes('kids');
    people(ctx, spec.people, st.x0, st.x1, st.floor, st.scale);
    if (kids) people(ctx, 2, st.x0 + 20, st.x1 - 20, st.floor + 4, st.scale, { child: true });
  }
  drawProps(ctx, st, spec.props);
  drawOverlayProps(ctx, spec.props);
  weather(ctx);
  finish(ctx);
  return s.toString();
}

/** Lê a notação compacta "setting time weather season n=3 +cake +flowers". */
export function parseArtSpec(src: string, base?: Partial<ArtSpec>): ArtSpec {
  const spec: ArtSpec = {
    setting: base?.setting ?? 'street',
    time: base?.time ?? 'day',
    weather: base?.weather ?? 'clear',
    season: base?.season ?? 'summer',
    people: base?.people ?? 2,
    props: [...(base?.props ?? [])],
  };
  for (const tok of src.trim().split(/\s+/).filter(Boolean)) {
    if ((SETTINGS as readonly string[]).includes(tok)) spec.setting = tok as ArtSpec['setting'];
    else if ((TIMES as readonly string[]).includes(tok)) spec.time = tok as ArtSpec['time'];
    else if ((WEATHERS as readonly string[]).includes(tok)) spec.weather = tok as ArtSpec['weather'];
    else if ((SEASONS as readonly string[]).includes(tok)) spec.season = tok as ArtSpec['season'];
    else if (/^n=\d$/.test(tok)) spec.people = Number(tok.slice(2));
    else if (tok.startsWith('+') && (PROPS as readonly string[]).includes(tok.slice(1))) {
      const p = tok.slice(1) as Prop;
      if (!spec.props.includes(p)) spec.props.push(p);
    } else if (tok.startsWith('-') && (PROPS as readonly string[]).includes(tok.slice(1))) {
      spec.props = spec.props.filter((p) => p !== tok.slice(1));
    } else throw new Error(`arte: token desconhecido "${tok}"`);
  }
  return spec;
}

export function svgDataUrl(svg: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
