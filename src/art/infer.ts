// Deduz a ilustração de uma cena a partir do nome da imagem e das palavras do texto.
// Correções manuais ficam em ./scenes.ts (SCENE_ART), que tem a palavra final.
import type { Scene } from '../engine/types';
import { parseArtSpec } from './index';
import { SCENE_ART, CHAPTER_ART } from './scenes';
import type { ArtSpec, Prop, Season, Setting, TimeOfDay, Weather } from './types';

const SETTING_WORDS: Partial<Record<Setting, string[]>> = {
  street: ['Straße', 'Stadt', 'Ecke', 'Haltestelle', 'Ampel', 'Kreuzung', 'Innenstadt', 'Fußgänger'],
  square: ['Platz', 'Marktplatz', 'Demonstration', 'Demo'],
  station: ['Bahnhof', 'Gleis', 'Bahnsteig', 'Hauptbahnhof'],
  park: ['Park', 'Wiese', 'Spielplatz', 'Rasen'],
  forest: ['Wald', 'Förster', 'Pilz'],
  mountains: ['Berg', 'Felsen', 'Gipfel', 'Hütte', 'Wanderweg', 'wandern', 'Bastei', 'Gebirge'],
  coast: ['Meer', 'Strand', 'Küste', 'Insel', 'Ostsee', 'Leuchtturm', 'Düne', 'Fähre', 'Möwe', 'Hafen', 'Welle'],
  lake: ['See', 'Ufer', 'Steg', 'rudern', 'schwimmen'],
  river: ['Fluss', 'Elbe', 'Kanal'],
  village: ['Dorf', 'Bauer', 'Bäuerin', 'Feld', 'Kuh', 'Scheune', 'Traktor', 'Land'],
  castle: ['Burg', 'Schloss', 'Ritter', 'Mittelalter'],
  market: ['Markt', 'Stand', 'Weihnachtsmarkt', 'Händler'],
  townhall: ['Rathaus', 'Bürgermeister', 'Bürgermeisterin', 'Wahl', 'Stadtrat'],
  race: ['Marathon', 'Läufer', 'Läuferin', 'Rennen', 'Kilometer', 'Start'],
  airport: ['Flughafen', 'Flug', 'Abflug', 'Gate'],
  flight: ['Flugzeug', 'fliegen'],
  tropical: ['Recife', 'Palme', 'Brasilien'],
  sertao: ['Sertão', 'Kaktus', 'Dürre'],
  vienna: ['Wien', 'Riesenrad', 'Hofburg', 'Prater'],
  observatory: ['Sternwarte', 'Stern', 'Teleskop', 'Planet'],
  church_ext: ['Friedhof', 'Grab', 'Beerdigung'],
  factory: ['Werk', 'Fabrik', 'Streik', 'Gewerkschaft'],
  road: ['Autobahn', 'Wohnmobil', 'Fahrt', 'Unfall', 'Tankstelle', 'Landstraße'],
  home: ['Wohnung', 'Wohnzimmer', 'Sofa', 'Zuhause'],
  kitchen: ['Küche', 'kochen', 'Frühstück', 'Abendessen', 'Herd'],
  bedroom: ['Bett', 'Schlafzimmer', 'schlafen', 'aufwachen'],
  cafe: ['Café', 'Kaffee', 'Kuchen', 'Cappuccino', 'Theke'],
  office: ['Büro', 'Kollege', 'Kollegin', 'Chef', 'Chefin', 'Firma', 'Projekt', 'Besprechung'],
  classroom: ['Kurs', 'Lehrer', 'Lehrerin', 'Schule', 'Klasse', 'Prüfung', 'Unterricht', 'Tafel'],
  hospital: ['Krankenhaus', 'Arzt', 'Ärztin', 'Praxis', 'Patient', 'Patientin', 'Notaufnahme', 'Station', 'Operation'],
  counter: ['Amt', 'Behörde', 'Formular', 'Bank', 'Ausländerbehörde', 'Schalter', 'Wartenummer', 'Antrag'],
  court: ['Gericht', 'Richter', 'Richterin', 'Anwalt', 'Anwältin', 'Urteil', 'Prozess', 'Zeuge', 'Zeugin'],
  church: ['Kirche', 'Orgel', 'Pfarrer', 'Pfarrerin', 'Synagoge', 'Gottesdienst', 'Chor'],
  hall: ['Gewandhaus', 'Orchester', 'Dirigentin', 'Dirigent'],
  stage: ['Konzert', 'Bühne', 'Band', 'Theater', 'Festival', 'Publikum', 'Premiere'],
  lab: ['Labor', 'Institut', 'Forschung', 'Mikroskop', 'Experiment'],
  gallery: ['Galerie', 'Gemälde', 'Museum', 'Ausstellung', 'Auktion', 'Vernissage', 'Kunst'],
  train: ['Zug', 'Nachtzug', 'Abteil', 'Schaffner'],
  stairwell: ['Treppe', 'Treppenhaus', 'Briefkasten', 'Flur'],
  party: ['Fest', 'Party', 'Feier', 'feiern', 'Hochzeit', 'Gast', 'Polterabend'],
  ballroom: ['Ball', 'tanzen', 'Tanz', 'Walzer'],
  attic: ['Dachboden'],
  desk: ['Brief', 'Handy', 'Nachricht', 'Anruf', 'Tagebuch', 'Laptop', 'Bewerbung', 'Lebenslauf', 'lernen', 'Grammatik'],
  workshop: ['Werkstatt', 'reparieren', 'Reparatur', 'Werkzeug'],
  library: ['Bibliothek', 'Archiv', 'Akte'],
  restaurant: ['Restaurant', 'Kellner', 'Kellnerin', 'Speisekarte', 'Heuriger'],
};

