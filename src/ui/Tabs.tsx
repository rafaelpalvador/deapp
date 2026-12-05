import { IconBook, IconSun, IconTarget, IconUser } from './Icons';

export type Tab = 'today' | 'story' | 'practice' | 'you';

const TABS: { id: Tab; label: string; Icon: typeof IconSun }[] = [
  { id: 'today', label: 'Hoje', Icon: IconSun },
  { id: 'story', label: 'História', Icon: IconBook },
  { id: 'practice', label: 'Praticar', Icon: IconTarget },
  { id: 'you', label: 'Você', Icon: IconUser },
];

/** Barra de abas fixa embaixo — estética editorial limpa com indicador superior sutil. */
export function TabBar({ tab, onTab, badge }: { tab: Tab; onTab(t: Tab): void; badge?: Partial<Record<Tab, boolean>> }) {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line/90 bg-paper/92 backdrop-blur-xl"
      style={{ paddingBottom: 'var(--sab)', paddingLeft: 'var(--sal)', paddingRight: 'var(--sar)' }}
    >
      <ul className="mx-auto grid max-w-[42rem] grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const on = tab === id;
          return (
            <li key={id} className="relative">
              <button
                onClick={() => onTab(id)}
                aria-current={on ? 'page' : undefined}
                className={`group relative flex w-full flex-col items-center gap-1 pb-2.5 pt-2.5 text-[10.5px] tracking-[0.02em] outline-none transition-colors focus-visible:bg-paper-deep/50 ${
                  on ? 'font-semibold text-brand' : 'font-medium text-muted hover:text-ink'
                }`}
              >
                <span
                  className={`absolute top-0 h-[2px] rounded-b-full bg-brand transition-all duration-200 ${
                    on ? 'w-8 opacity-100' : 'w-0 opacity-0'
                  }`}
                />
                <span className="relative flex h-6 w-6 items-center justify-center transition-transform duration-150 group-active:scale-90">
                  <Icon size={20} strokeWidth={on ? 2.1 : 1.65} />
                  {badge?.[id] && (
                    <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-sun ring-2 ring-paper" />
                  )}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
