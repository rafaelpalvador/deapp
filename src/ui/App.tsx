import { useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { GameProvider, useGame } from './game';
import { Logo } from './Icons';
import { knownAfter } from '../engine';
import { Blitz, type BlitzMode } from './Blitz';
import { Characters } from './Characters';
import { LevelUpModal } from './LevelUpModal';
import { Micro, MICRO_COOLDOWN, MICRO_MIN_QUEUE, microQueue } from './Micro';
import { Mission } from './Mission';
import { Reader } from './Reader';
import { Review } from './Review';
import { Settings } from './Settings';
import { Stats } from './Stats';
import { Practice } from './Practice';
import { Story } from './Story';
import { TabBar, type Tab } from './Tabs';
import { Today } from './Today';
import { useDaily } from './useDaily';
import { useProgression } from './useProgression';
import { You } from './You';
import type { Chapter } from '../engine';

type Screen =
  | { name: 'home'; tab: Tab }
  | { name: 'reader'; chapterId: string }
  | { name: 'mission'; chapterId: string }
  | { name: 'micro'; chapterId: string }
  | { name: 'blitz'; mode: BlitzMode }
  | { name: 'characters' }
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
  const [screen, setScreen] = useState<Screen>({ name: 'home', tab: 'today' });
  const daily = useDaily();
  const { progression, leveledUpTo, dismissLevelUp } = useProgression();
  /** Aba para onde voltar ao sair de uma tela. */
  const lastTab = useRef<Tab>('today');
  if (screen.name === 'home') lastTab.current = screen.tab;
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // botão voltar do Android
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapApp.addListener('backButton', () => {
      const cur = screenRef.current;
      if (cur.name === 'home' && cur.tab === 'today') void CapApp.exitApp();
      else if (cur.name === 'home') setScreen({ name: 'home', tab: 'today' });
      else setScreen({ name: 'home', tab: lastTab.current });
    });
    return () => void handle.then((h) => h.remove());
  }, []);

  const screenKey = screen.name === 'home'
    ? `home:${screen.tab}`
    : `${screen.name}:${'chapterId' in screen ? screen.chapterId : 'mode' in screen ? screen.mode : ''}`;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screenKey]);

  if (!game.ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6">
        <Logo size={64} className="shadow-md" />
        <div className="text-center">
          <div className="font-serif text-xl font-semibold tracking-[-0.025em] text-ink">Wortweg</div>
          <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-muted">Leipzig · Deutsch</div>
        </div>
      </div>
    );
  }

  const home = () => setScreen({ name: 'home', tab: lastTab.current });
  const open = (ch: Chapter) => {
    // microcena de reciclagem antes de começar um capítulo novo (SPEC §10)
    const fresh = ch.index > 0 && !game.isCompleted(ch) && game.progress.current?.chapterId !== ch.id;
    const cooled = Date.now() - (game.settings.microLast ?? 0) > MICRO_COOLDOWN;
    const queue = fresh && cooled ? microQueue(game.memories.values(), knownAfter(game.pack, ch.index - 1, game.profile)) : [];
    setScreen(queue.length >= MICRO_MIN_QUEUE ? { name: 'micro', chapterId: ch.id } : { name: 'reader', chapterId: ch.id });
  };
  const mission = (ch: Chapter) => setScreen({ name: 'mission', chapterId: ch.id });
  const review = () => setScreen({ name: 'review' });
  const blitz = (mode: BlitzMode) => setScreen({ name: 'blitz', mode });
  const characters = () => setScreen({ name: 'characters' });

  const levelModal = leveledUpTo !== null ? <LevelUpModal progression={progression} onDismiss={dismissLevelUp} /> : null;

  switch (screen.name) {
    case 'reader': {
      const ch = game.pack.chapters.find((c) => c.id === screen.chapterId)!;
      return <>{levelModal}<Reader key={ch.id} chapter={ch} onExit={home} onMission={() => setScreen({ name: 'mission', chapterId: ch.id })} /></>;
    }
    case 'micro': {
      const ch = game.pack.chapters.find((c) => c.id === screen.chapterId)!;
      return <>{levelModal}<Micro key={ch.id} next={ch} onDone={() => setScreen({ name: 'reader', chapterId: ch.id })} /></>;
    }
    case 'mission': {
      const ch = game.pack.chapters.find((c) => c.id === screen.chapterId)!;
      return <>{levelModal}<Mission key={ch.id} chapter={ch} onExit={home} /></>;
    }
    case 'blitz':
      return <>{levelModal}<Blitz mode={screen.mode} onBack={home} /></>;
    case 'characters':
      return <>{levelModal}<Characters onBack={home} onMission={mission} /></>;
    case 'stats':
      return <>{levelModal}<Stats onBack={home} onBlitz={blitz} /></>;
    case 'settings':
      return <>{levelModal}<Settings onBack={home} /></>;
    case 'review':
      return <>{levelModal}<Review onBack={home} /></>;
    default: {
      const tab = screen.tab;
      const setTab = (t: Tab) => {
        setScreen({ name: 'home', tab: t });
        window.scrollTo(0, 0);
      };
      return (
        <>
          {levelModal}
          {tab === 'today' && <Today onOpen={open} onMission={mission} onReview={review} onBlitz={blitz} />}
          {tab === 'story' && <Story onOpen={open} onMission={mission} onCharacters={characters} />}
          {tab === 'practice' && (
            <Practice
              onReview={review}
              onMission={mission}
              onMicro={(ch) => setScreen({ name: 'micro', chapterId: ch.id })}
              onBlitz={blitz}
              onCharacters={characters}
            />
          )}
          {tab === 'you' && <You onStats={() => setScreen({ name: 'stats' })} onSettings={() => setScreen({ name: 'settings' })} />}
          <TabBar tab={tab} onTab={setTab} badge={{ today: daily.plan.steps.length > 0 && !daily.plan.complete && tab !== 'today' }} />
        </>
      );
    }
  }
}
