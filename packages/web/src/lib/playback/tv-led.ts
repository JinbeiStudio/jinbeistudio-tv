import React from 'react';

/**
 * A film playing TV-led: the desktop app's mpv sends it to the TV through
 * Suisui, which draws the page over it, glass included. Its picture fills the
 * TV, so it has no small player.
 */
let on = false;
const listeners = new Set<() => void>();

export const tvLed = (): boolean => on;

export function setTvLed(next: boolean): void {
  if (next === on) return;
  on = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useTvLed = (): boolean =>
  React.useSyncExternalStore(subscribe, tvLed);
