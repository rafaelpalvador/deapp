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
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="font-semibold">IA da conversa</h2>
      <p className="text-xs text-muted">
        Usada nas missões de voz e digitadas. A chave fica só neste aparelho e não entra no backup.
      </p>

      <label className="flex flex-col gap-1 text-sm">
        Provedor
        <select
          className="field"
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
            className="field font-mono"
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
            className="field font-mono text-xs"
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
          className="field font-mono text-xs"
          value={c.model}
          onChange={(e) => update({ model: e.target.value })}
          placeholder={p.defaultModel || 'nome do modelo'}
        />
        <datalist id="ai-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          disabled={busy}
          className="btn-ghost"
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
          className="btn-primary"
          onClick={() => void run('Testando', async () => {
            const out = await testAI(c);
            return `✓ Funcionou (resposta: "${out.slice(0, 40)}").`;
          })}
        >
          Testar
        </button>
      </div>
      {status && <p className="text-sm text-muted">{status}</p>}

      <label className="flex items-center justify-between gap-4 text-sm">
        <span>Modo depuração (mostra tentativas rejeitadas pelo linter)</span>
        <input type="checkbox" className="h-5 w-5 accent-[#12574d]" checked={c.debug} onChange={(e) => update({ debug: e.target.checked })} />
      </label>
    </section>
  );
}
