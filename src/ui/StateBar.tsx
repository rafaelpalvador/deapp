// Distribuição dos estados das palavras (escala sequencial na família Tannengrün da marca).

export const STATE_STYLE = {
  unknown: { label: 'Desconhecidas', color: 'bg-paper-deep' },
  seen: { label: 'Vistas', color: 'bg-m-seen' },
  deduced: { label: 'Deduzidas', color: 'bg-m-deduced' },
  spoken: { label: 'Faladas', color: 'bg-m-spoken' },
  mastered: { label: 'Dominadas', color: 'bg-m-mastered' },
} as const;

export function StateBar({ counts, total }: { counts: Record<keyof typeof STATE_STYLE, number>; total: number }) {
  const keys = ['mastered', 'spoken', 'deduced', 'seen'] as const;
  return (
    <div className="mt-4">
      <div className="flex h-2 overflow-hidden rounded-full bg-paper-deep">
        {total > 0 && keys.map((k) => (
          <div
            key={k}
            className={`${STATE_STYLE[k].color} transition-[width] duration-500`}
            style={{ width: `${(counts[k] / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted sm:grid-cols-4">
        {keys.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`inline-block h-2 w-2 rounded-full ${STATE_STYLE[k].color}`} />
            <span>{STATE_STYLE[k].label}</span>
            <span className="ml-auto font-medium tabular-nums text-ink sm:ml-0.5">{counts[k]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
