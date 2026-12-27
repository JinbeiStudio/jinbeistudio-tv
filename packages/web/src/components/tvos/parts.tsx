/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import React from 'react';
import { BiMenu, BiSearch } from 'react-icons/bi';
import { createPortal, flushSync } from 'react-dom';
import { currentHost } from '../../lib/hosts';
import { easeLayers, GLIDE_LAYERS } from '../../lib/input/glide';
import { formatLocale } from '../../lib/i18n';
import { useSession } from '@/lib/jellyfin/session';
import { useOwnAvatar } from '@/lib/jellyfin/history';
import { useTvosStyle } from '../../lib/tvos-style';
import { settings, useSetting } from '../../lib/settings';
import {
  backdropUrl,
  landscapeUrls,
  logoUrl,
  personImageUrl,
  posterUrl,
} from '@/lib/artwork/urls';
import { itemSubtitle, itemTitle, progressOf } from '../../lib/format';
import { itemPath, navigate, to } from '../../lib/paths';
import type { BaseItemDto, BaseItemPerson } from '@/lib/jellyfin/types';
import { RowScroller, useNear, watch } from '@/hooks/use-in-view';
import { Artwork } from '@/components/media/cards';
import { CachedImage } from '../cached-image';
import { Scores, scoresOf } from '@/components/media/scores';
import { ItemMenu } from '@/components/media/item-menu';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from '@aiostreams/ui/context-menu';
import './tvos.css';
import { tr } from './i18n';
import causticsUrl from './sea-caustics.png';
import { AmbientLights } from './ambient-lights';
import { SeaLayers } from './sea-layers';

/** How long after the page opens its later parts draw anyway, once it is idle. */
const LATER_IDLE_MS = 1500;

/**
 * Draws its children once they near the screen or the page is idle, keeping their room until then.
 * Drawn as a transition, which yields to keys: drawn on a TV's first Down it held the page ~110 ms.
 */
export function Later({
  room,
  children,
}: {
  room: string;
  children: React.ReactNode;
}) {
  const [ref, near] = useNear<HTMLDivElement>('400px');
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    if (shown) return;
    const show = () => React.startTransition(() => setShown(true));
    if (near) return show();
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(show, { timeout: LATER_IDLE_MS * 2 })
      : window.setTimeout(show, LATER_IDLE_MS);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [near, shown]);
  return (
    <div ref={ref} style={shown ? undefined : { minHeight: room }}>
      {shown && children}
    </div>
  );
}

/** The time and who is signed in, at the top right, as Apple's; the sections are in the sidebar. */
/** What opens the sidebar, for the button beside the pill; the layout provides it. */
export const MenuOpener = React.createContext<(() => void) | null>(null);

// Memoised, so a page re-rendering as it scrolls doesn't redraw it.
export const TopBar = React.memo(function TopBar({
  hidden,
}: {
  hidden?: boolean;
}) {
  const openMenu = React.useContext(MenuOpener);
  const { user } = useSession();
  const avatar = useOwnAvatar();
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 20_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <Pinned>
      <div className="tv-top" data-hidden={hidden ? '' : undefined}>
        {openMenu && (
          <button
            type="button"
            aria-label={tr('Menu')}
            data-label={tr('Menu')}
            data-tip="below"
            className="tv-glass tv-menu-button"
            onClick={openMenu}
          >
            <BiMenu />
          </button>
        )}
        <button
          type="button"
          aria-label={tr('Search')}
          data-label={tr('Search')}
          data-tip="below"
          className="tv-glass tv-menu-button"
          onClick={() => navigate(to.search())}
        >
          <BiSearch />
        </button>
        <div className="tv-glass tv-pill">
          {now.toLocaleTimeString(formatLocale(), {
            hour: '2-digit',
            minute: '2-digit',
          })}
          <span className="tv-avatar">
            {avatar ? (
              <img src={avatar} alt="" />
            ) : (
              (user.Name ?? '?').slice(0, 1)
            )}
          </span>
        </div>
      </div>
    </Pinned>
  );
});

/**
 * Where fixed things go: on TVs the page moves in transformed glide layers,
 * which would carry anything fixed inside them along with the page.
 */
export const PinnedTargets = React.createContext<{
  under: HTMLElement | null;
  over: HTMLElement | null;
}>({ under: null, over: null });

/** Renders outside the page's glide layers, below the page or above it. */
export function Pinned({
  under,
  children,
}: {
  under?: boolean;
  children: React.ReactNode;
}) {
  const targets = React.useContext(PinnedTargets);
  const target = under ? targets.under : targets.over;
  return target ? createPortal(children, target) : <>{children}</>;
}

/** Past this many cards, a row draws only those near the focus, as the app's rows do. */
const WINDOWED = 40;
/** Cards drawn past each side of the focus. */
const MARGIN = 12;
/** How near the drawn edge the focus comes before the window moves. */
const EDGE = 6;

/** Every row a mouse can scroll at its edge, with one listener for them all, so a move is measured once. */
const edgeRows = new Set<HTMLElement>();
const edge = { row: null as HTMLElement | null, speed: 0, frame: 0 };

