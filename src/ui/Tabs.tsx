import { IconBook, IconSun, IconTarget, IconUser } from './Icons';

export type Tab = 'today' | 'story' | 'practice' | 'you';

const TABS: { id: Tab; label: string; Icon: typeof IconSun }[] = [
  { id: 'today', label: 'Hoje', Icon: IconSun },
  { id: 'story', label: 'História', Icon: IconBook },
  { id: 'practice', label: 'Praticar', Icon: IconTarget },
  { id: 'you', label: 'Você', Icon: IconUser },
];

/** Barra de abas fixa embaixo (navegação principal). */
export function TabBar({ tab, onTab, badge }: { tab: Tab; onTab(t: Tab): void; badge?: Partial<Record<Tab, boolean>> }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line/80 bg-paper/95 backdrop-blur-md"
      style={{ paddingBottom: 'var(--sab)', paddingLeft: 'var(--sal)', paddingRight: 'var(--sar)' }}
    >
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const on = tab === id;
          return (
            <li key={id}>
              <button
                onClick={() => onTab(id)}
                aria-current={on ? 'page' : undefined}
                className={`flex w-full flex-col items-center gap-0.5 pb-2 pt-2 text-[11px] font-semibold ${on ? 'text-brand' : 'text-faint'}`}
              >
                <span className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${on ? 'bg-brand-50' : ''}`}>
                  <Icon size={21} />
                  {badge?.[id] && <span className="absolute right-3 top-1 h-2 w-2 rounded-full bg-sun ring-2 ring-paper" />}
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
