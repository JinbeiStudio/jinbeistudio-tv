import React from 'react';
import baseUrl from './sea/base.webp';
import coverUrl from './sea/cover.webp';
import fanAUrl from './sea/fan-a.webp';
import fanBUrl from './sea/fan-b.webp';
import bodyUrl from './sea/fish-body.webp';
import tailUrl from './sea/fish-tail.webp';
import ripplesAUrl from './sea/ripples-a.webp';
import ripplesBUrl from './sea/ripples-b.webp';
import snowFarUrl from './sea/snow-far.webp';
import snowNearUrl from './sea/snow-near.webp';
import veilUrl from './sea/veil.webp';

export type Fish = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
};

const FISH = 34;
/** Once round the figure-eight that swim() leads them on, in its steps of a 60th of a second. */
const LAP = Math.round(2 * Math.PI * 400);
/** A place kept every so many steps; the renderer moves them on in between. */
const EVERY = 24;
/** The lap's end melts into the seconds before its start, so it goes round without a jump. */
const SEAM = 240;

/** Each fish's way round one lap: SeaFish's own school (parts.tsx) swum ahead of time. */
function laps(swim: (fish: Fish[], tick: number) => void): Keyframe[][] {
  const fish: Fish[] = Array.from({ length: FISH }, () => ({
    x: 1056 + Math.random() * 300 - 150,
    y: 389 + Math.random() * 200 - 100,
    vx: Math.random() * 2 - 1,
    vy: Math.random() * 2 - 1,
    phase: 0,
  }));
  const places: [number, number][][] = fish.map(() => []);
  let tick = 0;
  while (tick < SEAM) swim(fish, ++tick);
  for (let n = 0; n <= LAP + SEAM; n++) {
    if (n % EVERY === 0) fish.forEach((f, i) => places[i].push([f.x, f.y]));
    swim(fish, ++tick);
  }
  const seam = SEAM / EVERY;
  return places.map((all) => {
    const before = all.slice(0, seam + 1);
    const lap = all.slice(seam);
    const count = lap.length;
    const way = lap.map(([x, y], n) => {
      const k = n - (count - 1 - seam);
      if (k <= 0) return [x, y];
      const w = k / seam;
      return [x + (before[k][0] - x) * w, y + (before[k][1] - y) * w];
    });
    let angle = 0;
    return way.map(([x, y], n) => {
      // Toward the next place, the last one's being the first's; turned the short way.
      const a = way[n === count - 1 ? 0 : n];
      const b = way[n === count - 1 ? 1 : n + 1];
      const to = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const turn = Math.atan2(Math.sin(to - angle), Math.cos(to - angle));
      angle = n ? angle + turn : to;
      return {
        transform: `translate(${(x / 19.2).toFixed(3)}vw, ${(y / 19.2).toFixed(3)}vw) rotate(${angle.toFixed(3)}rad)`,
      };
    });
  });
}

function School({ swim }: { swim: (fish: Fish[], tick: number) => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    // Once the page has settled, as SeaFish's.
    const start = window.setTimeout(() => {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const ways = laps(swim);
      ref.current?.childNodes.forEach((el, i) => {
        const swum = (el as HTMLElement).animate(ways[i], {
          duration: (LAP / 60) * 1000,
          iterations: Infinity,
        });
        if (still) swum.pause();
      });
      ref.current?.classList.add('is-in');
    }, 2000);
    return () => window.clearTimeout(start);
  }, [swim]);
  return (
    <div ref={ref} className="tv-school">
      {Array.from({ length: FISH }, (_, i) => (
        <div key={i} className="tv-fish">
          <img
            className="tv-fish-tail"
            src={tailUrl}
            alt=""
            // Never all beating together.
            style={{ animationDelay: `${-Math.random()}s` }}
          />
          <img className="tv-fish-body" src={bodyUrl} alt="" />
        </div>
      ))}
    </div>
  );
}

/**
 * The sea of SeaScene (parts.tsx) as ready-made pictures that only slide, sway and fade, for upstream's TV renderer,
 * whose canvas can't paint: it moves them by itself, without the page. The pictures come from SeaScene's own.
 */
export function SeaLayers({
  swim,
}: {
  swim: (fish: Fish[], tick: number) => void;
}) {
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
      <School swim={swim} />
    </div>
  );
}
