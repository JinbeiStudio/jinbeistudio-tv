import React from 'react';

/**
 * A film playing TV-led: the desktop app's mpv sends it to the TV through
 * Suisui, which draws the page over it from snapshots. Its picture fills the
 * TV, so it has no small player, and snapshots drop the glass's blur.
 */
let on = false;
const listeners = new Set<() => void>();

export const tvLed = (): boolean => on;

export function setTvLed(next: boolean): void {
  if (next === on) return;
  on = next;
  document.documentElement.toggleAttribute('data-tv-led', on);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useTvLed = (): boolean =>
  React.useSyncExternalStore(subscribe, tvLed);
