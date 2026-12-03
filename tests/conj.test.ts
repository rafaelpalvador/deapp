import { describe, expect, it } from 'vitest';
import { expandForms, weakVerbForms } from '../src/engine/lexicon/lexicon';

describe('conjugação automática de verbos fracos', () => {
  it('regular', () => {
    expect(weakVerbForms('machen')).toEqual(['mache', 'machst', 'macht', 'gemacht', 'machte', 'machten', 'machtest', 'mach']);
  });
  it('radical em -t/-d', () => {
    expect(weakVerbForms('arbeiten')).toEqual(['arbeite', 'arbeitest', 'arbeitet', 'gearbeitet', 'arbeitete', 'arbeiteten', 'arbeitetest', 'arbeite']);
  });
  it('-ieren e prefixo inseparável sem ge-', () => {
    expect(weakVerbForms('studieren')).toContain('studiert');
    expect(weakVerbForms('besuchen')).toContain('besucht');
    expect(weakVerbForms('erzählen')).toContain('erzählt');
  });
  it('sibilante: du reist', () => {
    expect(weakVerbForms('tanzen').slice(0, 3)).toEqual(['tanze', 'tanzt', 'tanzt']);
  });
  it('-eln', () => {
    expect(weakVerbForms('sammeln').slice(0, 4)).toEqual(['sammle', 'sammelst', 'sammelt', 'gesammelt']);
  });
  it('separável', () => {
    expect(weakVerbForms('aufmachen', { prefix: 'auf', base: 'machen' })).toEqual(['aufgemacht', 'aufzumachen', 'aufmache', 'aufmachst', 'aufmacht', 'aufmachte', 'aufmachten']);
  });
  it('rechnen e öffnen', () => {
    expect(weakVerbForms('öffnen').slice(0, 3)).toEqual(['öffne', 'öffnest', 'öffnet']);
  });
});

describe('consoantes duplas', () => {
  it('stimmen não leva -e-', () => {
    expect(weakVerbForms('stimmen').slice(0, 3)).toEqual(['stimme', 'stimmst', 'stimmt']);
  });
});

describe('-ern', () => {
  it('verbessern', () => {
    expect(weakVerbForms('verbessern').slice(0, 4)).toEqual(['verbessere', 'verbesserst', 'verbessert', 'verbessert']);
  });
  it('vorbereiten (separável sobre verbo com be-)', () => {
    expect(weakVerbForms('vorbereiten', { prefix: 'vor', base: 'bereiten' })).toEqual(['vorbereitet', 'vorzubereiten', 'vorbereite', 'vorbereitest', 'vorbereitet', 'vorbereitete', 'vorbereiteten']);
  });
});

describe('lemmaForm: false', () => {
  it('o lema não vira forma no texto', () => {
    const forms = expandForms({ lemma: 'gefallen', pos: 'verb', auto: false, lemmaForm: false, forms: ['gefällt'] } as never).map((f) => f.f);
    expect(forms).toEqual(['gefällt']);
  });
});
