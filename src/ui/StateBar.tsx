// Distribuição dos estados das palavras (barra empilhada + legenda).

export const STATE_STYLE = {
  unknown: { label: 'Desconhecidas', color: 'bg-stone-200' },
  // progressão = escala sequencial de um tom (claro → escuro)
  seen: { label: 'Vistas', color: 'bg-emerald-200' },
  deduced: { label: 'Deduzidas', color: 'bg-emerald-400' },
  spoken: { label: 'Faladas', color: 'bg-emerald-600' },
  mastered: { label: 'Dominadas', color: 'bg-emerald-800' },
} as const;

export function StateBar({ counts, total }: { counts: Record<keyof typeof STATE_STYLE, number>; total: number }) {
  const keys = ['mastered', 'spoken', 'deduced', 'seen'] as const;
  return (
    <div className="mt-3">
      <div className="flex h-2 overflow-hidden rounded-full bg-line/70">
        {total > 0 && keys.map((k) => (
          <div key={k} className={STATE_STYLE[k].color} style={{ width: `${(counts[k] / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-4">
        {keys.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`inline-block h-2 w-2 rounded-full ${STATE_STYLE[k].color}`} />
            {STATE_STYLE[k].label}
            <span className="ml-auto tabular-nums text-ink sm:ml-0">{counts[k]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
