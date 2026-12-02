import { useRef } from 'react';

export const HOLD_MS = 350;
const MOVE_TOLERANCE = 10;

interface Props {
  text: string;
  className?: string;
  onTap(): void;
  onHoldStart(x: number, y: number): void;
  onHoldEnd(): void;
}

/**
 * Palavra clicável. Toque curto → onTap. Segurar ≥ 350 ms → onHoldStart até soltar.
 * Arrastar (rolar a página) cancela os dois.
 */
export function Word({ text, className = '', onTap, onHoldStart, onHoldEnd }: Props) {
  const st = useRef<{ x: number; y: number; timer: number | null; holding: boolean; moved: boolean } | null>(null);

  const clear = () => {
    if (st.current?.timer) window.clearTimeout(st.current.timer);
  };

  return (
    <span
      role="button"
      tabIndex={0}
      className={`word cursor-pointer rounded ${className}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const x = e.clientX;
        const y = e.clientY;
        const s = { x, y, timer: null as number | null, holding: false, moved: false };
        s.timer = window.setTimeout(() => {
          s.holding = true;
          navigator.vibrate?.(15);
          onHoldStart(x, y);
        }, HOLD_MS);
        st.current = s;
      }}
      onPointerMove={(e) => {
        const s = st.current;
        if (!s || s.holding) return;
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) {
          s.moved = true;
          clear();
        }
      }}
      onPointerUp={() => {
        const s = st.current;
        if (!s) return;
        clear();
        if (s.holding) onHoldEnd();
        else if (!s.moved) onTap();
        st.current = null;
      }}
      onPointerCancel={() => {
        const s = st.current;
        clear();
        if (s?.holding) onHoldEnd();
        st.current = null;
      }}
      onPointerLeave={() => {
        const s = st.current;
        if (s?.holding) {
          onHoldEnd();
          st.current = null;
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap();
        }
      }}
    >
      {text}
    </span>
  );
}