/** Scrolls the row the mouse is at the edge of; it rests once the row can go no further. */
function edgeStep() {
  const { row, speed } = edge;
  if (!row || !speed) {
    edge.frame = 0;
    return;
  }
  const before = row.scrollLeft;
  row.scrollLeft += speed;
  edge.frame = row.scrollLeft !== before ? requestAnimationFrame(edgeStep) : 0;
}

function edgeMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return;
  // The row under the pointer by its place on screen, as the edge capsule and other layers can sit above it.
  let row: HTMLElement | null = null;
  let box: DOMRect | null = null;
  for (const el of edgeRows) {
    // Home stays laid out, hidden and inert, under other pages: its rows would take the pointer first.
    if (el.closest('[inert]')) continue;
    const r = el.getBoundingClientRect();
    if (e.clientY >= r.top && e.clientY <= r.bottom && r.width) {
      row = el;
      box = r;
      break;
    }
  }
  if (!row || !box) {
    edge.speed = 0;
    return;
  }
  const zone = Math.max(60, box.width * 0.06);
  // Full speed over the outer 40% of the zone, so a mouse thrown at the edge runs as fast as one eased in.
  const full = zone * 0.4;
  const pace = (distance: number) =>
    distance <= full
      ? 18
      : Math.max(3, Math.ceil(((zone - distance) / (zone - full)) * 18));
  const left = e.clientX - box.left;
  const right = box.right - e.clientX;
  edge.row = row;
  edge.speed = left < zone ? -pace(left) : right < zone ? pace(right) : 0;
  if (edge.speed && !edge.frame) edge.frame = requestAnimationFrame(edgeStep);
}

const edgeStop = () => {
  edge.speed = 0;
};

// Out through the top or bottom stops it. Out through a side is the mouse reaching the screen's edge or the
// page's scrollbar, still meaning "scroll this way": it goes on, resting at the row's end.
const edgeLeave = (e: MouseEvent) => {
  if (e.clientY <= 0 || e.clientY >= window.innerHeight - 1) edgeStop();
};

function scrollAtEdge(el: HTMLElement): () => void {
  if (!edgeRows.size) {
    window.addEventListener('pointermove', edgeMove);
    document.documentElement.addEventListener('mouseleave', edgeLeave);
    window.addEventListener('blur', edgeStop);
  }
  edgeRows.add(el);
  return () => {
    edgeRows.delete(el);
    if (edge.row === el) {
      edgeStop();
      edge.row = null;
    }
    if (edgeRows.size) return;
    cancelAnimationFrame(edge.frame);
    edge.frame = 0;
    window.removeEventListener('pointermove', edgeMove);
    document.documentElement.removeEventListener('mouseleave', edgeLeave);
    window.removeEventListener('blur', edgeStop);
  };
}

/**
 * A sideways row of cards. On TVs it jumps to the focused card and eases its
 * layers there on the compositor, as the app's rows do, rather than scrolling frame by frame.
 */