/** Palavras do nome da imagem (sem acento) que já dizem o cenário. */
const IMAGE_HINTS: Record<string, Setting> = {
  taxi: 'street', zimmer: 'home', cafe: 'cafe', kaffeehaus: 'cafe', markt: 'market', kasse: 'counter',
  kurs: 'classroom', schule: 'classroom', bahnhof: 'station', berlin: 'street', praxis: 'hospital',
  apotheke: 'counter', park: 'park', fest: 'party', party: 'party', feier: 'party', bewerbung: 'desk',
  lebenslauf: 'desk', tagebuch: 'desk', amt: 'counter', behoerde: 'counter', werkstatt: 'workshop',
  brief: 'desk', nachricht: 'desk', anruf: 'desk', video: 'desk', zeitung: 'desk', flug: 'flight',
  flughafen: 'airport', supermarkt: 'counter', telefon: 'desk', treppe: 'stairwell', tisch: 'kitchen',
  fruehstueck: 'kitchen', essen: 'kitchen', notaufnahme: 'hospital', krankenwagen: 'road', unfall: 'street',
  physio: 'hospital', aerztin: 'hospital', hausarzt: 'hospital', diagnose: 'hospital', operation: 'hospital',
  station: 'hospital', therapie: 'hospital', polizei: 'office', kripo: 'office', kamera: 'stairwell',
  hochzeit: 'party', kirche: 'church', dorf: 'village', museum: 'gallery', galerie: 'gallery',
  vernissage: 'gallery', auktion: 'gallery', gutachten: 'gallery', archiv: 'library', akte: 'library',
  tatort: 'street', dresden: 'street', bank: 'counter', bastei: 'mountains', huette: 'mountains',
  gewitter: 'mountains', bauer: 'village', hof: 'village', theater: 'stage', premiere: 'stage',
  burg: 'castle', turm: 'castle', werk: 'factory', streik: 'factory', agentur: 'counter', gericht: 'court',
  urteil: 'court', aussage: 'court', anwalt: 'office', ruegen: 'coast', kreide: 'coast', see: 'lake',
  hiddensee: 'coast', segeln: 'lake', motor: 'road', sonnenaufgang: 'coast', nebel: 'coast',
  band: 'stage', probe: 'stage', gewandhaus: 'hall', dirigentin: 'hall', festival: 'stage', auftritt: 'stage',
  training: 'park', verein: 'park', start: 'race', ziel: 'race', kilometer: 'race', finale: 'race',
  institut: 'lab', mikroskop: 'lab', labor: 'lab', modell: 'lab', sternwarte: 'observatory',
  ausstellung: 'gallery', dachboden: 'attic', trauerfeier: 'church', testament: 'office', kiste: 'attic',
  strasse: 'street', debatte: 'stage', wahltag: 'townhall', rathaus: 'townhall', nachtzug: 'train',
  hofburg: 'vienna', dom: 'vienna', heuriger: 'restaurant', riesenrad: 'vienna', ball: 'ballroom',
  synagoge: 'church', standesamt: 'counter', polterabend: 'party', tanz: 'ballroom', strand: 'tropical',
  sertao: 'sertao', rueckflug: 'flight', muendlich: 'classroom', grammatik: 'desk', pruefen: 'office',
  arbeit: 'office', kollegin: 'office', team: 'office', oma: 'tropical', mutter: 'desk', regen: 'street',
};

