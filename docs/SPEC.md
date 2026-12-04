# SPEC: RPG Narrativo de Alemão (A1 → C2)

> Nome provisório: **Wortweg**. Uso pessoal, idioma-alvo alemão, língua de apoio português (pt-BR), começando do zero absoluto (A1). O jogador sabe **português e inglês**: os cognatos do inglês entram como vocabulário conhecido desde o início (§4.2).
> Este documento é a fonte da verdade do projeto. Cada fase da seção 12 é pedida e validada separadamente.

---

## 1. Visão

Uma história contínua em alemão, lida 100% no idioma-alvo (Nature Method), em que o vocabulário e a gramática são introduzidos de forma controlada. Cada capítulo termina com uma **missão de conversa** com um NPC, feita por voz ou digitando, em que a IA só pode usar o que você já encontrou na leitura.

**Princípio central:** o conteúdo e o controle de nível são **determinísticos**. A IA gera texto apenas em momentos delimitados, e **tudo o que ela gera passa pelo mesmo linter** que valida os capítulos.

### Princípios inegociáveis

1. **Nenhum texto chega ao jogador sem passar pelo linter**, seja capítulo, microcena ou fala de NPC.
2. **Tradução nunca de primeira.** A escada de dedução vale para todo texto, inclusive a transcrição do NPC.
3. **Sem punição.** Escolhas não têm "erro"; a missão pode falhar sem perder progresso.
4. **Offline primeiro.** Leitura, áudio, escolhas e progresso funcionam sem internet e sem chave de API. A IA é um bônus.
5. **Dados do jogador ficam no aparelho.** Chaves de API ficam salvas localmente e não entram no backup.

### Fora de escopo (por enquanto)

- Backend, contas e sincronização na nuvem (o backup é feito por arquivo/código, como no Datum)
- Outros idiomas (a arquitetura permite, mas só existe o pacote `de`)
- Monetização
- Destaque de objetos na ilustração (*hotspots*): opcional, depois do MVP
- Whisper local, síntese Piper **no aparelho** (falas da IA com voz contínua) e modo mãos livres: depois do MVP

---

## 2. Stack

| Camada | Escolha | Observação |
|---|---|---|
| App | Vite + TypeScript + React + Tailwind | |
| Testes | Vitest | o engine tem cobertura alta; a UI tem testes mínimos |
| Persistência | IndexedDB via Dexie | exportar e importar em JSON |
| Android | Capacitor 7 | config e CI **copiados do Datum** |
| Desktop | opcional (Electron, como no Datum) | não é prioridade |
| Narração e NPCs | **áudio embutido**, gerado no build com o Piper (vozes CC0) | ver §8.1; sem voz do Google nem de terceiros |
| Motor de voz escolhido | plugin nativo `EngineTts` (qualquer motor de TTS do Android: Sherpa-ONNX, RHVoice...) / `speechSynthesis` no navegador | escolhido nos Ajustes; padrão = vozes embutidas |
| STT | `@capacitor-community/speech-recognition` (Android) / `webkitSpeechRecognition` (Chrome desktop) | `webkitSpeechRecognition` **não existe** na WebView do Android |
| LLM | provedores do usuário: Gemini, Groq, Claude, OpenRouter, Ollama, compatível com OpenAI | camada **portada do `js/tutor.js` do Datum** |
| Conteúdo | YAML (fonte) → JSON (compilado) | dependência `yaml` |

---

## 3. Arquitetura

```
/src
  /engine        # TypeScript puro: zero import de React, DOM, Dexie ou IA
    types.ts
    lexicon/     # análise morfológica: forma → lema, separáveis, chunks
    grammar/     # grafo de itens gramaticais e pré-requisitos
    progress/    # modelo de memória (força, estabilidade, estados)
    linter/      # mesmo código usado pelo script e em tempo de execução
    story/       # máquina de estados narrativa, flags, afinidade
    recycle/     # fila de reciclagem e seleção de microcenas
    cefr.ts      # tabela de parâmetros por nível
  /data
    /packs/de/
      pack.yaml          # metadados, vocabulário inicial, ordem dos capítulos
      lexicon.yaml       # todos os lemas e formas do pacote
      grammar.yaml       # itens gramaticais
      npcs.yaml
      /chapters/*.yaml   # fonte escrita à mão / com IA
      /micro/*.yaml      # microcenas de reciclagem pré-escritas
    /compiled/de/        # gerado pelo build (não editar)
  /voice         # TTSProvider, STTProvider, AudioPlayer (narração)
  /ai            # LLMProvider, montagem de prompt, loop de validação
  /storage       # Dexie, export/import
  /ui
/scripts
  compile-pack.ts   # YAML → JSON anotado (falha em token desconhecido)
  lint-pack.ts      # regras da §6 sobre todos os caminhos
  gen-audio.ts      # gera áudio por frase + manifesto
  draft-chapter.ts  # rascunho por IA + revisão + lint
```

**Regra de dependência:** `ui → ai/voice/storage → engine`. O engine não importa nada de fora dele.

---

## 4. Modelo linguístico (o que faltava na spec original)

### 4.1 Léxico do pacote (`lexicon.yaml`)

Toda palavra que pode aparecer no pacote está aqui. O compilador **não adivinha**: se uma forma não está no léxico, o build falha.

```yaml
- lemma: Zimmer
  pos: noun
  gender: n
  plural: Zimmer
  forms: [Zimmer, Zimmers, Zimmern]
  hints:
    visual: "🛏️"
    mono: "Ein Raum. Hier schläft man."   # só pode usar palavras já introduzidas (o linter checa)
    native: "quarto"
  tags: [wohnung]
  cognate_en: false

- lemma: aufstehen
  pos: verb
  separable: { prefix: auf, base: stehen }
  forms: [aufstehen, stehe, stehst, steht, stehen, steht, aufgestanden]
  aux: sein
  hints: { visual: "🛏️➡️🧍", mono: "Nicht mehr im Bett sein.", native: "levantar-se" }

- lemma: es gibt
  pos: chunk
  pattern: ["es", "gibt"]
  hints: { visual: "✅📦", mono: "Hier ist ein …", native: "há / existe" }
```

- **Formas flexionadas** apontam para o lema; artigos (`der/die/das/den/dem/des`) e pronomes também são lemas próprios.
- **Verbos separáveis:** o compilador reconhece o prefixo no fim da oração (`ich stehe um 7 Uhr auf`) e liga os dois tokens a `aufstehen`. Se houver ambiguidade, o autor desambigua no YAML com `{auf|aufstehen}`.
- **Conjugação automática:** `conj: weak` gera as formas regulares do verbo fraco (presente, particípio, Präteritum, imperativo; nos separáveis, também as formas juntas da oração subordinada, como *vorstellt*); `conj: strong` gera só *ich* e *ihr*, o resto vai em `forms`. `auto: false` desliga tudo e usa só `forms`.
- **`lemmaForm: false`:** o próprio lema não conta como forma no texto, quando o infinitivo colide com outra palavra (*gefallen* ≠ particípio de *fallen*; *meinen* ≠ possessivo). Quando a colisão é real (*gehört*: *hören* ou *gehören*), o autor desambigua com `{gehört|hören}`.
- **Chunks** (`es gibt`, `wie geht's`, `ich hätte gern`) contam como uma unidade.
- **Compostos** novos (`Schlüsselbund`) precisam estar no léxico; o campo `parts: [Schlüssel, Bund]` deixa a dica de nível 2 sugerir a decomposição.
- **Nomes próprios e números:** marcados no texto com `@Name` e reconhecidos automaticamente; não contam na cobertura.

### 4.2 Vocabulário inicial (`pack.yaml → seed`)

Palavras que **não contam como novas** no capítulo 1:

- internacionalismos: *Hotel, Taxi, Kaffee, Pizza, Bus, Telefon, Internet, okay, hallo*
- números escritos com algarismos (`7`, `12:30`) e nomes próprios (`@Leipzig`): não contam na cobertura. Números por extenso (*sieben*) são lemas normais.
- **cognatos do inglês** (`cognate_en: true`: *Haus, Hand, Wasser, Name, gut, alt, neu, Bett, trinken*): conhecidos desde o início no perfil **`en`, que é o padrão** (o jogador sabe inglês). Existe também o perfil `base` (sem inglês), em que um cognato pode aparecer sem estar em `new_lemmas`, mas conta como palavra nova na cobertura. O linter roda nos dois perfis; o perfil `base` existe para manter o pacote reaproveitável.

### 4.3 Grafo de gramática (`grammar.yaml`)

Itens gramaticais têm id, nível, pré-requisitos e um **detector** usado pelo linter (sobre tokens já anotados com classe, caso e tempo verbal):

