import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { exportBackup, importBackup, resetAll } from '../storage/db';
import { TEST_PHRASE } from '../voice/speechKey';
import { downloadPiperVoice, removePiperVoice, storedPiperVoices } from '../voice/neural';
import { openVoiceSettings, tts, voiceError, voiceOptions, type VoiceOption } from '../voice/tts';
import { AISettings } from './AISettings';
import { useGame } from './game';
import { IconBack, IconSpeaker } from './Icons';
import type { ThemeMode } from './theme';

const THEMES: { id: ThemeMode; label: string }[] = [
  { id: 'system', label: 'Automático' },
  { id: 'light', label: 'Papel' },
  { id: 'oled', label: 'OLED' },
];

export function Settings({ onBack }: { onBack(): void }) {
  const game = useGame();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const theme = game.settings.theme ?? 'system';

  async function doExport() {
    const json = JSON.stringify(await exportBackup());
    setCode(json);
    try {
      await navigator.clipboard.writeText(json);
      setMsg('Backup copiado. Cole em um lugar seguro (ou use "Baixar arquivo").');
    } catch {
      setMsg('Backup gerado abaixo: selecione e copie.');
    }
  }

  function download() {
    const blob = new Blob([code], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `wortweg-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function doImport(text: string) {
    try {
      await importBackup(JSON.parse(text));
      await game.reload();
      setMsg('Backup restaurado.');
    } catch (e) {
      setMsg(`Não deu para restaurar: ${(e as Error).message}`);
    }
  }

  return (
    <div className="screen page-in">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Voltar"><IconBack size={21} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Preferências</div>
          <h1 className="font-serif text-[1.05rem] font-semibold leading-tight text-ink">Ajustes</h1>
        </div>
      </header>
      <div className="pad-bottom flex flex-col gap-5 px-4 pt-5 sm:px-6">
        <section className="card flex flex-col gap-3.5 p-5">
          <div>
            <div className="eyebrow">Visual</div>
            <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Aparência</h2>
            <p className="mt-0.5 text-sm text-muted">Modo noturno em preto puro (#000000) para telas OLED.</p>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-paper-deep/90 p-1" role="radiogroup" aria-label="Tema do aplicativo">
            {THEMES.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={active}
                  onClick={() => void game.updateSettings({ theme: t.id })}
                  className={`min-h-9 rounded-lg text-sm font-semibold transition-all duration-150 ${
                    active ? 'bg-card text-brand shadow-xs' : 'text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </section>

        <VoiceSettings />

        <section className="card flex flex-col gap-3.5 p-5">
          <div>
            <div className="eyebrow">Experiência de texto</div>
            <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Leitura</h2>
          </div>
          <div className="flex flex-col divide-y divide-line/80">
            <Toggle label="Narração mais lenta (0,75×)" checked={game.settings.slow} onChange={(slow) => void game.updateSettings({ slow })} />
            <Toggle label="Eu sei inglês (cognatos contam como conhecidos)" checked={game.settings.english} onChange={(english) => void game.updateSettings({ english })} />
          </div>
        </section>

        <AISettings />

        <section className="card flex flex-col gap-3.5 p-5">
          <div>
            <div className="eyebrow">Dados locais</div>
            <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Backup</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => void doExport()}>Exportar</button>
            {code && <button className="btn-ghost" onClick={download}>Baixar arquivo</button>}
            <label className="btn-ghost cursor-pointer">
              Importar arquivo
              <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => void e.target.files?.[0]?.text().then(doImport)} />
            </label>
          </div>
          <textarea
            className="field h-28 font-mono text-xs"
            placeholder="Cole aqui um backup para restaurar"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className="btn-ghost self-start" disabled={!code} onClick={() => void doImport(code)}>
            Restaurar do texto
          </button>
          {msg && <p className="text-xs text-muted">{msg}</p>}
        </section>

        <section className="panel border-crimson/25 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-crimson">Apagar progresso</div>
              <div className="mt-0.5 text-xs text-muted">Remove capítulos lidos e memória. Os ajustes são mantidos.</div>
            </div>
            <button
              className="btn shrink-0 border border-crimson/30 bg-crimson-50 px-4 text-xs text-crimson hover:bg-crimson hover:text-white"
              onClick={async () => {
                if (!confirm('Apagar todo o progresso? (ajustes são mantidos)')) return;
                await resetAll();
                await game.reload();
                setMsg('Progresso apagado.');
              }}
            >
              Apagar
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/** Motor de voz: embutidas Medium, Piper baixado direto no app (offline), Gemini TTS ou motor do Android. */
function VoiceSettings() {
  const game = useGame();
  const [options, setOptions] = useState<VoiceOption[]>([]);
  const [installed, setInstalled] = useState<string[]>([]);
  const [downloading, setDownloading] = useState<{ id: string; pct: number } | null>(null);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState('');
  const current = game.settings.voice || 'hybrid';

  const refresh = () => {
    void voiceOptions().then(setOptions);
    void storedPiperVoices().then(setInstalled);
  };

  useEffect(() => {
    refresh();
    const again = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [game.ai?.provider, game.ai?.apiKey]);

  async function selectOption(o: VoiceOption) {
    setStatus('');
    if (o.id.startsWith('piper:')) {
      const voiceId = o.id.slice(6);
      if (!installed.includes(voiceId)) {
        setDownloading({ id: voiceId, pct: 0 });
        setStatus(`Baixando ${o.label}…`);
        try {
          await downloadPiperVoice(voiceId, (pct) => setDownloading({ id: voiceId, pct }));
          setInstalled((prev) => (prev.includes(voiceId) ? prev : [...prev, voiceId]));
          await game.updateSettings({ voice: o.id });
          setStatus('✓ Voz baixada e instalada! Já funciona 100% offline.');
        } catch (e) {
          setStatus(`Não foi possível baixar agora: ${(e as Error).message}`);
        } finally {
          setDownloading(null);
        }
        return;
      }
    }
    await game.updateSettings({ voice: o.id });
  }

  async function removeVoice(voiceId: string) {
    await removePiperVoice(voiceId);
    setInstalled((prev) => prev.filter((x) => x !== voiceId));
    if (current === `piper:${voiceId}`) {
      await game.updateSettings({ voice: 'hybrid' });
    }
    setStatus('Voz removida do armazenamento local.');
  }

  async function test() {
    setStatus('');
    setTesting(true);
    try {
      await tts().speak(TEST_PHRASE, { rate: 0.92 });
      const err = voiceError();
      setStatus(err || '✓ Áudio reproduzido.');
    } finally {
      setTesting(false);
    }
  }

  const groups: { key: VoiceOption['group']; title: string; note: string }[] = [
    { key: 'app', title: 'Incluídas no app', note: 'Vozes alemãs Medium já embutidas no APK (Kerstin e Thorsten).' },
    { key: 'piper', title: 'Baixar e instalar voz Piper direto no app', note: 'Grátis e 100% offline depois de baixar uma única vez (igual ao app de polonês). Fala todo o livro e conversas com IA.' },
    { key: 'gemini', title: 'Gemini Neural (estúdio)', note: 'Usa sua chave Gemini configurada abaixo. Cada frase fica salva no cache do aparelho.' },
    { key: 'device', title: 'Voz do aparelho / Android', note: 'Motores instalados no seu celular (Google, Sherpa-ONNX, etc.).' },
  ];

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div>
        <div className="eyebrow">Narração &amp; personagens</div>
        <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Voz em alemão</h2>
        <p className="mt-0.5 text-sm text-muted">Escolha a voz embutida ou baixe uma voz neural Piper diretamente aqui.</p>
      </div>

      {groups.map((g) => {
        const list = options.filter((o) => o.group === g.key);
        if (!list.length) return null;
        return (
          <div key={g.key} className="flex flex-col gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-soft">{g.title}</div>
              <p className="mt-0.5 text-xs text-muted">{g.note}</p>
            </div>
            <div className="flex flex-col gap-2" role="radiogroup">
              {list.map((o) => {
                const on = o.id === current;
                const piperId = o.id.startsWith('piper:') ? o.id.slice(6) : null;
                const isInstalled = piperId ? installed.includes(piperId) : false;
                const isDl = piperId && downloading?.id === piperId;
                return (
                  <div
                    key={o.id}
                    className={`rounded-xl border px-3.5 py-3 transition-colors ${
                      on ? 'border-brand bg-brand-50/70' : 'border-line bg-paper/40 hover:bg-paper'
                    }`}
                  >
                    <button
                      role="radio"
                      aria-checked={on}
                      disabled={!!downloading}
                      onClick={() => void selectOption(o)}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-brand' : 'border-faint'}`}>
                        {on && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-ink">{o.label}</span>
                          {piperId && (
                            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              isInstalled ? 'bg-brand-50 text-brand' : 'bg-sun-50 text-sun-ink'
                            }`}>
                              {isInstalled ? 'Instalada · offline' : `Baixar ${o.sizeHint ?? ''}`}
                            </span>
                          )}
                        </span>
                        {o.hint && <span className="mt-0.5 block text-xs text-muted">{o.hint}</span>}
                      </span>
                    </button>

                    {isDl && (
                      <div className="mt-2.5 pl-8">
                        <div className="flex justify-between text-[11px] font-medium tabular-nums text-brand">
                          <span>Baixando modelo neural…</span>
                          <span>{downloading.pct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-deep">
                          <div className="h-full rounded-full bg-brand transition-[width] duration-200" style={{ width: `${Math.max(4, downloading.pct)}%` }} />
                        </div>
                      </div>
                    )}

                    {piperId && isInstalled && !isDl && (
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void removeVoice(piperId)}
                          className="text-[11px] font-medium text-muted underline hover:text-crimson"
                        >
                          Remover do aparelho
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="flex flex-wrap gap-2 pt-1">
        <button className="btn-primary" disabled={testing || !!downloading} onClick={() => void test()}>
          <IconSpeaker size={17} /> {testing ? 'Falando…' : 'Testar voz'}
        </button>
        {Capacitor.isNativePlatform() && (
          <button className="btn-ghost" onClick={() => void openVoiceSettings()}>Ajustes de voz do Android</button>
        )}
      </div>
      {status && (
        <p className={`text-xs font-medium ${
          status.startsWith('✓') || status.includes('instalada')
            ? 'text-brand'
            : status.startsWith('Baixando') || status.includes('removida')
              ? 'text-muted'
              : 'text-crimson'
        }`}>
          {status}
        </p>
      )}
    </section>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-1 last:pb-0">
      <span className="text-sm leading-snug text-ink">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="switch"
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}
