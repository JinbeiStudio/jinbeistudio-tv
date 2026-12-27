import { useMediaQuery } from '@aiostreams/ui/hooks/media-query';
import { tvLayout, useTouchScreen } from './device';
import { settings, useSetting } from './settings';

/** Whether home, title pages, the menu and the player take Apple TV's look: on computers and TVs, never on a phone or tablet. */
export function useTvosStyle(): boolean {
  const [style] = useSetting(settings.theme.interfaceStyle);
  const wide = useMediaQuery('(min-width: 1024px)');
  const touch = useTouchScreen();
  return style === 'tvos' && (tvLayout() || (wide && !touch));
}
