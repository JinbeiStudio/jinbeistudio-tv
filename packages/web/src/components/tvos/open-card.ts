/* eslint-disable lingui/no-unlocalized-strings -- CSS */
import { cardImages, landscapeUrls } from '@/lib/artwork/urls';
import type { BaseItemDto } from '@/lib/jellyfin/types';

/** How a card rested on opens (card-preview.tsx), between tvOS's 0.3 s to focus a poster and 0.5 s to leave it: the app's quarter of a second felt abrupt. */
export const OPEN_MS = 450;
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
/** How much a selected card of the app's own is lifted (app-screens.css): on its frame itself, where ours has a wrapper. */
const LIFT = 1.05;
const liftOf = (frame: HTMLElement) => (frame.closest('.tv-lift') ? 1 : LIFT);

/** A frame's place without its lift, which grows it about its middle. */
export function atRest(frame: HTMLElement) {
  const r = frame.getBoundingClientRect();
  const width = frame.offsetWidth;
  const height = frame.offsetHeight;
  return new DOMRect(
    r.left + (r.width - width) / 2,
    r.top + (r.height - height) / 2,
    width,
    height
  );
}

/** The opened frame's way in. It settles from the card's lift about the card's own middle, as its edge does, or the two drift apart. */
export function slidesIn(frame: HTMLElement, shift: number): Keyframe[] {
  const lift = liftOf(frame);
  const middle = (frame.offsetWidth - Math.abs(shift)) / 2;
  if (lift > 1)
    frame.style.transformOrigin = `${shift < 0 ? middle : frame.offsetWidth - middle}px 50%`;
  return [
    { transform: `scale(${lift}) translateX(${shift}px)` },
    { transform: 'scale(1) translateX(0px)' },
  ];
}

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
    // The app's cards space their children, this one included.
    margin: '0px',
    width: `${width}px`,
    height: `${height}px`,
    borderRadius: getComputedStyle(frame).borderTopLeftRadius,
    pointerEvents: 'none',
  });
  return el;
}

/** Our cards' unwatched count, and the app's. */
const COUNT = '.tv-unwatched, [data-ui=unwatched-count]';

/** Puts a card's unwatched count on the opened one, drawn inside it: the TV renderer paints it over the card's own. */
function takeCount(from: Element, to: Element | null) {
  const count = from.querySelector(COUNT)?.cloneNode(true);
  if (!count || !to || to.querySelector(COUNT)) return;
  to.append(count);
  return count;
}

/** The selection's light and edge as the card opens: its frame, which slides in from the side, can't carry them. */
export function edgeOpening(frame: HTMLElement, grow: number, left = 0) {
  takeCount(frame, frame.querySelector('[data-ui=open-card]'));
  const width = frame.offsetWidth;
  const edge = over(frame, width, frame.offsetHeight);
  edge.className = EDGE;
  frame.after(edge);
  const done = () => edge.remove();
  edge
    .animate(
      [
        {
          left: `${left}px`,
          width: `${width - grow}px`,
          transformOrigin: `${(width - grow) / 2}px 50%`,
          transform: `scale(${liftOf(frame)})`,
        },
        {
          left: '0px',
          width: `${width}px`,
          transformOrigin: `${left + (width - grow) / 2}px 50%`,
          transform: 'scale(1)',
        },
      ],
      TIMING
    )
    .finished.then(done, done);
}

/** A grid's cell, where a card opened by keys grows in place as in a row, in left-to-right pages. */
export const cellOf = (card: HTMLElement) =>
  document.documentElement.dir === 'rtl'
    ? null
    : card.closest<HTMLElement>('[data-ui=card-grid] > *');

type Past = { left: number; right: number };
const cells = new WeakMap<HTMLElement, { past: Past; unpush: () => void }>();

const clipTo = ({ left, right }: Past, radius: string) =>
  `inset(0px ${right}px 0px ${left}px round ${radius})`;

/** Opens a grid's card over its neighbours' room, both ways at a line's end; its cell keeps its place in the grid. */
export function openCell(
  cell: HTMLElement,
  frame: HTMLElement,
  past: Past,
  push: () => () => void
) {
  const { left, right } = past;
  const from = frame.offsetWidth;
  const height = frame.offsetHeight;
  const radius = getComputedStyle(frame).borderTopLeftRadius;
  cells.set(cell, { past, unpush: push() });
  Object.assign(cell.style, {
    width: `${cell.offsetWidth + left + right}px`,
    marginLeft: `${-left}px`,
    marginRight: `${-right}px`,
    position: 'relative',
    zIndex: '1',
  });
  frame.style.height = `${height}px`;
  frame.style.aspectRatio = 'auto';
  cell.setAttribute('data-open', '');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  cell.setAttribute('data-opening', '');
  edgeOpening(frame, left + right, left);
  frame.style.transformOrigin = `${left + from / 2}px 50%`;
  // The same middle for the wrapper that lifts our cards.
  cell.style.setProperty('--tv-open-middle', `${left + from / 2}px`);
  frame
    .animate(
      [
        {
          clipPath: clipTo(past, radius),
          transform: `scale(${liftOf(frame)})`,
        },
        {
          clipPath: clipTo({ left: 0, right: 0 }, radius),
          transform: 'scale(1)',
        },
      ],
      TIMING
    )
    .finished.then(
      () => cell.removeAttribute('data-opening'),
      () => {}
    );
  frame
    .querySelector('[data-ui=open-card-poster]')
    ?.animate([{ opacity: 1 }, { opacity: 0 }], {
      ...TIMING,
      fill: 'forwards',
    });
}

export function closeCell(cell: HTMLElement, frame: HTMLElement) {
  frame.style.transformOrigin = '';
  cells.get(cell)?.unpush();
  if (!cells.delete(cell)) return;
  Object.assign(cell.style, {
    width: '',
    marginLeft: '',
    marginRight: '',
    position: '',
    zIndex: '',
  });
}

/** Call before the card shuts, and the result after: a copy of the opened card narrows and fades off it, as its row closes up. */
export function easeShut(frame: HTMLElement): () => void {
  frame.parentElement?.querySelector(`.${EDGE}`)?.remove();
  const layer = frame.querySelector<HTMLElement>('[data-ui=open-card]');
  if (!layer || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return () => {};
  const width = frame.offsetWidth;
  const height = frame.offsetHeight;
  const cell = cellOf(frame);
  const past = cell && cells.get(cell)?.past;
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
    const done = () => shell.remove();
    if (past) {
      const { borderRadius } = shell.style;
      shell.style.left = `${-past.left}px`;
      shell
        .animate(
          [
            {
              clipPath: clipTo({ left: 0, right: 0 }, borderRadius),
              opacity: 1,
            },
            { clipPath: clipTo(past, borderRadius), opacity: 0 },
          ],
          { ...TIMING, fill: 'forwards' }
        )
        .finished.then(done, done);
      return;
    }
    copy.animate(
      [{ transform: 'none' }, { transform: `translateX(${grow}px)` }],
      TIMING
    );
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
  // Opened by focus it takes the card's place, so it settles from its lift; a mouse's preview has its own way in.
  if (!still && !box.classList.contains('animate-in')) {
    const r = card.getBoundingClientRect();
    box.style.transformOrigin = `${r.left + r.width / 2 - box.offsetLeft}px 50%`;
    box.animate(
      [{ transform: `scale(${LIFT})` }, { transform: 'scale(1)' }],
      TIMING
    );
  }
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