export function Scroller({
  scrollRef,
  rowRef,
  start = 0,
  shape = 'poster',
  children,
}: {
  scrollRef?: React.Ref<HTMLDivElement>;
  /** The element holding the cards themselves. */
  rowRef?: React.Ref<HTMLDivElement>;
  /** The card a long row opens on, which its first drawn cards surround. */
  start?: number;
  /** The cards' shape, sizing the empty places of those not drawn before one is measured. */
  shape?: 'poster' | 'wide';
  children: React.ReactNode;
}) {
  const glide = !!currentHost().tv;
  const outer = React.useRef<HTMLDivElement>(null);
  const layer = React.useRef<HTMLDivElement>(null);
  const row = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(scrollRef, () => outer.current!, []);
  React.useImperativeHandle(rowRef, () => (glide ? row : outer).current!, [
    glide,
  ]);
  const items = React.Children.toArray(children);
  const count = items.length;
  // As the app's long rows: only the cards around the focus are drawn, the rest hold their places empty.
  // Only on a TV, where drawing every card of a long row costs too much; a computer draws them all, so there are no empty places to jump over.
  const windowed = glide && count > WINDOWED;
  // As the app's window: around the opening card, then only growing, so cards drawn stay drawn.
  const [range, setRange] = React.useState<[number, number]>(() => [
    Math.max(0, start - MARGIN),
    start + 2 * MARGIN,
  ]);
  const [size, setSize] = React.useState<{ width: number; height: number }>();
  React.useEffect(() => {
    const first = (glide ? row : outer).current?.firstElementChild;
    if (size || !(first instanceof HTMLElement)) return;
    setSize({ width: first.offsetWidth, height: first.offsetHeight });
  }, [glide, size, count]);
  React.useEffect(() => {
    const el = outer.current;
    const cards = (glide ? row : outer).current;
    if (!windowed || !el || !cards) return;
    const near = (e: FocusEvent) => {
      const at = [...cards.children].findIndex((c) =>
        c.contains(e.target as Node)
      );
      if (at < 0) return;
      // Drawn before the next key, or a fast run of Rights reaches the empty places and the focus jumps to another row.
      flushSync(() =>
        setRange((r) =>
          (at - EDGE < r[0] && r[0] > 0) || at + EDGE > r[1]
            ? [
                Math.max(0, Math.min(r[0], at - MARGIN)),
                Math.max(r[1], at + 2 * MARGIN),
              ]
            : r
        )
      );
    };
    el.addEventListener('focusin', near);
    return () => el.removeEventListener('focusin', near);
  }, [glide, windowed]);
  const drawn = windowed
    ? items.map((child, i) =>
        i >= range[0] && i < range[1] ? (
          child
        ) : (
          <div
            key={`hold-${React.isValidElement(child) ? child.key : i}`}
            className="tv-card-hold"
            data-shape={shape}
            style={size}
            aria-hidden
          />
        )
      )
    : children;
  // As the app's rows: cards out of sight are marked so arrow moves needn't measure them.
  React.useEffect(() => {
    const el = outer.current;
    const cards = (glide ? row : outer).current?.children;
    if (!el || !cards) return;
    const stops = [...cards].map((card) =>
      watch(card, el, '0px', (entry) =>
        card.toggleAttribute('data-nav-out', !entry.isIntersecting)
      )
    );
    return () => stops.forEach((stop) => stop());
  }, [glide, count, range]);
  // The row follows the focus along its cards, on a TV by easing its layers and elsewhere by plain scrolling.
  React.useEffect(() => {
    const el = outer.current;
    const cards = (glide ? row : outer).current;
    if (!el || !cards) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const follow = (e: FocusEvent) => {
      let card = e.target as HTMLElement | null;
      while (card && card.parentElement !== cards) card = card.parentElement;
      if (!card) return;
      // On a TV the cards' offsets are the layer's; elsewhere they are measured in the scrolled content, padding included.
      const at = glide
        ? pad + card.offsetLeft
        : card.getBoundingClientRect().left -
          el.getBoundingClientRect().left +
          el.scrollLeft;
      const left = at;
      const right = left + card.offsetWidth;
      const from = el.scrollLeft;
      const max = el.scrollWidth - el.clientWidth;
      const to =
        left - pad < from
          ? left - pad
          : right + pad > from + el.clientWidth
            ? right + pad - el.clientWidth
            : from;
      const was = el.scrollLeft;
      el.scrollLeft = Math.max(0, Math.min(to, max));
      if (glide && layer.current && el.scrollLeft !== was)
        easeLayers(layer.current, 'X', el.scrollLeft - was);
    };
    el.addEventListener('focusin', follow);
    return () => el.removeEventListener('focusin', follow);
  }, [glide]);
  // A mouse resting at a row's edge scrolls it that way, as a pointer has no arrow keys to do it with.
  React.useEffect(() => {
    const el = outer.current;
    if (glide || !el) return;
    return scrollAtEdge(el);
  }, [glide]);
  // Cards' artwork measured against the row, as in the app, so those off to the side wait.
  const inside = (
    <RowScroller.Provider value={outer}>{drawn}</RowScroller.Provider>
  );
  if (!glide)
    return (
      <div ref={outer} className="tv-scroller" data-nav-row>
        {inside}
      </div>
    );
  return (
    <div ref={outer} className="tv-scroller tv-glide" data-nav-self-scroll>
      {Array.from({ length: GLIDE_LAYERS }).reduceRight<React.ReactNode>(
        (inside, _, i) => (
          <div ref={i === 0 ? layer : undefined} data-glide-layer>
            {inside}
          </div>
        ),
        <div ref={row} className="tv-scroller-row" data-nav-row>
          {inside}
        </div>
      )}
    </div>
  );
}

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
const CAUSTICS = causticsUrl;
// Decoded once, ahead of any switch to Ocean, so its sea draws whole from its first frame: built after it, the light
// faded in over the bare water as a flash.
const causticsTile = new Image();
causticsTile.src = CAUSTICS;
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
 * One 30 fps tick for the scene and the fish: on two loops of their own they could fall on alternate frames, and the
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

// The TV launcher's school of small fish (jinbeistudio.com's boids), at full size so they stay sharp: in their own
// canvas, drawn 30 times a second, following a slow figure-eight in the open water.
const FISH = 46;

type Fish = { x: number; y: number; vx: number; vy: number; phase: number };

/** One step of the school, tuned for 60 a second: keep together, match neighbours, keep room, follow the path. */
// The part of the sea's 1920 width on screen: all of it on a TV, its middle on a phone held upright.
const fishView = { x: 0, w: 1920 };