```yaml
- id: praesens_regular
  level: A1
  requires: []
- id: sein_haben
  level: A1
- id: v2_wortstellung
  level: A1
- id: akkusativ_artikel        # den/einen
  level: A1
  requires: [sein_haben]
- id: trennbare_verben
  level: A1
  requires: [praesens_regular, v2_wortstellung]
- id: modalverben              # können, möchten, müssen
  level: A1
- id: perfekt_haben
  level: A2
- id: perfekt_sein
  level: A2
  requires: [perfekt_haben]
- id: dativ_praepositionen
  level: A2
```

O compilador anota cada oração com os itens que ela usa. A anotação vem em parte do léxico (forma `den` → `akkusativ_artikel`; `aufgestanden` → `perfekt_sein`) e em parte de marcações manuais `[[g:item]]` quando a detecção é ambígua.

---

## 5. Modelo de progresso do jogador

### 5.1 Memória por lema e por item gramatical

```ts
interface ItemMemory {
  id: string;               // lema ou item gramatical
  exposures: number;        // vezes lido no texto
  contexts: Set<string>;    // ids de parágrafos/cenas distintos
  stability: number;        // dias até a lembrança cair para ~37% (e⁻¹)
  lastSeen: number;         // timestamp
  frictionLog: Friction[];  // dicas usadas, travadas na fala
  spokenOk: number;         // usos corretos na missão (fala ou digitação)
  spokenContexts: Set<string>;
}
```

`retention = exp(-(agora - lastSeen) / stability)`

**Eventos e efeitos** (valores iniciais, calibráveis em `cefr.ts`):

| Evento | Efeito |
|---|---|
| Passou pela palavra sem tocar | `exposures++`; estabilidade cresce pouco (×1,15) se `retention > 0,5` |
| Toque 1 (visual) | fricção baixa; estabilidade ×0,9 |
| Toque 2 (monolíngue) | fricção média; estabilidade ×0,75 |
| Segurar (tradução) | fricção alta; estabilidade ×0,5; **vai para a fila de reciclagem** |
| Usou certo na missão | `spokenOk++`; estabilidade ×1,6 |
| Travou / pediu ajuda na missão | fricção alta; vai para a fila de reciclagem |

### 5.2 Estados (derivados, nunca gravados)

| Estado | Condição |
|---|---|
| `unknown` | nunca encontrado |
| `seen` | encontrado, mas sem evidência de compreensão |
| `deduced` | após usar uma dica, passou sem tocar em ≥ 2 contextos novos, em exposições espaçadas (≥ 10 min); ou nunca precisou de dica e já apareceu em ≥ 3 contextos |
| `spoken` | `spokenOk ≥ 1` |
| `mastered` | `spokenOk ≥ 2` em contextos distintos **e** `retention ≥ 0,85` **e** sem fricção nas últimas 3 exposições |

Como `retention` cai com o tempo, uma palavra `mastered` pode voltar a `spoken`. É isso que alimenta a reciclagem.

**Fricção:** cada evento atualiza `friction = friction × 0,7 + peso` (passar = 0, toque 1 = 1, toque 2 = 2, segurar = 4, travar na fala = 4). A estabilidade só cresce, e a fricção só diminui, com exposições espaçadas (≥ 10 min desde a última), para que reler o mesmo parágrafo ou reencontrar a palavra logo em seguida não infle a memória.

> Observação honesta: "passou sem tocar" é um indício, não uma prova de compreensão. Por isso `mastered` exige produção (fala ou digitação).

---

## 6. Linter (`/src/engine/linter`)

Uma única implementação, usada por **`lint-pack.ts`** (build), pela **validação de microcenas geradas** e pela **validação de cada fala do NPC**.

### 6.1 Regras para capítulos (build)

| # | Regra | Severidade |
|---|---|---|
| L1 | Toda forma está no léxico (o compilador já garante) | erro |
| L2 | Cobertura do capítulo, **por caminho**, ≥ meta (tabela abaixo). Cobertura = 1 − (primeiras ocorrências de lemas novos ÷ palavras), excluindo nomes e números: depois da primeira ocorrência (com dica), a palavra conta como introduzida | erro |
| L3 | Todo lema em `new_lemmas` aparece ≥ 3 vezes no capítulo, em ≥ 2 parágrafos diferentes | erro |
| L4 | Nenhum lema novo **fora** de `new_lemmas` | erro |
| L5 | Todo lema novo tem as três dicas | erro |
| L6 | `hints.mono` só usa lemas conhecidos até aquele capítulo (anteriores + `new_lemmas` do próprio capítulo) ou símbolos/emoji | erro |
| L7 | Itens gramaticais usados ⊆ liberados até o capítulo + `new_grammar`. Além das marcas no léxico, o anotador detecta construções com `werden`: werden + infinitivo no fim da oração = `futur1`; werden + particípio = `passiv_praesens` | erro |
| L8 | No máximo N lemas novos por capítulo (A1: 15) | erro |
| L9 | Orações com > X palavras (A1: 12) | aviso |
| L10 | **Ramos de escolha não introduzem lemas novos**: a primeira ocorrência de um lema novo tem de estar numa cena por onde passam todos os caminhos. O texto das escolhas só usa palavras já vistas | erro |
| L11 | Todos os caminhos do grafo de cenas são válidos (L2–L7 calculados por caminho) | erro |
| L12 | A missão (`starter_hints`, `success_criteria`) só usa lemas conhecidos ao fim do capítulo e o NPC existe (erro); avisa se nenhum critério usa um lema novo do capítulo | erro/aviso |
| L13 | Diálogo offline: existe; falas do NPC e a de reserva passam no `lintGenerated` com o vocabulário do fim do capítulo e sem palavras novas; opções dentro do limite de palavras; toda opção aponta para um nó existente; todo nó sem opções é final; há caminho até um final (erro). Avisa se nenhum caminho de opções cumpre todos os `success_criteria` | erro/aviso |
| L14 | Microcenas (`micro/*.yaml`): o capítulo `after` existe; o texto passa no `lintGenerated` com o vocabulário e a gramática do fim desse capítulo, sem palavras novas; todo lema de `lemmas` aparece no texto (erro). Avisa se tiver menos de 40 palavras | erro/aviso |
| S1–S4 | Estrutura: `goto`/`next` para cena inexistente, cena inalcançável, ciclo, cena sem saída que não é a final | erro |
| X1–X6 | Léxico: lema duplicado, base de separável ausente, forma ambígua, item gramatical inexistente, `seed`/`new_lemmas` fora do léxico, forma desconhecida ou ambígua no texto | erro/aviso |

**Meta de cobertura (L2) no A1:**

| Capítulo | 1 | 2 | 3 | 4 | 5+ |
|---|---|---|---|---|---|
| Cobertura mínima | 80% | 88% | 92% | 94% | 95% |

O capítulo 1 compensa a cobertura baixa com dica visual em todos os lemas e frases muito curtas. Um capítulo pode sobrescrever `limits.max_new` e `limits.min_coverage`; o linter aceita, mas emite aviso.

### 6.2 Regras para texto gerado em tempo de execução

`lintGenerated(text, playerState, chapterCtx) → { ok, unknownLemmas, grammarViolations, tooLong }`

- Formas desconhecidas para o léxico **reprovam**. A IA não pode inventar palavras que não existem no pacote.
- Até `cefr.newWordBudget` lemas fora do conhecido (A1: 1 por fala, 2 por missão) passam, mas viram **clicáveis com a escada de dicas**.
- Gramática não liberada reprova.
- Tamanho acima de `cefr.npcMaxWords` reprova.

---

## 7. Formato do capítulo

### 7.1 Fonte (`chapters/01_ankunft.yaml`)

```yaml
id: de_a1_ch01
cefr: A1
title: Die Ankunft
new_lemmas: [Zimmer, Schlüssel, Tisch, Bett, hier, groß, klein, wo, sein, ...]
new_grammar: [sein_haben, v2_wortstellung]
scenes:
  - id: sc01
    image: ch01/bahnhof.webp
    paragraphs:
      - "Das ist @Leipzig. Hier ist der Bahnhof."
      - "Ich bin @Ana. Ich bin hier. Leipzig ist groß."
    next: sc02
  - id: sc02
    paragraphs: [ ... ]
    choices:
      - text: "Ich nehme ein Taxi."
        goto: sc03a
        set: { taxi: true }
      - text: "Ich gehe."
        goto: sc03b
        affinity: { herr_kaya: +1 }
  - id: sc03a
    paragraphs: [ ... ]
    next: sc04            # os ramos se reencontram (diamante)
  - id: sc03b
    paragraphs: [ ... ]
    next: sc04
voice_mission:
  npc: frau_weber
  goal_pt: "Pergunte onde está a chave e diga se o quarto é grande ou pequeno."
  success_criteria:       # checados de forma determinística sobre a transcrição
    - any_lemma: [Schlüssel]
      and_any: [wo]
    - any_lemma: [groß, klein]
  max_turns: 4
  starter_hints: ["Wo ist …?", "Das Zimmer ist …"]
  offline_dialogue: ch01_weber   # id de um arquivo em dialogues/
```

