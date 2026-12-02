# Wortweg (nome provisório)

RPG narrativo para aprender alemão do A1 ao C2: leitura graduada 100% em alemão (Nature Method) com missões de conversa com NPCs, em que a IA só pode usar o vocabulário que você já encontrou.

Projeto pessoal. A especificação completa está em [docs/SPEC.md](docs/SPEC.md).

## Estado

| Fase | Status |
|---|---|
| 1. Engine + linter (sem UI) | ✅ |
| 2. Leitor + capítulos 1–2 + APK | ✅ |
| 3. Missão de conversa | ✅ |
| 4. Capítulos 3–5 + reciclagem | ✅ |
| 5. Polimento e métricas | ✅ |
| 6. Arco A2, capítulos 6–8 (SPEC §16) | ✅ |
| 7. Arco A2, capítulos 9–12 | ✅ |
| 8. Arco B1, capítulos 13–16 (SPEC §17) | ✅ |
| 9. Arco B1, capítulos 17–20 (SPEC §17) | ✅ |
| 10. Prompt do B1 e construções com werden | ✅ |
| 11. Arco B2, capítulos 21–24 (SPEC §18) | ✅ |
| 12. Vocabulário do dia a dia, capítulos 25–26 | ✅ |
| 13. Arco B2, capítulos 27–28 | — |

## Comandos

```bash
npm install
npm run check          # typecheck + testes + lint de todos os pacotes
npm test               # testes (Vitest)
npm run lint-pack      # valida src/data/packs/* (ou: npm run lint-pack -- <dir>)
npm run compile-pack   # gera src/data/compiled/<id>.json (falha se o lint falhar)
npm run dev            # app no navegador (http://localhost:5173)
npm run draft-chapter -- --file 06_x --id de_a1_ch06 --title "…" --brief "…"
                       # rascunho de capítulo por IA (precisa de ANTHROPIC_API_KEY); sai em drafts/
```

## Instalar no Android

