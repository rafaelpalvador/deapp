import { useEffect, useState } from 'react';
import { defaultAIConfig, provider, PROVIDERS, type AIConfig, type ProviderId } from '../ai/config';
import { listModels, pickModel, testAI } from '../ai/providers';
import { useGame } from './game';

/** Provedor, chave e modelo da IA da missão de conversa. A chave fica só neste aparelho. */
export function AISettings() {
  const game = useGame();
  const [c, setC] = useState<AIConfig>(game.ai ?? defaultAIConfig());
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const p = provider(c.provider);

  useEffect(() => {
    if (game.ai) setC(game.ai);
  }, [game.ai]);

  const update = (patch: Partial<AIConfig>) => {
    const next = { ...c, ...patch };
    setC(next);
    void game.saveAI(next);
  };

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(true);
    setStatus(`${label}…`);
    try {
      setStatus(await fn());
    } catch (e) {
      setStatus(`✗ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">IA da conversa</h2>
      <p className="text-xs text-stone-500">
        Usada nas missões de voz e digitadas. A chave fica só neste aparelho e não entra no backup.
      </p>

      <label className="flex flex-col gap-1 text-sm">
        Provedor
        <select
          className="rounded-lg border border-stone-300 bg-white px-3 py-2"
          value={c.provider}
          onChange={(e) => { setModels([]); setStatus(''); update({ provider: e.target.value as ProviderId, model: '', baseUrl: '' }); }}
        >
          {PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        {p.note && <span className="text-xs text-emerald-700">{p.note}</span>}
      </label>

      {!p.noKey && (
        <label className="flex flex-col gap-1 text-sm">
          Chave de API
          <input
            type="password"
            autoComplete="off"
            className="rounded-lg border border-stone-300 px-3 py-2 font-mono"
            value={c.apiKey}
            onChange={(e) => update({ apiKey: e.target.value })}
            placeholder="cole a chave aqui"
          />
        </label>
      )}

      {p.editableBase && (
        <label className="flex flex-col gap-1 text-sm">
          URL base (OpenAI-compatível)
          <input
            className="rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
            value={c.baseUrl}
            onChange={(e) => update({ baseUrl: e.target.value })}
            placeholder={p.base || 'https://…/v1'}
          />
        </label>
      )}

      <label className="flex flex-col gap-1 text-sm">
        Modelo
        <input
          list="ai-models"
          className="rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
          value={c.model}
          onChange={(e) => update({ model: e.target.value })}
          placeholder={p.defaultModel || 'nome do modelo'}
        />
        <datalist id="ai-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          disabled={busy}
          className="rounded-full border border-stone-300 px-4 py-2 text-sm"
          onClick={() => void run('Buscando modelos', async () => {
            const list = await listModels(c);
            setModels(list);
            if (!c.model) update({ model: pickModel(c, list) });
            return `${list.length} modelo(s) encontrados.`;
          })}
        >
          Buscar modelos
        </button>
        <button
          disabled={busy}
          className="rounded-full bg-stone-800 px-4 py-2 text-sm text-white"
          onClick={() => void run('Testando', async () => {
            const out = await testAI(c);
            return `✓ Funcionou (resposta: "${out.slice(0, 40)}").`;
          })}
        >
          Testar
        </button>
      </div>
      {status && <p className="text-sm text-stone-600">{status}</p>}

      <label className="flex items-center justify-between gap-4 text-sm">
        <span>Modo depuração (mostra tentativas rejeitadas pelo linter)</span>
        <input type="checkbox" className="h-5 w-5 accent-amber-600" checked={c.debug} onChange={(e) => update({ debug: e.target.checked })} />
      </label>
    </section>
  );
}
