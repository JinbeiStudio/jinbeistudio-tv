import React from 'react';
import {
  DEFAULT_ACCENT,
  DEFAULT_BACKGROUND,
} from '@aiostreams/ui/utils/palette';
import { settings, useSetting } from '@/lib/settings';
import {
  AmbientLights,
  HALO,
  haloAge,
  haloSpot,
  type HaloSpot,
} from './ambient-lights';
import causticsUrl from './sea-caustics.png';
import { SeaLayers } from './sea-layers';
import { HALO_BLUE, PARTICLES_BLUE, tvosSettings } from './settings';
import { useTvosStyle } from './style';

// A faint grain keeps the TV from drawing the gradient in bands.
const GRAIN =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.035 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E";

// The sea as the TV launcher (Jinbei Home) draws it: water, light, ripples and snow in one canvas at half size, drawn
// 30 times a second from pictures made once, as Glasshouse's own animated backgrounds are. One layer for the TV to show
// instead of eight, and the light adds onto the water as it does there, so the shafts melt into the surface.
// The light's strength over the night-blue water (Ocean): a moon rather than a sun.
const MOON = 0.6;
const SW = 960;
const SH = 540;
// Where the light comes through the surface: 58% across, just below the top.
const APEX = { x: 0.58 * SW, y: 0.03 * SH };
// One fan of shafts at the scene's size; its point is at (FAN.w / 2, 0).
const FAN = { w: 1200, h: 650 };
// Where the surface seems to meet the deep water, as a share of the screen's height.
const HORIZON = 0.3;
// SVG noise turned into ripples, contrasted (clear water between blue highlights), rendered once to a PNG: a TV
// took seconds of CPU to make it from the SVG, and the light, which waits for it, then flashed in late.
// Decoded once, ahead of any switch to Ocean, so its sea draws whole from its first frame: built after it, the light
// faded in over the bare water as a flash.
const causticsTile = new Image();
causticsTile.src = causticsUrl;
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let canvasPaint: boolean | undefined;

/** Whether a canvas draws shapes and gradients: upstream's TV renderer only copies pictures and pixels. */
function canvasPaints() {
  canvasPaint ??=
    'createLinearGradient' in
    (document.createElement('canvas').getContext('2d') ?? {});
  return canvasPaint;
}

let canvasFilters: boolean | undefined;

/** Whether a canvas blurs with `filter`: WebKit (the Mac app) keeps the value but draws sharp. */
function canvasBlurs() {
  if (canvasFilters === undefined) {
    // One dot drawn blurred: a working filter spreads it to its neighbour.
    const probe = document.createElement('canvas').getContext('2d');
    if (probe) {
      probe.canvas.width = probe.canvas.height = 5;
      probe.filter = 'blur(1px)';
      probe.fillRect(2, 2, 1, 1);
    }
    canvasFilters = !!probe && probe.getImageData(1, 2, 1, 1).data[3] > 0;
  }
  return canvasFilters;
}

function picture(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d') as CanvasRenderingContext2D };
}

/** Teal water, lighter toward the surface, as jinbeistudio.com; a faint grain keeps the TV from drawing it in bands. */
function waterPicture(grain: HTMLImageElement | null) {
  const p = picture(SW, SH);
  // The launch screen's navy (webos splash.png) rather than the site's teal: dark, so the posters and artwork come first.
  const water = p.g.createLinearGradient(0, 0, 0, SH);
  water.addColorStop(0, '#08203d');
  water.addColorStop(0.45, '#06132a');
  water.addColorStop(1, '#030814');
  p.g.fillStyle = water;
  p.g.fillRect(0, 0, SW, SH);
  const pattern = grain && p.g.createPattern(grain, 'repeat');
  if (pattern) {
    p.g.fillStyle = pattern;
    p.g.fillRect(0, 0, SW, SH);
  }
  return p.c;
}

/** The water darkening slowly away from the light: none near it, about 40% darker in the far corners. */
function falloffPicture() {
  const p = picture(SW, SH);
  p.g.setTransform(1.25, 0, 0, 1, APEX.x, APEX.y);
  const dim = p.g.createRadialGradient(0, 0, 0, 0, 0, SW * 0.95);
  dim.addColorStop(0, 'rgba(1, 6, 18, 0)');
  dim.addColorStop(0.3, 'rgba(1, 6, 18, 0)');
  dim.addColorStop(1, 'rgba(1, 6, 18, 0.4)');
  p.g.fillStyle = dim;
  p.g.fillRect(-SW * 2, -SH, SW * 4, SH * 3);
  return p.c;
}