Diálogo offline (`dialogues/ch01_weber.yaml`): nós com a fala do NPC e as opções do jogador. A `fallback` é a fala de reserva, usada quando o jogador diz algo que não casa com nenhuma opção ou quando a IA falha.

```yaml
id: ch01_weber
start: zimmer
fallback: "Ja? Ich bin hier, @Ana."
nodes:
  zimmer:
    npc: "Hallo, @Ana! Das ist das Zimmer. Und? Ist das Zimmer gut?"
    options:
      - { say: "Das Zimmer ist groß. Danke!", next: bett }
  ...
  ende:
    npc: "Gut, @Ana. Das Haus ist hier, und ich bin hier. Danke!"
    end: true
```

Os nomes próprios que a IA pode usar sem marcação ficam em `pack.yaml` (`names: [Ana, Leipzig, …]`).

### 7.2 Compilado (`compiled/de/de_a1_ch01.json`)

É gerado pelo `compile-pack.ts`: cada parágrafo é dividido em orações (unidade de áudio), e cada oração em tokens com `{ surface, lemma, isNew, grammar[] }`. As dicas ficam no léxico compilado, não repetidas nos tokens.

---

## 8. Leitura (Nature Method)

### 8.1 Áudio

- `npm run gen-audio` (`scripts/gen-audio.ts` + `scripts/synth_audio.py`) sintetiza no **build** com o Piper, offline e código aberto, e grava Opus (16 kbps, mono) em `public/audio/<pack>/` com um `manifest.json` (texto → arquivo). O áudio vai dentro do APK; não entra no git (o CI gera e guarda em cache).
- Vozes (CC0): `de-kerstin-low` (f: narração e NPCs mulheres) e `de-thorsten-low` (m: NPCs com `voice: m` em `npcs.yaml`).
- O que é pré-gerado, com o mesmo texto que a UI fala (`renderText`): cada oração dos capítulos, cada parágrafo das microcenas, cada fala dos diálogos offline (na voz do NPC), os lemas dos chunks e a frase de teste.
- Palavras soltas: **todas as formas do léxico**, nomes do pacote e números de 0 a 100, nas duas vozes. Como o linter só deixa passar formas do léxico, qualquer fala aprovada, inclusive as geradas pela IA, pode ser lida palavra por palavra (`src/voice/plan.ts`: fala inteira → frase por frase → palavra por palavra).
- Nos Ajustes o jogador escolhe o motor: vozes embutidas (padrão) ou um app de voz instalado no Android (ex.: Sherpa-ONNX TTS com voz alemã neural, offline). O plugin nativo `EngineTts` lista os motores (`TextToSpeech.getEngines()`) e fala com o escolhido; o motor escolhido lê tudo, inclusive as falas da IA.
- Teste: toda oração e fala offline tem áudio inteiro; toda forma do léxico tem áudio nas duas vozes.
- Velocidade padrão por nível (`cefr.ttsRate`), botão de 0,75× e destaque da oração em reprodução.

### 8.2 Escada de dedução (por **ocorrência** de palavra)

| Gesto | Mostra | Registra |
|---|---|---|
| Toque 1 | emoji/ícone + frase-exemplo já conhecida (ou destaque na ilustração, se houver hotspot) | fricção baixa |
| Toque 2 | definição monolíngue (`hints.mono`) e, em compostos, a decomposição | fricção média |
| Segurar (≥ 350 ms) | tradução pt-BR enquanto estiver pressionado | fricção alta + reciclagem |

Detalhes de implementação no celular: `user-select: none` e `-webkit-touch-callout: none` no texto, `contextmenu` bloqueado, distinguir toque × arraste × segurar com limite de movimento (10 px), vibração curta ao abrir a tradução.

### 8.3 Escolhas

Botões com frases curtas em alemão (só vocabulário conhecido), gravando flags e afinidade. Não existe resposta errada.

---

## 9. Missão de conversa

### 9.1 Modos

- **Voz** (segurar para falar). O NPC responde com TTS.
- **Digitado**: mesmo fluxo, com teclado. **É o modo recomendado para treinar gênero e caso** (ver 9.4).
- **Offline**: diálogo ramificado pré-escrito; o jogador fala ou digita a opção, e o app compara por similaridade de lemas.

### 9.2 Loop

```
jogador (STT ou texto)
  → engine: lematiza a fala, marca lemas usados, checa success_criteria
  → ai: monta o prompt (persona, objetivo, estado, lemas permitidos, regras)
  → LLM gera a fala do NPC (JSON: { reply, recast?, goal_progress })
  → engine.lintGenerated(reply)
       reprovou → regenera com o motivo (até 2×) → senão, fala pré-escrita de fallback do NPC
  → TTS + transcrição (oculta ou visível conforme o nível), com palavras clicáveis
```

- A latência esperada é de 1,5 a 3 s; a UI mostra o NPC "pensando" (animação), e não um carregamento.
- **Recasting:** o prompt exige que, se o jogador errar, o NPC repita a forma certa dentro da própria fala, sem explicar. O campo `recast` registra o que foi corrigido, para o Caderno de Campo.
- **Botões:** "Mais devagar" (repete com `rate` menor), "Não entendi" (o NPC reformula mais curto; vale como fricção), "Transcrição", e no A1 os `starter_hints`.

### 9.3 Prompt

Partes do prompt de sistema:

- persona do NPC (`npcs.yaml`), cena, estado do mundo (flags) e objetivo
- **lemas permitidos** (`promptVocabulary`): no A1–A2, todas as formas, exatamente como podem ser escritas; no B1–B2, a lista de lemas em forma de dicionário (a IA flexiona) enquanto couber (até 1.500 lemas); acima disso, só os lemas dos últimos capítulos + nível. Os lemas novos do capítulo vão destacados como preferidos. O linter é a garantia real
- itens gramaticais liberados, com um exemplo de cada
- limite de palavras por fala; nunca quebrar o personagem; recasting; resposta em JSON

### 9.4 Limitação do STT (precisa aparecer na UI)

O reconhecedor de voz **normaliza** a fala: *der Zimmer* tende a virar *das Zimmer*. Por isso:

- No modo voz, o Caderno de Campo **não aponta erros de artigo ou terminação**; avalia vocabulário, objetivo, fluência (pausas, ajudas) e fraseado.
- No modo digitado, gênero, caso e conjugação **são** avaliados.

### 9.5 Caderno de Campo

Depois de "Encerrar", uma chamada de análise (ou uma heurística offline) produz:

- se o objetivo foi cumprido (determinístico, pelos `success_criteria`)
- no máximo 3 pontos: forma mais natural, recasts que aconteceram, palavra que você evitou ou trocou
- palavras promovidas (`spokenOk++`) e palavras que entraram na reciclagem

---

## 10. Reciclagem

- Entram na fila os itens com `friction ≥ 1,5` (um "segurar" já basta; três passagens limpas **espaçadas** tiram o item — reencontrar a palavra minutos depois, no mesmo capítulo, não conta). Prioridade = `friction × (1 − 0,5 × retention)`, para que uma palavra que acabou de travar já tenha prioridade antes do próximo capítulo.
- Antes do próximo capítulo, se houver ≥ 5 itens na fila, o app oferece uma **microcena opcional** de cerca de 1 minuto:
  1. **Pré-escrita:** `micro/*.yaml`, marcada com os lemas que cobre e com `after` (id do capítulo a partir do qual pode aparecer); o engine escolhe a que mais cobre a fila.
     ```yaml
     id: m03_einkauf
     after: de_a1_ch03
     lemmas: [brauchen, kaufen, es gibt, Brot, Käse]
     paragraphs:
       - "Ich brauche Brot, Käse und Eier. Es gibt einen Supermarkt dort."
     ```
  2. **Gerada:** se houver IA configurada, pede uma cena de 80 a 150 palavras com aqueles lemas → `lintGenerated` → regenera até 2× → senão, usa a pré-escrita.
- A oferta aparece ao abrir um capítulo novo, no máximo uma vez a cada 12 h (lida ou pulada).
- Chunks podem ter variantes de ordem (`variants: [[gibt, es]]`), para a inversão V2 (*Wo gibt es…?*).
- Os lemas da fila também ganham prioridade como `starter_hints` e como palavras a reciclar no prompt das próximas missões.
- Um capítulo pode ter várias microcenas pré-escritas (`NN_nome.yaml`, `NN_nome_b.yaml`…). `npm run lemma-usage -- [--max N] [--from C]` lista, por capítulo, os lemas que aparecem no máximo N vezes depois do capítulo em que entram (capítulos seguintes + microcenas); é o guia para escrever microcenas de reciclagem, priorizando as palavras mais frequentes.

