import React from 'react';

import grainUrl from './sea/grain.png';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Where a light is born (shares of the screen), how far it sways, and its radius on the canvas (960 wide). */
export type HaloSpot = {
  cx: number;
  cy: number;
  ax: number;
  ay: number;
  r: number;
};
/** Halo's lights: how many, the seconds each lives, and the share of it spent fading in, then out. */
export const HALO = { count: 4, life: [24, 36] as const, fade: 0.2 };
/** How far into its life each light starts: all lit at first, then ending one after the other. */
export const haloAge = (i: number) => 0.22 + i * 0.18;
/** Any place and size at random, but too far from the other lights, for their sizes, to merge with them. */
export function haloSpot(others: HaloSpot[]): HaloSpot {
  const r = rand(150, 240);
  let best: HaloSpot | undefined;
  let bestGap = -1;
  for (let tries = 0; tries < 30 && bestGap < 0.9; tries++) {
    const spot = {
      cx: rand(0.08, 0.92),
      cy: rand(0.12, 0.88),
      ax: rand(0.08, 0.12),
      ay: rand(0.08, 0.12),
      r,
    };
    const gap = Math.min(
      Infinity,
      ...others.map(
        (o) =>
          Math.hypot((o.cx - spot.cx) * 960, (o.cy - spot.cy) * 540) / (o.r + r)
      )
    );
    if (gap > bestGap) [best, bestGap] = [spot, gap];
  }
  return best!;
}
/** Pixels of the canvas scene (960 wide) as a share of the screen. */
const vw = (px: number) => `${px / 9.6}vw`;
/** A cycle of `seconds`, begun somewhere in its middle, so the lights don't move as one. */
const cycle = (seconds: number): React.CSSProperties => ({
  animationDuration: `${seconds}s`,
  animationDelay: `${-rand(0, seconds * 2)}s`,
});
const hex = (alpha: number) =>
  Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
const glow = (hue: string, core: number, alpha: number) =>
  `radial-gradient(circle closest-side, ${hue}${hex(alpha)} ${core}%, ${hue}00)`;
/** Halo's light, falling off as a bell: a plain gradient shows its centre and its edge on a TV, as a circle. */
const softGlow = (hue: string, alpha: number) => {
  const stops = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return `${hue}${hex(alpha * (1 - t * t) ** 5)} ${(t * 100).toFixed(1)}%`;
  });
  return `radial-gradient(circle closest-side, ${stops.join(', ')})`;
};

/** One of Halo's lights: it fades in, drifts, fades out, and is born again elsewhere. */
function HaloLight({
  index,
  spots,
  colour,
}: {
  index: number;
  spots: React.RefObject<HaloSpot[]>;
  colour: string;
}) {
  const born = (n: number) => {
    const spot = haloSpot(spots.current.filter((_, i) => i !== index));
    spots.current[index] = spot;
    const life = rand(...HALO.life);
    return {
      n,
      spot,
      life,
      age: n ? 0 : haloAge(index) * life,
      x: cycle(rand(18, 27)),
      y: cycle(rand(22, 32)),
      breath: cycle(rand(4.5, 6)),
    };
  };
  const [light, setLight] = React.useState(() => born(0));
  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(
      () => setLight(born(light.n + 1)),
      (light.life - light.age) * 1000
    );
    return () => clearTimeout(timer);
  }, [light]);
  const { spot } = light;
  // The canvas's size at the middle of its breathing.
  const r = spot.r * 0.9;
  return (
    // An element per direction: each keeps its own time, so the paths never repeat.
    <div
      key={light.n}
      className="tv-halo-life"
      style={{
        left: vw(spot.cx * 960 - r),
        top: vw(spot.cy * 540 - r),
        animationDuration: `${light.life}s`,
        animationDelay: `${-light.age}s`,
      }}
    >
      <div
        className="tv-halo-x"
        style={{ fontSize: vw(spot.ax * 960), ...light.x }}
      >
        <div
          className="tv-halo-y"
          style={{ fontSize: vw(spot.ay * 540), ...light.y }}
        >
          <div
            className="tv-halo-light"
            style={{
              width: vw(r * 2),
              height: vw(r * 2),
              background: colour,
              ...light.breath,
            }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Halo and Particles (AmbientLayer, parts.tsx) as elements that only slide, sway and fade, for upstream's TV renderer,
 * whose canvas can't paint: it moves them by itself. Sizes, speeds and colours are the canvas scenes'.
 */
export function AmbientLights({
  kind,
  top,
  bottom,
  hues,
  strength,
}: {
  kind: 'particles' | 'halo';
  top: string;
  bottom: string;
  hues: string[];
  strength: number;
}) {
  const spots = React.useRef<HaloSpot[]>([]);
  const [lights] = React.useState(() =>
    kind === 'halo'
      ? Array.from({ length: HALO.count }, (_, i) => (
          <HaloLight
            key={i}
            index={i}
            spots={spots}
            // One hue, and dimmer than the canvas's: a TV shows the paler one and the bell's wide centre more.
            colour={softGlow(hues[0]!, strength * 0.67)}
          />
        ))
      : // Fields, not lone lights: each is two screens of the same bubbles sliding up one, so it is full at any moment.
        [0, 1, 2].map((field) => {
          const bubbles = Array.from({ length: 20 }, (_, i) => {
            const r = [2, 5, 13][field]! + Math.random() * [3, 8, 19][field]!;
            const dot = {
              left: vw(rand(0, 960)),
              width: vw(r * 2),
              height: vw(r * 2),
              background: glow(
                hues[i % 3]!,
                35,
                r > 16 ? rand(0.3, 0.55) : rand(0.6, 1)
              ),
            };
            return { dot, y: rand(0, 540) };
          });
          return (
            <div
              key={field}
              className="tv-field"
              style={{ animationDuration: `${[36, 48, 80][field]}s` }}
            >
              {[0, 540].flatMap((screen) =>
                bubbles.map(({ dot, y }, i) => (
                  <i
                    key={screen + i}
                    className="tv-dot"
                    style={{ ...dot, top: vw(y + screen) }}
                  />
                ))
              )}
            </div>
          );
        })
  );
  return (
    <div
      className="tv-ambient tv-lights"
      style={{ background: `linear-gradient(${top}, ${bottom})` }}
    >
      {lights}
      {/* A TV shows each step of a dark gradient as an arc: a faint grain hides them. Pictures, as its renderer repeats no background. */}
      {Array.from({ length: 16 }, (_, i) => (
        <img
          key={i}
          className="tv-grain"
          src={grainUrl}
          alt=""
          style={{
            left: `${(i % 4) * 25}vw`,
            top: vw(Math.floor(i / 4) * 135),
          }}
        />
      ))}
    </div>
  );
}
