/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import React from 'react';
import {
  useChildMatches,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { GlideLayers } from '@/components/shell/glide-layers';
import { BiChevronRight } from 'react-icons/bi';
import { currentHost } from '../../lib/hosts';
import { isTextField, runAction, useAction } from '../../lib/input';
import { setWashPaused, setWashVisible } from '@/lib/artwork/background';
import { useHideSea } from './background';
import { MenuOpener, PinnedTargets } from './parts';
import { Sidebar } from './sidebar';
import { tr } from './i18n';
import { useTvosStyle } from './style';

const TvosPlayerInfo = React.lazy(() =>
  import('./player-info').then((m) => ({ default: m.PlayerInfo }))
);
const TvosScreensaver = React.lazy(() =>
  import('./screensaver').then((m) => ({ default: m.Screensaver }))
);

const FOCUSABLE =
  'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Whether the page has anything focusable to the left of `el` on its line, scrolled out of a row included. */
function somethingLeftOf(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  // A row's cards scrolled out of sight are still to its left, so a row is looked at whole.
  const row = el.closest('[data-nav-row]');
  if (row) return !row.firstElementChild?.contains(el);
  // Only the page showing: the kept home under it has hundreds of cards.
  const page =
    el.closest('[data-page]') ??
    el.closest('[data-ui="shell"]') ??
    document.body;
  for (const other of page.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    if (other === el || other.contains(el) || el.contains(other)) continue;
    if (other.closest('.tv-sidebar, [inert], [data-nav-out]')) continue;
    const o = other.getBoundingClientRect();
    if (!o.width || !o.height) continue;
    if (o.right <= r.left + 1 && o.bottom > r.top && o.top < r.bottom)
      return true;
  }
  return false;
}

/** A slim glass capsule down the left edge: the menu is that way. Not focusable, so the remote's Left keeps its own way of opening it. */
function EdgeCapsule({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      data-nav-out=""
      aria-label={tr('Menu')}
      className="tv-glass tv-edge-capsule"
      onClick={onOpen}
    >
      <i className="tv-edge-grab" />
      <BiChevronRight />
    </button>
  );
}

// On Up and Down, for TVs: `data-row-move` lifts cards at once (an eased lift re-layers the rows).
function useRowMoveMark() {
  React.useEffect(() => {
    if (!currentHost().tv) return;
    const html = document.documentElement;
    // A key listener, as the app's own move handles the arrow actions and stops there.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
        html.setAttribute('data-row-move', '');
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        html.removeAttribute('data-row-move');
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      html.removeAttribute('data-row-move');
    };
  }, []);
}

// UIKit's 0.08 radian: how far a focused card leans.
const LEAN_DEG = 4.6;

/** What leans to the pointer: our cards and the app's. */
const CARDS =
  ".tv-card, [data-ui='poster-card'], [data-ui='wide-card'], [data-ui='person-card'], [data-ui='season-poster']";