### 10.1 Flashcards (revisão espaçada)

- Tela **Revisar palavras** (cartão no início com o número de cartões do dia). Sessões de até 20 cartões.
- Entra na fila todo lema já encontrado com `retention < 0,85` (curva do esquecimento, §5) ou `friction ≥ 1,5`. Prioridade = `(1 − retention) + 0,15 × friction`.
- Frente: a palavra (com artigo), o áudio e uma frase **do próprio livro** com a palavra destacada (recordação no contexto; nunca de um capítulo ainda não lido). Verso: dica visual, monolíngue, tradução e mais exemplos.
- Autoavaliação em 4 botões — Esqueci / Difícil / Lembrei / Fácil — que mostram o próximo intervalo. Evento `review` no engine:
  - Esqueci: `stability × 0,5`, `friction + 4` (volta logo, e também na microcena).
  - Demais: `stability × (1 + (fator − 1) × max(0,2; 1 − retention))`, fatores 1,3 / 2,2 / 3,2. Lembrar quando a memória já estava caindo rende mais (efeito do espaçamento); revisar cedo demais rende pouco.
  - Próximo intervalo = `−stability × ln(0,85)` dias.
- A revisão não conta como exposição nova: o que leva a palavra a "dominada" continua sendo encontrá-la lendo.

### 10.2 Vocabulário até o B2

- `npm run vocab-audit -- <lista>` mede a cobertura do pacote contra uma lista de frequência do alemão falado (ex.: FrequencyWords `de_50k`, CC-BY-SA, fora do repositório) e lista as palavras frequentes que faltam.
- Situação na v0.15 (662 lemas): 76 % dos tokens falados; 84 % das 500 formas mais comuns, 68 % das 1000, 48 % das 2000.
- Situação na v0.17 (1.604 lemas, 5.557 formas): 85 % dos tokens falados; 95 % das 500 formas mais comuns, 91 % das 1000, 82 % das 2000, 53 % das 5000.
- Situação na v0.18 (1.944 lemas, 6.653 formas): 86 % dos tokens falados; 95 % das 500 formas mais comuns, 92 % das 1000, 85 % das 2000, 57 % das 5000.
- Situação na v0.19 (2.283 lemas, 7.798 formas): 86,7 % dos tokens falados; 95 % das 500 formas mais comuns, 92 % das 1000, 86 % das 2000.
- Situação na v0.20 (2.688 lemas, 9.121 formas): 87,7 % dos tokens falados; 96 % das 500 formas mais comuns, 93 % das 1000, 87 % das 2000, 67 % das 5000.
- Situação na v0.21 (3.090 lemas, 10.415 formas): 88,2 % dos tokens falados; 96 % das 500 formas mais comuns, 93 % das 1000, 88 % das 2000, 69 % das 5000.
- Situação na v0.22 (3.515 lemas, 11.660 formas): 88,6 % dos tokens falados; 96 % das 500 formas mais comuns, 93 % das 1000, 88 % das 2000, 72 % das 5000. A meta de ~3.500 lemas (B2) foi alcançada.
- Meta: B1 ≈ 1.500–2.000 lemas, B2 ≈ 3.000–4.000. Com a cobertura exigida no B2 (97 %), cada palavra nova pede ~33 palavras de texto. Desde a v0.16 os capítulos B2 são longos (~4.000 palavras, 10–14 cenas) e ensinam até 120 lemas cada; a meta de ~3.500 lemas foi alcançada na v0.22; daqui em diante o foco é reciclar (leitura extra da IA, flashcards) e cobrir lacunas pontuais do `vocab-audit`.
- Por isso o vocabulário cresce em três frentes: (1) capítulos B2 escolhidos pelas lacunas do `vocab-audit` (30–40 lemas cada, priorizando as palavras mais frequentes que faltam); (2) formas novas de lemas já conhecidos (contrações, imperativos, flexões), que não custam cobertura; (3) leitura extra gerada pela IA (`lintGenerated`) para reciclar.

---

## 11. Parâmetros por nível (`cefr.ts`)

| Parâmetro | A1 | A2 | B1 | B2 | C1 | C2 |
|---|---|---|---|---|---|---|
| `ttsRate` | 0,78 | 0,88 | 0,95 | 1,0 | 1,05 | 1,1 |
| Lemas novos por capítulo | ≤ 15 | ≤ 20 | ≤ 60 | ≤ 120 | ≤ 160* | ≤ 200* |
| Cobertura mínima | 80 → 95% | 95% | 96% | 97% | 98% | 98% |
| Palavras por oração (aviso) | 12 | 16 | 22 | 30 | — | — |
| Palavras por fala do NPC | 12 | 22 | 40 | 60 | 90 | — |
| Palavras novas por missão | 2 | 3 | 5 | 8 | livre | livre |
| Turnos da missão | 2–4 | 4–6 | 6–10 | 8–14 | livre | livre |
| Transcrição do NPC | visível | oculta (botão) | oculta | oculta | oculta | oculta |
| `starter_hints` | sim | sim | não | não | não | não |
| Lista no prompt | todas as formas | todas as formas | lemas | lemas | lemas recentes | — |

\* continua controlado pela cobertura mínima.

---

## 12. Plano de fases

Cada fase termina com **critério de pronto verificável**. Só passamos para a seguinte depois de validar.

### Fase 1: Fundação e engine (sem UI)

- Repositório novo: Vite + TS + React + Tailwind + Vitest + Dexie (instalados, ainda sem uso), ESLint, CI rodando `test` + `lint-pack`.
- `/src/engine`: tipos, léxico (formas, separáveis, chunks), grafo de gramática, modelo de memória (§5), linter (§6) e máquina de estados narrativa (cenas, escolhas, flags, enumeração de caminhos).
- `scripts/compile-pack.ts` e `scripts/lint-pack.ts`.
- Pacote de teste mínimo (um capítulo-brinquedo) e testes cobrindo: separáveis, chunks, L1–L13, ramos em diamante, transições de estado e decaimento.

**Pronto quando:** `npm test` e `npm run lint-pack` passam; um capítulo com erro proposital falha com mensagem clara (arquivo, cena, oração, regra).

### Fase 2: Leitor + capítulos 1–2 + APK

- Capítulos 1 e 2 do arco (§13), léxico e gramática correspondentes, aprovados no linter.
- Leitor com escada de dedução, escolhas, progresso no IndexedDB e painel de estados do grafo.
- Áudio por oração (TTS do sistema; `gen-audio.ts` se já der).
- Capacitor + workflow de APK **copiados do Datum**; export/import de progresso.

**Pronto quando:** você lê os capítulos 1 e 2 no celular, usa os três gestos, ouve cada oração e vê o grafo mudar.

### Fase 3: Missão de conversa

- `LLMProvider` portado do Datum; STT/TTS nativos; modo digitado; modo offline.
- Loop da §9 com `lintGenerated` validando cada fala; Caderno de Campo.
- Provedores: Anthropic (SDK oficial), Gemini, e OpenAI-compatíveis (OpenAI, Groq, OpenRouter, Mistral, DeepSeek, Ollama, outro). A chave fica só no aparelho e não entra no backup.
- Memória: ouvir o NPC = passagem; tocar = dica; "Não entendi" = dica nível 1 nos lemas da fala; cada lema dito pelo jogador = `spoken_ok` (contexto `<capítulo>/mission`).

**Pronto quando:** você completa a missão do capítulo 1 por voz **e** digitando, nenhuma fala do NPC fora do nível chega à tela (com o log de regenerações visível em modo debug), e o Caderno de Campo aparece no fim.

### Fase 4: Capítulos 3–5 + reciclagem

- Restante do arco A1 (§13); microcenas pré-escritas; microcenas geradas e validadas.
- `scripts/draft-chapter.ts`: rascunho por IA → revisão por um segundo modelo (gramática/naturalidade) → compile → lint → lista de revisão.

**Pronto quando:** o arco de 5 capítulos está jogável; forçar fricção em 5 palavras gera uma microcena aprovada pelo linter.

### Fase 5: Polimento e métricas

- Tela de métricas pessoais (§14), ajustes finos de `cefr.ts`, PWA offline, backup.
- Planejamento do arco A2.

### Fase 6: Arco A2, capítulos 6–8

- Capítulos 6 (Wochenende), 7 (Reise nach Berlin) e 8 (Beim Arzt) com missões (Lena, Herr Braun, Frau Neumann) e diálogos offline.
- Perfekt com `haben`/`sein`, troca de vogal, dativo (mir, dir, Ihnen) e imperativo marcados nas formas do léxico.
- Transcrição do NPC oculta e dicas iniciais conforme `CEFR[nível]`; microcenas A2 depois de cada capítulo.

### Fase 7: Arco A2, capítulos 9–12

