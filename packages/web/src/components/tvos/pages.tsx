import React from 'react';
import { HomePage as AppHome } from '@/app/home/page';
import { ItemPage as AppItem } from '@/app/item/page';
import { useTvosStyle } from './style';

const TvosHome = React.lazy(() =>
  import('./home').then((m) => ({ default: m.TvosHome }))
);
const TvosItem = React.lazy(() =>
  import('./item').then((m) => ({ default: m.TvosItem }))
);

const own = (page: React.ReactNode) => (
  <div data-tvos="">
    <React.Suspense fallback={null}>{page}</React.Suspense>
  </div>
);

/** What the router opens for these two: our page in our style, the app's own otherwise. */
export function HomePage() {
  return useTvosStyle() ? own(<TvosHome />) : <AppHome />;
}

export function ItemPage(props: React.ComponentProps<typeof AppItem>) {
  return useTvosStyle() ? own(<TvosItem {...props} />) : <AppItem {...props} />;
}
