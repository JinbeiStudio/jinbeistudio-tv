import { cardImages, landscapeUrls } from '@/lib/artwork/urls';
import type { BaseItemDto } from '@/lib/jellyfin/types';

/** How a card rested on opens (card-preview.tsx), between tvOS's 0.3 s to focus a poster and 0.5 s to leave it: the app's quarter of a second felt abrupt. */
export const OPEN_MS = 450;
// eslint-disable-next-line lingui/no-unlocalized-strings -- CSS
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
