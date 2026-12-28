/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import React from 'react';
import { BiMenu, BiSearch } from 'react-icons/bi';
import { createPortal, flushSync } from 'react-dom';
import { SLIDE_RESIZE } from '@aiostreams/ui/carousel';
import { currentHost } from '../../lib/hosts';
import { easeLayers, GLIDE_LAYERS } from '../../lib/input/glide';
import { useSession } from '@/lib/jellyfin/session';
import { useOwnAvatar } from '@/lib/jellyfin/history';
import { usePageShown } from '../../lib/page-shown';
import { settings, useSetting } from '../../lib/settings';
import {
  backdropUrl,
  landscapeUrls,
  logoUrl,
  posterUrl,
} from '@/lib/artwork/urls';
import {
  itemSubtitle,
  itemTitle,
  progressOf,
  clockTime,
} from '../../lib/format';
import { itemPath, navigate, to } from '../../lib/paths';
import type { BaseItemDto } from '@/lib/jellyfin/types';
import { RowScroller, useNear, watch } from '@/hooks/use-in-view';
import { Artwork } from '@/components/media/cards';
import { CachedImage } from '../cached-image';
import { Scores, scoresOf } from '@/components/media/scores';
import { ItemMenu } from '@/components/media/item-menu';
import { tr } from './i18n';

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

/** What opens the sidebar, for the button beside the pill; the layout provides it. */
export const MenuOpener = React.createContext<(() => void) | null>(null);

/** The time and who is signed in, at the top right. Memoised, so a page re-rendering as it scrolls doesn't redraw it. */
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
          {clockTime(now)}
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
  // A page kept behind another keeps its fixed parts too, out of sight.
  const shown = usePageShown();
  const parts = (
    <div style={{ display: shown ? 'contents' : 'none' }}>{children}</div>
  );
  return target ? createPortal(parts, target) : parts;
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
      // From the first card on a TV, whose engines disagree on what an offset starts from; elsewhere measured in the scrolled content.
      const first = cards.firstElementChild as HTMLElement;
      const at = glide
        ? pad + card.offsetLeft - first.offsetLeft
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
    // A card opened at the row's end is shown whole; a TV's row is scrolled by the app itself.
    const opened = (e: Event) => {
      const over =
        (e.target as HTMLElement).getBoundingClientRect().right +
        pad -
        el.getBoundingClientRect().right;
      if (over > 0) el.scrollBy({ left: over, behavior: 'smooth' });
    };
    el.addEventListener('focusin', follow);
    el.addEventListener(SLIDE_RESIZE, opened);
    return () => {
      el.removeEventListener('focusin', follow);
      el.removeEventListener(SLIDE_RESIZE, opened);
    };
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

/** The artwork behind a page; `lowered` fades it out to the plain background. */
export function Backdrop({
  item,
  lowered,
  waiting,
  onReady,
}: {
  item: BaseItemDto | undefined;
  lowered: boolean;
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
  const shown = usePageShown();
  const art = shown && !lowered && !waiting && !!url;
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
      >
        <Layers url={url ?? undefined} onReady={onReady} />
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
    <section
      className="tv-row"
      data-shape={shape}
      data-nav-group
      data-nav-box
      data-nav-resume
    >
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
    // The lift apart from the picture, which the app's preview moves itself as it opens.
    <div className="tv-lift">
      <div
        className="tv-art"
        data-focus-frame
        data-loading={loading ? '' : undefined}
        onLoadCapture={done}
        onErrorCapture={done}
      >
        {children}
      </div>
    </div>
  );
}

/** Told which title a card's focus rests on, for a page whose artwork follows it (the hero setting's "follows"). */
export const FollowCard = React.createContext<
  ((item: BaseItemDto) => void) | null
>(null);

/** Opens the title's page; kept from redrawing as its row grows. */
export const PosterCard = React.memo(function PosterCard({
  item,
}: {
  item: BaseItemDto;
}) {
  const follow = React.useContext(FollowCard);
  const { client } = useSession();
  const [lines] = useSetting(settings.interface.posterLines);
  const progress = progressOf(item);
  return (
    <ItemMenu item={item}>
      <button
        type="button"
        className="tv-card tv-poster"
        onFocus={follow ? () => follow(item) : undefined}
        data-focus="own"
        onClick={() => navigate(itemPath(item))}
      >
        <ArtTile>
          {/* The app's own artwork: sized to the card, decoded off the main thread, loaded near the screen. */}
          <Artwork
            src={(width) => posterUrl(client, item, { maxWidth: width })}
            alt=""
          />
          {item.UserData?.Played ? (
            <span className="tv-watched" aria-label={tr('Watched')}>
              ✓
            </span>
          ) : (
            !!item.UserData?.UnplayedItemCount && (
              <span className="tv-watched tv-unwatched">
                {item.UserData.UnplayedItemCount}
              </span>
            )
          )}
          {progress != null && progress > 0 && !item.UserData?.Played && (
            <div className="tv-overlay" style={{ paddingTop: 0 }}>
              <div className="tv-progress">
                <i style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </ArtTile>
        {lines.includes('title') && (
          <span className="tv-caption">{itemTitle(item)}</span>
        )}
        {lines.includes('year') && !!item.ProductionYear && (
          <span className="tv-caption tv-caption-year">
            {item.ProductionYear}
          </span>
        )}
      </button>
    </ItemMenu>
  );
});

/** A wide card: its artwork, then its title, subtitle and progress on the artwork's blur. */
export function WideCard({
  item,
  subtitle,
  time,
  offerDrop,
  onClick,
}: {
  item: BaseItemDto;
  subtitle?: string;
  /** What is left to play, kept whole when the subtitle is cut. */
  time?: string | null;
  /** A Next up episode: its menu offers "Drop show". */
  offerDrop?: boolean;
  onClick: () => void;
}) {
  const follow = React.useContext(FollowCard);
  const { client } = useSession();
  const progress = progressOf(item);
  const below = subtitle ?? itemSubtitle(item);
  const art = (width: number) =>
    landscapeUrls(client, item, { maxWidth: width });
  return (
    <ItemMenu item={item} offerDrop={offerDrop}>
      <button
        type="button"
        className="tv-card tv-wide tv-tall"
        data-episode={item.Type === 'Episode' ? '' : undefined}
        data-started={
          item.UserData?.Played || (progress ?? 0) > 0 ? '' : undefined
        }
        onFocus={follow ? () => follow(item) : undefined}
        data-focus="own"
        onClick={onClick}
      >
        <ArtTile>
          <div className="tv-art-top">
            <Artwork src={art} alt="" />
          </div>
          <div className="tv-art-blur" aria-hidden>
            <div>
              <Artwork src={art} alt="" />
            </div>
          </div>
          <div className="tv-overlay">
            <strong>{itemTitle(item)}</strong>
            {(below || time) && (
              <span className="tv-wide-line">
                {below && <span>{below}</span>}
                {time && <span>{below ? `\u00a0· ${time}` : time}</span>}
              </span>
            )}
            {progress != null && progress > 0 && (
              <div className="tv-progress">
                <i style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
        </ArtTile>
      </button>
    </ItemMenu>
  );
}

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
export function Spinner({ className }: { className?: string }) {
  // The same drawing and pace as every other loader in this style (--tv-activity).
  return (
    <div
      className={className ? `tv-spinner ${className}` : 'tv-spinner'}
      style={{ width: '3vw', height: '3vw' }}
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
      <div className="tv-lift">
        <div className="tv-art">
          <span>{tr('See all')}</span>
        </div>
      </div>
    </button>
  );
}
