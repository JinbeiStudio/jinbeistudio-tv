import { tvLayout } from '@/lib/device';
import { currentHost } from '@/lib/hosts';
import { settings } from '@/lib/settings';

/** The Windows, macOS and Linux apps. */
export const desktopApp = (): boolean => currentHost().name === 'desktop';

/**
 * Driven by a TV remote: the TV layout, or a desktop app with the TV remote setting on.
 * Only how keys behave follows that setting; the look stays the computer's.
 */
export const remoteDriven = (): boolean =>
  tvLayout() || (desktopApp() && settings.controls.tvRemote.read());