- Capítulos 9 (Wohnungssuche), 10 (Fest), 11 (Job) e 12 (Abschied) com missões (Herr Hoffmann, Frau Weber, Herr Kaya, Lena) e diálogos offline.
- Preposições com dativo, comparativo, Präteritum de `sein`/`haben`, `weil`; `werden` só para reconhecimento (sem item gramatical).
- O genitivo continua no B1 (`grammar.yaml`): o capítulo 11 ficou como revisão, sem genitivo.
- A missão do capítulo 12 é uma só (Lena); a despedida dos outros NPCs acontece no texto.

### Fase 8: Arco B1, capítulos 13–16

- Planejamento do B1 (§17) e itens gramaticais do nível em `grammar.yaml`.
- Capítulos 13 (Alltag), 14 (Nachbar), 15 (Amt) e 16 (Fahrrad) com missões (Frau Krüger, Herr Vogel, Frau Lindner, Herr Schmidt), diálogos offline e microcenas.
- Präteritum marcado nas formas dos verbos; `wenn`/`ob`, `zu` e as preposições de duas vias marcados no lema.
- A voz passiva ficou para depois: o capítulo 15 trata só do infinitivo com `zu`.

### Fase 9: Arco B1, capítulos 17–20

- Capítulos 17 (Besuch aus Warschau), 18 (Die Bewerbung), 19 (Heimweh) e 20 (Ein Jahr in Leipzig) com missões (Lena, Herr Becker, Frau Weber, Jonas), diálogos offline e microcenas.
- Konjunktiv II nas formas (`würde`, `hätte`, `wäre`, `könnte`); `denen` marca a oração relativa; `sich` marca os verbos reflexivos; `des`, `Jahres`, `Abends` marcam o genitivo.
- `futur1` passou a ser liberado no capítulo 12 (A2, reconhecimento), onde já aparecia; o capítulo 20 o pratica na missão (ver Fase 10).

### Fase 10: Prompt do B1 e construções com werden

- Prompt do NPC no B1: em vez de só "vocabulário do nível", vai a lista de lemas conhecidos e os lemas novos do capítulo (`promptVocabulary`). O A2 voltou a receber todas as formas (o capítulo 12 passava de 800 e caía no modo vago).
- Prompt sem frases fixas do A1 ("acabou de chegar", "nada de passado") e sem linha de dicas vazia.
- O anotador detecta werden + infinitivo (`futur1`) e werden + particípio (`passiv_praesens`) pela posição no fim da oração; `futur1` foi para o A2.

### Fase 11: Arco B2, capítulos 21–24

- Planejamento do B2 (§18) e itens gramaticais do nível em `grammar.yaml`.
- Detecção também de `wurde` + particípio, `hatte`/`war` + particípio e `hätte`/`wäre` + particípio.
- Capítulos 21 (Der Auftrag), 22 (Das Unwetter), 23 (Zu Hause in Recife) e 24 (Der Streit) com missões, diálogos offline e microcenas.

### Fase 12: Vocabulário do dia a dia (capítulos 25–26)

- Dois capítulos só de situações cotidianas, em forma de diálogo, para as palavras básicas que faltavam: mehr, nichts, etwas, natürlich, wirklich, alle, unser, ander, wer, richtig, falsch, doch, mal, gleich, denn, niemand, holen, bezahlen, Frage, Essen, Frühstück (cap. 25); dass, sie, lang, Leute, da, also, eigentlich, egal, wenig, fast, sofort, bestimmt, gerade, einmal, keine Ahnung, glauben, Müll, Stock (cap. 26).
- `Frage`, `Essen` e `sie` viraram lemas próprios; os poucos usos anteriores foram reescritos.
- Imperativos comuns: sag, bring, erzähl.

### Fase 13: Vozes embutidas

- Áudio pré-gerado com o Piper no build (§8.1), tocado de arquivos locais: funciona sem internet e sem voz do Google.
- NPCs homens com voz masculina; falas da IA lidas palavra por palavra com as mesmas vozes.
- Opção nos Ajustes para usar a voz do sistema no que faltar (desligada por padrão).

### Fase 14: Motor de voz à escolha e novo visual

- Ajustes → Voz: vozes embutidas ou qualquer motor de TTS do Android (Sherpa-ONNX, RHVoice...), pelo plugin nativo `EngineTts`; botão para os ajustes de voz do Android.
- Identidade: logo (um W em forma de estrada que chega a um ponto), ícone do app e tela de abertura; fontes Literata (leitura) e Inter (interface), embutidas.
- Layout respeita as barras do Android (tela inteira), barras de topo e de baixo fixas, ícones em SVG no lugar de emojis, colunas que se ajustam a celular, tablet e desktop.

### Fase 15: Revisão, escuta contínua e mais vocabulário

- Flashcards com repetição espaçada (§10.1) e evento `review` no modelo de memória.
- Escuta contínua: **Ouvir tudo** na leitura e na microcena (frase a frase, com a frase atual destacada e seguida na tela); **Ouvir conversa** na missão (cada fala na voz de quem fala) e 🔊 em cada fala.
- `vocab-audit` (§10.2) e capítulos 27 (*Bei Familie Yilmaz*: família, números, *geben/mögen/tun*) e 28 (*Das Fahrrad ist weg*: *lassen, zurück, jemand, durch, gegen, zwischen, bevor, während*…), com +77 lemas de alta frequência e formas novas (imperativos, *zum/zur/ins*).

### Fase 16: Rumo ao B2 (capítulos longos)

- Limites de lemas novos maiores no B1/B2 (§11): o capítulo continua preso à cobertura mínima de 97 %, então mais lemas pedem mais texto.
- Capítulos 29 (*Der Unfall*: corpo, saúde, conectores), 30 (*Jonas zieht um*: casa, móveis, mudança), 31 (*Das Projekt*: trabalho, decisões, *trotz/statt/wegen, entweder…oder, weder…noch*), 32 (*Das Geheimnis im Haus*: partículas e verbos de altíssima frequência — *nun, gar, überhaupt, bloß, euch, lieben, laufen, bitten*) e 33 (*Die Hochzeit*: relações, sentimentos, *worüber/wofür/wozu*), cada um com NPC, diálogo offline e microcena.
- Conjugação automática dos verbos fracos (`conj`), formas juntas dos separáveis e `lemmaForm: false` (§4.1); formas que faltavam em verbos básicos (*solltest, vergiss, hilf, sei, wüsste…*).
- Resultado: 662 → 1.295 lemas; 76 % → 83 % dos tokens do alemão falado (§10.2).

### Fase 17: B2 — sociedade, crime e economia

- Capítulos 34 (*Wir sind das Volk*: política, Estado, história de 1989 — *Regierung, Gesetz, Freiheit, Wahl, Grenze, deren/dessen*), 35 (*Der alte Fall*: um crime de 1978 investigado com o avô do Jonas — *Mord, Täter, Akte, herausfinden, normalerweise, längst*) e 36 (*Das Café in Gefahr*: crise no café — *Umsatz, Kredit, Konkurrenz, investieren, jedoch, dennoch, immerhin*), cada um com ~100 lemas, NPC (`grossvater`, `beraterin`), diálogo offline e microcena.
- Resultado: 1.295 → 1.604 lemas; 83 % → 85 % dos tokens do alemão falado (§10.2).

### Fase 18: B2 — natureza, mídia, segurança digital e história

- Capítulos 37 (*Das Gewitter*: trilha na Suíça Saxônica, tempestade e resgate — *Blitz, Donner, Hütte, Stall, Ofen, Kälte, riechen, wachsen*), 38 (*Der Drehtag*: filmagem de um *Tatort* no café — *Szene, Regisseur, Publikum, Bühne, aufnehmen, wiederholen, flüstern*), 39 (*Der Anruf*: o golpe do falso neto e um curso de segurança digital — *Betrug, Überweisung, Passwort, löschen, speichern, behaupten, angeblich*) e 40 (*Die Burg*: a condessa Cosel na Burg Stolpen e uma festa medieval — *König, Macht, Verrat, Flucht, Gefangene, vergeben, beschützen, Mittelalter*), cada um com NPC (`bauer`, `schauspielerin`, `kommissarin`, `burgfuehrerin`), diálogo offline e microcena.
- O particípio dos verbos fracos com trema no radical sai certo (*geschämt*, não *geschämet*).
- Resultado: 1.604 → 1.944 lemas; 85 % → 86 % dos tokens do alemão falado e 82 % → 85 % das 2000 formas mais comuns (§10.2).

### Fase 19: B2 — trabalho, saúde, justiça e viagem