/** The glow where the light comes in, wide and soft, and the water lit in a column under it. */
function sunPicture() {
  const p = picture(SW, SH);
  const glow = p.g.createRadialGradient(
    APEX.x,
    APEX.y,
    0,
    APEX.x,
    APEX.y,
    0.55 * SW
  );
  glow.addColorStop(0, 'rgba(230, 251, 255, 0.14)');
  glow.addColorStop(0.3, 'rgba(127, 220, 239, 0.06)');
  glow.addColorStop(1, 'rgba(127, 220, 239, 0)');
  p.g.fillStyle = glow;
  p.g.fillRect(0, 0, SW, SH);
  // The column: the same falloff stretched three times as tall as wide.
  p.g.setTransform(1, 0, 0, 3, APEX.x, APEX.y);
  const column = p.g.createRadialGradient(0, 0, 0, 0, 0, 0.22 * SW);
  column.addColorStop(0, 'rgba(170, 235, 245, 0.07)');
  column.addColorStop(1, 'rgba(170, 235, 245, 0)');
  p.g.fillStyle = column;
  p.g.fillRect(-SW, 0, 2 * SW, SH);
  return p.c;
}

// The spot's area: the rest of its picture is empty, so only this part is drawn each frame.
const SPOT = (() => {
  const rx = 0.16 * SW;
  const ry = rx * 0.4;
  const x = Math.max(0, Math.floor(APEX.x - rx) - 2);
  return {
    x,
    y: 0,
    w: Math.min(SW - x, Math.ceil(2 * rx) + 4),
    h: Math.min(SH, Math.ceil(APEX.y + ry) + 2),
  };
})();

/** The light seen through the surface: a wide, soft, flattened brightening, no hard core. */
function spotPicture() {
  const p = picture(SW, SH);
  p.g.setTransform(1, 0, 0, 0.4, APEX.x, APEX.y);
  const spot = p.g.createRadialGradient(0, 0, 0, 0, 0, 0.16 * SW);
  spot.addColorStop(0, 'rgba(240, 252, 255, 0.13)');
  spot.addColorStop(0.4, 'rgba(225, 250, 255, 0.07)');
  spot.addColorStop(1, 'rgba(200, 245, 250, 0)');
  p.g.fillStyle = spot;
  p.g.fillRect(-SW, -SH, 2 * SW, 2 * SH);
  return p.c;
}

/**
 * One fan of shafts from the light: each its own width, length and strength, more near the vertical, blurred soft as
 * the TV launcher's. Where the canvas can't blur (WebKit), shrunk and enlarged again, which softens it as much.
 */
function fanPicture(seed: number, count: number, strength: number) {
  const p = picture(FAN.w, FAN.h);
  const ax = FAN.w / 2;
  const rand = seeded(seed);
  const blurs = canvasBlurs();
  if (blurs) p.g.filter = 'blur(3px)';
  for (let i = 0; i < count; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const a = 90 + side * 58 * Math.pow(rand(), 1.4);
    const width = 0.6 + rand() * 2.6;
    const reach = FAN.h * (0.55 + rand() * 0.5);
    const alpha = strength * (0.25 + rand() * 0.75);
    const fill = p.g.createRadialGradient(ax, 0, 0, ax, 0, reach);
    fill.addColorStop(0, `rgba(200, 245, 250, ${alpha})`);
    fill.addColorStop(0.5, `rgba(200, 245, 250, ${alpha * 0.35})`);
    fill.addColorStop(1, 'rgba(200, 245, 250, 0)');
    p.g.fillStyle = fill;
    const a0 = ((a - width / 2) * Math.PI) / 180;
    const a1 = ((a + width / 2) * Math.PI) / 180;
    p.g.beginPath();
    p.g.moveTo(ax, 0);
    p.g.lineTo(ax + Math.cos(a0) * reach * 1.2, Math.sin(a0) * reach * 1.2);
    p.g.lineTo(ax + Math.cos(a1) * reach * 1.2, Math.sin(a1) * reach * 1.2);
    p.g.closePath();
    p.g.fill();
  }
  if (blurs) return p.c;
  const small = picture(FAN.w / 6, FAN.h / 6);
  small.g.drawImage(p.c, 0, 0, small.c.width, small.c.height);
  const soft = picture(FAN.w, FAN.h);
  soft.g.drawImage(small.c, 0, 0, FAN.w, FAN.h);
  return soft.c;
}