function swim(fish: Fish[], tick: number) {
  // The figure-eight stays in view, however much of the sea's width shows.
  // Slower round the figure-eight, and every speed below at about 60%: a calm school, as the sea at night.
  const tx = fishView.x + fishView.w * (0.55 + Math.sin(tick / 400) * 0.3);
  const ty = 1080 * 0.36 + Math.sin(tick / 200) * 1080 * 0.16;
  let gx = 0;
  let gy = 0;
  for (const f of fish) {
    gx += f.x;
    gy += f.y;
  }
  gx /= fish.length;
  gy /= fish.length;
  for (let i = 0; i < fish.length; i++) {
    const f = fish[i];
    let ax = 0,
      ay = 0,
      cx = 0,
      cy = 0,
      sx = 0,
      sy = 0,
      n = 0;
    for (let j = 0; j < fish.length; j++) {
      if (j === i) continue;
      const o = fish[j];
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      if (dx > 70 || dx < -70 || dy > 70 || dy < -70) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 70) continue;
      n++;
      ax += o.vx;
      ay += o.vy;
      cx += o.x;
      cy += o.y;
      // Room around each fish, firmer the closer they are, so the school never stacks them.
      if (d < 24) {
        const push = (24 - d) / 24 + 0.5;
        sx -= (dx / (d || 1)) * push;
        sy -= (dy / (d || 1)) * push;
      }
    }
    if (n) {
      f.vx += (ax / n - f.vx) * 0.05 + (cx / n - f.x) * 0.0008;
      f.vy += (ay / n - f.vy) * 0.05 + (cy / n - f.y) * 0.0008;
    }
    f.vx += sx * 0.12 + (tx - f.x) * 0.0006;
    f.vy += sy * 0.12 + (ty - f.y) * 0.0006;
    let top = 1.15;
    // Few neighbours: it swims for the school's middle, as scattered fish rejoin in a few seconds.
    if (n < 4) {
      const dx = gx - f.x;
      const dy = gy - f.y;
      const d = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
      f.vx += (dx / d) * 0.18;
      f.vy += (dy / d) * 0.18;
      top = 1.8;
    }
    const speed = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
    if (speed > top) {
      f.vx = (f.vx / speed) * top;
      f.vy = (f.vy / speed) * top;
    }
    f.x += f.vx;
    f.y += f.vy;
    f.phase += 0.15;
  }
}

/**
 * Draws the school in a canvas only as big as the school, moved with it (scaled from 1920x1080 to the layer by k): a
 * full-screen one was sent whole to the TV's compositor each frame. Remade, with room to spare, only when the school
 * outgrows it or shrinks well inside.
 */
function drawFish(
  g: CanvasRenderingContext2D,
  fish: Fish[],
  k: { s: number; x: number; y: number }
) {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const f of fish) {
    x0 = Math.min(x0, f.x);
    y0 = Math.min(y0, f.y);
    x1 = Math.max(x1, f.x);
    y1 = Math.max(y1, f.y);
  }
  // A fish reaches 11 px from its centre; 14 leaves room for smoothing.
  const bw = x1 - x0 + 28;
  const bh = y1 - y0 + 28;
  const c = g.canvas;
  if (bw > c.width || bh > c.height || bw * bh < (c.width * c.height) / 4) {
    c.width = Math.ceil((bw + 128) / 64) * 64;
    c.height = Math.ceil((bh + 128) / 64) * 64;
  } else {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
  }
  const ox = Math.round((x0 + x1 - c.width) / 2);
  const oy = Math.round((y0 + y1 - c.height) / 2);
  c.style.transform = `translate(${k.x}px, ${k.y}px) scale(${k.s}) translate(${ox}px, ${oy}px)`;
  g.fillStyle = 'rgba(190, 240, 248, 0.32)';
  for (const f of fish) {
    g.setTransform(1, 0, 0, 1, f.x - ox, f.y - oy);
    g.rotate(Math.atan2(f.vy, f.vx));
    g.beginPath();
    g.ellipse(0, 0, 7, 2.2, 0, 0, Math.PI * 2);
    g.fill();
    g.rotate(Math.sin(f.phase) * 0.35);
    g.beginPath();
    g.moveTo(-6, 0);
    g.lineTo(-11, -3);
    g.lineTo(-11, 3);
    g.fill();
  }
}

