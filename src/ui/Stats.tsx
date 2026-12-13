import { useMemo, useState } from 'react';
import { deriveState, recycleQueue, retention, stateCounts, type Cefr, type LexState } from '../engine';
import type { BlitzMode } from './Blitz';
import { useGame } from './game';
import { IconBack, IconNext } from './Icons';
import { STATE_STYLE, StateBar } from './StateBar';
import { Metrics } from './Metrics';
import { useProgression } from './useProgression';

type FilterTab = 'all' | 'mastered' | 'spoken' | 'deduced' | 'seen' | 'recycle';

const CEFR_META: Partial<Record<Cefr, { badge: string; rail: string }>> = {
  A1: { badge: 'bg-brand text-[#fcfbf7]', rail: 'bg-brand' },
  A2: { badge: 'bg-masc text-[#fcfbf7]', rail: 'bg-masc' },
  B1: { badge: 'bg-sun text-[#181614]', rail: 'bg-sun' },
  B2: { badge: 'bg-crimson text-[#fcfbf7]', rail: 'bg-crimson' },
};

const GENDER_STYLE = {
  m: { bg: 'border-masc/30 bg-masc-50/70', text: 'text-masc', rail: 'bg-masc', name: 'Maskulin' },
  f: { bg: 'border-crimson/30 bg-crimson-50/70', text: 'text-crimson', rail: 'bg-crimson', name: 'Feminin' },
  n: { bg: 'border-brand/30 bg-brand-50/70', text: 'text-brand', rail: 'bg-brand', name: 'Neutrum' },
} as const;

