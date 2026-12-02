import { useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { GameProvider, useGame } from './game';
import { Home } from './Home';
import { Logo } from './Icons';
import { knownAfter } from '../engine';
import { Micro, MICRO_COOLDOWN, MICRO_MIN_QUEUE, microQueue } from './Micro';
import { Mission } from './Mission';
import { Reader } from './Reader';
import { Review } from './Review';
import { Settings } from './Settings';
import { Stats } from './Stats';

type Screen =
  | { name: 'home' }
  | { name: 'reader'; chapterId: string }
  | { name: 'mission'; chapterId: string }
  | { name: 'micro'; chapterId: string }
  | { name: 'stats' } | { name: 'settings' } | { name: 'review' };

export function App() {
  return (
    <GameProvider>
      <Router />
    </GameProvider>
  );
}

function Router() {
  const game = useGame();
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // botão voltar do Android
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapApp.addListener('backButton', () => {
      if (screenRef.current.name === 'home') void CapApp.exitApp();
      else setScreen({ name: 'home' });
    });
    return () => void handle.then((h) => h.remove());
  }, []);

  if (!game.ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Logo size={72} className="animate-pulse" />
      </div>
    );
  }

  const home = () => setScreen({ name: 'home' });
  switch (screen.name) {
    case 'reader': {
      const ch = game.pack.chapters.find((c) => c.id === screen.chapterId)!;
      return <Reader key={ch.id} chapter={ch} onExit={home} onMission={() => setScreen({ name: 'mission', chapterId: ch.id })} />;
    }
    case 'micro': {
      const ch = game.pack.chapters.find((c) => c.id === screen.chapterId)!;
      return <Micro key={ch.id} next={ch} onDone={() => setScreen({ name: 'reader', chapterId: ch.id })} />;
    }
    case 'mission': {
      const ch = game.pack.chapters.find((c) => c.id === screen.chapterId)!;
      return <Mission key={ch.id} chapter={ch} onExit={home} />;
    }
    case 'stats':
      return <Stats onBack={home} />;
    case 'settings':
      return <Settings onBack={home} />;
    case 'review':
      return <Review onBack={home} />;
    default:
      return (
        <Home
          onOpen={(ch) => {
            // microcena de reciclagem antes de começar um capítulo novo (SPEC §10)
            const fresh = ch.index > 0 && !game.isCompleted(ch) && game.progress.current?.chapterId !== ch.id;
            const cooled = Date.now() - (game.settings.microLast ?? 0) > MICRO_COOLDOWN;
            const queue = fresh && cooled ? microQueue(game.memories.values(), knownAfter(game.pack, ch.index - 1, game.profile)) : [];
            setScreen(queue.length >= MICRO_MIN_QUEUE ? { name: 'micro', chapterId: ch.id } : { name: 'reader', chapterId: ch.id });
          }}
          onMission={(ch) => setScreen({ name: 'mission', chapterId: ch.id })}
          onStats={() => setScreen({ name: 'stats' })}
          onSettings={() => setScreen({ name: 'settings' })}
          onReview={() => setScreen({ name: 'review' })}
        />
      );
  }
}
