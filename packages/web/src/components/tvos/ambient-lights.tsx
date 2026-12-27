import React from 'react';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Pixels of the canvas scene (960 wide) as a share of the screen. */
const vw = (px: number) => `${px / 9.6}vw`;
/** A cycle of `seconds`, begun somewhere in its middle, so the lights don't move as one. */
const cycle = (seconds: number): React.CSSProperties => ({
  animationDuration: `${seconds}s`,
  animationDelay: `${-rand(0, seconds * 2)}s`,
});
const glow = (hue: string, core: number, alpha: number) => {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `radial-gradient(circle closest-side, ${hue}${a} ${core}%, ${hue}00)`;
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
}: {
  kind: 'particles' | 'halo';
  top: string;
  bottom: string;
  hues: string[];
}) {
  const [lights] = React.useState(() =>
    kind === 'halo'
      ? Array.from({ length: 4 }, (_, i) => {
          const r = rand(220, 320);
          return (
            // An element per direction: each keeps its own time, so the paths never repeat.
            <div
              key={i}
              className="tv-halo-x"
              style={{
                left: vw(rand(0.25, 0.75) * 960 - r),
                top: vw(rand(0.3, 0.7) * 540 - r),
                fontSize: vw(rand(0.15, 0.4) * 960),
                ...cycle(rand(52, 105)),
              }}
            >
              <div
                className="tv-halo-y"
                style={{
                  fontSize: vw(rand(0.12, 0.3) * 540),
                  ...cycle(rand(63, 125)),
                }}
              >
                <div
                  className="tv-halo-light"
                  style={{
                    width: vw(r * 2),
                    height: vw(r * 2),
                    background: glow(hues[i % 3], 0, 0.4),
                  }}
                />
              </div>
            </div>
          );
        })
      : Array.from({ length: 60 }, (_, i) => {
          const r = Math.pow(Math.random(), 1.8) * 30 + 2;
          return (
            <div
              key={i}
              className="tv-dot-rise"
              style={{
                left: vw(rand(0, 960)),
                ...cycle(614 / (5 + (1 - r / 32) * 12)),
              }}
            >
              <div
                className="tv-dot"
                style={{
                  width: vw(r * 2),
                  height: vw(r * 2),
                  fontSize: vw(rand(6, 24)),
                  background: glow(
                    hues[i % 3],
                    35,
                    r > 16 ? rand(0.3, 0.55) : rand(0.6, 1)
                  ),
                  ...cycle(rand(5, 15)),
                }}
              />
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
    </div>
  );
}