/**
 * The ripples: the tile, stretched by sx and sy, repeated a strip a tile wider than the screen so it can slide, then
 * drawn in perspective down to the horizon (a little larger at the top, tighter as the surface recedes), faded out.
 */
function ripplesPicture(tile: HTMLImageElement, sx: number, sy: number) {
  const tw = 600 * sx;
  const th = 300 * sy;
  const w = Math.ceil(SW + tw / 2);
  const flatH = SH / 2;
  const flat = picture(w, flatH);
  flat.g.scale(0.5, 0.5);
  for (let y = 0; y < SH; y += th)
    for (let x = 0; x < 2 * SW + tw; x += tw)
      flat.g.drawImage(tile, x, y, tw, th);
  const outH = Math.round(SH * HORIZON);
  const p = picture(w, outH);
  for (let v = 0; v < outH; v++) {
    const u0 = Math.pow(v / outH, 1 / 0.78) * flatH;
    const u1 = Math.pow((v + 1) / outH, 1 / 0.78) * flatH;
    p.g.drawImage(flat.c, 0, u0, w, Math.max(0.5, u1 - u0), 0, v, w, 1);
  }
  p.g.globalCompositeOperation = 'destination-in';
  const fade = p.g.createLinearGradient(0, 0, 0, outH);
  fade.addColorStop(0, '#000');
  fade.addColorStop(0.25, '#000');
  fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  p.g.fillStyle = fade;
  p.g.fillRect(0, 0, w, outH);
  return { c: p.c, tw: tw / 2 };
}

/** A soft, lighter haze where the surface meets the deep water. */
function horizonPicture() {
  const p = picture(SW, SH);
  const y = SH * HORIZON;
  const band = SH * 0.12;
  const haze = p.g.createLinearGradient(0, y - band, 0, y + band);
  haze.addColorStop(0, 'rgba(110, 190, 215, 0)');
  haze.addColorStop(0.5, 'rgba(110, 190, 215, 0.09)');
  haze.addColorStop(1, 'rgba(110, 190, 215, 0)');
  p.g.fillStyle = haze;
  p.g.fillRect(0, y - band, SW, 2 * band);
  return p.c;
}

// Marine snow rising: per layer, a seed, flake count, size, opacity and seconds to rise a screen.
const SNOW = [
  [1, 140, 2, 0.6, 140],
  [2, 70, 3.5, 0.65, 90],
  [3, 24, 5, 0.55, 55],
] as const;

/** One layer of flakes two screens tall, repeated a screen lower so its rise loops; one dot stamped per flake. */
function snowPicture(seed: number, count: number, size: number, alpha: number) {
  const p = picture(SW, SH * 2);
  const rand = seeded(seed);
  const r = size * 1.5 + 0.5;
  const dot = picture(Math.ceil(r) * 2, Math.ceil(r) * 2);
  const c = dot.c.width / 2;
  const fill = dot.g.createRadialGradient(c, c, 0, c, c, r);
  fill.addColorStop(0, 'rgba(200, 245, 250, 1)');
  fill.addColorStop(0.45, 'rgba(200, 245, 250, 0.5)');
  fill.addColorStop(1, 'rgba(200, 245, 250, 0)');
  dot.g.fillStyle = fill;
  dot.g.fillRect(0, 0, dot.c.width, dot.c.height);
  p.g.scale(0.5, 0.5);
  for (let i = 0; i < count; i++) {
    const x = Math.round(rand() * 1920);
    const y = Math.round(rand() * 1080);
    p.g.globalAlpha = alpha * (0.4 + rand() * 0.6) * 0.6;
    p.g.drawImage(dot.c, x - c, y - c);
    p.g.drawImage(dot.c, x - c, y + 1080 - c);
  }
  return p.c;
}

/** CSS's ease-in-out, alternate: 0 to 1 and back over twice the period. */
function swing(t: number, period: number) {
  const p = (t / period) % 2;
  const leg = p < 1 ? p : 2 - p;
  return (1 - Math.cos(Math.PI * leg)) / 2;
}

type Ripples = { c: HTMLCanvasElement; tw: number };

