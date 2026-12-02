// Uso: npm run gen-audio [-- --keys-only]
// Gera o áudio embutido (SPEC §8.1) em public/audio/de: um .ogg (Opus) por fala
// ou palavra, mais manifest.json. Usa o Piper local (scripts/synth_audio.py):
// nenhuma voz do Google ou de terceiros, nada de rede no app.
//
// Variáveis: PIPER_PYTHON (python com piper-tts; padrão python3),
// PIPER_VOICES (pasta com de-kerstin-low/ e de-thorsten-low/; padrão .cache/piper).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compilePack, formatDiagnostic, hasErrors, lintPack } from '../src/engine';
import { collectAudio } from './lib/audioJobs';
import { VOICES } from '../src/voice/speechKey';
import { listPackDirs, loadPackSource } from './lib/loadPack';

const keysOnly = process.argv.includes('--keys-only');
const python = process.env.PIPER_PYTHON ?? 'python3';
const voices = process.env.PIPER_VOICES ?? '.cache/piper';

for (const dir of listPackDirs('src/data/packs')) {
  const { pack, lexicon, diagnostics } = compilePack(loadPackSource(dir));
  const errors = [...diagnostics, ...(hasErrors(diagnostics) ? [] : lintPack(pack, lexicon))].filter((d) => d.severity === 'error');
  if (errors.length) {
    errors.forEach((d) => console.error(formatDiagnostic(d)));
    process.exit(1);
  }
  const out = join('public', 'audio', pack.id);
  mkdirSync(out, { recursive: true });
  const { manifest, jobs } = collectAudio(pack);
  const phrases = jobs.filter((j) => !j.word).length;
  console.log(`${pack.id}: ${phrases} falas, ${jobs.length - phrases} palavras (2 vozes)`);
  if (keysOnly) continue;

  const jobsFile = join(tmpdir(), `wortweg-audio-${pack.id}.json`);
  writeFileSync(jobsFile, JSON.stringify(jobs));
  const r = spawnSync(python, ['scripts/synth_audio.py', jobsFile, out, voices], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);

  // Remove arquivos de textos que mudaram ou saíram do pacote.
  const keep = new Set(jobs.map((j) => `${j.id}.ogg`));
  const present = new Set(readdirSync(out));
  for (const kind of ['s', 'w'] as const) {
    for (const v of VOICES) {
      const m = manifest[kind][v];
      for (const [text, id] of Object.entries(m)) if (!present.has(`${id}.ogg`)) delete m[text];
    }
  }
  let removed = 0;
  for (const f of readdirSync(out)) {
    if (f.endsWith('.ogg') && !keep.has(f)) {
      rmSync(join(out, f));
      removed++;
    }
  }
  if (removed) console.log(`  ${removed} arquivo(s) antigo(s) removido(s)`);
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest));
  console.log(`✓ ${out}/manifest.json`);
}
