# Instruções do projeto

- A especificação em `docs/SPEC.md` é a fonte da verdade. O trabalho é feito uma fase por vez (SPEC §12).
- Idioma: código e identificadores em inglês; mensagens, comentários, docs e UI em português (pt-BR). Conteúdo do jogo em alemão.
- `src/engine` é TypeScript puro: nada de React, DOM, Dexie, fetch ou IA ali dentro.
- Nenhum texto chega ao jogador sem passar pelo linter (`lintPack` para conteúdo, `lintGenerated` para IA).
- Antes de commitar: `npm run check` (typecheck + testes + lint-pack) precisa passar.
- Conteúdo novo: toda forma no `lexicon.yaml`; capítulo só entra em `pack.yaml` quando o `lint-pack` estiver sem erros.
