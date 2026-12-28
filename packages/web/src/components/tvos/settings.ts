import { device } from '@/lib/settings/store';

const INTERFACE_STYLES = ['tvos', 'aiostreams'] as const;
export type InterfaceStyle = (typeof INTERFACE_STYLES)[number];

const SEA_THEMES = ['particles', 'halo', 'cinema', 'ocean'] as const;
export type SeaTheme = (typeof SEA_THEMES)[number];

/** Halo's and Particles' own blues, also choices among the theme's colours (settings-cards.tsx). */
export const HALO_BLUE = '#4f8dff';
export const PARTICLES_BLUE = '#3fb4ff';

/** Our own settings, each kept on the device. */
export const tvosSettings = {
  /** The pages' look: Apple TV's or the app's own. */
  interfaceStyle: device<InterfaceStyle>(
    'aiostreams-web-theme-interface-style',
    'tvos',
    INTERFACE_STYLES
  ),
  /** What moves behind every page. */
  seaTheme: device<SeaTheme>(
    'aiostreams-web-theme-sea',
    'particles',
    SEA_THEMES
  ),
  /** A desktop app driven by a TV remote: the player's keys behave as on TVs (`remoteDriven`). */
  tvRemote: device<boolean>('aiostreams-web-controls-tv-remote', false),
};
