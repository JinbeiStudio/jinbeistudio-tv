import { cardImages, landscapeUrls } from '@/lib/artwork/urls';
import type { BaseItemDto } from '@/lib/jellyfin/types';

/** How a card rested on opens (card-preview.tsx), between tvOS's 0.3 s to focus a poster and 0.5 s to leave it: the app's quarter of a second felt abrupt. */
export const OPEN_MS = 450;
// eslint-disable-next-line lingui/no-unlocalized-strings -- CSS
export const OPEN_EASE = 'cubic-bezier(0.4, 0, 0.1, 1)';

/** The picture the opened card fades off: our wide cards also open wider, and show landscape art. */
export const openedFrom =
  (frame: HTMLElement) =>
  (
    client: Parameters<typeof landscapeUrls>[0],
    item: BaseItemDto,
    size: { maxWidth: number }
  ) =>
    frame.closest('.tv-wide')
      ? landscapeUrls(client, item, size)
      : cardImages(client, item, 'poster', size);

const TIMING = { duration: OPEN_MS, easing: OPEN_EASE };
const EDGE = 'tv-open-edge';

/** At its parent's corner, where every card's frame sits: the TV renderer's offsetLeft counts more than that. */
function over(frame: HTMLElement, width: number, height: number) {
  const parent = frame.parentElement;
  if (parent && getComputedStyle(parent).position === 'static')
    parent.style.position = 'relative';
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'absolute',
    left: '0px',
    top: '0px',
    width: `${width}px`,
    height: `${height}px`,
    borderRadius: getComputedStyle(frame).borderTopLeftRadius,
    pointerEvents: 'none',
  });
  return el;
}

/** Puts a card's unwatched count on the opened one, drawn inside it: the TV renderer paints it over the card's own. */
function takeCount(from: Element, to: Element | null) {
  const count = from.querySelector('.tv-unwatched')?.cloneNode(true);
  if (!count || !to || to.querySelector('.tv-unwatched')) return;
  to.append(count);
  return count;
}

/** The selection's light and edge as the card opens: its frame, which slides in from the side, can't carry them. */
export function edgeOpening(frame: HTMLElement, grow: number) {
  takeCount(frame, frame.querySelector('[data-ui=open-card]'));
  const width = frame.offsetWidth;
  const edge = over(frame, width, frame.offsetHeight);
  edge.className = EDGE;
  frame.after(edge);
  const done = () => edge.remove();
  edge
    .animate([{ width: `${width - grow}px` }, { width: `${width}px` }], TIMING)
    .finished.then(done, done);
}

/** Call before the card shuts, and the result after: a copy of the opened card narrows and fades off it, as its row closes up. */
export function easeShut(frame: HTMLElement): () => void {
  frame.parentElement?.querySelector(`.${EDGE}`)?.remove();
  const layer = frame.querySelector<HTMLElement>('[data-ui=open-card]');
  if (!layer || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return () => {};
  const width = frame.offsetWidth;
  const height = frame.offsetHeight;
  const copy = layer.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll('[data-ui=open-card-poster], video, iframe')
    .forEach((el) => el.remove());
  return () => {
    const grow = width - frame.offsetWidth;
    const shell = over(frame, width, height);
    shell.style.overflow = 'hidden';
    shell.append(copy);
    frame.after(shell);
    copy.animate(
      [{ transform: 'none' }, { transform: `translateX(${grow}px)` }],
      TIMING
    );
    const done = () => shell.remove();
    shell
      .animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translateX(${-grow}px)`, opacity: 0 },
        ],
        { ...TIMING, fill: 'forwards' }
      )
      .finished.then(done, done);
  };
}

/** A layout effect for a preview over its card: it takes the card's unwatched count, and once it goes, a copy fades back. */
export function fadesAway(box: HTMLElement | null, card: HTMLElement) {
  if (!box) return;
  const count = takeCount(card, box);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const since = performance.now();
  return () => {
    const copy = box.cloneNode(true) as HTMLElement;
    count?.parentNode?.removeChild(count);
    // React's development mode runs every effect twice.
    if (still || performance.now() - since < 100) return;
    copy.classList.remove('animate-in');
    copy.style.pointerEvents = 'none';
    copy.querySelectorAll('video, iframe').forEach((el) => el.remove());
    document.body.append(copy);
    const done = () => copy.remove();
    copy
      .animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'scale(0.9)' },
        ],
        { duration: 300, easing: OPEN_EASE, fill: 'forwards' }
      )
      .finished.then(done, done);
  };
}
