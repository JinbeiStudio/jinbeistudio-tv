/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import React from 'react';
import { useRouter } from '@tanstack/react-router';
import { BiChevronLeft, BiChevronRight } from 'react-icons/bi';
import { currentHost } from '../../lib/hosts';
import { navigate, to } from '../../lib/paths';
import { isTextField, runAction, useAction } from '../../lib/input';
import { MenuOpener, PinnedTargets, useShowSea } from './parts';
import { ownPage } from './routes';
import { Sidebar } from './sidebar';
import { tr } from './i18n';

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

// A page's first line: its title, search field or tabs.
const PAGE_HEADER = 'h1';

function pageHeader(): DOMRect | undefined {
  let found: DOMRect | undefined;
  for (const el of document.querySelectorAll<HTMLElement>(PAGE_HEADER)) {
    if (el.closest('.tv-sidebar, [data-sonner-toast], [inert]')) continue;
    const r = el.getBoundingClientRect();
    if (!r.height || r.top + window.scrollY > window.innerHeight / 4) continue;
    if (!found || r.top < found.top) found = r;
  }
  return found;
}

/** Back, top left, for a pointer or a touch; a TV's remote has its own Back key, so it shows no button. */
function BackButton({
  pathname,
  onBack,
}: {
  pathname: string;
  onBack: () => void;
}) {
  const ref = React.useRef<HTMLButtonElement>(null);
  // Level with the page's first line, which sits lower on some pages than others.
  React.useLayoutEffect(() => {
    const button = ref.current;
    if (!button) return;
    let frame = 0;
    let tries = 0;
    const align = () => {
      const header = pageHeader();
      if (!header) {
        // A page fills in after it mounts; hidden meanwhile, so it never shows in one place and then moves.
        if (++tries < 60) frame = requestAnimationFrame(align);
        else button.style.visibility = '';
        return;
      }
      const top = header.top + window.scrollY + header.height / 2;
      button.style.top = `${top - button.offsetHeight / 2}px`;
      button.style.visibility = '';
    };
    button.style.top = '';
    button.style.visibility = 'hidden';
    align();
    const again = () => {
      tries = 0;
      align();
    };
    window.addEventListener('resize', again);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', again);
    };
  }, [pathname]);
  return (
    <button
      ref={ref}
      type="button"
      aria-label={tr('Back')}
      data-label={tr('Back')}
      data-tip="below"
      className="tv-glass tv-menu-button tv-back"
      onClick={onBack}
    >
      <BiChevronLeft />
    </button>
  );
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

/** How long the page counts as gliding after an Up or Down, past its 250 ms glide. */
const GLIDING_MS = 400;
/** How long after the last arrow the sea's currents start drifting again. */
const MOVING_MS = 1500;

// On Up and Down, for TVs: `data-row-move` lifts cards at once (an eased lift re-layers the rows),
// `data-gliding` drops the glass's blur until the page settles (a TV redoes it every frame).
function useRowMoveMark() {
  React.useEffect(() => {
    if (!currentHost().tv) return;
    const html = document.documentElement;
    let settle = 0;
    let rest = 0;
    // A key listener, as the app's own move handles the arrow actions and stops there.
    const onKey = (e: KeyboardEvent) => {
      // The sea's currents hold still while the remote moves focus, leaving the TV's GPU to the move (ambient.css).
      if (e.key.startsWith('Arrow')) {
        html.setAttribute('data-moving', '');
        window.clearTimeout(rest);
        rest = window.setTimeout(
          () => html.removeAttribute('data-moving'),
          MOVING_MS
        );
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        html.setAttribute('data-row-move', '');
        // A menu or dialog moves its own list, not the page, and keeps its glass.
        if (
          document.activeElement?.closest(
            '[role=dialog], [role=menu], [role=listbox], .tv-sidebar'
          )
        )
          return;
        html.setAttribute('data-gliding', '');
        window.clearTimeout(settle);
        settle = window.setTimeout(
          () => html.removeAttribute('data-gliding'),
          GLIDING_MS
        );
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        html.removeAttribute('data-row-move');
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.clearTimeout(settle);
      window.clearTimeout(rest);
      html.removeAttribute('data-row-move');
      html.removeAttribute('data-gliding');
      html.removeAttribute('data-moving');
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

/**
 * A mouse wheel turns sideways over a row of tabs (genres, seasons) that runs off the screen:
 * their scrollbar is hidden, and only trackpads scroll sideways on their own (Windows mice don't).
 */
function useWheelSideways() {
  React.useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const row =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>('.tv-tabs')
          : null;
      if (!row || row.scrollWidth <= row.clientWidth + 1) return;
      const end = row.scrollWidth - row.clientWidth;
      if (e.deltaY < 0 ? row.scrollLeft <= 0 : row.scrollLeft >= end - 1)
        return;
      const step = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 40 : 1;
      row.scrollBy({ left: e.deltaY * step });
      // Held here so neither the page nor the app's wheel steps move too.
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('wheel', onWheel, {
      capture: true,
      passive: false,
    });
    return () =>
      window.removeEventListener('wheel', onWheel, { capture: true });
  }, []);
}

/** Beside the player rather than in the pages, which it hides. */
export function TvosPlayerParts({ playing }: { playing: boolean }) {
  usePlayerUpHides();
  return (
    <React.Suspense fallback={null}>
      {playing && <TvosPlayerInfo />}
      <TvosScreensaver playing={playing} />
    </React.Suspense>
  );
}

/** Apple TV's menu around the app's own page stack, in place of the app's navigation. */
export function TvosFrame({
  pathname,
  playing,
  children,
}: {
  pathname: string;
  playing: boolean;
  children: React.ReactNode;
}) {
  const onHome = pathname === '/';
  const own = ownPage(pathname);
  useShowSea(own && !playing);
  useWheelSideways();
  React.useLayoutEffect(() => {
    document.documentElement.dataset.tvosBuild = '';
    return () => {
      delete document.documentElement.dataset.tvosBuild;
    };
  }, []);
  // The app's artwork colours rest under the sea.
  React.useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-tvos-page', own);
    return () => document.documentElement.removeAttribute('data-tvos-page');
  }, [own]);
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
                {!onHome && !currentHost().tv && (
                  <BackButton
                    pathname={pathname}
                    onBack={() =>
                      router.history.canGoBack()
                        ? router.history.back()
                        : navigate(to.home, { replace: true })
                    }
                  />
                )}
              </div>
            )}
            <div ref={setOver} data-tvos="" className="contents" />
          </PinnedTargets.Provider>
        </MenuOpener.Provider>
      </div>
    </>
  );
}
