import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { exportBackup, importBackup, resetAll } from '../storage/db';
import { TEST_PHRASE } from '../voice/speechKey';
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

/** Motor de voz: vozes embutidas, ou um app de voz instalado no Android (Sherpa-ONNX, RHVoice...). */
function VoiceSettings() {
  const game = useGame();
  const [options, setOptions] = useState<VoiceOption[]>([]);
  const [status, setStatus] = useState('');
  const current = game.settings.voice || 'embedded';

  useEffect(() => {
    void voiceOptions().then(setOptions);
    // ao voltar dos ajustes do Android (instalou um motor novo), recarrega a lista
    const again = () => document.visibilityState === 'visible' && void voiceOptions().then(setOptions);
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, []);

  async function test() {
    setStatus('');
    await tts().speak(TEST_PHRASE, { rate: 0.9 });
    const err = voiceError();
    if (err) setStatus(err);
  }

  return (
    <section className="card flex flex-col gap-3.5 p-5">
      <div>
        <div className="eyebrow">Narração & personagens</div>
        <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Voz</h2>
        <p className="mt-0.5 text-sm text-muted">Quem lê a história e fala pelos personagens.</p>
      </div>
      <div className="flex flex-col gap-2" role="radiogroup">
        {options.map((o) => {
          const on = o.id === current;
          return (
            <button
              key={o.id}
              role="radio"
              aria-checked={on}
              onClick={() => { setStatus(''); void game.updateSettings({ voice: o.id }); }}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                on ? 'border-brand bg-brand-50/70' : 'border-line bg-paper/40 hover:bg-paper'
              }`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-brand' : 'border-faint'}`}>
                {on && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{o.label}</span>
                {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => void test()}><IconSpeaker size={17} /> Testar voz</button>
        {Capacitor.isNativePlatform() && (
          <button className="btn-ghost" onClick={() => void openVoiceSettings()}>Ajustes de voz do Android</button>
        )}
      </div>
      {status && <p className="text-sm text-crimson">{status}</p>}
      <p className="text-xs leading-relaxed text-muted">
        Quer vozes mais naturais e offline? Instale o <b className="text-ink-soft">Sherpa-ONNX TTS</b> com uma voz alemã
        (por exemplo, Thorsten), volte aqui e escolha-o na lista. Qualquer app de voz instalado no
        Android aparece aqui; as vozes embutidas continuam como reserva sem internet.
      </p>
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
