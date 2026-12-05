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
  const npcInitial = npc.name.replace(/^(Herr|Frau) /, '').slice(0, 1);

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
      <button className="icon-btn" onClick={() => { abort.current?.abort(); void tts().stop(); onExit(); }} aria-label="Voltar"><IconBack size={21} /></button>
      <div className="min-w-0 flex-1">
        <div className="eyebrow">Conversa · Kapitel {String(chapter.index + 1).padStart(2, '0')}</div>
        <h1 className="truncate font-serif text-[1.05rem] font-semibold leading-tight text-ink">{npc.name}</h1>
      </div>
      {phase === 'talk' && (
        <span className="rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-semibold tabular-nums text-muted" aria-label="Turnos">
          {Math.min(playerTurns, mission.max_turns)}/{mission.max_turns}
        </span>
      )}
    </header>
  );

  if (phase === 'intro') {
    return (
      <div className="screen page-in">
        {header}
        <main className="pad-bottom flex w-full flex-1 flex-col gap-5 px-4 pt-6 sm:px-6">
          <section className="card border-l-[3px] border-l-sun p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-base font-serif font-semibold text-[#fcfbf7]">
                {npcInitial}
              </span>
              <div>
                <div className="eyebrow text-sun-ink">Objetivo da cena</div>
                <div className="font-serif text-lg font-semibold text-ink">{npc.name}</div>
              </div>
            </div>
            <p className="mt-3.5 text-[1rem] leading-relaxed text-ink">{mission.goal_pt}</p>
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line/80 pt-3.5">
              {mission.starter_hints.map((h, i) => (
                <span key={i} className="rounded-lg border border-line bg-paper px-2.5 py-1 font-serif text-sm text-ink-soft">
                  {renderText(h)}
                </span>
              ))}
            </div>
          </section>

          <div>
            <div className="eyebrow mb-2.5 px-1">Como você quer conversar?</div>
            <div className="panel divide-y divide-line/80">
              <ModeButton
                disabled={!aiOk}
                icon={<IconMic size={19} />}
                title="Falando"
                text={sttOk ? 'Segure o botão e fale. O reconhecedor corrige artigos sozinho: para treinar gênero e caso, prefira digitar.' : 'Reconhecimento de voz indisponível neste aparelho.'}
                onClick={() => start('voice')}
                hidden={!sttOk}
              />
              <ModeButton disabled={!aiOk} icon={<IconKeyboard size={19} />} title="Digitando" text="Recomendado para treinar gênero, caso e conjugação." onClick={() => start('text')} />
              {offline && (
                <ModeButton icon={<IconBook size={19} />} title="Offline" text="Diálogo pré-escrito, sem internet: você diz uma das falas sugeridas." onClick={() => start('offline')} />
              )}
            </div>
          </div>

          {!aiOk && (
            <p className="px-1 text-xs leading-relaxed text-muted">
              Para conversar livremente com {npc.name}, configure uma IA em Ajustes (Gemini e Groq oferecem cota gratuita).
            </p>
          )}
        </main>
      </div>
    );
  }

  if (phase === 'summary') {
    return (
      <div className="screen page-in">
        {header}
        <main className="pad-bottom flex w-full flex-1 flex-col gap-5 px-4 pt-6 sm:px-6">
          <div className="border-b border-line pb-4">
            <div className="eyebrow text-brand">Resumo da conversa</div>
            <h2 className="display-title mt-1 text-[1.85rem] leading-tight">Caderno de Campo</h2>
          </div>

          <ul className="panel divide-y divide-line/80">
            {mission.success_criteria.map((c, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${criteria[i] ? 'bg-brand text-[#fcfbf7]' : 'bg-paper-deep text-faint'}`}>
                  {criteria[i] ? <IconCheck size={13} strokeWidth={2.4} /> : <IconClose size={13} />}
                </span>
                <span className={criteria[i] ? 'font-medium text-ink' : 'text-muted'}>{describeCriterion(c)}</span>
              </li>
            ))}
          </ul>

          {summary?.notes === null || !summary ? (
            <p className="text-sm text-faint">Escrevendo anotações…</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {summary.notes.map((n, i) => (
                <li key={i} className="card border-l-[3px] border-l-brand/70 p-4">
                  <p className="text-sm leading-relaxed text-ink-soft">{n.text}</p>
                  {n.example && <p className="editorial-prose mt-2 text-[1.1rem] text-ink">{n.example}</p>}
                </li>
              ))}
            </ol>
          )}

          {summary && summary.spoken.length > 0 && (
            <section className="card p-4">
              <h3 className="eyebrow text-brand">Palavras usadas por você</h3>
              <p className="mt-1.5 font-serif text-[1rem] leading-relaxed text-ink">{summary.spoken.join(', ')}</p>
            </section>
          )}
          {summary && summary.recycled.length > 0 && (
            <section className="card p-4">
              <h3 className="eyebrow text-sun-ink">Voltam nas próximas cenas</h3>
              <p className="mt-1.5 font-serif text-[1rem] leading-relaxed text-ink">{summary.recycled.join(', ')}</p>
            </section>
          )}

          <div className="mt-auto grid grid-cols-2 gap-3 pt-2">
            <button className="btn-ghost" onClick={restart}>Tentar de novo</button>
            <button className="btn-primary" onClick={onExit}>Concluir</button>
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
    <div className="screen page-in">
      {header}
      <main className={`w-full flex-1 px-4 pt-4 sm:px-6 ${selected ? 'pb-72' : 'pb-6'}`}>
        <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {mission.success_criteria.map((c, i) => (
            <span
              key={i}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                criteria[i]
                  ? 'border-brand/25 bg-brand-50 text-brand'
                  : 'border-line bg-card/70 text-muted'
              }`}
            >
              {criteria[i] ? <IconCheck size={13} strokeWidth={2.2} /> : <span className="h-2 w-2 rounded-full border border-current opacity-60" />}
              {describeCriterion(c)}
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-3.5">
          {lines.map((l) => l.who === 'npc' ? (
            <div key={l.id} className="flex max-w-[90%] items-end gap-2.5 self-start">
              <span className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand font-serif text-xs font-semibold text-[#fcfbf7]">
                {npcInitial}
              </span>
              <div className="min-w-0 rounded-2xl rounded-bl-sm border border-line bg-card px-4 py-3 shadow-[0_1px_2px_rgba(24,22,20,0.04)]">
                {showTranscript ? (
                  <div className="flex items-start gap-2">
                    <p className="editorial-prose min-w-0 flex-1 text-[1.16rem] leading-relaxed text-ink">
                      {l.sentences.map((s, si) => (
                        <span key={si}>
                          {s.tokens.map((t, ti) => {
                            const space = t.ws ? ' ' : '';
                            if (t.k !== 'w' || !t.l) return <span key={ti}>{t.s}{space}</span>;
                            const key = `${l.id}:${si}:${ti}`;
                            const lemma = t.l;
                            const cls = [
                              selected?.key === key ? 'rounded bg-sun/25 px-0.5' : 'hover:bg-paper-deep/70',
                              !ctx.known.has(lemma) ? 'underline decoration-dotted decoration-sun/80 decoration-[1.5px] underline-offset-[5px]' : '',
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
                    <button
                      className="-mr-2 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-paper-deep/80 hover:text-ink"
                      onClick={() => void tts().speak(renderText(l.sentences), { rate, voice })}
                      aria-label="Ouvir esta fala"
                    >
                      <IconSpeaker size={16} />
                    </button>
                  </div>
                ) : (
                  <button className="flex items-center gap-2 text-muted" onClick={() => void tts().speak(renderText(l.sentences), { rate, voice })}>
                    <IconSpeaker size={17} /> <span className="tracking-widest">···</span>
                  </button>
                )}
                {debug && l.attempts && (
                  <details className="mt-2 text-xs text-faint">
                    <summary>{l.fallback ? 'fala de reserva' : `${l.attempts.length} tentativa(s)`}</summary>
                    {l.attempts.map((a, i) => (
                      <div key={i} className="mt-1 border-t border-line pt-1">
                        <code className="break-all">{a.raw}</code>
                        {a.reasons.length > 0 && <div className="text-crimson">{a.reasons.join(' ')}</div>}
                      </div>
                    ))}
                  </details>
                )}
              </div>
            </div>
          ) : (
            <div key={l.id} className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-brand px-4 py-3 text-[#fcfbf7] shadow-xs">
              <div className="flex items-start gap-2">
                <p className="editorial-prose min-w-0 flex-1 text-[1.08rem] leading-snug">{l.text}</p>
                <button
                  className="-mr-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10"
                  onClick={() => void tts().speak(l.text, { rate, voice: 'f' })}
                  aria-label="Ouvir"
                >
                  <IconSpeaker size={15} />
                </button>
              </div>
              {l.unknown.length > 0 && <p className="mt-1 text-xs text-white/75">Fora do vocabulário: {l.unknown.join(', ')}</p>}
            </div>
          ))}
          {thinking && (
            <div className="ml-9 self-start rounded-2xl rounded-bl-sm border border-line bg-card px-4 py-2" aria-label="pensando">
              <span className="thinking-dots font-serif text-2xl text-faint">···</span>
            </div>
          )}
          {aiError && (
            <div className="rounded-xl border border-crimson/25 bg-crimson-50 p-3 text-sm text-crimson">
              {aiError}
              {mode !== 'offline' && offline && (
                <button className="ml-2 font-semibold underline" onClick={switchToOffline}>Mudar para o modo offline</button>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      <footer className="bottombar">
        <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4">
          <ToolButton active={playingConv} onClick={() => (playingConv ? stopConversation() : void playConversation())}>
            <IconPlay size={12} /> {playingConv ? 'Parar' : 'Ouvir conversa'}
          </ToolButton>
          <ToolButton onClick={slower}><IconSlow size={14} /> Mais devagar</ToolButton>
          <ToolButton onClick={notUnderstood}><IconHelp size={14} /> Não entendi</ToolButton>
          <ToolButton active={showTranscript} onClick={() => setShowTranscript(!showTranscript)}><IconText size={14} /> Transcrição</ToolButton>
          <ToolButton onClick={() => void finish()}><IconFlag size={14} /> Encerrar</ToolButton>
        </div>

        {ended ? (
          <button className="btn-ochre w-full" onClick={() => void finish()}>
            Ver Caderno de Campo <IconNext size={17} />
          </button>
        ) : (
          <>
            {suggestions.length > 0 && (
              <div className="mb-3 flex flex-col gap-1.5">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    className="rounded-xl border border-sun/40 bg-card px-3.5 py-2 text-left font-serif text-[0.95rem] leading-snug text-ink transition-colors hover:bg-sun-50/60 active:bg-sun-50"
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
                  className="field min-w-0 flex-1 rounded-xl px-4 font-serif text-[1.08rem]"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Auf Deutsch…"
                  lang="de"
                  autoCapitalize="sentences"
                  disabled={thinking}
                />
                <button
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-[#fcfbf7] shadow-xs transition-all duration-150 hover:bg-brand-600 active:scale-95 disabled:opacity-30"
                  disabled={thinking || !input.trim()}
                  aria-label="Enviar"
                >
                  <IconSend size={18} />
                </button>
              </form>
            )}
            {(mode === 'voice' || (mode === 'offline' && sttOk)) && (
              <div className="mt-3 flex items-center justify-center gap-4">
                <button
                  className={`flex h-16 w-16 select-none items-center justify-center rounded-2xl text-[#fcfbf7] shadow-lg transition-transform ${
                    listening ? 'scale-105 bg-crimson shadow-crimson/30' : 'bg-brand shadow-brand/30'
                  } disabled:opacity-40`}
                  disabled={thinking}
                  onPointerDown={(e) => { e.preventDefault(); void micDown(); }}
                  onPointerUp={() => void micUp()}
                  onPointerLeave={() => listening && void micUp()}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label="Segure para falar"
                >
                  <IconMic size={26} />
                </button>
                {mode === 'voice' && !showKeyboard && (
                  <button className="chip text-muted" onClick={() => setShowKeyboard(true)}><IconKeyboard size={15} /> Digitar</button>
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
          className="pointer-events-none fixed z-30 -translate-x-1/2 rounded-xl bg-ink px-3.5 py-2 text-sm font-medium text-paper shadow-xl ring-1 ring-white/10"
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
    <button disabled={disabled} onClick={onClick} className="flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-paper/55 disabled:opacity-45">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted">{text}</span>
      </span>
      <IconChevron size={17} className="shrink-0 text-faint" />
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
