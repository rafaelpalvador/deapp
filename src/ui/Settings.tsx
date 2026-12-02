import { useState } from 'react';
import { exportBackup, importBackup, resetAll } from '../storage/db';
import { TEST_PHRASE } from '../voice/speechKey';
import { tts } from '../voice/tts';
import { AISettings } from './AISettings';
import { useGame } from './game';

export function Settings({ onBack }: { onBack(): void }) {
  const game = useGame();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');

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
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-5 py-6">
      <header className="flex items-center gap-3">
        <button className="text-stone-500" onClick={onBack} aria-label="Voltar">←</button>
        <h1 className="font-serif text-2xl font-semibold">Ajustes</h1>
      </header>

      <section className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
        <Toggle label="Narração mais lenta (0,75×)" checked={game.settings.slow} onChange={(slow) => void game.updateSettings({ slow })} />
        <Toggle label="Eu sei inglês (cognatos contam como conhecidos)" checked={game.settings.english} onChange={(english) => void game.updateSettings({ english })} />
        <button
          className="self-start rounded-full border border-stone-300 px-4 py-2 text-sm"
          onClick={() => void tts().speak(TEST_PHRASE, { rate: 0.78 })}
        >
          🔊 Testar voz em alemão
        </button>
        <Toggle
          label="Usar a voz do sistema quando faltar áudio embutido"
          checked={game.settings.systemVoice === true}
          onChange={(systemVoice) => void game.updateSettings({ systemVoice })}
        />
        <p className="text-xs text-stone-500">
          As vozes já vêm no app (Piper, gravadas no build): funcionam sem internet e sem Google.
          Falas novas da IA são lidas palavra por palavra com essas mesmas vozes. Ligue a opção acima só se
          preferir a voz do sistema (Android/navegador) para essas falas.
        </p>
      </section>

      <AISettings />

      <section className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Backup</h2>
        <div className="flex flex-wrap gap-2">
          <button className="rounded-full bg-stone-800 px-4 py-2 text-sm text-white" onClick={() => void doExport()}>Exportar</button>
          {code && <button className="rounded-full border border-stone-300 px-4 py-2 text-sm" onClick={download}>Baixar arquivo</button>}
          <label className="cursor-pointer rounded-full border border-stone-300 px-4 py-2 text-sm">
            Importar arquivo
            <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => void e.target.files?.[0]?.text().then(doImport)} />
          </label>
        </div>
        <textarea
          className="h-28 w-full rounded-lg border border-stone-200 p-2 font-mono text-xs"
          placeholder="Cole aqui um backup para restaurar"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button className="self-start rounded-full border border-stone-300 px-4 py-2 text-sm" disabled={!code} onClick={() => void doImport(code)}>
          Restaurar do texto
        </button>
        {msg && <p className="text-sm text-stone-600">{msg}</p>}
      </section>

      <section className="rounded-2xl border border-rose-200 bg-white p-4">
        <button
          className="text-sm text-rose-700"
          onClick={async () => {
            if (!confirm('Apagar todo o progresso? (ajustes são mantidos)')) return;
            await resetAll();
            await game.reload();
            setMsg('Progresso apagado.');
          }}
        >
          Apagar progresso
        </button>
      </section>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span>{label}</span>
      <input type="checkbox" className="h-5 w-5 accent-amber-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