/** The school, fading in once the page has settled; still under a page's artwork (data-art) and with reduced motion. */
function SeaFish() {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const fish: Fish[] = Array.from({ length: FISH }, () => ({
      x: Math.random() * 1920,
      y: Math.random() * 1080 * 0.7,
      vx: Math.random() * 2 - 1,
      vy: Math.random() * 2 - 1,
      phase: Math.random() * Math.PI * 2,
    }));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let tick = 0;
    let last = 0;
    let stopTick = () => {};
    // From the school's 1920x1080 to the layer, covering it as the scene does (object-fit: cover): a tall phone
    // shows the middle of the sea at its own proportions instead of squeezed.
    const k = { s: 1, x: 0, y: 0 };
    const measure = () => {
      const layer = canvas.parentElement;
      if (!layer) return;
      const w = layer.clientWidth;
      const h = layer.clientHeight;
      k.s = Math.max(w / 1920, h / 1080);
      k.x = (w - 1920 * k.s) / 2;
      k.y = (h - 1080 * k.s) / 2;
      fishView.x = -k.x / k.s;
      fishView.w = w / k.s;
    };
    measure();
    window.addEventListener('resize', measure);
    const step = (now: number) => {
      if (document.documentElement.hasAttribute('data-art')) {
        last = now;
        return;
      }
      // Tuned for 60 steps a second; catch up after a stall without exploding.
      let steps = Math.min(Math.round((now - last) / 16.7), 4);
      last = now;
      while (steps-- > 0) swim(fish, ++tick);
      drawFish(g, fish, k);
    };
    const start = window.setTimeout(() => {
      // A few seconds of swimming first, so they come in as a school, not scattered.
      for (let n = 0; n < 240; n++) swim(fish, ++tick);
      drawFish(g, fish, k);
      canvas.classList.add('is-drawn');
      if (!still) {
        last = performance.now();
        stopTick = onSeaTick(step);
      }
    }, 2000);
    return () => {
      window.clearTimeout(start);
      window.removeEventListener('resize', measure);
      stopTick();
    };
  }, []);
  return (
    <canvas ref={ref} className="tv-sea-fish" width={1920} height={1080} />
  );
}

// Set by the layout while the player fills the screen, so the TV stops compositing a sea nobody sees.
let seaHidden = false;
const seaListeners = new Set<() => void>();
export function useHideSea(hide: boolean) {
  React.useEffect(() => {
    const set = (value: boolean) => {
      seaHidden = value;
      seaListeners.forEach((l) => l());
    };
    set(hide);
    return () => set(false);
  }, [hide]);
}

/** Jinbei's sea, mounted once at the app's root (app.tsx) under every screen of the tvOS style: sign-in, loading, who's watching and each page. */
export function Sea() {
  const tvos = useTvosStyle();
  const hidden = React.useSyncExternalStore(
    (l) => {
      seaListeners.add(l);
      return () => seaListeners.delete(l);
    },
    () => seaHidden
  );
  const [theme] = useSetting(settings.theme.seaTheme);
  if (!tvos || hidden) return null;
  if (theme === 'cinema') return <CinemaLayer />;
  return theme === 'ocean' ? (
    <SeaLayer />
  ) : (
    <AmbientLayer key={theme} kind={theme} />
  );
}

type Palette = { top: string; bottom: string; hues: string[] };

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

// Glasshouse Home's Blue theme: its sky and light, the background darkening toward the top and three lights.
const SKY = '#0a1f5c';
const LIGHT = '#4f8dff';
const BLUE: Palette = {
  top: mixColour(SKY, '#000000', 0.55),
  bottom: SKY,
  hues: [LIGHT, mixColour(LIGHT, '#ffffff', 0.35), mixColour(LIGHT, SKY, 0.35)],
};

// Glasshouse Home's afternoon colours for the particles: a lighter, cyan blue over deep navy, apart from Halo's.
const SKY_BLUE: Palette = {
  top: '#04192e',
  bottom: '#0b3456',
  hues: ['#3fb4ff', '#7fe0ff', '#5a7dff'],
};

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
  const sprites = pal.hues.map((h) => glowSprite(h, 256, 0, 0.4));
  const blobs = Array.from({ length: 4 }, (_, i) => ({
    r: rand(220, 320),
    ax: rand(0.15, 0.4),
    ay: rand(0.12, 0.3),
    fx: rand(0.03, 0.06),
    fy: rand(0.025, 0.05),
    cx: rand(0.25, 0.75),
    cy: rand(0.3, 0.7),
    ph: rand(0, Math.PI * 2),
    hue: i % 3,
  }));
  return (g, t) => {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 1;
    for (const b of blobs) {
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
  const ref = React.useRef<HTMLDivElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const pal = kind === 'particles' ? SKY_BLUE : BLUE;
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
  }, [kind]);
  return (
    <div ref={ref} className="tv-sea-layer" aria-hidden>
      {canvasPaints() ? (
        <canvas ref={canvas} className="tv-ambient" width={SW} height={SH} />
      ) : (
        <AmbientLights
          kind={kind}
          {...(kind === 'particles' ? SKY_BLUE : BLUE)}
        />
      )}
      <div className="tv-sea-abyss" />
    </div>
  );
}

/** The water, light, ripples and snow in one canvas, the school of small fish over it, and the depth shade on top. */
function SeaLayer() {
  const ref = React.useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className="tv-sea-layer tv-ocean" aria-hidden>
      {canvasPaints() ? (
        <>
          <SeaScene />
          <SeaFish />
        </>
      ) : (
        <SeaLayers swim={swim} />
      )}
      {/* Over the light, so going deeper dims it too. */}
      <div className="tv-sea-abyss" />
    </div>
  );
}

