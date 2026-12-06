import { useEffect, useRef, useState } from 'react';
import { chapterCoverUrl } from '../art/scene';
import type { Chapter } from '../engine';

/** Capa ilustrada do capítulo. Só desenha quando entra na tela (a lista tem dezenas). */
export function Cover({ chapter, className = '', dim = false }: { chapter: Chapter; className?: string; dim?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setUrl(chapterCoverUrl(chapter));
        io.disconnect();
      }
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [chapter]);

  return (
    <div ref={ref} className={`overflow-hidden bg-paper-deep ${className}`}>
      {url && (
        <img
          src={url}
          alt=""
          className={`scene-art h-full w-full object-cover transition-opacity duration-300 ${dim ? 'opacity-40 grayscale-[75%]' : ''}`}
        />
      )}
    </div>
  );
}