- Capítulos 41 (*Die Kündigung*: automação, greve, requalificação e entrevista de emprego — *Roboter, Gewerkschaft, Umschulung, Vorstellungsgespräch, je… desto*), 42 (*Die Diagnose*: câncer do avô Werner, cirurgia, quimioterapia e luto — *Behandlung, Operation, Nebenwirkung, Beerdigung, Trauer*), 43 (*Der Prozess*: julgamento da quadrilha do golpe — *Anklage, Urteil, Bewährung, verteidigen, Gerechtigkeit*) e 44 (*Die Insel*: férias em Rügen e Hiddensee — *Küste, Fähre, Leuchtturm, segeln, Nebel, verirren*), com NPCs `personalchefin` e `kapitaen`.
- Lemas que vinham sendo adiados por falta de ocasião (*dritte, vorne, dazu, Kasse, bereit, neun, herein, Nähe, herum, darin, drinnen, passen, Folge, halt, Mittag, bauen*) foram finalmente ensinados; comparativos e superlativos comuns (*älter, jünger, größte, schlimmste…*) viraram formas dos adjetivos.
- Resultado: 1.944 → 2.283 lemas; 86 % → 86,7 % dos tokens do alemão falado (§10.2).

### Fase 20: B2 — música, esporte, relações e ciência

- Capítulos 45 (*Das Konzert*: a banda de Jonas, a orquestra do Gewandhaus, a Thomaskirche e o festival — *Orchester, Lampenfieber, Zugabe, auftreten, komponieren*), 46 (*Der Marathon*: treino, dieta, lesão e a maratona de Leipzig pelo avô Werner — *Training, Ausdauer, Krampf, durchhalten, anfeuern*), 47 (*Die Trennung*: a separação dos vizinhos Kaya, a filha Mia some, ciúme e reconciliação — *Scheidung, Sorgerecht, Eifersucht, Missverständnis, versöhnen*) e 48 (*Das Labor*: a turma de Lukas num instituto de pesquisa do clima — *Forschung, Gletscher, Meeresspiegel, Prognose, nachhaltig*), com NPCs `dirigentin`, `trainerin` e `forscherin`.
- Além do tema, cada capítulo ensina palavras de alta frequência que faltavam: advérbios (*absolut, dauernd, neulich, heutzutage, ausgerechnet, einerseits/andererseits*), pronomes interrogativos (*weshalb, womit, wovon, woran*), partículas de direção (*hin, her, ab, fort, heraus, hinaus, dahin*), verbos comuns (*bieten, wirken, erscheinen, vermeiden, zwingen, erfüllen, verursachen, existieren, klappen*) e adjetivos (*großzügig, vernünftig, notwendig, sinnlos, komplex, extrem*).
- Verbos separáveis muito usados nos capítulos antigos de forma separada (*zurückkommen, aufmachen, ausgehen, kennenlernen*) ficaram de fora do léxico para não quebrar o texto já existente; *streiten* passou a ser ensinado no capítulo 33, onde já aparecia.
- Continuidade: o baterista adulto da banda se chama Timo (Emre é o filho de 5 anos dos vizinhos Yilmaz) e Lena, casada com Felix desde o capítulo 33, conta do primeiro casamento na Polônia.
- Resultado: 2.283 → 2.688 lemas; 86,7 % → 87,7 % dos tokens do alemão falado e 86 % → 87 % das 2000 formas mais comuns (§10.2).

### Fase 21: B2 — arte, herança, política e viagem

- Capítulos 49 (*Die Fälschung*: o retrato herdado de Frau Weber é uma falsificação; a pintora Nele, o sobrinho Dirk e o leilão — *Gemälde, Gutachten, Fälschung, versteigern, bestechen*), 50 (*Das Erbe*: a morte do avô Werner, o testamento e o sítio da família no Erzgebirge, com a história da RDA — *Testament, Pflichtteil, Enteignung, Genossenschaft, renovieren*), 51 (*Der Wahlkampf*: o vizinho Murat Yilmaz se candidata à câmara municipal; ódio, boatos e a eleição — *kandidieren, Wahllokal, Stimmzettel, Hetze, Koalition*) e 52 (*Wien*: café vienense, Hofburg, Stephansdom, alemão da Áustria e o pedido de casamento na roda-gigante — *Kaffeehaus, Monarchie, Dialekt, Heiratsantrag, Walzer*), com NPCs `kunsthistorikerin`, `notarin`, `kandidat` e `reisefuehrerin`.
- Também entraram palavras básicas que ainda faltavam e apareceram no `vocab-audit` ou no texto: *behalten, Verkäufer, Wurst, Zitrone, Soße, Nachtisch, Scheibe, Großeltern, Kreis, Schachtel, Keks, braten, spazieren, winken, Sitzung, Kreuz, Taschentuch, Gymnasium*.
- Colisões de maiúscula/minúscula (substantivo × verbo: *Ruf/ruf, Glaube/glauben, Träume/träume, Erbe/erbe, Ernte/ernte*) foram resolvidas tirando o substantivo ou listando as formas do verbo à mão (`auto: false`).
- Lemas planejados e adiados por limite de 120 por capítulo (*Sehenswürdigkeit, Kathedrale, Rezeption, Bundesland, Romantik, Jahrzehnt, Sinfonie…*) ficam para os próximos capítulos.
- Resultado: 2.688 → 3.090 lemas; 87,7 % → 88,2 % dos tokens do alemão falado e 87 % → 88 % das 2000 formas mais comuns (§10.2).

### Fase 22: B2 — prova, casamento e Recife

- Capítulos 53 (*Der Pass*: a naturalização de Ana, o teste de cidadania, Ramadã, Stolpersteine e a cerimônia no Rathaus — *Einbürgerung, Staatsangehörigkeit, Ausländerbehörde, Konfession, deportieren*), 54 (*Die Prüfung*: o curso preparatório e a prova B2 com Herr Petersen; conectores, Konjunktiv, Passiv e argumentação — *hingegen, zudem, folglich, angesichts, Erörterung, Stellungnahme, abwägen*), 55 (*Die Hochzeit*: Polterabend, temporal e falta de luz na véspera, Standesamt, casamento ecumênico e festa na Scheune — *Trauung, Trauzeuge, Polterabend, Scherbe, Doppelname, Stromausfall, anstoßen*) e 56 (*Recife*: a lua de mel no Brasil, com Jonas no papel de estrangeiro; recife, tubarões, colônia, escravidão, ditadura militar, desigualdade e o sertão da avó Dalva — *Ebbe, Flut, Sklaverei, Ungleichheit, Trockenheit, feilschen*), com NPCs `sachbearbeiterin`, `pruefer` e `fischer` (Lena volta como NPC no capítulo 55).
- Entraram também palavras frequentes que o `vocab-audit` apontava: *erstens/zweitens/drittens, innen, außen, daheim, einst, umso, soweit, keinerlei, empfangen, beschließen, verbergen, übersehen, betreten, liefern, bewahren, Bereich, Position, Öffentlichkeit, Einstellung, Bedingung, Angelegenheit, Vergleich, Lektion, Belohnung*.
- Novas colisões evitadas: *Waren* (plural de *Ware*) × *waren* (sein); *Daten* (plural de *Datum*) × *Daten*; *einzig* × *einzige*; *entspannt/entfernt* (adjetivos já existentes) × *entspannen/entfernen*, que ficaram com formas listadas à mão (`auto: false`). *Vogel* no singular continua fora do léxico.
- Resultado: 3.090 → 3.515 lemas; 88,2 % → 88,6 % dos tokens do alemão falado e 69 % → 72 % das 5000 formas mais comuns (§10.2).

### Fase 23: Reciclagem dos lemas B2

- Com a meta de ~3.500 lemas alcançada, o foco passou a ser fazer as palavras voltarem. O script `lemma-usage` (§10) mostrou que 1.442 lemas nunca reapareciam depois do capítulo em que eram ensinados — quase todos dos capítulos 34–56, cujos textos são longos e muito temáticos.
- 68 microcenas novas (de 56 para 124), em três rodadas, para os capítulos 29–56: cada uma retoma 7–13 lemas ainda não reciclados, escolhidos pela frequência no alemão falado, numa cena curta com os personagens daquele momento da história (Frau Lorenz depois do golpe, Werner na terapia, Marek no emprego novo, Ahmed antes da primeira aula…). Todas têm `after` no próprio capítulo, então só usam palavras já conhecidas ali.
- O capítulo 55 passou a se chamar *Unsere Hochzeit*, para não repetir o título do capítulo 33.
- Resultado: 1.442 → 755 lemas sem nenhuma ocorrência depois do capítulo de origem.

### Fase 24: Ilustrações procedurais