Cada push gera o APK no GitHub Actions (aba *Actions* → run → *Artifacts* → `Wortweg-Android`). Pushes no `main` também publicam em *Releases* (`v<versão do package.json>`), que o [Obtainium](https://github.com/ImranR98/Obtainium) acompanha: adicione o repositório no Obtainium para receber as atualizações.

O APK é assinado com a chave de sideload em `android/keystore/` (sempre a mesma, para que as atualizações instalem por cima). Para usar uma chave própria, configure os secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`.

**Voz:** a narração usa o TTS do sistema. Se não sair som, instale a voz alemã em Configurações → Sistema → Idiomas → Saída de conversão de texto em voz (Google).

## Como jogar

- **Toque** numa palavra: pista visual. **Toque de novo**: explicação em alemão. **Segure**: tradução, só enquanto o dedo estiver na tela.
- ▶ ao lado de cada parágrafo lê o texto em voz alta, frase por frase; 🔊/🐢 no topo alterna a velocidade.
- Palavras novas têm sublinhado pontilhado na primeira vez que aparecem.
- As palavras que você traduz ou consulta várias vezes vão para "Para reciclar" (toque no contador da tela inicial).
- A partir do A2 (capítulo 6) a fala do NPC na missão fica oculta: toque em *Mostrar texto* se precisar. No B1 (capítulo 13) não há mais sugestões de frases para começar.

### Progresso e métricas

Toque no contador da tela inicial: estados das palavras (e a evolução por dia), toques e traduções por capítulo, % de parágrafos lidos sem tocar em nada, missões (turnos, "Não entendi", regenerações da IA) e retenção das palavras dominadas.

### Versão web

`npm run build` gera um PWA em `dist/`: depois da primeira visita funciona offline (a IA, claro, precisa de internet).

### Reciclagem

Quando 5 ou mais palavras estão "travando" (você traduziu ou consultou várias vezes), o app oferece uma **microcena** de 1 minuto antes do próximo capítulo. Com IA configurada, ela é escrita na hora com essas palavras (e validada pelo linter); sem IA, usa uma das cenas pré-escritas. As mesmas palavras aparecem nas falas dos NPCs das missões.

### Missão de conversa

No fim de cada capítulo (ou no botão 🎙 ao lado de um capítulo concluído) você conversa com um personagem para cumprir um objetivo.

- **Voz**: segure 🎙 e fale. O reconhecedor de voz corrige artigos e terminações sozinho, então nesse modo o Caderno de Campo não comenta gênero e caso.
- **Digitar**: o melhor modo para treinar gênero, caso e conjugação.
- **Offline**: diálogo pré-escrito, sem internet; diga ou digite uma das falas sugeridas.

Voz e Digitar precisam de uma IA: em **Ajustes → IA da conversa**, escolha o provedor, cole a chave e toque em *Testar*. O **Gemini** ([chave grátis](https://aistudio.google.com/apikey)) e o **Groq** ([chave grátis](https://console.groq.com/keys)) têm cota gratuita; Anthropic, OpenAI, OpenRouter, Mistral, DeepSeek e Ollama também funcionam. A chave fica só no aparelho e não entra no backup.

Toda fala do NPC passa pelo linter antes de aparecer: se usar palavra ou gramática que você ainda não viu, o app pede outra (até 2×) e, se não der, usa uma fala pré-escrita. Ligue o *modo depuração* nos Ajustes para ver as tentativas rejeitadas.

## Estrutura

```
src/engine/            # TypeScript puro, sem UI/IA/armazenamento
  types.ts             # contratos de dados (fonte YAML e compilado)
  text/tokenize.ts     # tokenizador e marcações (@Nome, {forma|lema}, [[g:item]])
  lexicon/             # formas → lema, verbos separáveis, chunks
  pack/compile.ts      # YAML → pacote anotado
  linter/              # lintPack (regras L/S/X da SPEC §6) e lintGenerated (falas da IA)
  story/               # grafo de cenas (caminhos, cenas obrigatórias) e estado da história
  progress/            # modelo de memória (SPEC §5) e fila de reciclagem (§10)
  cefr.ts              # parâmetros por nível
src/data/packs/de/     # pacote alemão (YAML)
src/ui/                # telas (React): início, leitor, margem de dicas, fim de capítulo, missão, estatísticas, ajustes
src/storage/db.ts      # IndexedDB (Dexie): memória, progresso, ajustes, telemetria, backup
src/engine/mission/    # missão: análise da fala, critérios, diálogo offline, eventos de memória
src/ai/                # provedores de IA, prompt do NPC, turno com linter + regeneração, Caderno de Campo
src/voice/             # TTS e reconhecimento de voz (Web Speech no navegador, plugins nativos no Android)
scripts/               # lint-pack, compile-pack, plugin do Vite que compila/linta os pacotes no build
android/               # projeto Android (Capacitor)
tests/                 # testes + pacote-brinquedo em tests/fixtures/toy
```

## Escrevendo conteúdo

- Todo texto fica em `src/data/packs/de/chapters/*.yaml` e toda forma usada precisa estar em `lexicon.yaml`.
- Marcações no texto: `@Leipzig` (nome próprio), `{auf|aufstehen}` (força o lema), `[[g:perfekt_sein]]` (marca gramática na oração).
- Substantivos geram plural e dativo plural; adjetivos geram as terminações. Verbos listam as formas à mão.
- Diálogos offline das missões ficam em `src/data/packs/de/dialogues/*.yaml` (regra L13); microcenas de reciclagem em `micro/*.yaml` (regra L14).
- `npm run draft-chapter` gera um rascunho (IA → revisão por um segundo modelo → lint) em `drafts/`, com uma lista de revisão. Nada entra no jogo sem você mover o capítulo e o `lint-pack` passar.
- Rode `npm run lint-pack` e corrija tudo o que for `ERRO` antes de commitar.