const PROP_WORDS: [string, Prop][] = [
  ['Kuchen', 'cake'], ['Torte', 'cake'], ['Blume', 'flowers'], ['Blumenstrauß', 'flowers'], ['Kerze', 'candles'],
  ['Geschenk', 'gift'], ['Handy', 'phone'], ['Brief', 'letter'], ['Buch', 'book'], ['Laptop', 'laptop'],
  ['Computer', 'laptop'], ['Kaffee', 'coffee'], ['Fahrrad', 'bike'], ['Koffer', 'suitcase'],
  ['Krankenwagen', 'ambulance'], ['Polizei', 'police'], ['Kamera', 'camera'], ['Mikrofon', 'mic'],
  ['Feuerwerk', 'fireworks'], ['Wein', 'wine'], ['Hund', 'dog'], ['Zelt', 'tent'], ['Lagerfeuer', 'fire'],
  ['Leuchtturm', 'lighthouse'], ['Klippe', 'cliffs'], ['Kreide', 'cliffs'], ['Brücke', 'bridge'], ['Hütte', 'hut'],
  ['Traktor', 'tractor'], ['Fahne', 'flag'], ['Ring', 'rings'], ['Medaille', 'medal'], ['Plakat', 'signs'],
  ['Weihnachtsbaum', 'xmastree'], ['Luftballon', 'balloons'], ['Wohnmobil', 'camper'], ['Straßenbahn', 'tram'],
  ['Auto', 'car'], ['Bus', 'bus'], ['Fähre', 'ferry'], ['Segelboot', 'boat'], ['Boot', 'boat'], ['Klavier', 'piano'],
  ['Gitarre', 'guitar'], ['Mikroskop', 'microscope'], ['Kiste', 'box'], ['Karton', 'box'], ['Landkarte', 'map'],
  ['Laterne', 'lantern'], ['Kind', 'kids'], ['Regenschirm', 'umbrella'], ['Zeitung', 'paper'], ['Formular', 'paper'],
];

const count = (lemmas: Map<string, number>, words: string[]) => words.reduce((a, w) => a + (lemmas.get(w) ?? 0), 0);

/** Lemas (com contagem) e nomes próprios citados na cena. */
function sceneWords(scene: Scene): { lemmas: Map<string, number>; names: Set<string> } {
  const lemmas = new Map<string, number>();
  const names = new Set<string>();
  for (const p of scene.paragraphs) {
    for (const s of p.sentences) {
      for (const t of s.tokens) {
        if (t.k === 'n') names.add(t.s);
        if (t.k === 'w' && t.l) lemmas.set(t.l, (lemmas.get(t.l) ?? 0) + 1);
      }
    }
  }
  return { lemmas, names };
}