/** The artwork behind a page; `lowered` fades it out to the plain background. */
export function Backdrop({
  item,
  lowered,
  waiting,
  onReady,
  ambient,
}: {
  item: BaseItemDto | undefined;
  lowered: boolean;
  /** Lowered, shows Jinbei's ambient background instead of the blurred artwork. */
  ambient?: boolean;
  /** Kept hidden while the page loads. */
  waiting?: boolean;
  /** Told once the artwork has loaded, failed, or there is none. */
  onReady?: () => void;
}) {
  const { client } = useSession();
  const url = item && backdropUrl(client, item, { maxWidth: 1920 });
  const none = !!item && !url;
  React.useEffect(() => {
    if (none) onReady?.();
  }, [none, onReady]);
  // Marks the page while artwork covers the sea (ambient.css): the currents rest, the glass keeps its blur.
  const art = !!ambient && !lowered && !waiting && !!url;
  React.useEffect(() => {
    if (!art) return;
    document.documentElement.setAttribute('data-art', '');
    return () => document.documentElement.removeAttribute('data-art');
  }, [art]);
  // The app's saved-image cache, so artwork seen before shows at once.
  return (
    <Pinned under>
      <div
        className="tv-backdrop"
        data-lowered={lowered ? '' : undefined}
        data-waiting={waiting ? '' : undefined}
        data-ambient={ambient ? '' : undefined}
      >
        <Layers url={url ?? undefined} onReady={onReady} />
        {item && currentHost().tv && !ambient && (
          <BlurredCopy
            src={backdropUrl(client, item, { maxWidth: 480 })}
            active={lowered}
          />
        )}
      </div>
    </Pinned>
  );
}

/**
 * As the app's hero: the next artwork loads and decodes under the one showing,
 * then fades in over it, rather than the page going blank between them.
 */
function Layers({
  url,
  onReady,
}: {
  url: string | undefined;
  onReady?: () => void;
}) {
  const [layers, setLayers] = React.useState<
    { url: string; shown: boolean; faded?: boolean }[]
  >([]);
  if (url && layers[layers.length - 1]?.url !== url)
    // The newest one fully in stays under the new one; any still loading or fading is dropped.
    setLayers((l) => [
      ...l.filter((x) => x.faded).slice(-1),
      { url, shown: false },
    ]);
  // Faded in after its 0.6s transition, by the clock rather than transitionend, which a hidden page never sends.
  const fadedIn = (done: string) =>
    setLayers((l) => {
      const at = l.findIndex((x) => x.url === done);
      if (at < 0) return l;
      return [{ ...l[at]!, faded: true }, ...l.slice(at + 1)];
    });
  const show = (shown: string) => {
    onReady?.();
    setLayers((l) =>
      l.map((x) => (x.url === shown ? { ...x, shown: true } : x))
    );
    window.setTimeout(() => fadedIn(shown), 650);
  };

  return (
    <>
      {layers.map((layer) => (
        <CachedImage
          key={layer.url}
          className="tv-backdrop-layer"
          data-shown={layer.shown ? '' : undefined}
          src={layer.url}
          alt=""
          onLoad={(e) => {
            const u = layer.url;
            void e.currentTarget
              .decode()
              .catch(() => undefined)
              .then(() => show(u));
          }}
          onError={() => {
            onReady?.();
            setLayers((l) => l.filter((x) => x.url !== layer.url));
          }}
        />
      ))}
    </>
  );
}

/**
 * The artwork blurred once into a small canvas, for TVs: lowering the page then
 * only fades it in, where a live blur over the whole screen stutters.
 */
function BlurredCopy({ src, active }: { src: string | null; active: boolean }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  // Drawn only once lowered, and once per artwork, rather than for each hero turn nobody sees blurred.
  const drawn = React.useRef<string | null>(null);
  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvasPaints() || !src || !canvas || !active || drawn.current === src)
      return;
    const image = new Image();
    image.onload = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawn.current = src;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.filter = 'blur(12px) saturate(1.5) brightness(0.45)';
      // Drawn past the edges, so the blur doesn't fade them to black.
      const over = 0.12;
      const scale =
        Math.max(width / image.width, height / image.height) * (1 + over);
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
      // The backdrop's shade (.tv-backdrop::after), drawn in so the copy alone covers the screen.
      ctx.filter = 'none';
      const across = ctx.createLinearGradient(0, 0, width, 0);
      across.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
      across.addColorStop(0.45, 'rgba(0, 0, 0, 0.15)');
      across.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
      const down = ctx.createLinearGradient(0, 0, 0, height);
      down.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
      down.addColorStop(0.25, 'rgba(0, 0, 0, 0)');
      down.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      down.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      for (const shade of [across, down]) {
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, width, height);
      }
    };
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src, active]);
  if (!canvasPaints())
    return src && active ? (
      <img
        className="tv-backdrop-blur tv-backdrop-live-blur"
        src={src}
        alt=""
      />
    ) : null;
  return (
    <canvas ref={ref} className="tv-backdrop-blur" width={480} height={270} />
  );
}

export function Logo({ item }: { item: BaseItemDto }) {
  const { client } = useSession();
  const url = logoUrl(client, item, { maxWidth: 480 });
  // Tied to the URL, so a logo that failed doesn't hide the next title's.
  const [failed, setFailed] = React.useState<string | null>(null);
  return url && failed !== url ? (
    <CachedImage
      key={url}
      className="tv-logo"
      src={url}
      alt={itemTitle(item)}
      onError={() => setFailed(url)}
    />
  ) : (
    <div className="tv-title">{itemTitle(item)}</div>
  );
}