// Snow fades out on its way up, gone before the surface: rising through the waves, it broke the depth.
const SNOW_GONE = (HORIZON - 0.08) * SH;
const SNOW_FULL = (HORIZON + 0.1) * SH;
const SNOW_STEPS = 8;

/** A snow picture scrolled to y, in bands fading from alpha (deep) to nothing (near the surface). */
function drawSnow(
  g: CanvasRenderingContext2D,
  pic: HTMLCanvasElement,
  y: number,
  alpha: number
) {
  const step = (SNOW_FULL - SNOW_GONE) / SNOW_STEPS;
  for (let k = 0; k < SNOW_STEPS; k++) {
    const top = SNOW_GONE + k * step;
    g.globalAlpha = (alpha * (k + 0.5)) / SNOW_STEPS;
    g.drawImage(pic, 0, top - y, SW, step, 0, top, SW, step);
  }
  g.globalAlpha = alpha;
  g.drawImage(
    pic,
    0,
    SNOW_FULL - y,
    SW,
    SH - SNOW_FULL,
    0,
    SNOW_FULL,
    SW,
    SH - SNOW_FULL
  );
}

/**
 * One 30 fps tick for everything the sea draws: on loops of their own they could fall on alternate frames, and the
 * TV then recomposited the screen 60 times a second instead of 30.
 */
const seaTicks = new Set<(now: number) => void>();
let seaFrame = 0;
let seaDrawn = 0;
function seaTick(now: number) {
  seaFrame = requestAnimationFrame(seaTick);
  if (now - seaDrawn < 33) return;
  seaDrawn = now;
  seaTicks.forEach((cb) => cb(now));
}
function onSeaTick(cb: (now: number) => void) {
  seaTicks.add(cb);
  if (!seaFrame) seaFrame = requestAnimationFrame(seaTick);
  return () => {
    seaTicks.delete(cb);
    if (seaTicks.size) return;
    cancelAnimationFrame(seaFrame);
    seaFrame = 0;
  };
}

