import React from 'react';
import baseUrl from './sea/base.webp';
import coverUrl from './sea/cover.webp';
import fanAUrl from './sea/fan-a.webp';
import fanBUrl from './sea/fan-b.webp';
import fishUrl from './sea/fish.webp';
import ripplesAUrl from './sea/ripples-a.webp';
import ripplesBUrl from './sea/ripples-b.webp';
import snowFarUrl from './sea/snow-far.webp';
import snowNearUrl from './sea/snow-near.webp';
import veilUrl from './sea/veil.webp';

const FISH = 34;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** The school on its slow figure-eight, turning at each end, every fish wandering around its own place in it. */
function School() {
  const [fish] = React.useState(() =>
    Array.from({ length: FISH }, () => {
      // Closer together toward the middle, longer than tall, as a school is.
      const angle = rand(0, Math.PI * 2);
      const far = Math.pow(Math.random(), 0.7);
      return {
        left: `${Math.cos(angle) * far * 8}vw`,
        top: `${Math.sin(angle) * far * 4}vw`,
        animationDuration: `${rand(3, 7)}s`,
        animationDelay: `${-rand(0, 14)}s`,
      };
    })
  );
  return (
    <div className="tv-school tv-school-x">
      <div className="tv-school-y">
        <div className="tv-school-turn">
          {fish.map((style, i) => (
            <img
              key={i}
              className="tv-fish"
              src={fishUrl}
              style={style}
              alt=""
            />
          ))}
        </div>
      </div>
    </div>
  );
}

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
      <School />
    </div>
  );
}
