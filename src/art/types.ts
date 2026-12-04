import type { Rng, Svg } from './core';

export const SETTINGS = [
  // exteriores
  'street', 'square', 'station', 'park', 'forest', 'mountains', 'coast', 'lake', 'village', 'castle',
  'market', 'townhall', 'race', 'airport', 'flight', 'tropical', 'sertao', 'vienna', 'observatory',
  'church_ext', 'factory', 'road', 'river',
  // interiores
  'home', 'kitchen', 'bedroom', 'cafe', 'office', 'classroom', 'hospital', 'counter', 'court', 'church',
  'hall', 'stage', 'lab', 'gallery', 'train', 'stairwell', 'party', 'ballroom', 'attic', 'desk',
  'workshop', 'library', 'restaurant',
] as const;
export type Setting = (typeof SETTINGS)[number];

export const TIMES = ['morning', 'day', 'dusk', 'night'] as const;
export type TimeOfDay = (typeof TIMES)[number];

export const WEATHERS = ['clear', 'cloudy', 'rain', 'snow', 'storm', 'fog'] as const;
export type Weather = (typeof WEATHERS)[number];

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

export const PROPS = [
  'cake', 'flowers', 'candles', 'gift', 'phone', 'letter', 'book', 'laptop', 'coffee', 'bike', 'suitcase',
  'ambulance', 'police', 'camera', 'mic', 'fireworks', 'lights', 'balloons', 'xmastree', 'umbrella',
  'boat', 'ferry', 'camper', 'tram', 'car', 'signs', 'piano', 'guitar', 'wine', 'food', 'paper', 'box',
  'map', 'microscope', 'painting', 'dog', 'kids', 'tent', 'fire', 'lighthouse', 'cliffs', 'bridge', 'hut',
  'tractor', 'flag', 'clock', 'rings', 'dress', 'medal', 'blossom', 'lantern', 'plane', 'bus',
] as const;
export type Prop = (typeof PROPS)[number];

export interface ArtSpec {
  setting: Setting;
  time: TimeOfDay;
  weather: Weather;
  season: Season;
  /** Quantidade de pessoas em cena (0–8). */
  people: number;
  props: Prop[];
}

export interface Pal {
  skyTop: string;
  skyBot: string;
  haze: string;
  /** Luz ambiente 0–1 (noite ≈ 0.3). */
  light: number;
  night: boolean;
  dusk: boolean;
  /** Cor de janela acesa. */
  glow: string;
  /** Tom para a profundidade: mistura com a névoa e escurece à noite. */
  tone: (c: string, depth?: number) => string;
}

export interface Ctx {
  s: Svg;
  r: Rng;
  spec: ArtSpec;
  pal: Pal;
  /** Interior: a cena acontece dentro de casa (para clima/luz). */
  inside: boolean;
}

/** Onde ficam as pessoas e os objetos depois que o cenário foi desenhado. */
export interface Stage {
  /** Linha do chão (y) para pessoas em pé. */
  floor: number;
  /** Faixa horizontal livre. */
  x0: number;
  x1: number;
  /** Altura de uma pessoa em pé. */
  scale: number;
  /** Mesa/bancada para objetos (y do tampo). */
  table?: { x: number; y: number; w: number };
  /** Pessoas sentadas atrás de uma mesa (bustos), antes do primeiro plano. */
  seat?: { x0: number; x1: number; y: number; h: number };
  /** Primeiro plano desenhado depois das pessoas (ex.: a mesa). */
  front?: () => void;
  /** O cenário já desenhou as pessoas. */
  ownsPeople?: boolean;
}