/** The light, ripples and snow, in one canvas over the water; holds still under a page's artwork (data-art). */
function SeaScene() {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const g = ref.current?.getContext('2d', { alpha: false });
    if (!g) return;
    let water = waterPicture(null);
    const sun = sunPicture();
    const spot = spotPicture();
    // Drawn one after the other and never moving, so made into one picture: one full-screen pass less per frame.
    const veil = picture(SW, SH);
    veil.g.drawImage(falloffPicture(), 0, 0);
    veil.g.drawImage(horizonPicture(), 0, 0);
    const fans = [fanPicture(4, 26, 0.1), fanPicture(9, 16, 0.065)];
    let ripples: [Ripples, Ripples] | null = null;
    const snow: (HTMLCanvasElement | null)[] = SNOW.map(() => null);
    // When each later picture was made, so it fades in over 1.2 s.
    const born: Record<string, number> = {};
    const faded = (name: string, now: number) =>
      born[name] ? Math.min(1, (now - born[name]) / 1200) : 0;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const draw = (now: number) => {
      const t = still ? 0 : now / 1000;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.drawImage(water, 0, 0);
      // The light waits for the ripples and fades in with them: drawn first, it flashed on the bare water.
      // Moonlight, as the sea at night: the light from above at 60%, so the content stays first.
      const lit = faded('ripples', now) * MOON;
      g.globalAlpha = (1 - 0.3 * swing(t, 7)) * lit;
      g.drawImage(sun, 0, 0);
      // The two fans sway ±3° about the light, over 14 s and 21 s, the second the other way, each brightening and
      // dimming on its own slow beat.
      const sways = [
        [swing(t, 14), 0.75 + 0.25 * Math.sin(t / 5.3)],
        [1 - swing(t, 21), 0.7 + 0.3 * Math.sin(t / 7.9 + 1)],
      ];
      for (let k = 0; k < fans.length; k++) {
        g.globalAlpha = sways[k][1] * lit;
        g.setTransform(1, 0, 0, 1, APEX.x, APEX.y);
        g.rotate(((-3 + 6 * sways[k][0]) * Math.PI) / 180);
        g.drawImage(fans[k], -FAN.w / 2, 0);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (0.8 + 0.2 * Math.sin(t / 1.7)) * lit;
      g.drawImage(
        spot,
        SPOT.x,
        SPOT.y,
        SPOT.w,
        SPOT.h,
        SPOT.x,
        SPOT.y,
        SPOT.w,
        SPOT.h
      );
      // Two layers of ripples, of different sizes, drifting opposite ways and each breathing up and down, added: where
      // their waves cross the light gathers, so the surface shimmers in place instead of sliding as one sheet.
      if (ripples) {
        const fade = faded('ripples', now);
        const [a, b] = ripples;
        g.globalAlpha = 0.3 * fade;
        g.drawImage(a.c, -a.tw + ((t / 35) % 1) * a.tw, Math.sin(t / 3.1) * 2);
        g.globalAlpha = 0.26 * fade;
        g.drawImage(b.c, -((t / 55) % 1) * b.tw, Math.sin(t / 4.3 + 1.7) * 3);
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      // After the light and the waves, so they too fade away from the light, as the water does.
      g.drawImage(veil.c, 0, 0);
      for (let k = 0; k < SNOW.length; k++) {
        const layer = snow[k];
        if (!layer) continue;
        drawSnow(
          g,
          layer,
          -((t / SNOW[k][4]) % 1) * SH,
          faded(`snow${k}`, now)
        );
      }
      g.globalAlpha = 1;
    };

    const makeRipples = () => {
      ripples = [
        ripplesPicture(causticsTile, 1.35, 1.35),
        ripplesPicture(causticsTile, 2.15, 1.7),
      ];
    };
    const onTile = () => {
      makeRipples();
      ready('ripples');
    };
    // Already decoded (any switch after the first sea): the waves and light are there from the first frame.
    if (causticsTile.complete && causticsTile.naturalWidth) {
      makeRipples();
      born.ripples = performance.now() - 1200;
    } else causticsTile.addEventListener('load', onTile);
    draw(performance.now());
    // Under a page's artwork the sea holds still, and so do its fades: counting on, the light came back at full
    // strength in one frame (switching to Ocean on Home).
    let tickAt = performance.now();
    const stopTick = still
      ? () => {}
      : onSeaTick((now) => {
          if (document.documentElement.hasAttribute('data-art'))
            for (const name in born) born[name]! += now - tickAt;
          else draw(now);
          tickAt = now;
        });

    // The ripples' noise and the snow are slow to make on a TV: made once the page has settled, each fading in.
    const ready = (name: string) => {
      born[name] = performance.now();
      if (still) born[name] -= 1200;
      draw(performance.now());
    };
    const grain = new Image();
    grain.onload = () => {
      water = waterPicture(grain);
      draw(performance.now());
    };
    grain.src = GRAIN;
    const timers = [
      window.setTimeout(() => {
        SNOW.forEach(([seed, count, size, alpha], k) => {
          snow[k] = snowPicture(seed, count, size, alpha);
          ready(`snow${k}`);
        });
      }, 1800),
    ];
    return () => {
      stopTick();
      timers.forEach((id) => window.clearTimeout(id));
      causticsTile.removeEventListener('load', onTile);
      grain.onload = null;
    };
  }, []);
  return <canvas ref={ref} className="tv-sea-scene" width={SW} height={SH} />;
}

// Set by the frame while the player covers the page.
let seaHidden = false;
const seaListeners = new Set<() => void>();
export function useHideSea(hide: boolean) {
  React.useLayoutEffect(() => {
    const set = (value: boolean) => {
      seaHidden = value;
      seaListeners.forEach((l) => l());
    };
    set(hide);
    return () => set(false);
  }, [hide]);
}

/** Jinbei's sea, mounted once at the app's root (app.tsx), under every page, the app's own and sign-in included. */
export function Sea() {
  const tvos = useTvosStyle();
  const hidden = React.useSyncExternalStore(
    (l) => {
      seaListeners.add(l);
      return () => seaListeners.delete(l);
    },
    () => seaHidden
  );
  const [theme] = useSetting(tvosSettings.seaTheme);
  const [surface] = useSetting(settings.theme.glassSurface);
  const [mode] = useSetting(tvosSettings.glassMode);
  // Turns the style's CSS on, with the app's glass surface for its own.
  React.useLayoutEffect(() => {
    if (!tvos) return;
    document.documentElement.dataset.tvosBuild = surface;
    document.documentElement.dataset.tvosMode = mode;
    return () => {
      delete document.documentElement.dataset.tvosBuild;
      delete document.documentElement.dataset.tvosMode;
    };
  }, [tvos, surface, mode]);
  if (!tvos || hidden) return null;
  if (theme === 'cinema') return <CinemaLayer />;
  return theme === 'ocean' ? (
    <SeaLayer />
  ) : (
    <AmbientLayer key={theme} kind={theme} />
  );
}