export function Stats({ onBack, onBlitz }: { onBack(): void; onBlitz?(mode: BlitzMode): void }) {
  const game = useGame();
  const { progression } = useProgression();
  const now = Date.now();
  const mems = [...game.memories.values()];
  const counts = stateCounts(mems, now);
  const queue = recycleQueue(mems, now);

  const [tab, setTab] = useState<FilterTab>('all');
  const [query, setQuery] = useState('');
  const [showAllWords, setShowAllWords] = useState(false);

  const byState = useMemo(() => {
    const map = new Map<LexState, string[]>();
    for (const m of mems) {
      const s = deriveState(m, now);
      map.set(s, [...(map.get(s) ?? []), m.id]);
    }
    return map;
  }, [mems, now]);

  const filteredWords = useMemo(() => {
    const list = tab === 'recycle'
      ? queue.map((q) => q.id)
      : tab === 'all'
        ? mems.map((m) => m.id)
        : (byState.get(tab) ?? []);
    const q = query.trim().toLowerCase();
    return list
      .filter((l) => {
        if (!q) return true;
        const native = game.pack.lexicon[l]?.hints?.native?.toLowerCase() ?? '';
        return l.toLowerCase().includes(q) || native.includes(q);
      })
      .sort((a, b) => a.localeCompare(b, 'de'));
  }, [tab, queue, mems, byState, query, game.pack.lexicon]);

  const visibleWords = showAllWords ? filteredWords : filteredWords.slice(0, 48);

  return (
    <div className="screen page-in">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Voltar"><IconBack size={21} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Stufe {progression.level} · {progression.cefrTag}</div>
          <h1 className="font-serif text-[1.05rem] font-semibold leading-tight text-ink">Estatísticas</h1>
        </div>
        <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand">
          {progression.xp} XP
        </span>
      </header>

      <div className="pad-bottom flex flex-col gap-6 px-4 pt-5 sm:px-6">
        {/* Prontidão CEFR (A1 → B2) */}
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="eyebrow">Escala europeia</div>
              <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Progresso CEFR (A1 → B2)</h2>
            </div>
            <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand">{progression.cefrTag}</span>
          </div>
          <div className="mt-4 flex flex-col gap-3.5">
            {progression.cefr.map((c) => {
              const meta = CEFR_META[c.level] ?? CEFR_META.A1!;
              return (
                <div key={c.level}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>{c.line}</span>
                      <span className="font-semibold text-ink">{c.level}</span>
                      <span className="text-muted">
                        {c.chaptersDone}/{c.chaptersTotal} cap. · {c.wordsKnown}/{c.wordsTotal} palavras
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums text-ink">{Math.round(c.readiness * 100)}%</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper-deep">
                    <div className={`h-full rounded-full ${meta.rail} transition-all duration-500`} style={{ width: `${c.readiness * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Raio-X de Gêneros (der / die / das) */}
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="eyebrow">Substantivos alemães</div>
              <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Domínio por gênero</h2>
            </div>
            {onBlitz && (
              <button
                onClick={() => onBlitz('gender')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                Treinar Blitz <IconNext size={13} />
              </button>
            )}
          </div>
          <div className="mt-3.5 grid grid-cols-3 gap-2.5">
            {progression.genders.map((g) => {
              const st = GENDER_STYLE[g.gender];
              const retPct = g.avgRetention === null ? '—' : `${Math.round(g.avgRetention * 100)}%`;
              return (
                <div key={g.gender} className={`rounded-xl border p-3 ${st.bg}`}>
                  <div className={`font-serif text-xl font-semibold leading-none ${st.text}`}>{g.article}</div>
                  <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">{st.name}</div>
                  <div className="mt-3 font-serif text-lg font-semibold leading-none tabular-nums text-ink">{retPct}</div>
                  <div className="mt-0.5 text-[11px] tabular-nums text-muted">{g.seen} vistos</div>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper-deep/80">
                    <div className={`h-full rounded-full ${st.rail}`} style={{ width: `${(g.avgRetention ?? 0) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Vocabulário geral */}
        <section className="card p-5">
          <div className="eyebrow">Vocabulário do curso</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-serif text-3xl font-semibold tabular-nums text-ink">{mems.length}</span>
            <span className="text-sm text-muted">de {Object.keys(game.pack.lexicon).length} palavras encontradas</span>
          </div>
          <StateBar counts={counts} total={mems.length} />
        </section>

        <Metrics />

        {/* Explorador de Vocabulário com busca e filtros */}
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="eyebrow">Léxico pessoal</div>
              <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Suas palavras</h2>
            </div>
            <span className="text-xs font-medium tabular-nums text-muted">{filteredWords.length}</span>
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setShowAllWords(false); }}
            placeholder="Buscar em alemão ou português…"
            className="field mt-3 text-sm"
          />

          <div className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
            {(
              [
                { id: 'all', label: `Todas (${mems.length})` },
                { id: 'recycle', label: `Reciclar (${queue.length})` },
                { id: 'mastered', label: `Dominadas (${counts.mastered})` },
                { id: 'spoken', label: `Faladas (${counts.spoken})` },
                { id: 'deduced', label: `Deduzidas (${counts.deduced})` },
                { id: 'seen', label: `Vistas (${counts.seen})` },
              ] as { id: FilterTab; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => { setTab(f.id); setShowAllWords(false); }}
                className={`chip ${tab === f.id ? 'border-brand/40 bg-brand-50 text-brand' : ''}`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visibleWords.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Nenhuma palavra encontrada neste filtro.</p>
          ) : (
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {visibleWords.map((l) => {
                const m = game.memories.get(l);
                const entry = game.pack.lexicon[l];
                const ret = m ? Math.round(retention(m, now) * 100) : null;
                const st = m ? deriveState(m, now) : 'seen';
                return (
                  <li
                    key={l}
                    title={`${entry?.hints?.native ?? ''}${ret !== null ? ` · retenção ${ret}%` : ''}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper/75 px-2.5 py-1 font-serif text-sm text-ink"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${STATE_STYLE[st].color}`} />
                    <span>{l}</span>
                    {ret !== null && <span className="font-sans text-[10px] tabular-nums text-faint">{ret}%</span>}
                  </li>
                );
              })}
            </ul>
          )}

          {filteredWords.length > visibleWords.length && (
            <button className="btn-ghost mt-4 w-full text-xs" onClick={() => setShowAllWords(true)}>
              Mostrar todas as {filteredWords.length} palavras
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
