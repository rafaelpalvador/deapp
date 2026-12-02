import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  analyzeUtterance, CEFR, describeCriterion, dialogueNode, matchOption, missionContext, missionEvents, missionNames,
  offlineFieldNotes, optionText, recycleQueue, renderText, updateCriteria,
  type Chapter, type FieldNote, type HintLevel, type MissionSummaryInput, type Sentence,
} from '../engine';
import { aiReady } from '../ai/config';
import { aiFieldNotes, type TranscriptLine } from '../ai/fieldNotes';
import { runNpcTurn, type NpcAttempt } from '../ai/npc';
import { NOT_UNDERSTOOD, npcSystemPrompt, OPENING } from '../ai/prompt';
import type { ChatMessage } from '../ai/providers';
import { stt, type STTSession } from '../voice/stt';
import { tts } from '../voice/tts';
import { useGame } from './game';
import { HintPanel, type Selection } from './HintPanel';
import { Word } from './Word';
import { IconBack, IconBook, IconPlay, IconCheck, IconChevron, IconClose, IconFlag, IconHelp, IconKeyboard, IconMic, IconNext, IconSend, IconSlow, IconSpeaker, IconText } from './Icons';

type Mode = 'voice' | 'text' | 'offline';

type Line =
  | { id: number; who: 'npc'; sentences: Sentence[]; attempts?: NpcAttempt[]; fallback?: boolean }
  | { id: number; who: 'player'; text: string; unknown: string[] };

interface Props {
  chapter: Chapter;
  onExit(): void;
}

/** Classes que valem sugerir no Caderno de Campo (artigos e pronomes não). */
const CONTENT_POS = new Set(['noun', 'verb', 'adj', 'adv', 'chunk']);

const lemmasOf = (sentences: Sentence[]) =>
  [...new Set(sentences.flatMap((s) => s.tokens).filter((t) => t.k === 'w' && t.l && !t.tail).map((t) => t.l!))];