- Nenhuma cena tinha imagem: o campo `image` existia nos capítulos, mas não havia arquivos. Em vez de gerar ou encomendar ~460 imagens, as ilustrações agora são **desenhadas em código** (SVG) em `src/art/` — TypeScript puro, sem DOM, determinístico (mesma cena = mesma imagem).
- Estrutura: `core.ts` (RNG com semente, cores, montagem do SVG), `parts.ts` (céu, sol/lua, nuvens, morros, prédios, árvores, pessoas, clima), `props.ts` (objetos: bolo, flores, celular, bicicleta, ambulância, barco…), `settings.ts` (46 cenários: rua de Leipzig, praça, estação, parque, montanha com pilares de arenito, costa, lago, aldeia, castelo, mercado, prefeitura, maratona, aeroporto, avião, Recife, sertão, Viena, observatório, fábrica; interiores de casa, cozinha, quarto, café, escritório, sala de aula, hospital, repartição, tribunal, igreja, Gewandhaus, palco, laboratório, galeria, trem, escada do prédio, festa no celeiro, baile, sótão, escrivaninha, oficina, biblioteca, restaurante).
- Cada cena tem uma especificação: cenário, hora (manhã/dia/fim de tarde/noite), clima (limpo/nublado/chuva/neve/tempestade/neblina), estação, número de pessoas e objetos. `infer.ts` deduz tudo do nome da imagem e dos lemas da cena; `scenes.ts` guarda as correções manuais, numa notação curta (`"coast dusk fog n=2 +lighthouse"`). Todas as 462 cenas foram revisadas numa folha de contato.
- Paleta quente do app (papel, verde da marca, âmbar), luz e névoa por hora do dia, espelhamento aleatório para variar cenas parecidas. A imagem aparece no topo de cada cena no leitor (`<img>` com data URL, em cache).
- Testes: toda cena gera SVG válido e estável; todo cenário funciona em qualquer hora/clima; as correções só usam chaves e tokens válidos.
- Leitor: o botão flutuante "Ouvir tudo" não cobre mais o botão "Weiter" no fim da cena.

### Fase 25: Abas e sessão diária guiada

Início do redesign "Wortweg 2.0". O conteúdo já era forte; faltava o ciclo diário em volta dele (prática espaçada e intercalada, constância, metas visíveis).

- **Quatro abas** fixas embaixo: **Hoje**, **História**, **Praticar**, **Você**. Voltar de uma tela leva à aba de origem; no Android, o botão voltar leva a Hoje e, de Hoje, fecha o app.
- **Hoje**: a sessão do dia, montada pelo motor (`engine/progress/daily.ts`, puro): 1) revisar os cartões vencidos (até a meta), 2) ler cenas da história (meta de cenas), 3) conversar se houver missão pendente de um capítulo recente (até 3 capítulos para trás). O que já foi feito no dia conta; a meta não encolhe no meio do dia. Anel com o progresso ponderado pelo tempo estimado de cada etapa, semana de segunda a domingo com os dias estudados e sequência de dias. Um botão só: "Começar"/"Continuar sessão" leva à primeira etapa pendente.
- **História**: capa ilustrada de cada capítulo (primeira ilustração do caminho, desenhada só quando entra na tela), destaque do próximo capítulo e, nos capítulos lidos, quanto do vocabulário novo já é entendido (estado ≥ deduzido).
- **Praticar**: revisão, microcena de reciclagem (agora também sob demanda) e a lista de conversas (pendentes primeiro).
- **Você**: números principais, distribuição dos estados, sequência e dias de estudo, metas diárias ajustáveis (cenas: 1/2/3/5; cartões: 10/20/30/50), estatísticas e ajustes.
- Telemetria: cada cartão revisado vira um registro `review` no log local; cenas, revisões, missões cumpridas e capítulos concluídos contam como dia de estudo.

### Próximas fases do redesign

| Fase | Entrega | Princípio |
|---|---|---|
| 26 | **Revisão ativa**: lacuna em frase do livro (digitar), artigo, plural, ouvir e escrever (ditado), reconhecer pelo áudio; tipos misturados; a nota vem do acerto, não da autoavaliação | evocação ativa, dificuldade desejável, intercalação |
| 27 | **Leitor 2.0**: gênero em cor discreta (der/die/das), modo "ouvir primeiro" (texto escondido até o fim do áudio), 1–2 perguntas de compreensão em alemão no fim da cena, palavra tocada destacada na ilustração | dupla codificação, escuta antes da leitura, verificação de compreensão |
| 28 | **Padrões**: cada item de `grammar.yaml` vira um cartão descoberto a partir de frases já lidas (exemplos → regra), com exercícios curtos | aprendizado indutivo, foco na forma dentro do significado |
| 29 | **Produção**: recontar a cena em voz alta ou por escrito, com correção (IA quando houver; senão, checagem de palavras-chave) e "shadowing" frase a frase | hipótese de output, fala com feedback |
| 30 | **Metas e simulados**: "consigo…" por capítulo (can-do), simulados de fim de arco nas quatro habilidades (Lesen, Hören, Schreiben, Sprechen) no formato Goethe/telc | metas de domínio, prática de recuperação |

Ideias complementares (sem fase ainda): modo mãos livres (áudio contínuo com pausas para repetir), notificação diária no horário escolhido, "palavra perdida" (cartão do que você traduziu na leitura entra na próxima sessão), diário em alemão de 2–3 frases com correção, coleções por tema (Wortfelder) geradas do léxico, modo noturno.

---

## 13. Arco do MVP: "Fünf Tage in Leipzig" (A1)

Ana (a jogadora; o nome pode ser trocado) chega a Leipzig para um curso de 3 meses e aluga um quarto na casa da Frau Weber.

| Cap. | Título | Gramática nova | Campo lexical | Missão (NPC) |
|---|---|---|---|---|
| 1 | Die Ankunft | `sein`, V2, artigos no nominativo | estação, rua, casa, quarto, objetos (grande/pequeno) | **Frau Weber**: perguntar onde está a chave; dizer como é o quarto |
| 2 | Das Café | presente regular, `möchten`, acusativo (`einen`) | comida, bebida, números, preço | **Kellner Jonas**: pedir algo e pagar |
| 3 | Der Supermarkt | `haben`, plural, `es gibt` | compras, quantidades, cores | **Herr Kaya** (vizinho): pedir ajuda para encontrar produtos |
| 4 | Der Kurs | verbos separáveis, horário | rotina, horas, dias | **Lena** (colega): combinar um horário para estudar juntas |
| 5 | Das Problem | `können`, `müssen`, negação (`nicht`/`kein`) | casa: aquecimento, água, internet | **Frau Weber**: explicar que o aquecimento não funciona e combinar a solução |

Cada capítulo: 3 a 5 cenas, 400 a 600 palavras, ≤ 15 lemas novos, 1 a 2 pontos de escolha em diamante.

---

## 14. Métricas pessoais

- Toques e "segurar" por capítulo (meta do capítulo 1: ≤ 3 "segurar")
- % do texto lido sem nenhum toque
- Missão: objetivo cumprido, turnos, quantas vezes usou "Não entendi", regenerações do NPC (qualidade da IA)
- Distribuição de estados do grafo ao longo do tempo
- Retenção média dos lemas `mastered`

---

Onde ver: aba **Você** → Estatísticas detalhadas. As métricas vêm da telemetria local (`log` no IndexedDB); os estados do grafo ganham uma foto por dia, gravada ao abrir o app.

### 14.1 Calibração de `cefr.ts`

Os parâmetros do A1 ficam como estão até haver dados de uso real (pelo menos o arco inteiro lido e 5 missões). Sinais para ajustar:

| Sinal (métricas) | Ajuste |
|---|---|
| "Segurar" > 3 por capítulo de forma consistente | baixar `maxNewLemmas` ou subir a cobertura mínima do capítulo seguinte |
| Parágrafos sem toque > 90% em dois capítulos seguidos | subir `maxNewLemmas` (até 20) |
| Regenerações da IA > 1 por fala em média | revisar o prompt; se persistir, baixar `npcMaxWords` |
| "Não entendi" > 2 por missão | baixar `ttsRate` em 0,05 e `npcMaxWords` |

---

## 15. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Alemão gerado com erros e você ainda não consegue revisar | revisão por segundo modelo + lista de revisão; prioridade para frases simples; corrigir com o tempo |
| LLM desobedece o nível | `lintGenerated` + regeneração + fallback pré-escrito |
| STT normaliza os erros | modo digitado; Caderno de Campo honesto sobre o que avalia |
| Produção de imagens cara ou inconsistente | Ilustrações procedurais em SVG (`src/art/`, Fase 24): custo zero, estilo único, sem arquivos |
| Conteúdo vira gargalo | `draft-chapter.ts` desde a Fase 4; capítulos curtos |
| Projeto cresce demais | só o arco A1 de 5 capítulos até validar a métrica da §14 |

---

## 16. Arco A2: "Drei Monate in Leipzig" (planejamento)

