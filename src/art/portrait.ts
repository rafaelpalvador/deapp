// Retratos SVG procedurais em estética Bauhaus editorial para os personagens de Leipzig.
import { Rng } from './core';
import type { Npc } from '../engine';

const BG_PALETTES = [
  ['#155447', '#d48a29'],
  ['#1d5480', '#e2b66d'],
  ['#7a2e28', '#e5a040'],
  ['#2b4a52', '#c97a2b'],
  ['#394b3e', '#d6994d'],
  ['#4a3b52', '#dfa353'],
];

const SKIN = ['#f3d7bd', '#e8c29e', '#d8a982', '#b9835c', '#f5dec9'];
const HAIR = ['#231d19', '#4a3525', '#7c5534', '#9e8b76', '#332c28'];
const COAT = ['#183a34', '#263a4f', '#6b2c25', '#3d3730', '#2b473e', '#59422b'];

/** Gera um data-URI SVG determinístico para o retrato de um NPC. */
export function npcPortraitUrl(npc: Npc): string {
  const rng = new Rng(`portrait:${npc.id}:${npc.name}`);
  const [bg, accent] = rng.pick(BG_PALETTES);
  const skin = rng.pick(SKIN);
  const hair = rng.pick(HAIR);
  const coat = rng.pick(COAT);
  const fem = npc.voice !== 'm';
  const glasses = rng.chance(0.32);
  const scarf = rng.chance(0.45);

  const hairBack = fem
    ? `<ellipse cx="48" cy="44" rx="22" ry="24" fill="${hair}"/>`
    : '';
  const hairTop = fem
    ? `<path d="M28 40 C28 22 68 22 68 40 C62 32 54 30 48 31 C40 30 33 34 28 40 Z" fill="${hair}"/>`
    : `<path d="M30 38 C30 22 66 22 66 38 C60 30 52 29 48 29 C40 29 34 32 30 38 Z" fill="${hair}"/>`;
  const glassesSvg = glasses
    ? `<g fill="none" stroke="#181614" stroke-width="1.8"><circle cx="40.5" cy="43" r="5"/><circle cx="55.5" cy="43" r="5"/><line x1="45.5" y1="43" x2="50.5" y2="43"/></g>`
    : '';
  const scarfSvg = scarf
    ? `<path d="M34 62 Q48 70 62 62 L60 72 Q48 78 36 72 Z" fill="${accent}"/>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <rect width="96" height="96" rx="24" fill="${bg}"/>
    <circle cx="76" cy="20" r="14" fill="${accent}" opacity="0.22"/>
    <path d="M16 96 C18 72 32 64 48 64 C64 64 78 72 80 96 Z" fill="${coat}"/>
    ${scarfSvg}
    ${hairBack}
    <rect x="42" y="53" width="12" height="14" rx="5" fill="${skin}"/>
    <ellipse cx="48" cy="42" rx="17" ry="19" fill="${skin}"/>
    ${hairTop}
    <circle cx="41" cy="43" r="2" fill="#181614"/>
    <circle cx="55" cy="43" r="2" fill="#181614"/>
    <path d="M43 51 Q48 54.5 53 51" fill="none" stroke="#6c4938" stroke-width="1.8" stroke-linecap="round"/>
    ${glassesSvg}
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
