import { currentHost } from '@/lib/hosts';
import { appBridge } from '@/lib/hosts/shell/bridge';
import { settings } from '@/lib/settings';

/** The Windows, macOS and Linux apps. */
export const desktopApp = (): boolean =>
  !!appBridge() && appBridge()?.platform !== 'android';

/**
 * Driven by a TV remote: a TV, or a desktop app with the TV remote setting on.
 * Only how keys behave follows it; the look stays the computer's.
 */
export const remoteDriven = (): boolean =>
  !!currentHost().tv || (desktopApp() && settings.controls.tvRemote.read());
