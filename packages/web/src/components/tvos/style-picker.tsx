/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import { Select } from '@aiostreams/ui/select';
import {
  settings,
  useSetting,
  type InterfaceStyle,
  type SeaTheme,
} from '../../lib/settings';
import { SettingsCard } from '@/app/settings/_components/settings-card';
import { useTvosStyle } from '@/lib/tvos-style';
import { tr } from './i18n';

const BACKGROUNDS: { value: SeaTheme; name: string }[] = [
  { value: 'particles', name: 'Particles' },
  { value: 'halo', name: 'Halo' },
  { value: 'cinema', name: 'Cinema' },
  { value: 'ocean', name: 'Ocean' },
];

/** The theme settings' choice of look and background, kept here so the app's settings page only places it. */
export function InterfaceStyleCard() {
  const [style, setStyle] = useSetting(settings.theme.interfaceStyle);
  const [background, setBackground] = useSetting(settings.theme.seaTheme);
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
            'Behind every page. Cinema is plain, in the background colour below.'
          )}
          options={BACKGROUNDS.map(({ value, name }) => ({
            value,
            label: tr(name),
          }))}
          value={background}
          onValueChange={(value) => setBackground(value as SeaTheme)}
        />
      )}
    </SettingsCard>
  );
}