/** The details line as Apple's: kind, genres and year, each source's score, then the rating in a frame. */
export function Meta({ item, max }: { item: BaseItemDto; max?: number }) {
  const parts: string[] = [];
  if (item.Type === 'Series') parts.push(tr('TV Show'));
  else if (item.Type === 'Movie') parts.push(tr('Movie'));
  parts.push(...(item.Genres ?? []).slice(0, 2));
  if (item.ProductionYear) parts.push(String(item.ProductionYear));
  if (item.Type === 'Movie' && item.RunTimeTicks) {
    const minutes = Math.round(item.RunTimeTicks / 600_000_000);
    parts.push(
      minutes >= 60
        ? `${Math.floor(minutes / 60)}h ${minutes % 60}m`
        : `${minutes}m`
    );
  }
  const scored = scoresOf(item).length > 0;
  return (
    <div className="tv-meta">
      {parts.join(' · ')}
      {scored && (
        <>
          {parts.length > 0 && ' · '}
          <Scores item={item} max={max} />
        </>
      )}
      {item.OfficialRating && (
        <span className="tv-rating">{item.OfficialRating}</span>
      )}
    </div>
  );
}

/** Genre, year, length, rating and score, as one line. */
export function metaLine(item: BaseItemDto): string {
  const parts: string[] = [];
  if (item.Genres?.[0]) parts.push(item.Genres[0]);
  if (item.ProductionYear) parts.push(String(item.ProductionYear));
  if (item.Type === 'Movie' && item.RunTimeTicks) {
    const minutes = Math.round(item.RunTimeTicks / 600_000_000);
    parts.push(
      minutes >= 60
        ? `${Math.floor(minutes / 60)}h ${minutes % 60}m`
        : `${minutes}m`
    );
  }
  if (item.OfficialRating) parts.push(item.OfficialRating);
  if (item.CommunityRating) parts.push(`★ ${item.CommunityRating.toFixed(1)}`);
  return parts.join(' · ');
}

/** Tells whether focus sits inside an element, for pages that change as focus moves down. */
export function useFocusWithin<T extends HTMLElement>(): [
  React.RefObject<T | null>,
  boolean,
] {
  const ref = React.useRef<T>(null);
  return [ref, useFocusInside(ref)];
}

/** Whether focus sits inside the element another component holds the ref of. */
export function useFocusInside(
  ref: React.RefObject<HTMLElement | null>
): boolean {
  const [inside, setInside] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setInside(el.contains(document.activeElement));
    const later = () => window.setTimeout(update, 0);
    el.addEventListener('focusin', update);
    el.addEventListener('focusout', later);
    return () => {
      el.removeEventListener('focusin', update);
      el.removeEventListener('focusout', later);
    };
  }, [ref]);
  return inside;
}

/** Whether the page has been scrolled down past its top, by any means (wheel, trackpad, keys). */
export function useScrolledDown(enabled = true): boolean {
  const [down, setDown] = React.useState(false);
  React.useEffect(() => {
    if (!enabled) return;
    const update = () => setDown(window.scrollY > window.innerHeight * 0.2);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [enabled]);
  return down;
}

// Whether the screensaver shows, so what animates under it (the hero) can hold still.
const saver = { on: false, subs: new Set<() => void>() };
export function setSaverOn(on: boolean): void {
  if (saver.on === on) return;
  saver.on = on;
  saver.subs.forEach((notify) => notify());
}
export function useSaverOn(): boolean {
  return React.useSyncExternalStore(
    (notify) => {
      saver.subs.add(notify);
      return () => saver.subs.delete(notify);
    },
    () => saver.on
  );
}

export function Row({
  title,
  tag,
  shape,
  children,
}: {
  title: string;
  /** A small label after the title, such as what kind of catalog it is. */
  tag?: string;
  shape?: 'poster' | 'wide';
  children: React.ReactNode;
}) {
  return (
    <section className="tv-row" data-nav-group data-nav-box data-nav-resume>
      <h2>
        {title}
        {tag && (
          <span className="tv-tag" data-tag={tag.toLowerCase()}>
            {tr(tag)}
          </span>
        )}
      </h2>
      <Scroller shape={shape}>{children}</Scroller>
    </section>
  );
}

/** How long a card breathes at most while its picture loads: one with none to load stops. */
const ART_WAIT_MS = 8000;

/** A card's artwork tile: a slow breath of light (styles: .tv-art[data-loading]) until its picture has loaded. */
export function ArtTile({ children }: { children?: React.ReactNode }) {
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    if (!loading) return;
    const stop = window.setTimeout(() => setLoading(false), ART_WAIT_MS);
    return () => window.clearTimeout(stop);
  }, [loading]);
  const done = () => setLoading(false);
  return (
    <div
      className="tv-art"
      data-loading={loading ? '' : undefined}
      onLoadCapture={done}
      onErrorCapture={done}
    >
      {children}
    </div>
  );
}

