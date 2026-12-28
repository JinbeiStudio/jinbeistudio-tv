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
                    background: glow(hues[i % 3], 0, strength),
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
    </div>
  );
}
