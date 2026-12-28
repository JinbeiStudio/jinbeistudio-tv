import React from 'react';

import grainUrl from './sea/grain.png';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Halo's three lights, each with its own part of the screen (shares of it): they never merge, and leave dark between them. */
export const haloSpots = () =>
  [
    [0.16, 0.3],
    [0.54, 0.8],
    [0.86, 0.26],
  ].map(([x, y]) => ({
    cx: x! + rand(-0.03, 0.03),
    cy: y! + rand(-0.04, 0.04),
    ax: rand(0.08, 0.12),
    ay: rand(0.08, 0.12),
  }));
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
  const [lights] = React.useState(() =>
    kind === 'halo'
      ? haloSpots().map((spot, i) => {
          // The canvas's 190 to 280, at the middle of its breathing.
          const r = rand(171, 252);
          return (
            // An element per direction: each keeps its own time, so the paths never repeat.
            <div
              key={i}
              className="tv-halo-x"
              style={{
                left: vw(spot.cx * 960 - r),
                top: vw(spot.cy * 540 - r),
                fontSize: vw(spot.ax * 960),
                ...cycle(rand(18, 27)),
              }}
            >
              <div
                className="tv-halo-y"
                style={{
                  fontSize: vw(spot.ay * 540),
                  ...cycle(rand(22, 32)),
                }}
              >
                <div
                  className="tv-halo-light"
                  style={{
                    width: vw(r * 2),
                    height: vw(r * 2),
                    // One hue, and dimmer than the canvas's: a TV shows the paler one and the bell's wide centre more.
                    background: softGlow(hues[0]!, strength * 0.67),
                    ...cycle(rand(4.5, 6)),
                  }}
                />
              </div>
            </div>
          );
        })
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
