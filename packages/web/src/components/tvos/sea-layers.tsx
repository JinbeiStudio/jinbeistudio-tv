import React from 'react';
import baseUrl from './sea/base.webp';
import coverUrl from './sea/cover.webp';
import fanAUrl from './sea/fan-a.webp';
import fanBUrl from './sea/fan-b.webp';
import ripplesAUrl from './sea/ripples-a.webp';
import ripplesBUrl from './sea/ripples-b.webp';
import snowFarUrl from './sea/snow-far.webp';
import snowNearUrl from './sea/snow-near.webp';
import veilUrl from './sea/veil.webp';

/**
 * The sea of SeaScene (parts.tsx) as ready-made pictures that only slide, sway and fade, for upstream's TV renderer,
 * whose canvas can't paint: it moves them by itself, without the page. The pictures come from SeaScene's own.
 */
export function SeaLayers() {
  const layer = (name: string, src: string) => (
    <img key={name} className={`tv-sea-l tv-sea-${name}`} src={src} alt="" />
  );
  return (
    <div className="tv-sea-layers">
      {layer('base', baseUrl)}
      {layer('snow-far', snowFarUrl)}
      {layer('snow-near', snowNearUrl)}
      {layer('cover', coverUrl)}
      {layer('fan-a', fanAUrl)}
      {layer('fan-b', fanBUrl)}
      {layer('ripples-a', ripplesAUrl)}
      {layer('ripples-b', ripplesBUrl)}
      {layer('veil', veilUrl)}
    </div>
  );
}