type Palette = {
  top: string;
  bottom: string;
  hues: string[];
  /** How bright Halo's lights are, 0 to 1. */
  strength: number;
};

/** Plain near-black, nothing moving, as Apple's TV app: the pages' artwork alone brings the colour. */
function CinemaLayer() {
  return <div className="tv-sea-layer tv-cinema" aria-hidden />;
}

/** #rrggbb colours mixed: amount 0 is a, 1 is b. */
function mixColour(a: string, b: string, amount: number) {
  let out = '#';
  for (let i = 1; i < 7; i += 2) {
    const x = parseInt(a.slice(i, i + 2), 16);
    const y = parseInt(b.slice(i, i + 2), 16);
    out += Math.round(x + (y - x) * amount)
      .toString(16)
      .padStart(2, '0');
  }
  return out;
}

/** A light, two hues beside it, and its sky darkening toward the top. */
const paletteOf = (light: string, sky: string): Palette => ({
  top: mixColour(sky, '#000000', 0.55),
  bottom: sky,
  hues: [light, mixColour(light, '#ffffff', 0.35), mixColour(light, sky, 0.35)],
  strength: 0.4,
});

// The default accent, Apple's system blue, over a very dark shade of it, its lights bright: the contrast makes the glass show.
const APPLE: Palette = {
  ...paletteOf(DEFAULT_ACCENT, '#000f1c'),
  strength: 0.48,
};

// Glasshouse Home's Blue theme: Halo's own.
const BLUE = paletteOf(HALO_BLUE, '#0a1f5c');

// Glasshouse Home's afternoon colours for the particles: a lighter, cyan blue over deep navy, apart from Halo's.
const SKY_BLUE: Palette = {
  top: '#04192e',
  bottom: '#0b3456',
  hues: [PARTICLES_BLUE, '#7fe0ff', '#5a7dff'],
  strength: 0.4,
};

const OWN = {
  halo: { accent: HALO_BLUE, palette: BLUE },
  particles: { accent: PARTICLES_BLUE, palette: SKY_BLUE },
};

const HEX = /^#[\da-f]{6}$/i;

/** The accent picked in Settings, over the picked background tinted with it; Apple's blue until then. */
function useScenePalette(kind: keyof typeof OWN): Palette {
  const [{ accent, background }] = useSetting(settings.theme.colors);
  return React.useMemo(() => {
    const own = OWN[kind];
    if (!accent || accent === DEFAULT_ACCENT || !HEX.test(accent)) return APPLE;
    if (accent === own.accent) return own.palette;
    const base =
      background && HEX.test(background) ? background : DEFAULT_BACKGROUND;
    return paletteOf(accent, mixColour(base, accent, 0.35));
  }, [kind, accent, background]);
}

