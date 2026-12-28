/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import { Select } from '@aiostreams/ui/select';
import { THEME_PRESETS } from '@aiostreams/ui/utils/palette';
import { Switch } from '@/components/switch';
import { settings, useSetting } from '@/lib/settings';
import { SettingsCard } from '@/app/settings/_components/settings-card';
import { tr } from './i18n';
import { desktopApp } from './remote';
import {
  HALO_BLUE,
  PARTICLES_BLUE,
  tvosSettings,
  type GlassMode,
  type InterfaceStyle,
  type SeaTheme,
} from './settings';
import { useTvosStyle } from './style';

const BACKGROUNDS: { value: SeaTheme; name: string }[] = [
  { value: 'particles', name: 'Particles' },
  { value: 'halo', name: 'Halo' },
  { value: 'cinema', name: 'Cinema' },
  { value: 'ocean', name: 'Ocean' },
];

// Added to the app's own list, so its settings page shows them without an edit there.
if (!THEME_PRESETS.some((preset) => preset.accent === HALO_BLUE))
  THEME_PRESETS.splice(
    1,
    0,
    ...[
      { name: 'Particles blue', background: '#040b12', accent: PARTICLES_BLUE },
      { name: 'Halo blue', background: '#050914', accent: HALO_BLUE },
    ].map(({ name, ...colours }) => ({
      ...colours,
      // Read as it is drawn, in the language then chosen.
      get name() {
        return tr(name);
      },
    }))
  );

/** The theme settings' choice of look and background, kept here so the app's settings page only places it. */
export function InterfaceStyleCard() {
  const [style, setStyle] = useSetting(tvosSettings.interfaceStyle);
  const [background, setBackground] = useSetting(tvosSettings.seaTheme);
  const [mode, setMode] = useSetting(tvosSettings.glassMode);
  const [surface] = useSetting(settings.theme.glassSurface);
  const tvos = useTvosStyle();
  return (
    <SettingsCard name="interface-style" title={tr('Interface')} holds="device">
      <Select
        label={tr('Interface')}
        help={tr(
          "Apple TV's look for home, title pages, the menu and the player, or the app's own."
        )}
        options={[
          { value: 'tvos', label: 'tvOS' },
          { value: 'aiostreams', label: 'AIOStreams' },
        ]}
        value={style}
        onValueChange={(value) => setStyle(value as InterfaceStyle)}
      />
      {tvos && (
        <Select
          label={tr('Background')}
          help={tr(
            'Behind every page. Particles and Halo take the accent colour below, Cinema the background colour.'
          )}
          options={BACKGROUNDS.map(({ value, name }) => ({
            value,
            label: tr(name),
          }))}
          value={background}
          onValueChange={(value) => setBackground(value as SeaTheme)}
        />
      )}
      {/* A solid surface has no glass to darken. */}
      {tvos && surface !== 'solid' && (
        <Select
          label={tr('Mode')}
          help={tr('The glass of buttons, menus and panels: light, or black.')}
          options={[
            { value: 'light', label: tr('Light mode') },
            { value: 'dark', label: tr('Dark mode') },
          ]}
          value={mode}
          onValueChange={(value) => setMode(value as GlassMode)}
        />
      )}
    </SettingsCard>
  );
}

/** Desktop apps only: TVs already behave this way, and phones have no remote. */
export function TvRemoteSwitch() {
  const [on, setOn] = useSetting(tvosSettings.tvRemote);
  if (!desktopApp()) return null;
  return (
    <Switch
      side="right"
      label={tr('TV remote')}
      help={tr(
        'For a TV remote driving this computer: in the player, Up and Down bring up the buttons instead of changing the volume, Back hides them first, holding Left or Right skips faster and faster, and Next episode takes focus, as on a TV.'
      )}
      value={on}
      onValueChange={setOn}
    />
  );
}
