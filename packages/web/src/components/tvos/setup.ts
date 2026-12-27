import type { QueryClient } from '@tanstack/react-query';
import { i18n } from '@lingui/core';
import { clearCategory } from '@/lib/cache';
import './tvos.css';
import { noticeNewPage } from './web-update';

/** What Jinbei Studio sets up once, before the app draws. */
export function setupJinbei(queryClient: QueryClient): void {
  noticeNewPage();
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...defaults,
    // A TV coming back would refetch every list at once and freeze for seconds; lists refresh as they are opened.
    queries: { ...defaults.queries, refetchOnWindowFocus: false },
  });
  // Titles and lists are the server's, written in the language it was asked for.
  let language = i18n.locale;
  i18n.on('change', () => {
    const before = language;
    language = i18n.locale;
    if (!before || before === language) return;
    void Promise.all(
      (['home', 'titles', 'history', 'search'] as const).map(clearCategory)
    ).then(() => queryClient.resetQueries());
  });
}
