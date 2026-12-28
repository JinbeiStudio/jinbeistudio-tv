/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import React from 'react';
import {
  Artwork,
  type ArtworkSource,
  type PosterCardProps,
} from '@/components/media/cards';
import { Anchor } from '@/components/anchor';
import { settings, useSetting } from '@/lib/settings';
import { tr } from './i18n';

/** How long a card breathes at most while its picture loads: one with none to load stops. */
const ART_WAIT_MS = 8000;

/** A card's artwork tile: a slow breath of light (styles: .tv-art[data-loading]) until its picture has loaded. */
export function ArtTile({ children }: { children?: React.ReactNode }) {
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    if (!loading) return;
    const stop = window.setTimeout(() => setLoading(false), ART_WAIT_MS);
    return () => window.clearTimeout(stop);
  }, [loading]);
  const done = () => setLoading(false);
  return (
    // The lift apart from the picture, which the app's preview moves itself as it opens.
    <div className="tv-lift">
      <div
        className="tv-art"
        data-focus-frame
        data-loading={loading ? '' : undefined}
        onLoadCapture={done}
        onErrorCapture={done}
      >
        {children}
      </div>
    </div>
  );
}

function Marks({
  watched,
  unwatched,
}: {
  watched?: boolean;
  unwatched?: number | null;
}) {
  if (watched)
    return (
      <span className="tv-watched" aria-label={tr('Watched')}>
        ✓
      </span>
    );
  return unwatched ? (
    <span className="tv-watched tv-unwatched">{unwatched}</span>
  ) : null;
}

function Progress({ percent }: { percent?: number | null }) {
  return percent ? (
    <div className="tv-progress">
      <i style={{ width: `${percent}%` }} />
    </div>
  ) : null;
}

/** What a poster shows, on our home as on every other page. */
export function PosterFace({
  image,
  title,
  year,
  watched,
  unwatched,
  progress,
  children,
}: {
  image: ArtworkSource;
  title: string;
  year?: React.ReactNode;
  watched?: boolean;
  unwatched?: number | null;
  progress?: number | null;
  /** Drawn over the picture. */
  children?: React.ReactNode;
}) {
  const [lines] = useSetting(settings.interface.posterLines);
  return (
    <>
      <ArtTile>
        {/* The app's own artwork: sized to the card, decoded off the main thread, loaded near the screen. */}
        <Artwork src={image} alt="" />
        {children}
        <Marks watched={watched} unwatched={unwatched} />
        {!!progress && !watched && (
          <div className="tv-overlay" style={{ paddingTop: 0 }}>
            <Progress percent={progress} />
          </div>
        )}
      </ArtTile>
      {lines.includes('title') && <span className="tv-caption">{title}</span>}
      {lines.includes('year') && !!year && (
        <span className="tv-caption tv-caption-year">{year}</span>
      )}
    </>
  );
}

/** What a wide card shows: its artwork, then its title, subtitle and progress on the artwork's blur. */
export function WideFace({
  image,
  title,
  subtitle,
  time,
  progress,
  children,
}: {
  image: ArtworkSource;
  title: string;
  subtitle?: string | null;
  /** What is left to play, kept whole when the subtitle is cut. */
  time?: string | null;
  progress?: number | null;
  /** Drawn over the picture. */
  children?: React.ReactNode;
}) {
  return (
    <ArtTile>
      <div className="tv-art-top">
        <Artwork src={image} alt="" />
      </div>
      <div className="tv-art-blur" aria-hidden>
        <div>
          <Artwork src={image} alt="" />
        </div>
      </div>
      {children}
      <div className="tv-overlay">
        <strong>{title}</strong>
        {(subtitle || time) && (
          <span className="tv-wide-line">
            {subtitle && <span>{subtitle}</span>}
            {time && <span>{subtitle ? `\u00a0· ${time}` : time}</span>}
          </span>
        )}
        <Progress percent={progress} />
      </div>
    </ArtTile>
  );
}

/** The app's poster card with our home's faces, on the pages that stay the app's. */
export function AppPosterCard({
  card,
  animated,
  onActive,
}: {
  card: PosterCardProps;
  /** The app's moving poster, while the card is active. */
  animated?: React.ReactNode;
  onActive?: (active: boolean) => void;
}) {
  const { shape = 'poster', image, title, subtitle, progress } = card;
  const { watched, unwatched } = card;
  const wide = shape === 'landscape';
  return (
    <Anchor
      data-ui="poster-card"
      data-shape={shape}
      data-type={card.itemType}
      href={card.href}
      title={title}
      data-focus="own"
      className={wide ? 'tv-card tv-wide tv-tall' : 'tv-card tv-poster'}
      {...(onActive && {
        onPointerEnter: () => onActive(true),
        onPointerLeave: () => onActive(false),
        onFocus: (e: React.FocusEvent<HTMLAnchorElement>) =>
          onActive(e.currentTarget.matches(':focus-visible')),
        onBlur: () => onActive(false),
      })}
    >
      {wide ? (
        <WideFace
          image={image}
          title={title}
          subtitle={subtitle}
          progress={watched ? null : progress}
        >
          {animated}
          <Marks watched={watched} unwatched={unwatched} />
        </WideFace>
      ) : (
        <PosterFace
          image={image}
          title={title}
          year={subtitle}
          watched={watched}
          unwatched={unwatched}
          progress={progress}
        >
          {animated}
        </PosterFace>
      )}
    </Anchor>
  );
}
