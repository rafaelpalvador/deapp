# Wortweg (nome provisório)

RPG narrativo para aprender alemão do A1 ao C2: leitura graduada 100% em alemão (Nature Method) com missões de conversa com NPCs, em que a IA só pode usar o vocabulário que você já encontrou.

Projeto pessoal. A especificação completa está em [docs/SPEC.md](docs/SPEC.md).

## Estado

| Fase | Status |
|---|---|
| 1. Engine + linter (sem UI) | ✅ |
| 2. Leitor + capítulos 1–2 + APK | — |
| 3. Missão de conversa | — |
| 4. Capítulos 3–5 + reciclagem | — |
| 5. Polimento e métricas | — |

## Comandos

```bash
npm install
npm run check          # typecheck + testes + lint de todos os pacotes
npm test               # testes (Vitest)
npm run lint-pack      # valida src/data/packs/* (ou: npm run lint-pack -- <dir>)
npm run compile-pack   # gera src/data/compiled/<id>.json (falha se o lint falhar)
npm run dev            # app (por enquanto, só um placeholder)
```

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
scripts/               # lint-pack, compile-pack
tests/                 # testes + pacote-brinquedo em tests/fixtures/toy
```

## Escrevendo conteúdo

- Todo texto fica em `src/data/packs/de/chapters/*.yaml` e toda forma usada precisa estar em `lexicon.yaml`.
- Marcações no texto: `@Leipzig` (nome próprio), `{auf|aufstehen}` (força o lema), `[[g:perfekt_sein]]` (marca gramática na oração).
- Substantivos geram plural e dativo plural; adjetivos geram as terminações. Verbos listam as formas à mão.
- Rode `npm run lint-pack` e corrija tudo o que for `ERRO` antes de commitar.
