import React from 'react';
import { useTvosStyle } from '@/lib/tvos-style';

const TvosHome = React.lazy(() =>
  import('./home').then((m) => ({ default: m.TvosHome }))
);
const TvosItem = React.lazy(() =>
  import('./item').then((m) => ({ default: m.TvosItem }))
);

/** The pages the tvOS style draws itself; every other one is the app's. */
export const ownPage = (pathname: string) =>
  pathname === '/' || pathname.startsWith('/item/');

function Own({
  page,
  children,
}: {
  page: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!useTvosStyle()) return children;
  return (
    <div data-tvos="">
      <React.Suspense fallback={null}>{page}</React.Suspense>
    </div>
  );
}

export const OwnHome = ({ children }: { children: React.ReactNode }) => (
  <Own page={<TvosHome />}>{children}</Own>
);

export const OwnItem = ({
  children,
  ...props
}: { children: React.ReactNode } & React.ComponentProps<typeof TvosItem>) => (
  <Own page={<TvosItem {...props} />}>{children}</Own>
);