/** Missão de conversa (SPEC §9): voz, digitado ou offline. */
export function Mission({ chapter, onExit }: Props) {
  const game = useGame();
  const mission = chapter.voice_mission!;
  const npc = game.pack.npcs[mission.npc]!;
  const voice = npc.voice ?? 'f';
  const offline = mission.offline;
  const ctx = useMemo(() => missionContext(game.pack, chapter, game.profile), [game.pack, chapter, game.profile]);
  const names = useMemo(() => missionNames(game.pack), [game.pack]);
  const aiOk = aiReady(game.ai);
  const rate = CEFR[chapter.cefr].ttsRate * (game.settings.slow ? 0.75 : 1);

  const [phase, setPhase] = useState<'intro' | 'talk' | 'summary'>('intro');
  const [mode, setMode] = useState<Mode>(aiOk ? 'text' : 'offline');
  const [lines, setLines] = useState<Line[]>([]);
  const [criteria, setCriteria] = useState<boolean[]>(() => mission.success_criteria.map(() => false));
  const [playerTurns, setPlayerTurns] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [ended, setEnded] = useState(false);
  const [nodeId, setNodeId] = useState(offline?.start ?? '');
  const [input, setInput] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [showTranscript, setShowTranscript] = useState(CEFR[chapter.cefr].transcriptVisible);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [sttOk, setSttOk] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [holding, setHolding] = useState<{ text: string; x: number; y: number } | null>(null);
  const [summary, setSummary] = useState<{ notes: FieldNote[] | null; spoken: string[]; recycled: string[] } | null>(null);

  const history = useRef<ChatMessage[]>([]);
  const log = useRef({
    playerLemmas: [] as string[], heardLemmas: [] as string[], hints: new Map<string, HintLevel>(),
    notUnderstood: [] as string[], recasts: [] as string[], notUnderstoodCount: 0, translations: 0,
    npcNew: new Set<string>(),
  });
  const occLevel = useRef(new Map<string, 1 | 2>());
  const sttSession = useRef<Promise<STTSession> | null>(null);
  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    void stt().available().then(setSttOk);
    return () => {
      abort.current?.abort();
      void tts().stop();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [lines.length, thinking, ended]);

  const lastNpc = () => [...lines].reverse().find((l): l is Extract<Line, { who: 'npc' }> => l.who === 'npc');

  function pushNpc(sentences: Sentence[], extra: Partial<Extract<Line, { who: 'npc' }>> = {}) {
    setLines((ls) => [...ls, { id: nextId.current++, who: 'npc', sentences, ...extra }]);
    log.current.heardLemmas.push(...lemmasOf(sentences));
    void tts().speak(renderText(sentences), { rate, voice });
  }

  // ---- IA ----------------------------------------------------------------

  async function npcTurn(input: string | { kind: 'opening' | 'not_understood' }, turnsUsed: number, crit: boolean[]) {
    if (!game.ai) return;
    setThinking(true);
    const per = CEFR[chapter.cefr].npcNewPerMission;
    const allowNew = per === null || log.current.npcNew.size < per;
    const turnCtx = { ...ctx, newWordBudget: allowNew ? ctx.newWordBudget : 0 };
    const system = npcSystemPrompt({
      pack: game.pack, chapter, npc, ctx: turnCtx,
      flags: game.progress.flags,
      pendingGoals: mission.success_criteria.filter((_, i) => !crit[i]).map(describeCriterion),
      allowNew,
      turnsLeft: Math.max(1, mission.max_turns - turnsUsed),
      recycle: recycleQueue(game.memories.values(), Date.now(), { limit: 12 }).map((r) => r.id).filter((l) => ctx.known.has(l)).slice(0, 6),
    });
    abort.current = new AbortController();
    try {
      const r = await runNpcTurn({
        config: game.ai, system, history: history.current, input, lexicon: game.lexicon, ctx: turnCtx,
        fallback: offline?.fallback ?? [], signal: abort.current.signal,
      });
      // o histórico alterna sempre jogador/NPC (alguns provedores exigem)
      const userText = typeof input === 'string' ? input : input.kind === 'opening' ? OPENING : NOT_UNDERSTOOD;
      history.current.push({ role: 'user', content: userText }, { role: 'assistant', content: r.historyEntry });
      r.newLemmas.forEach((l) => log.current.npcNew.add(l));
      if (r.recast) log.current.recasts.push(r.recast);
      setAiError(r.error ? r.error.message : null);
      if (r.sentences.length) pushNpc(r.sentences, { attempts: r.attempts, fallback: r.usedFallback });
      if (r.end || turnsUsed >= mission.max_turns) setEnded(true);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setAiError((e as Error).message);
    } finally {
      setThinking(false);
    }
  }

  // ---- fluxo -------------------------------------------------------------

  function start(m: Mode) {
    setMode(m);
    setPhase('talk');
    if (m === 'offline' && offline) pushNpc(dialogueNode(offline, offline.start).npc);
    else void npcTurn({ kind: 'opening' }, 0, criteria);
  }

  function switchToOffline() {
    if (!offline) return;
    setMode('offline');
    setAiError(null);
    setNodeId(offline.start);
    pushNpc(dialogueNode(offline, offline.start).npc);
  }

  async function submit(raw: string) {
    const text = raw.trim();
    if (!text || thinking || ended) return;
    setInput('');
    const a = analyzeUtterance(text, game.lexicon, names);
    setLines((ls) => [...ls, { id: nextId.current++, who: 'player', text, unknown: a.unknownForms }]);
    log.current.playerLemmas.push(...a.lemmas);
    const crit = updateCriteria(mission.success_criteria, criteria, a.lemmas);
    setCriteria(crit);
    const turns = playerTurns + 1;
    setPlayerTurns(turns);

    if (mode === 'offline' && offline) {
      const node = dialogueNode(offline, nodeId);
      const match = matchOption(node, a.lemmas);
      if (!match) {
        pushNpc(offline.fallback, { fallback: true });
        return;
      }
      const nextNode = node.options[match.index]!.next;
      setNodeId(nextNode);
      const n = dialogueNode(offline, nextNode);
      pushNpc(n.npc);
      if (n.end) setEnded(true);
      return;
    }
    await npcTurn(text, turns, crit);
  }

  function notUnderstood() {
    const l = lastNpc();
    if (!l || thinking) return;
    log.current.notUnderstoodCount++;
    log.current.notUnderstood.push(...lemmasOf(l.sentences));
    if (mode === 'offline' || !game.ai) void tts().speak(renderText(l.sentences), { rate: rate * 0.7, voice });
    else void npcTurn({ kind: 'not_understood' }, playerTurns, criteria);
  }

  const convToken = useRef(0);
  const [playingConv, setPlayingConv] = useState(false);

  /** Toca a conversa inteira, fala por fala (NPC na voz dele, Ana na voz feminina). */
  async function playConversation() {
    const token = ++convToken.current;
    await tts().stop();
    setPlayingConv(true);
    for (const l of lines) {
      if (convToken.current !== token) return;
      if (l.who === 'npc') await tts().speak(renderText(l.sentences), { rate, voice });
      else await tts().speak(l.text, { rate, voice: 'f' });
    }
    if (convToken.current === token) setPlayingConv(false);
  }

  function stopConversation() {
    convToken.current++;
    setPlayingConv(false);
    void tts().stop();
  }

  function slower() {
    const l = lastNpc();
    if (l) void tts().speak(renderText(l.sentences), { rate: rate * 0.7, voice });
  }

  // ---- voz ---------------------------------------------------------------

  async function micDown() {
    if (thinking || ended || listening) return;
    await tts().stop();
    if (!(await stt().ensurePermission())) {
      setAiError('Sem permissão para usar o microfone.');
      return;
    }
    setPartial('');
    setListening(true);
    sttSession.current = stt().start('de-DE', setPartial);
  }

  async function micUp() {
    const s = sttSession.current;
    if (!s) return;
    sttSession.current = null;
    try {
      const text = await (await s).stop();
      setListening(false);
      setPartial('');
      if (text) await submit(text);
      else setAiError('Não ouvi nada. Segure o botão enquanto fala.');
    } catch (e) {
      setListening(false);
      setAiError((e as Error).message);
    }
  }

  // ---- dicas -------------------------------------------------------------

  function registerHint(lemma: string, level: HintLevel) {
    const prev = log.current.hints.get(lemma) ?? 0;
    if (level > prev) log.current.hints.set(lemma, level);
    if (level === 3) log.current.translations++;
    game.logHint(chapter, lemma, level, `${chapter.id}/mission`);
  }

  function tap(key: string, lemma: string, surface: string) {
    const level: 1 | 2 = occLevel.current.has(key) ? 2 : 1;
    occLevel.current.set(key, level);
    setSelected({ key, lemma, surface, level });
    registerHint(lemma, level);
  }

  // ---- fim ---------------------------------------------------------------

  async function finish() {
    abort.current?.abort();
    void tts().stop();
    setPhase('summary');
    const L = log.current;
    const changed = await game.applyEvents(missionEvents(chapter.id, L));
    const spoken = [...new Set(L.playerLemmas)];
    const touched = new Set([...L.hints.keys(), ...L.notUnderstood]);
    const recycled = changed.filter((m) => touched.has(m.id) && m.friction >= 1.5).map((m) => m.id);
    const success = criteria.every(Boolean);
    const npcLines = lines.filter((l): l is Extract<Line, { who: 'npc' }> => l.who === 'npc');
    await game.completeMission(chapter, success, {
      mode,
      turns: playerTurns,
      notUnderstood: L.notUnderstoodCount,
      translations: L.translations,
      regenerations: npcLines.reduce((n, l) => n + Math.max(0, (l.attempts?.length ?? 1) - 1), 0),
      fallbacks: npcLines.filter((l) => l.fallback && mode !== 'offline').length,
    });

    const input: MissionSummaryInput = {
      criteriaStatus: criteria,
      recasts: L.recasts,
      usedLemmas: spoken,
      suggestedLemmas: [...new Set([
        ...mission.starter_hints.flatMap(lemmasOf),
        ...mission.success_criteria.flatMap((c) => [...c.any_lemma, ...(c.and_any ?? [])]),
      ])].filter((l) => ctx.known.has(l) && CONTENT_POS.has(game.pack.lexicon[l]?.pos ?? 'other')),
      notUnderstood: L.notUnderstoodCount,
      translations: L.translations,
    };
    setSummary({ notes: null, spoken, recycled });
    const transcript: TranscriptLine[] = lines.map((l) =>
      l.who === 'npc' ? { who: 'npc', text: renderText(l.sentences) } : { who: 'player', text: l.text });
    const usePlayerTurns = transcript.some((l) => l.who === 'player');
    const notes = mode !== 'offline' && game.ai && aiOk && usePlayerTurns
      ? await aiFieldNotes(game.ai, transcript, mode === 'voice' ? 'voice' : 'text', chapter.cefr, game.lexicon, ctx, input)
      : offlineFieldNotes(input);
    setSummary({ notes, spoken, recycled });
  }

  function restart() {
    history.current = [];
    log.current = {
      playerLemmas: [], heardLemmas: [], hints: new Map(), notUnderstood: [], recasts: [],
      notUnderstoodCount: 0, translations: 0, npcNew: new Set(),
    };
    occLevel.current = new Map();
    setLines([]);
    setCriteria(mission.success_criteria.map(() => false));
    setPlayerTurns(0);
    setEnded(false);
    setNodeId(offline?.start ?? '');
    setSummary(null);
    setAiError(null);
    setPhase('intro');
  }

  // ---- render ------------------------------------------------------------

  const header = (
    <header className="topbar">
      <button className="icon-btn" onClick={() => { abort.current?.abort(); void tts().stop(); onExit(); }} aria-label="Voltar"><IconBack size={22} /></button>
      <div className="min-w-0 flex-1">
        <div className="eyebrow">Missão · Kapitel {chapter.index + 1}</div>
        <h1 className="truncate font-serif text-lg font-semibold leading-tight">{npc.name}</h1>
      </div>
      {phase === 'talk' && (
        <span className="chip text-muted tabular-nums" aria-label="Turnos">{Math.min(playerTurns, mission.max_turns)}/{mission.max_turns}</span>
      )}
    </header>
  );

  if (phase === 'intro') {
    return (
      <div className="screen">
        {header}
        <main className="pad-bottom flex w-full flex-1 flex-col gap-4 px-4 pt-5 sm:px-6">
          <section className="card border-sun/50 bg-sun-50 p-5">
            <div className="eyebrow text-amber-700">Objetivo</div>
            <p className="mt-1 text-lg leading-snug text-ink">{mission.goal_pt}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {mission.starter_hints.map((h, i) => (
                <span key={i} className="rounded-full bg-card px-3 py-1 font-serif text-sm text-ink/80">{renderText(h)}</span>
              ))}
            </div>
          </section>

          <div className="eyebrow mt-2 px-1">Como você quer conversar?</div>
          <div className="flex flex-col gap-2.5">
            <ModeButton
              disabled={!aiOk}
              icon={<IconMic />}
              title="Falando"
              text={sttOk ? 'Segure o botão e fale. O reconhecedor corrige artigos sozinho: para treinar gênero e caso, prefira digitar.' : 'Reconhecimento de voz indisponível neste aparelho.'}
              onClick={() => start('voice')}
              hidden={!sttOk}
            />
            <ModeButton disabled={!aiOk} icon={<IconKeyboard />} title="Digitando" text="Recomendado para treinar gênero, caso e conjugação." onClick={() => start('text')} />
            {offline && (
              <ModeButton icon={<IconBook />} title="Offline" text="Diálogo pré-escrito, sem internet: você diz uma das falas sugeridas." onClick={() => start('offline')} />
            )}
          </div>
          {!aiOk && (
            <p className="px-1 text-sm text-muted">
              Para conversar livremente com {npc.name}, configure uma IA em Ajustes (o Gemini e o Groq têm cota gratuita).
            </p>
          )}
        </main>
      </div>
    );
  }

  if (phase === 'summary') {
    return (
      <div className="screen">
        {header}
        <main className="pad-bottom flex w-full flex-1 flex-col gap-4 px-4 pt-5 sm:px-6">
          <h2 className="font-serif text-2xl font-semibold">Caderno de Campo</h2>
          <ul className="flex flex-col gap-2">
            {mission.success_criteria.map((c, i) => (
              <li key={i} className={`flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm ${criteria[i] ? 'border-brand/30 bg-brand-50 text-brand' : 'border-line bg-card text-muted'}`}>
                {criteria[i] ? <IconCheck size={17} /> : <IconClose size={17} />} <span className="text-ink">{describeCriterion(c)}</span>
              </li>
            ))}
          </ul>

          {summary?.notes === null || !summary ? (
            <p className="text-faint">Escrevendo anotações…</p>
          ) : (
            <ol className="flex flex-col gap-2.5">
              {summary.notes.map((n, i) => (
                <li key={i} className="card p-4">
                  <p className="text-ink/80">{n.text}</p>
                  {n.example && <p className="mt-2 font-serif text-lg text-ink">{n.example}</p>}
                </li>
              ))}
            </ol>
          )}

          {summary && summary.spoken.length > 0 && (
            <section className="card p-4">
              <h3 className="eyebrow text-brand">Palavras que você disse</h3>
              <p className="mt-1 font-serif text-ink">{summary.spoken.join(', ')}</p>
            </section>
          )}
          {summary && summary.recycled.length > 0 && (
            <section className="card p-4">
              <h3 className="eyebrow text-amber-700">Voltam nas próximas cenas</h3>
              <p className="mt-1 font-serif text-ink">{summary.recycled.join(', ')}</p>
            </section>
          )}

          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-2">
            <button className="btn-ghost" onClick={restart}>Tentar de novo</button>
            <button className="btn-primary" onClick={onExit}>Voltar ao início</button>
          </div>
        </main>
      </div>
    );
  }

  const node = mode === 'offline' && offline ? dialogueNode(offline, nodeId) : null;
  const suggestions = node && !ended
    ? node.options.map((_, i) => optionText(node, i))
    : CEFR[chapter.cefr].starterHints && !ended ? mission.starter_hints.map((h) => renderText(h)) : [];
  const typing = mode !== 'voice' || showKeyboard;
  const debug = !!game.ai?.debug;

  return (
    <div className="screen">
      {header}
      <main className={`w-full flex-1 px-4 pt-4 sm:px-6 ${selected ? 'pb-72' : 'pb-6'}`}>
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {mission.success_criteria.map((c, i) => (
            <span key={i} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${criteria[i] ? 'bg-brand-50 text-brand' : 'bg-line/50 text-muted'}`}>
              {criteria[i] ? <IconCheck size={13} /> : <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-current" />} {describeCriterion(c)}
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          {lines.map((l) => l.who === 'npc' ? (
            <div key={l.id} className="flex max-w-[88%] items-end gap-2 self-start">
              <span className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-white">
                {npc.name.replace(/^(Herr|Frau) /, '').slice(0, 1)}
              </span>
              <div className="min-w-0 rounded-2xl rounded-bl-md border border-line bg-card px-4 py-3">
                {showTranscript ? (
                  <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 font-serif text-[1.2rem] leading-relaxed text-ink">
                    {l.sentences.map((s, si) => (
                      <span key={si}>
                        {s.tokens.map((t, ti) => {
                          const space = t.ws ? ' ' : '';
                          if (t.k !== 'w' || !t.l) return <span key={ti}>{t.s}{space}</span>;
                          const key = `${l.id}:${si}:${ti}`;
                          const lemma = t.l;
                          const cls = [
                            selected?.key === key ? 'rounded bg-sun/30' : '',
                            !ctx.known.has(lemma) ? 'underline decoration-dotted decoration-sun decoration-2 underline-offset-[5px]' : '',
                          ].join(' ');
                          return (
                            <span key={ti}>
                              <Word
                                text={t.s}
                                className={cls}
                                onTap={() => tap(key, lemma, t.s)}
                                onHoldStart={(x, y) => {
                                  setHolding({ text: game.pack.lexicon[lemma]?.hints?.native ?? '—', x, y });
                                  registerHint(lemma, 3);
                                }}
                                onHoldEnd={() => setHolding(null)}
                              />
                              {space}
                            </span>
                          );
                        })}
                      </span>
                    ))}
                  </p>
                  <button className="-mr-2 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line/60" onClick={() => void tts().speak(renderText(l.sentences), { rate, voice })} aria-label="Ouvir esta fala">
                    <IconSpeaker size={17} />
                  </button>
                  </div>
                ) : (
                  <button className="flex items-center gap-2 text-muted" onClick={() => void tts().speak(renderText(l.sentences), { rate, voice })}>
                    <IconSpeaker size={18} /> <span className="tracking-widest">···</span>
                  </button>
                )}
                {debug && l.attempts && (
                  <details className="mt-2 text-xs text-faint">
                    <summary>{l.fallback ? 'fala de reserva' : `${l.attempts.length} tentativa(s)`}</summary>
                    {l.attempts.map((a, i) => (
                      <div key={i} className="mt-1 border-t border-line pt-1">
                        <code className="break-all">{a.raw}</code>
                        {a.reasons.length > 0 && <div className="text-rose-500">{a.reasons.join(' ')}</div>}
                      </div>
                    ))}
                  </details>
                )}
              </div>
            </div>
          ) : (
            <div key={l.id} className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-brand px-4 py-3 text-white">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 font-serif text-lg leading-snug">{l.text}</p>
                <button className="-mr-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10" onClick={() => void tts().speak(l.text, { rate, voice: 'f' })} aria-label="Ouvir">
                  <IconSpeaker size={16} />
                </button>
              </div>
              {l.unknown.length > 0 && <p className="mt-1 text-xs text-white/70">Fora do vocabulário: {l.unknown.join(', ')}</p>}
            </div>
          ))}
          {thinking && (
            <div className="ml-9 self-start rounded-2xl border border-line bg-card px-4 py-2" aria-label="pensando">
              <span className="thinking-dots text-2xl text-faint">···</span>
            </div>
          )}
          {aiError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {aiError}
              {mode !== 'offline' && offline && (
                <button className="ml-2 underline" onClick={switchToOffline}>Mudar para o modo offline</button>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      <footer className="bottombar">
        <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
          <ToolButton active={playingConv} onClick={() => (playingConv ? stopConversation() : void playConversation())}>
            <IconPlay size={13} /> {playingConv ? 'Parar' : 'Ouvir conversa'}
          </ToolButton>
          <ToolButton onClick={slower}><IconSlow size={16} /> Mais devagar</ToolButton>
          <ToolButton onClick={notUnderstood}><IconHelp size={16} /> Não entendi</ToolButton>
          <ToolButton active={showTranscript} onClick={() => setShowTranscript(!showTranscript)}><IconText size={16} /> Transcrição</ToolButton>
          <ToolButton onClick={() => void finish()}><IconFlag size={16} /> Encerrar</ToolButton>
        </div>

        {ended ? (
          <button className="btn w-full bg-sun text-ink" onClick={() => void finish()}>
            Ver Caderno de Campo <IconNext size={18} />
          </button>
        ) : (
          <>
            {suggestions.length > 0 && (
              <div className="mb-3 flex flex-col gap-1.5">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    className="rounded-xl border border-sun/50 bg-card px-3 py-2 text-left font-serif text-[0.95rem] leading-snug active:bg-sun-50"
                    onClick={() => { setInput(s.replace(/…/g, '').trim()); setShowKeyboard(true); }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {listening && <p className="mb-2 min-h-6 font-serif text-lg text-muted">{partial || '…'}</p>}
            {typing && (
              <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void submit(input); }}>
                <input
                  className="field min-w-0 flex-1 rounded-full px-4 font-serif text-lg"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Auf Deutsch…"
                  lang="de"
                  autoCapitalize="sentences"
                  disabled={thinking}
                />
                <button className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-30" disabled={thinking || !input.trim()} aria-label="Enviar">
                  <IconSend />
                </button>
              </form>
            )}
            {(mode === 'voice' || (mode === 'offline' && sttOk)) && (
              <div className="mt-3 flex items-center justify-center gap-4">
                <button
                  className={`flex h-16 w-16 select-none items-center justify-center rounded-full text-white shadow-lg transition-transform ${listening ? 'scale-110 bg-rose-600 shadow-rose-600/30' : 'bg-brand shadow-brand/30'} disabled:opacity-40`}
                  disabled={thinking}
                  onPointerDown={(e) => { e.preventDefault(); void micDown(); }}
                  onPointerUp={() => void micUp()}
                  onPointerLeave={() => listening && void micUp()}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label="Segure para falar"
                >
                  <IconMic size={28} />
                </button>
                {mode === 'voice' && !showKeyboard && (
                  <button className="chip text-muted" onClick={() => setShowKeyboard(true)}><IconKeyboard size={16} /> Digitar</button>
                )}
              </div>
            )}
          </>
        )}
      </footer>

      {selected && (
        <HintPanel selection={selected} onClose={() => setSelected(null)} onSpeak={(text) => void tts().speak(text, { rate })} />
      )}
      {holding && (
        <div
          className="pointer-events-none fixed z-30 -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-base text-white shadow-lg"
          style={{ left: holding.x, top: Math.max(8, holding.y - 64) }}
        >
          {holding.text}
        </div>
      )}
    </div>
  );
}

function ModeButton({ icon, title, text, onClick, disabled, hidden }: { icon: ReactNode; title: string; text: string; onClick(): void; disabled?: boolean; hidden?: boolean }) {
  if (hidden) return null;
  return (
    <button disabled={disabled} onClick={onClick} className="card flex items-center gap-3.5 p-4 text-left disabled:opacity-40">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm leading-snug text-muted">{text}</span>
      </span>
      <IconChevron className="shrink-0 text-faint" />
    </button>
  );
}

function ToolButton({ children, onClick, active }: { children: ReactNode; onClick(): void; active?: boolean }) {
  return (
    <button className={`chip ${active ? 'border-brand/40 bg-brand-50 text-brand' : 'text-muted'}`} onClick={onClick}>
      {children}
    </button>
  );
}