Continua a história do A1: Ana conclui o curso em Leipzig. A partir do A2 a transcrição do NPC fica oculta por padrão (botão), as missões têm 4 a 6 turnos e entra o passado (Perfekt). Cada capítulo: 4 a 6 cenas, 600 a 900 palavras, ≤ 20 lemas novos, cobertura ≥ 95%.

| Cap. | Título | Gramática nova | Campo lexical | Missão (NPC) |
|---|---|---|---|---|
| 6 | Das Wochenende | `perfekt_haben` | lazer, fim de semana, tempo (clima) | **Lena**: contar o que fez no fim de semana |
| 7 | Die Reise nach Berlin | `perfekt_sein`, `praesens_vokalwechsel` (fahren, nehmen) | estação, trem, passagem, direções | **bilheteiro**: comprar uma passagem de ida e volta |
| 8 | Beim Arzt | `dativ` (mir, dir), `imperativ` | corpo, sintomas, farmácia | **Ärztin**: explicar o que dói e entender as instruções |
| 9 | Die Wohnungssuche | `dativ_praepositionen` (in, mit, bei, nach), `komparativ` | apartamento, cômodos, aluguel | **corretor**: comparar dois apartamentos e marcar visita |
| 10 | Das Fest | `praeteritum_sein_haben`, `nebensatz_weil` | festa, convite, comida, presentes | **Frau Weber**: aceitar/recusar um convite e justificar |
| 11 | Der Job | revisão + `genitiv` (só reconhecimento) | trabalho, horários, currículo | **Herr Kaya**: entrevista de emprego simulada |
| 12 | Abschied | revisão do arco | despedida, planos, futuro com `werden` (só reconhecimento) | **todos**: despedida com cada NPC (missão em 3 partes) |

Novos NPCs (`npcs.yaml`): bilheteiro (Herr Braun), Ärztin (Frau Neumann), corretor (Herr Hoffmann); a chefe do café, Frau Krüger, aparece só no texto. Cada capítulo passa por `draft-chapter.ts` → revisão humana → `lint-pack`; microcenas do A2 (`micro/`) com os campos lexicais acima.

**Pronto quando:** os capítulos 6 a 8 estão jogáveis e as métricas do A1 (§14) foram revisadas com a tabela 14.1.

## 17. Arco B1: "Ein Jahr in Leipzig" (planejamento)

Ana fica em Leipzig depois do A2: mora sozinha, trabalha no café da Frau Krüger e faz o curso B1. O B1 segue `CEFR.B1`: até 30 lemas novos por capítulo, cobertura ≥ 96%, frases de até 22 palavras, missões de 6 a 10 turnos, **sem** dicas iniciais e com a transcrição oculta. Cada capítulo: 5 a 7 cenas, 700 a 1.100 palavras.

| Cap. | Título | Gramática nova | Campo lexical | Missão (NPC) |
|---|---|---|---|---|
| 13 | Der neue Alltag | `praeteritum` (ging, kam, machte) | rotina, trabalho no café, diário | **Frau Krüger**: combinar os horários da semana e contar como foi ontem |
| 14 | Der Nachbar | `nebensatz_wenn` (wenn, ob) | barulho, regras da casa, vizinhança | **Herr Vogel**: resolver o barulho com educação ("Wenn Sie …, dann …") |
| 15 | Das Amt | `zu_infinitiv` (`passiv_praesens` adiado) | prefeitura, formulário, documentos | **Frau Lindner** (Bürgeramt): fazer a Anmeldung e perguntar o que falta |
| 16 | Das Fahrrad | `wechselpraepositionen` | bicicleta, cidade, direções, oficina | **Passant**: pedir e entender o caminho |
| 17 | Besuch aus Warschau | `konjunktiv2` (würde, hätte, wäre, könnte) | planos, desejos, turismo | **Lena**: planejar o fim de semana com sugestões ("Wir könnten …") |
| 18 | Die Bewerbung | `relativsatz` | profissão, carta de candidatura, qualidades | **Herr Becker** (RH): entrevista de emprego de verdade |
| 19 | Heimweh | `reflexive_verben` | sentimentos, família, saudade | **Frau Weber**: falar do que sente e pedir conselho |
| 20 | Ein Jahr | `genitiv` (reconhecimento); pratica `futur1` (liberado no cap. 12) | balanço, planos, festa | **Jonas**: discurso curto na festa de um ano |

Detecção pelo linter: cada item é marcado nas formas do léxico (`ging` → `praeteritum`, `würde` → `konjunktiv2`), no lema (`wenn`, `ob` → `nebensatz_wenn`; `sich` → `reflexive_verben`) ou no chunk (`um … zu`). A ordem do verbo no fim e a regência das preposições de duas vias não são verificadas automaticamente: entram na revisão humana do `draft-chapter.ts`.

Novos NPCs (`npcs.yaml`): Frau Krüger, Herr Vogel, Frau Lindner, Herr Schmidt (passante), Herr Becker.

**Pronto quando:** os capítulos 13 a 20 estão jogáveis (Fases 8 e 9).

---

## 18. Arco B2: "Zu Hause in Leipzig" (planejamento)

> O plano abaixo cobre os capítulos 21–24. O arco cresceu até o capítulo 56 e passou a cobrir seis anos de Ana em Leipzig (até a prova B2, o casamento e a viagem a Recife); por isso o subtítulo na tela inicial mudou de *Zwei Jahre in Leipzig* para *Zu Hause in Leipzig*.

No segundo ano, Ana trabalha como tradutora na escola Lingua, visita o Brasil no verão e se prepara para a prova B2. O B2 segue `CEFR.B2`: até 40 lemas novos por capítulo, cobertura ≥ 97%, orações de até 30 palavras, missões de 8 a 14 turnos, sem dicas iniciais. Com cobertura de 97%, cada caminho precisa de cerca de 1.000 palavras para 25–30 lemas novos.

| Cap. | Título | Gramática nova | Campo lexical | Missão (NPC) |
|---|---|---|---|---|
| 21 | Der Auftrag | `passiv_praesens` (wird übersetzt, muss gemacht werden) | tradução, escritório, processos, prazos | **Herr Becker**: explicar como um trabalho é feito, passo a passo |
| 22 | Das Unwetter | `passiv_praeteritum` (wurde gebaut, wurde gerettet) | tempo, notícia, cidade, danos | **Herr Kaya**: contar o que aconteceu no temporal |
| 23 | Zu Hause in Recife | `plusquamperfekt` (hatte gemacht, war gegangen) | família, lembranças, infância | **Mutter** (videochamada): contar o que tinha mudado desde a última visita |
| 24 | Der Streit | `konjunktiv2_vergangenheit` (hätte gemacht, wäre gekommen) | amizade, conflito, desculpas | **Jonas**: fazer as pazes depois de uma briga |
| 25 | Ein ganz normaler Tag | — (vocabulário do dia a dia) | café da manhã, mercado, telefone, jantar com vizinhos | **Frau Weber**: aceitar e recusar comida (mehr, nichts, etwas) |
| 26 | Unter Nachbarn | `nebensatz_dass` (ich finde/glaube, dass …) | vizinhos novos, encomenda, lixo, reunião no pátio | **Herr Kaya**: dar opinião e propor solução |
| 27 | Der Kollege | `n_deklination` (den Kollegen, dem Kunden) | rotina de trabalho, reuniões, pedir favores | **Herr Becker** e um colega novo |
| 28 | Die Prüfung | revisão do arco | prova oral sobre o dia a dia | **Prüferin** (nova): prova oral B2 |

Detecção pelo linter: os tempos compostos são reconhecidos pela posição do verbo principal no fim da oração (§6.1, L7): `wurde` + particípio = `passiv_praeteritum`, `hatte`/`war` + particípio = `plusquamperfekt`, `hätte`/`wäre` + particípio = `konjunktiv2_vergangenheit`. `dass`, `obwohl` e as formas de Konjunktiv I (`sei`, `habe` no discurso indireto) são marcados no léxico.

**Pronto quando:** os capítulos 21 a 24 estão jogáveis (Fase 11); 25 e 26 (Fase 12); 27 e 28 vêm na Fase 13.

**Prioridade (pedido do jogador):** diálogos do dia a dia e vocabulário de uso frequente. Palavra rara ou técnica só entra se a situação cotidiana pedir. O Konjunktiv I (`konjunktiv1`) saiu do arco: quase não se usa na fala; o discurso indireto do dia a dia é com `dass` ("Er hat gesagt, dass …").

Notas da Fase 11: o léxico do pacote ainda não tem várias palavras comuns (`mehr`, `nichts`, `natürlich`, `wirklich`, `alle`, `unser`, `dass`); os capítulos 21–24 foram escritos sem elas. `Frage` e `Essen` continuam lidos como formas de `fragen`/`essen` (o substantivo entraria em conflito com capítulos anteriores). Novo NPC: `mutter` (Mama), que aprendeu alemão em segredo.