/** Told which title a card's focus rests on, for a page whose artwork follows it (the hero setting's "follows"). */
export const FollowCard = React.createContext<
  ((item: BaseItemDto) => void) | null
>(null);

/** Opens the title's page unless told otherwise; kept from redrawing as its row grows. */
export const PosterCard = React.memo(function PosterCard({
  item,
  onClick,
}: {
  item: BaseItemDto;
  onClick?: () => void;
}) {
  const follow = React.useContext(FollowCard);
  const { client } = useSession();
  return (
    <ItemMenu item={item}>
      <button
        type="button"
        className="tv-card tv-poster"
        onFocus={follow ? () => follow(item) : undefined}
        data-focus="own"
        onClick={onClick ?? (() => navigate(itemPath(item)))}
      >
        <ArtTile>
          {/* The app's own artwork: sized to the card, decoded off the main thread, loaded near the screen. */}
          <Artwork
            src={(width) => posterUrl(client, item, { maxWidth: width })}
            alt=""
          />
          {item.UserData?.Played && (
            <span className="tv-watched" aria-label={tr('Watched')}>
              ✓
            </span>
          )}
        </ArtTile>
        <span className="tv-caption">{itemTitle(item)}</span>
      </button>
    </ItemMenu>
  );
});

/** A wide card with its title, subtitle and progress on the artwork. */
export function WideCard({
  item,
  subtitle,
  description,
  menu,
  offerDrop,
  onClick,
}: {
  item: BaseItemDto;
  subtitle?: string;
  /** A line of summary on the artwork, as tvOS 26's Continue Watching cards have. */
  description?: string | null;
  /** Its own menu (held Select), in place of the title's usual one. */
  menu?: React.ReactNode;
  /** A Next up episode: its menu offers "Drop show". */
  offerDrop?: boolean;
  onClick: () => void;
}) {
  const follow = React.useContext(FollowCard);
  const { client } = useSession();
  const progress = progressOf(item);
  const below = subtitle ?? itemSubtitle(item);
  const card = (
    <button
      type="button"
      className="tv-card tv-wide"
      onFocus={follow ? () => follow(item) : undefined}
      data-focus="own"
      onClick={onClick}
    >
      <ArtTile>
        <Artwork
          src={(width) => landscapeUrls(client, item, { maxWidth: width })}
          alt=""
        />
        <div className="tv-overlay">
          <strong>{itemTitle(item)}</strong>
          {below && <span>{below}</span>}
          {description && <em className="tv-card-text">{description}</em>}
          {progress != null && progress > 0 && (
            <div className="tv-progress">
              <i style={{ width: `${Math.min(progress, 1) * 100}%` }} />
            </div>
          )}
        </div>
      </ArtTile>
    </button>
  );
  return menu ? (
    <ContextMenu>
      <ContextMenuTrigger asChild>{card}</ContextMenuTrigger>
      <ContextMenuContent>{menu}</ContextMenuContent>
    </ContextMenu>
  ) : (
    <ItemMenu item={item} offerDrop={offerDrop}>
      {card}
    </ItemMenu>
  );
}

export function PersonCard({ person }: { person: BaseItemPerson }) {
  const { client } = useSession();
  const url = personImageUrl(client, person);
  const initials = (person.Name ?? '')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
  return (
    <button
      type="button"
      className="tv-card tv-person"
      data-focus="own"
      onClick={() => person.Id && navigate(to.person(person.Id))}
    >
      <div className="tv-art">
        {initials}
        {url && <img src={url} alt="" loading="lazy" />}
      </div>
      <strong>{person.Name}</strong>
      <span>{person.Role || person.Type}</span>
    </button>
  );
}

/** A request that failed, in place of what it would have shown, with a way to ask again. */
export function Failed({ what, retry }: { what: string; retry?: () => void }) {
  return (
    <div className="tv-failed" role="alert">
      <strong>{what}</strong>
      <span>{tr('Check the connection to your server, then try again.')}</span>
      {retry && (
        <button
          type="button"
          className="tv-glass tv-button"
          autoFocus
          onClick={retry}
        >
          {tr('Try again')}
        </button>
      )}
    </div>
  );
}

/** tvOS's activity indicator: spokes fading round a circle. */
export function Spinner({
  size = '3vw',
  className,
}: {
  size?: string;
  className?: string;
}) {
  // The same drawing and pace as every other loader in this style (--tv-activity).
  return (
    <div
      className={className ? `tv-spinner ${className}` : 'tv-spinner'}
      style={{ width: size, height: size }}
      role="status"
      aria-label={tr('Loading')}
    />
  );
}

/** The last card of a row, opening the whole catalog in the app's own page for it. */
export function SeeAll({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="tv-card tv-poster tv-see-all"
      data-focus="own"
      onClick={onClick}
    >
      <div className="tv-art">
        <span>{tr('See all')}</span>
      </div>
    </button>
  );
}
