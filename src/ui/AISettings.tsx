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
    <section className="card flex flex-col gap-3.5 p-5">
      <div>
        <div className="eyebrow">Diálogos livres</div>
        <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">IA da conversa</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          Usada nas missões de voz e digitadas. A chave fica apenas neste aparelho e não entra no backup.
        </p>
      </div>

      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
        Provedor
        <select
          className="field"
          value={c.provider}
          onChange={(e) => { setModels([]); setStatus(''); update({ provider: e.target.value as ProviderId, model: '', baseUrl: '' }); }}
        >
          {PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        {p.note && <span className="font-normal text-brand">{p.note}</span>}
      </label>

      {!p.noKey && (
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
          Chave de API
          <input
            type="password"
            autoComplete="off"
            className="field font-mono text-sm"
            value={c.apiKey}
            onChange={(e) => update({ apiKey: e.target.value })}
            placeholder="Cole a chave aqui"
          />
        </label>
      )}

      {p.editableBase && (
        <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
          URL base (OpenAI-compatível)
          <input
            className="field font-mono text-xs"
            value={c.baseUrl}
            onChange={(e) => update({ baseUrl: e.target.value })}
            placeholder={p.base || 'https://…/v1'}
          />
        </label>
      )}

      <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-soft">
        Modelo
        <input
          list="ai-models"
          className="field font-mono text-xs"
          value={c.model}
          onChange={(e) => update({ model: e.target.value })}
          placeholder={p.defaultModel || 'Nome do modelo'}
        />
        <datalist id="ai-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
      </label>

      <div className="flex flex-wrap gap-2 pt-1">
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
      {status && <p className="text-xs text-muted">{status}</p>}

      <div className="flex items-center justify-between gap-4 border-t border-line/80 pt-3">
        <span className="text-xs leading-snug text-ink-soft">Modo depuração (mostra tentativas rejeitadas pelo linter)</span>
        <button
          type="button"
          role="switch"
          aria-checked={c.debug}
          aria-label="Modo depuração"
          onClick={() => update({ debug: !c.debug })}
          className="switch"
        >
          <span className="switch-thumb" />
        </button>
      </div>
    </section>
  );
}
