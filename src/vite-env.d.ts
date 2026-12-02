/// <reference types="vite/client" />

declare module 'virtual:packs' {
  import type { CompiledPack } from './engine/types';
  const packs: Record<string, CompiledPack>;
  export default packs;
}
