// Ícones de traço (24×24), peso óptico consistente (1.75) e marca editorial Wortweg.
import type { ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function I({ size = 20, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}
    >
      {children}
    </svg>
  );
}

export const IconBack = (p: P) => <I {...p}><path d="M15 18l-6-6 6-6" /></I>;
export const IconNext = (p: P) => <I {...p}><path d="M5 12h14M13 6l6 6-6 6" /></I>;
export const IconChevron = (p: P) => <I {...p}><path d="M9 18l6-6-6-6" /></I>;
export const IconClose = (p: P) => <I {...p}><path d="M18 6L6 18M6 6l12 12" /></I>;
export const IconCheck = (p: P) => <I {...p}><path d="M20 6L9 17l-5-5" /></I>;
export const IconLock = (p: P) => (
  <I {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></I>
);
export const IconSettings = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </I>
);
export const IconPlay = (p: P) => <I {...p}><path d="M7.5 5v14l11.5-7z" fill="currentColor" stroke="none" /></I>;
export const IconSpeaker = (p: P) => (
  <I {...p}><path d="M11 5L6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></I>
);
export const IconMic = (p: P) => (
  <I {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></I>
);
export const IconSend = (p: P) => <I {...p}><path d="M5 12h13M12 5l7 7-7 7" /></I>;
export const IconSlow = (p: P) => (
  <I {...p}><path d="M12 20a8 8 0 1 0-8-8" /><path d="M12 12l-3-4" /><path d="M4 12h2" /></I>
);
export const IconHelp = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.3-2.4 3.8M12 17h.01" /></I>
);
export const IconText = (p: P) => <I {...p}><path d="M4 6h16M4 12h16M4 18h10" /></I>;
export const IconFlag = (p: P) => <I {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></I>;
export const IconBook = (p: P) => (
  <I {...p}><path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H11v17H5.5A2.5 2.5 0 0 0 3 22.5zM21 5.5A2.5 2.5 0 0 0 18.5 3H13v17h5.5a2.5 2.5 0 0 1 2.5 2.5z" /></I>
);
export const IconKeyboard = (p: P) => (
  <I {...p}><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></I>
);
export const IconChat = (p: P) => <I {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></I>;
export const IconChart = (p: P) => <I {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></I>;
export const IconCards = (p: P) => (
  <I {...p}><rect x="7" y="4" width="13" height="16" rx="2" /><path d="M4 7v11a3 3 0 0 0 3 3h9" /></I>
);
export const IconSparkle = (p: P) => <I {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></I>;

export const IconSun = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></I>
);
export const IconMoon = (p: P) => (
  <I {...p}><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11z" /></I>
);
export const IconUser = (p: P) => (
  <I {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></I>
);
export const IconTarget = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></I>
);
export const IconFlame = (p: P) => (
  <I {...p}><path d="M12 22c4 0 7-2.7 7-6.8 0-4.2-3.4-6.4-4.4-10.2-2.3 1.6-3.4 3.6-3.4 6-1-.8-1.7-2-1.8-3.4C7.2 9.4 5 12 5 15.2 5 19.3 8 22 12 22z" /></I>
);
export const IconRepeat = (p: P) => (
  <I {...p}><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></I>
);

/** Selo editorial Wortweg: monograma W em dobra de livro sob o marco ocre. */
export function Logo({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ww-seal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#195348" />
          <stop offset="100%" stopColor="#103831" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#ww-seal)" />
      <rect x="26" y="26" width="460" height="460" rx="92" fill="none" stroke="#f5f0e6" strokeOpacity="0.16" strokeWidth="3" />
      <path d="M256 96 L282 122 L256 148 L230 122 Z" fill="#d48834" />
      <path
        d="M114 184 L174 352 L256 220 L338 352 L398 184"
        fill="none"
        stroke="#f5f0e6"
        strokeWidth="40"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="176" y1="408" x2="336" y2="408" stroke="#f5f0e6" strokeOpacity="0.32" strokeWidth="8" strokeLinecap="round" />
    </svg>
  );
}

/** Assinatura tipográfica compacta para cabeçalhos e telas de abertura. */
export function Wordmark({ size = 24, subtitle }: { size?: number; subtitle?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Logo size={size} className="shrink-0 shadow-sm" />
      <span className="flex flex-col leading-none">
        <span className="font-serif text-[1.05rem] font-semibold tracking-[-0.025em] text-ink">Wortweg</span>
        {subtitle && <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-muted">{subtitle}</span>}
      </span>
    </span>
  );
}