/** The card under a pointer leans to it and its light follows, as tvOS's do to a finger on the remote. */
function useCardLean() {
  React.useEffect(() => {
    if (
      currentHost().tv ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    let last: HTMLElement | null = null;
    const set = (el: HTMLElement, x: number | null, y = 0) => {
      const put = (name: string, value: string) =>
        x === null
          ? el.style.removeProperty(name)
          : el.style.setProperty(name, value);
      put('--tv-lean-x', `${y * LEAN_DEG}deg`);
      put('--tv-lean-y', `${-(x ?? 0) * LEAN_DEG}deg`);
      put('--tv-shine-x', `${50 + (x ?? 0) * 40}%`);
      put('--tv-shine-y', `${30 + y * 40}%`);
    };
    const onMove = (e: PointerEvent) => {
      const card =
        e.pointerType === 'mouse' && e.target instanceof Element
          ? e.target.closest(CARDS)
          : null;
      const art =
        card?.querySelector<HTMLElement>('.tv-lift, [data-focus-frame]') ??
        null;
      if (last && last !== art) set(last, null);
      last = art;
      if (!art) return;
      const box = art.getBoundingClientRect();
      const at = (v: number) => Math.max(-1, Math.min(1, v * 2 - 1));
      set(
        art,
        at((e.clientX - box.left) / box.width),
        at((e.clientY - box.top) / box.height)
      );
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (last) set(last, null);
    };
  }, []);
}

/** On a TV, Up from the player controls' top row hides them, as Back does: nothing lies above to move to. */
function usePlayerUpHides() {
  React.useEffect(() => {
    if (!currentHost().tv) return;
    const onKey = (e: KeyboardEvent) => {
      const from = e.target;
      if (
        e.key !== 'ArrowUp' ||
        !(from instanceof HTMLElement) ||
        !from.closest("[data-ui='player-controls']")
      )
        return;
      // After the app's own move, which leaves the focus where it was when nothing is above.
      window.setTimeout(() => {
        if (document.activeElement === from) runAction('back', 'Escape');
      }, 0);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

/** Beside the player rather than in the pages, which it hides. */
export function TvosPlayerParts({ playing }: { playing: boolean }) {
  return useTvosStyle() ? <PlayerParts playing={playing} /> : null;
}

function PlayerParts({ playing }: { playing: boolean }) {
  usePlayerUpHides();
  return (
    <React.Suspense fallback={null}>
      {playing && <TvosPlayerInfo />}
      <TvosScreensaver playing={playing} />
    </React.Suspense>
  );
}

/** The artwork's colours behind the app's pages; our background takes their place, and the glass made for them stays. */
export function useTvosWash(shown: boolean, playing: boolean) {
  const tvos = useTvosStyle();
  React.useEffect(() => setWashPaused(playing || tvos), [playing, tvos]);
  React.useLayoutEffect(() => {
    setWashVisible(shown);
    if (!tvos) return;
    const root = document.documentElement;
    root.setAttribute('data-art-wash', '');
    return () => root.removeAttribute('data-art-wash');
  }, [shown, tvos]);
}

interface FrameProps {
  pathname: string;
  playing: boolean;
  children: React.ReactNode;
}

/** The app's page layers, with Apple TV's menu around them in place of the app's navigation. */
export function TvosLayers(props: React.ComponentProps<typeof GlideLayers>) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const playing = useChildMatches({
    select: (matches) => !!matches[0]?.pathname.startsWith('/play/'),
  });
  const layers = <GlideLayers {...props} />;
  return useTvosStyle() ? (
    <Frame pathname={pathname} playing={playing}>
      {layers}
    </Frame>
  ) : (
    layers
  );
}

function Frame({ pathname, playing, children }: FrameProps) {
  const onHome = pathname === '/';
  useHideSea(playing);
  // The sidebar, as the Apple TV app's: Back at the home (or with nowhere to go back to) opens it, Back again closes it.
  const [sidebar, setSidebar] = React.useState(false);
  const closeSidebar = React.useCallback(() => setSidebar(false), []);
  const openSidebar = React.useCallback(() => setSidebar(true), []);
  React.useEffect(() => setSidebar(false), [pathname, playing]);
  // Marks the page while the sidebar is open: the glass behind it goes flat on TVs (ambient.css), redone each frame otherwise.
  React.useEffect(() => {
    if (!sidebar) return;
    document.documentElement.setAttribute('data-sidebar', '');
    return () => document.documentElement.removeAttribute('data-sidebar');
  }, [sidebar]);
  const router = useRouter();
  const [under, setUnder] = React.useState<HTMLDivElement | null>(null);
  const [over, setOver] = React.useState<HTMLDivElement | null>(null);
  const pinned = React.useMemo(() => ({ under, over }), [under, over]);
  useAction(
    'back',
    () => {
      // As the app's Back: out of a field first, so typing (settings, search) isn't left by it.
      const field = document.activeElement;
      if (isTextField(field)) {
        field.blur();
        return true;
      }
      if (sidebar) {
        // At the top of the app, Back from the sidebar leaves it, as Apple TV goes to its home screen.
        const exit = onHome ? currentHost().exit : undefined;
        if (exit) exit();
        else setSidebar(false);
        return true;
      }
      if (!onHome && router.history.canGoBack()) {
        router.history.back();
        return true;
      }
      setSidebar(true);
      return true;
    },
    !playing
  );
  // Left from the leftmost thing on a page, or the pointer at the screen's left edge, opens it too.
  // Run as the app's Left action, before its own move, so focus is still where the press found it.
  // A held Left running along a row stops at the first card; only a fresh press goes on.
  const leftHeld = React.useRef(false);
  React.useEffect(() => {
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') leftHeld.current = false;
    };
    window.addEventListener('keyup', up, true);
    return () => window.removeEventListener('keyup', up, true);
  }, []);
  useAction(
    'nav.left',
    (input) => {
      const held = leftHeld.current;
      if (input === 'ArrowLeft') leftHeld.current = true;
      if (sidebar || held) return false;
      const el = document.activeElement;
      if (
        !(el instanceof HTMLElement) ||
        el.closest('.tv-sidebar, [role=menu], [role=dialog]') ||
        isTextField(el) ||
        somethingLeftOf(el)
      )
        return false;
      setSidebar(true);
      return true;
    },
    !playing
  );
  React.useEffect(() => {
    if (playing) return;
    let dwell = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.clientX > 4) {
        window.clearTimeout(dwell);
        dwell = 0;
        return;
      }
      // As the Left key: only off the first cover. A row scrolled along first scrolls back to its start.
      // Whatever is stacked there counts, the edge capsule included, which sits above the rows along the edge.
      const row = document
        .elementsFromPoint(e.clientX, e.clientY)
        .map((el) => el.closest('.tv-scroller'))
        .find(Boolean);
      if (row && row.scrollLeft > 2) return;
      // Over a row, the mouse that has just scrolled it back to its start must rest a moment (a quarter of a second), or the menu would open as it arrives.
      if (!row) return setSidebar(true);
      if (dwell) return;
      dwell = window.setTimeout(() => {
        dwell = 0;
        if (row.scrollLeft <= 2) setSidebar(true);
      }, 250);
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      window.clearTimeout(dwell);
      window.removeEventListener('pointermove', onMove);
    };
  }, [playing, sidebar]);
  // The sidebar closes when the mouse leaves it; on Right it closes itself.
  React.useEffect(() => {
    if (!sidebar) return;
    const bar = document.querySelector('.tv-sidebar');
    if (!bar) return;
    // Opened from the screen's left edge or by a button far away, the mouse is not in it yet: it counts once it is.
    let entered = false;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const box = bar.getBoundingClientRect();
      if (e.clientX <= box.right) entered = true;
      else if (entered && e.clientX > box.right + 12) setSidebar(false);
    };
    // A click anywhere else closes it too, which covers a menu opened by its button, where the mouse never was.
    const away = (e: PointerEvent) => {
      if (
        !(e.target as Element | null)?.closest(
          '.tv-sidebar, .tv-menu-button, .tv-edge-capsule'
        )
      )
        setSidebar(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', away, true);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', away, true);
    };
  }, [sidebar]);
  useRowMoveMark();
  useCardLean();
  // The desktop app's Back leaves full screen before anything else, the player's too; a TV interface stays full screen.
  React.useEffect(() => {
    const host = currentHost();
    const saved = host.back;
    host.back = undefined;
    return () => {
      host.back = saved;
    };
  }, []);
  // Backspace (when not typing) and Cmd+[ go back too, as a Mac's usual keys for it.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const back =
        (e.key === 'Backspace' &&
          !e.metaKey &&
          !e.ctrlKey &&
          !isTextField(document.activeElement)) ||
        (e.key === '[' && e.metaKey);
      if (back && runAction('back', 'Escape')) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      {!playing && (
        <div data-tvos="" className="contents">
          <Sidebar open={sidebar} pathname={pathname} onClose={closeSidebar} />
        </div>
      )}
      {/* While the sidebar is open the page underneath can't take the focus, as on Apple TV. */}
      <div inert={sidebar} className="contents">
        <MenuOpener.Provider value={openSidebar}>
          <PinnedTargets.Provider value={pinned}>
            <div ref={setUnder} data-tvos="" className="contents" />
            {/* Drawn once the places for fixed things exist, so none starts a frame inside the moving page. */}
            {under && over && children}
            {!playing && !sidebar && (
              <div data-tvos="" className="contents">
                <EdgeCapsule onOpen={openSidebar} />
              </div>
            )}
            <div ref={setOver} data-tvos="" className="contents" />
          </PinnedTargets.Provider>
        </MenuOpener.Provider>
      </div>
    </>
  );
}
