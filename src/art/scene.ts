// Ponte entre as cenas do pacote e o gerador: devolve a imagem pronta (data URL), com cache.
import type { Scene } from '../engine/types';
import { renderSceneArt, svgDataUrl } from './index';
import { artKey, inferArtSpec } from './infer';

const cache = new Map<string, string>();

/** Ilustração da cena, ou null se a cena não pede imagem. */
export function sceneArtUrl(scene: Scene): string | null {
  const key = artKey(scene);
  if (!key) return null;
  let url = cache.get(key);
  if (!url) {
    url = svgDataUrl(renderSceneArt(inferArtSpec(key, scene), key));
    cache.set(key, url);
  }
  return url;
}