export function artKey(scene: Scene): string | null {
  if (!scene.image) return null;
  return scene.image.replace(/\.[a-z]+$/, '');
}

export function inferArtSpec(key: string, scene: Scene): ArtSpec {
  const { lemmas, names } = sceneWords(scene);
  const base = key.split('/')[1] ?? '';
  const chapter = key.split('/')[0] ?? '';
  // cenário
  let setting: Setting = 'street';
  const hint = Object.entries(IMAGE_HINTS).find(([k]) => base === k || base.startsWith(k));
  const chapterDefault = CHAPTER_ART[chapter];
  if (hint) setting = hint[1];
  else {
    let best = 0;
    for (const [st, words] of Object.entries(SETTING_WORDS) as [Setting, string[]][]) {
      const sc = count(lemmas, words);
      if (sc > best) {
        best = sc;
        setting = st;
      }
    }
    if (best < 3 && chapterDefault) setting = parseArtSpec(chapterDefault).setting;
  }
  // hora
  let time: TimeOfDay = 'day';
  if (/nacht/.test(base)) time = 'night';
  else if (/abend|sonnenuntergang/.test(base)) time = 'dusk';
  else if (/morgen|fruehstueck|sonnenaufgang/.test(base)) time = 'morning';
  else {
    const t: [TimeOfDay, number][] = [
      ['night', count(lemmas, ['Nacht', 'nachts', 'Mond', 'dunkel', 'Mitternacht'])],
      ['dusk', count(lemmas, ['Abend', 'abends', 'Sonnenuntergang', 'Dämmerung'])],
      ['morning', count(lemmas, ['Morgen', 'morgens', 'Frühstück', 'Sonnenaufgang', 'aufwachen'])],
    ];
    t.sort((a, b) => b[1] - a[1]);
    if (t[0]![1] >= 2) time = t[0]![0];
  }
  // clima
  let weather: Weather = 'clear';
  const w: [Weather, number][] = [
    ['storm', count(lemmas, ['Gewitter', 'Blitz', 'Donner', 'Sturm', 'Unwetter'])],
    ['snow', count(lemmas, ['Schnee', 'schneien'])],
    ['rain', count(lemmas, ['Regen', 'regnen', 'nass', 'Regenschirm'])],
    ['fog', count(lemmas, ['Nebel', 'neblig'])],
    ['cloudy', count(lemmas, ['Wolke', 'grau', 'bewölkt'])],
  ];
  w.sort((a, b) => b[1] - a[1]);
  if (w[0]![1] >= 2) weather = w[0]![0];
  // estação
  const seasons: [Season, number][] = [
    ['winter', count(lemmas, ['Winter', 'Dezember', 'Januar', 'Februar', 'Weihnachten', 'Schnee', 'kalt'])],
    ['autumn', count(lemmas, ['Herbst', 'September', 'Oktober', 'November', 'Blatt'])],
    ['spring', count(lemmas, ['Frühling', 'März', 'April', 'Mai', 'Blüte'])],
    ['summer', count(lemmas, ['Sommer', 'Juni', 'Juli', 'August', 'heiß', 'Sonne'])],
  ];
  seasons.sort((a, b) => b[1] - a[1]);
  const season: Season = seasons[0]![1] >= 2 ? seasons[0]![0] : 'summer';
  // objetos: os três mais citados
  const props = PROP_WORDS.map(([wd, p]) => [p, lemmas.get(wd) ?? 0] as const)
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([p]) => p)
    .filter((p, i, a) => a.indexOf(p) === i)
    .slice(0, 3);
  const people = Math.max(1, Math.min(4, names.size + 1 - (names.has('Ana') ? 1 : 0)));
  let spec: ArtSpec = { setting, time, weather, season, people, props: [...props] };
  if (chapterDefault) spec = parseArtSpec(chapterDefault.replace(/^\S+\s*/, ''), spec);
  const manual = SCENE_ART[key];
  if (manual) spec = parseArtSpec(manual, spec);
  return spec;
}
