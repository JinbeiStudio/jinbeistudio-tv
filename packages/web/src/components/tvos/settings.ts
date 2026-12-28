import { device } from '@/lib/settings/store';

const INTERFACE_STYLES = ['tvos', 'aiostreams'] as const;
export type InterfaceStyle = (typeof INTERFACE_STYLES)[number];

const SEA_THEMES = ['halo', 'particles', 'cinema', 'ocean'] as const;
export type SeaTheme = (typeof SEA_THEMES)[number];

/** Halo's and Particles' own blues, also choices among the theme's colours (settings-cards.tsx). */
export const HALO_BLUE = '#4f8dff';
export const PARTICLES_BLUE = '#3fb4ff';

const GLASS_MODES = ['light', 'dark'] as const;
export type GlassMode = (typeof GLASS_MODES)[number];

/** Our own settings, each kept on the device. */
export const tvosSettings = {
  /** The pages' look: Apple TV's or the app's own. */
  interfaceStyle: device<InterfaceStyle>(
    'aiostreams-web-theme-interface-style',
    'tvos',
    INTERFACE_STYLES
  ),
  // A new key (it was …-theme-sea), so that every device starts again on Halo.
  /** What moves behind every page. */
  seaTheme: device<SeaTheme>('aiostreams-web-theme-scene', 'halo', SEA_THEMES),
  /** The glass of buttons, menus and panels: light, or black. */
  glassMode: device<GlassMode>(
    'aiostreams-web-theme-glass-mode',
    'light',
    GLASS_MODES
  ),
  /** A desktop app driven by a TV remote: the player's keys behave as on TVs (`remoteDriven`). */
  tvRemote: device<boolean>('aiostreams-web-controls-tv-remote', false),
};