/** A soft round light of colour, faded to nothing at its edge, drawn once and stamped at any size. */
function glowSprite(colour: string, size: number, core: number, alpha: number) {
  const p = picture(size, size);
  const r = size / 2;
  const fill = p.g.createRadialGradient(r, r, 0, r, r, r);
  fill.addColorStop(0, colour);
  fill.addColorStop(core, colour);
  fill.addColorStop(1, 'rgba(0, 0, 0, 0)');
  p.g.globalAlpha = alpha;
  p.g.fillStyle = fill;
  p.g.fillRect(0, 0, size, size);
  return p.c;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

type Scene = (g: CanvasRenderingContext2D, t: number, dt: number) => void;

/** Soft lights of every size rising slowly and swaying, some twinkling, added onto one another. */
function particlesScene(pal: Palette): Scene {
  const sprites = pal.hues.map((h) => glowSprite(h, 64, 0.35, 1));
  const dots = Array.from({ length: 90 }, (_, i) => {
    const r = Math.pow(Math.random(), 1.8) * 30 + 2;
    return {
      x: rand(0, SW),
      y: rand(0, SH),
      r,
      rise: 5 + (1 - r / 32) * 12,
      sway: rand(0.2, 0.6),
      amp: rand(6, 24),
      ph: rand(0, Math.PI * 2),
      hue: i % 3,
      a: r > 16 ? rand(0.3, 0.55) : rand(0.6, 1),
      tw: rand(0.3, 1.2),
    };
  });
  return (g, t, dt) => {
    g.globalCompositeOperation = 'lighter';
    for (const d of dots) {
      d.y -= d.rise * dt;
      if (d.y < -d.r * 2) {
        d.y = SH + d.r * 2;
        d.x = rand(0, SW);
      }
      const x = d.x + Math.sin(t * d.sway + d.ph) * d.amp;
      g.globalAlpha = d.a * (0.65 + 0.35 * Math.sin(t * d.tw + d.ph));
      g.drawImage(sprites[d.hue]!, x - d.r, d.y - d.r, d.r * 2, d.r * 2);
    }
  };
}

/** A few wide glows of light drifting slowly over the screen and breathing, added where they meet. */
function haloScene(pal: Palette): Scene {
  // Drawn once at their largest and scaled: a gradient made each frame cost more.
  const sprites = pal.hues.map((h) => glowSprite(h, 256, 0, pal.strength));
  const born = (others: HaloSpot[], i: number, age: number) => {
    const life = rand(...HALO.life);
    return {
      ...haloSpot(others),
      life,
      age: age * life,
      fx: rand(0.12, 0.17),
      fy: rand(0.1, 0.14),
      breath: rand(0.52, 0.7),
      ph: rand(0, Math.PI * 2),
      hue: i % 3,
    };
  };
  const blobs: ReturnType<typeof born>[] = [];
  for (let i = 0; i < HALO.count; i++) blobs.push(born(blobs, i, haloAge(i)));
  return (g, t, dt) => {
    g.globalCompositeOperation = 'lighter';
    for (const [i, last] of blobs.entries()) {
      last.age += dt;
      if (last.age >= last.life)
        blobs[i] = born(
          blobs.filter((b) => b !== last),
          i,
          0
        );
      const b = blobs[i]!;
      const ramp = Math.min(
        1,
        b.age / b.life / HALO.fade,
        (1 - b.age / b.life) / HALO.fade
      );
      // Eased in and out over its life, with a slow breath in its own time.
      g.globalAlpha =
        ramp *
        ramp *
        (3 - 2 * ramp) *
        (0.85 + 0.15 * Math.sin(t * b.breath + b.ph));
      const x = (b.cx + Math.sin(t * b.fx + b.ph) * b.ax) * SW;
      const y = (b.cy + Math.cos(t * b.fy + b.ph * 1.3) * b.ay) * SH;
      const r = b.r * (0.9 + 0.1 * Math.sin(t * 0.2 + b.ph));
      g.drawImage(sprites[b.hue]!, x - r, y - r, r * 2, r * 2);
    }
  };
}

/**
 * Glasshouse Home's Particles or Halo in place of the sea: one canvas at half size over its blue gradient, on the sea's 30 fps tick; still under a page's artwork (data-art) and with reduced motion.
 */
function AmbientLayer({ kind }: { kind: 'particles' | 'halo' }) {
  const pal = useScenePalette(kind);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    c.style.background = `linear-gradient(${pal.top}, ${pal.bottom})`;
    const scene = (kind === 'particles' ? particlesScene : haloScene)(pal);
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.clearRect(0, 0, SW, SH);
      scene(g, now / 1000, dt);
    };
    draw(last);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stopTick = still
      ? () => {}
      : onSeaTick((now) => {
          if (document.documentElement.hasAttribute('data-art')) last = now;
          else draw(now);
        });
    return () => {
      stopTick();
    };
  }, [kind, pal]);
  return (
    <div className="tv-sea-layer" aria-hidden>
      {canvasPaints() ? (
        <canvas ref={canvas} className="tv-ambient" width={SW} height={SH} />
      ) : (
        <AmbientLights key={pal.bottom + pal.hues[0]} kind={kind} {...pal} />
      )}
      <div className="tv-sea-abyss" />
    </div>
  );
}

/** The water, light, ripples and snow in one canvas, and the depth shade on top. */
function SeaLayer() {
  return (
    <div className="tv-sea-layer tv-ocean" aria-hidden>
      {canvasPaints() ? <SeaScene /> : <SeaLayers />}
      {/* Over the light, so going deeper dims it too. */}
      <div className="tv-sea-abyss" />
    </div>
  );
}
