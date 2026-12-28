/* eslint-disable lingui/no-unlocalized-strings -- the tvOS style's words go through tr() (./i18n), which this rule doesn't know */
import React from 'react';
import {
  BiListUl,
  BiLoaderAlt,
  BiMoviePlay,
  BiPlay,
  BiRevision,
  BiStop,
} from 'react-icons/bi';
import {
  openingSeason,
  useEpisodes,
  useItem,
  useNextUpFor,
  useSeasons,
  useShowAhead,
} from '@/lib/jellyfin/queries';
import { SecondaryActions } from '@/app/item/_components/actions';
import { Similar } from '@/app/item/_components/similar';
import { CastAndCrew } from '@/components/media/people';
import { SeasonPills } from '@/components/media/season-pills';
import { ExternalLinks } from '@/components/media/external-links';
import { useSession } from '@/lib/jellyfin/session';
import { landscapeUrls } from '@/lib/artwork/urls';
import { EpisodeList } from '@/components/media/episodes';
import { settings, useSetting } from '@/lib/settings';
import { usePageShown } from '@/lib/page-shown';
import { Artwork } from '@/components/media/cards';
import { useExternalReturn } from '../../lib/playback/external-return';
import {
  genreName,
  duration,
  episodeMarks,
  lacksDetails,
  markLabel,
  progressOf,
  ticksToMs,
  unavailableKind,
  unavailableLabel,
  untilLabel,
} from '../../lib/format';
import { navigate, to } from '../../lib/paths';
import { formatLocale } from '../../lib/i18n';
import { airsLine } from '@/app/item/_components/details';
import { linksFor, NextAiring } from '@/app/item/_components/header';
import { NoDetails } from '@/app/item/_components/no-details';
import { seasonSummary } from '@/app/item/_components/seasons';
import type { BaseItemDto } from '@/lib/jellyfin/types';
import {
  PickOnArrival,
  usePreloadVersions,
  useVersionPicker,
} from '@/features/versions/version-picker';
import { ItemMenu } from '@/components/media/item-menu';
import { upToIndex } from '@/components/media/episodes';
import { ArtTile } from './card-face';
import {
  Backdrop,
  Logo,
  Meta,
  Spinner,
  useFocusInside,
  useScrolledDown,
  Failed,
  Later,
  Pinned,
  Scroller,
} from './parts';
import { tr } from './i18n';
import { useTvosTrailer, type TvosTrailer } from './trailer';
import { CollectionMembers, CollectionVideo } from './collection';
import { trailersOf } from '@/lib/playback/trailers';

/**
 * A title's page as the Apple TV app lays it out: the artwork full screen with
 * its logo and Play, then seasons and episodes, cast, and related titles.
 * Play and Versions are the app's own, through its version picker.
 */
export function TvosItem({
  itemId,
  seasonId,
  episodeId,
  pickId,
  playlistId,
}: {
  itemId: string;
  seasonId?: string;
  episodeId?: string;
  pickId?: string;
  playlistId?: string;
}) {
  const itemQuery = useItem(itemId, { page: true });
  const item = itemQuery.data;
  // As Apple TV: a spinner until the details and the artwork are both in, then the page shows whole.
  const [artReady, setArtReady] = React.useState(false);
  const onArtReady = React.useCallback(() => setArtReady(true), []);
  const [late, setLate] = React.useState(false);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);
  const ready = late || (!!item && !itemQuery.isPlaceholderData && artReady);
  const series = item?.Type === 'Series';
  // As the app's page: a show's next episode, seasons and episodes asked at once, not one after another.
  useShowAhead(itemId, series, seasonId);
  // As the app's page: what an external player reports back is saved on return.
  useExternalReturn();
  const seasons = useSeasons(itemId, series).data?.Items ?? [];
  const next = useNextUpFor(itemId, series).data?.Items?.[0];
  const [picked, setPicked] = React.useState(seasonId);
  const [layout] = useSetting(settings.interface.episodeLayout);
  // Passing over tabs doesn't load each season, only the one the focus rests on.
  const resting = React.useRef(0);
  // As the app's: the season goes in the address, so coming back from the player finds it.
  const choose = (id: string | undefined) => {
    setPicked(id);
    if (id)
      navigate(`${to.item(itemId)}?season=${id}`, {
        replace: true,
        keepScroll: true,
      });
  };
  const pickSoon = (id: string | undefined) => {
    window.clearTimeout(resting.current);
    resting.current = window.setTimeout(() => choose(id), 350);
  };
  React.useEffect(() => () => window.clearTimeout(resting.current), []);
  const season = picked ?? next?.SeasonId ?? openingSeason(seasons)?.Id;
  const episodes =
    useEpisodes(itemId, series ? season : undefined).data?.Items ?? [];
  const picker = useVersionPicker();
  const lowerRef = React.useRef<HTMLDivElement>(null);
  const boxset = item?.Type === 'BoxSet';

  const target: BaseItemDto | undefined = series
    ? (episodes.find((e) => e.Id === episodeId) ?? next ?? episodes[0])
    : item;
  // Upstream's "Find versions when a title opens", for what Play would start.
  usePreloadVersions(
    target?.Type === 'Movie' || target?.Type === 'Episode' ? target : undefined
  );
  const resumeMs = ticksToMs(target?.UserData?.PlaybackPositionTicks);
  const code =
    target?.Type === 'Episode' &&
    target.ParentIndexNumber != null &&
    target.IndexNumber != null
      ? ` S${target.ParentIndexNumber}, E${target.IndexNumber}`
      : '';
  const playLabel = `${tr(resumeMs > 0 ? 'Resume' : 'Play')}${code}`;

  // The row opens on the episode one is up to, as the app's list does, without taking the focus.
  const episodesRef = React.useRef<HTMLDivElement>(null);
  const episodeCards = React.useRef<HTMLDivElement>(null);
  const openingEpisode = episodeId
    ? episodes.findIndex((e) => e.Id === episodeId)
    : upToIndex(episodes);
  React.useEffect(() => {
    const row = episodesRef.current;
    const card = episodeCards.current?.children[openingEpisode];
    if (row && card)
      row.scrollLeft = Math.max(
        0,
        row.scrollLeft +
          card.getBoundingClientRect().left -
          row.getBoundingClientRect().left -
          row.clientWidth * 0.06
      );
  }, [openingEpisode, episodes]);

  // Told by the backdrop, which keeps its own focus watching so the page doesn't redraw with it.
  const [trailer, setTrailer] = React.useState<TvosTrailer>();
  // The Play button starts focused, as on tvOS.
  const playRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (ready) playRef.current?.focus({ preventScroll: true });
  }, [ready]);

  if (itemQuery.isError && !item)
    return (
      <div className="tv-page">
        <Failed
          what={tr("This title didn't load")}
          retry={() => void itemQuery.refetch()}
        />
      </div>
    );
  if (item && lacksDetails(item))
    return (
      <div className="tv-page tv-no-details">
        <NoDetails
          item={item}
          refreshing={itemQuery.isFetching}
          onRefresh={() => void itemQuery.refetch()}
        />
      </div>
    );
  const shownSeason = seasons.find((s) => s.Id === season);
  const summary = seasonSummary(shownSeason, episodes);
  return (
    <div className="tv-page" data-loading={ready ? undefined : ''}>
      {pickId && <PickOnArrival itemId={pickId} playlist={playlistId} />}
      <ItemBackdrop
        item={item}
        lowerRef={lowerRef}
        waiting={!ready}
        onReady={onArtReady}
        onTrailer={setTrailer}
      />
      {!ready && (
        <Pinned>
          <Spinner className="tv-page-spinner" />
        </Pinned>
      )}
      <div className="tv-content">
        <div className="tv-hero">
          {item && (
            <>
              <Logo item={item} />
              {item.Taglines?.[0] && (
                <div className="tv-tagline">{item.Taglines[0]}</div>
              )}
              <Meta item={item} />
              {series && item.Status === 'Continuing' && (
                <NextAiring series={item} />
              )}
              {item.Overview && (
                <div className="tv-overview">{item.Overview}</div>
              )}
              <div className="tv-buttons">
                {!boxset && (
                  <>
                    <button
                      ref={playRef}
                      type="button"
                      className="tv-glass tv-button"
                      disabled={!target}
                      onClick={() =>
                        target &&
                        picker.play(target, {
                          startMs: resumeMs,
                          playlist: playlistId,
                        })
                      }
                    >
                      <BiPlay />
                      {playLabel}
                    </button>
                    <button
                      type="button"
                      className="tv-glass tv-button"
                      disabled={!target}
                      onClick={() =>
                        target && picker.open(target, { startMs: resumeMs })
                      }
                    >
                      <BiListUl />
                      {tr('Versions')}
                    </button>
                    {!!resumeMs && target && (
                      <RoundAction
                        label="Play from the start"
                        onClick={() =>
                          picker.play(target, {
                            startMs: 0,
                            playlist: playlistId,
                          })
                        }
                      >
                        <BiRevision />
                      </RoundAction>
                    )}
                  </>
                )}
                {trailer?.can && trailersOf(item).length > 0 && (
                  <RoundAction
                    label={trailer.playing ? 'Stop trailer' : 'Trailer'}
                    onClick={trailer.playing ? trailer.stop : trailer.start}
                  >
                    {trailer.loading ? (
                      <BiLoaderAlt className="tv-spin" />
                    ) : trailer.playing ? (
                      <BiStop />
                    ) : (
                      <BiMoviePlay />
                    )}
                  </RoundAction>
                )}
                <span className="tv-app-action">
                  <SecondaryActions
                    item={item}
                    season={shownSeason}
                    target={target}
                    resumeMs={resumeMs}
                  />
                </span>
              </div>
            </>
          )}
        </div>
        <div ref={lowerRef}>
          {series && seasons.length > 0 && (
            <div className="tv-app-rows">
              <SeasonPills
                seasons={seasons}
                selected={season}
                onSelect={pickSoon}
                onPress={choose}
              />
              {(shownSeason?.Overview || summary) && (
                <div className="tv-season">
                  {summary && <span>{summary}</span>}
                  {shownSeason?.Overview && <p>{shownSeason.Overview}</p>}
                </div>
              )}
            </div>
          )}
          {series && episodes.length > 0 && layout === 'list' && (
            <div style={{ padding: '0 var(--tv-gutter)' }}>
              <EpisodeList
                episodes={episodes}
                highlightId={episodeId}
                columns
              />
            </div>
          )}
          {series && episodes.length > 0 && layout !== 'list' && (
            <Scroller
              // A season opens its own window of cards.
              key={season}
              scrollRef={episodesRef}
              rowRef={episodeCards}
              shape="wide"
              start={Math.max(0, openingEpisode)}
            >
              {episodes.map((e) => (
                <EpisodeCard
                  key={e.Id}
                  episode={e}
                  onClick={() =>
                    picker.play(e, {
                      startMs: ticksToMs(e.UserData?.PlaybackPositionTicks),
                    })
                  }
                />
              ))}
            </Scroller>
          )}
          {/* Below the episodes, drawn once scrolled near, so the page opens light. */}
          <Later room="25vw">
            {boxset && item && <CollectionMembers item={item} />}
            <div className="tv-app-rows">
              <CastAndCrew people={item?.People} />
              <Similar itemId={itemId} />
            </div>
            {item && <About item={item} />}
            {!!item?.ExternalUrls?.length && (
              <div className="tv-links tv-app-action">
                <ExternalLinks links={linksFor(item, shownSeason)} />
              </div>
            )}
          </Later>
          <div style={{ height: '20vh' }} />
        </div>
      </div>
    </div>
  );
}

/** How long the title page sits untouched before its trailer plays, as the app's. */
const ITEM_REST_MS = 4000;

/**
 * The page's artwork, lowered to the sea (as on home) as focus or scrolling goes below
 * the hero: kept apart so that change redraws only the artwork, not every episode.
 */
function ItemBackdrop({
  lowerRef,
  onTrailer,
  ...props
}: Omit<React.ComponentProps<typeof Backdrop>, 'lowered'> & {
  lowerRef: React.RefObject<HTMLElement | null>;
  onTrailer: (trailer: TvosTrailer) => void;
}) {
  const focused = useFocusInside(lowerRef);
  const shown = usePageShown();
  const scrolled = useScrolledDown(shown);
  const lowered = focused || scrolled;
  // As the app's title page: the trailer once the page sits untouched at its top.
  const trailer = useTvosTrailer(
    shown && !lowered && !props.waiting ? props.item : null,
    'item',
    { restMs: ITEM_REST_MS, untouched: true }
  );
  const { playing, loading, can, start, stop } = trailer;
  React.useEffect(
    () => onTrailer({ playing, loading, can, start, stop }),
    [onTrailer, playing, loading, can, start, stop]
  );
  return (
    <>
      <Backdrop {...props} lowered={lowered} />
      <CollectionVideo
        item={props.item}
        shown={shown && !lowered && !props.waiting && !playing && !loading}
      />
      {trailer.preview}
    </>
  );
}

/** An episode as the app's own list shows it, in tvOS's layout: its still, then a line with its number, length and rating (or when it airs), its name and summary. */
function EpisodeCard({
  episode,
  onClick,
}: {
  episode: BaseItemDto;
  onClick: () => void;
}) {
  const { client } = useSession();
  const own = !!episode.ImageTags?.Primary;
  const progress = progressOf(episode);
  const unavailable = unavailableKind(episode);
  const watched = !!episode.UserData?.Played;
  const badges = [
    unavailableLabel(episode),
    ...episodeMarks(episode).map(markLabel),
  ].filter(Boolean);
  const runtime = ticksToMs(episode.RunTimeTicks);
  const when =
    unavailable === 'unaired' && episode.PremiereDate
      ? tr('Airs {when}', { when: untilLabel(episode.PremiereDate) })
      : runtime
        ? duration(runtime)
        : null;
  const kicker = [
    episode.IndexNumber != null
      ? tr('Episode {n}', { n: episode.IndexNumber })
      : null,
    when,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <ItemMenu item={episode} onPage>
      <button
        type="button"
        className="tv-card tv-wide tv-episode"
        data-focus="own"
        data-unavailable={unavailable ?? undefined}
        data-episode=""
        data-started={watched || (progress ?? 0) > 0 ? '' : undefined}
        // An episode not out yet, or missing, has nothing to play.
        onClick={unavailable ? undefined : onClick}
      >
        <ArtTile>
          <Artwork
            src={(width) => landscapeUrls(client, episode, { maxWidth: width })}
            alt=""
          />
          {/* Over the show's own art, which several episodes may share, its number tells them apart. */}
          {!own && episode.IndexNumber != null && (
            <span className="tv-number">{episode.IndexNumber}</span>
          )}
          {badges.length > 0 && (
            <div className="tv-badges">
              {badges.map((b) => (
                <span key={b} className="tv-tag">
                  {b}
                </span>
              ))}
            </div>
          )}
          {watched && (
            <span className="tv-watched" aria-label={tr('Watched')}>
              ✓
            </span>
          )}
          {progress != null && progress > 0 && !watched && (
            <div className="tv-overlay" style={{ paddingTop: 0 }}>
              <div className="tv-progress">
                <i style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </ArtTile>
        <small>
          {kicker}
          {episode.CommunityRating
            ? ` · ★ ${episode.CommunityRating.toFixed(1)}`
            : ''}
        </small>
        <strong>{episode.Name}</strong>
        {episode.Overview && <p>{episode.Overview}</p>}
      </button>
    </ItemMenu>
  );
}

/** The title's facts, as tvOS lists them at the foot of its page. */
function About({ item }: { item: BaseItemDto }) {
  const series = item.Type === 'Series';
  const facts: [string, string | undefined | null][] = [
    ['Genres', item.Genres?.map(genreName).join(', ')],
    [
      series ? 'First aired' : 'Released',
      item.PremiereDate
        ? new Date(item.PremiereDate).toLocaleDateString(formatLocale(), {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })
        : item.ProductionYear?.toString(),
    ],
    [
      'Studios',
      item.Studios?.map((s) => s.Name)
        .filter(Boolean)
        .join(', '),
    ],
    // As the app's details: when a running show airs, and where it's made.
    [
      'Airs',
      series && item.Status === 'Continuing'
        ? airsLine(item.AirDays, item.AirTime)
        : null,
    ],
    ['Country', item.ProductionLocations?.join(', ')],
    ['Rated', item.OfficialRating ?? undefined],
    [
      'Score',
      item.CommunityRating ? `★ ${item.CommunityRating.toFixed(1)}` : undefined,
    ],
  ];
  const shown = facts.filter(([, v]) => !!v);
  if (!shown.length && !item.Overview) return null;
  return (
    <section className="tv-row">
      <h2>{tr('About')}</h2>
      <div className="tv-about-body">
        {item.Overview && <p>{item.Overview}</p>}
        <dl>
          {shown.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt>{tr(k)}</dt>
              <dd>{v}</dd>
            </React.Fragment>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** A round glass button whose name shows under it while focused, as tvOS labels its icon buttons. */
function RoundAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className="tv-glass tv-button round"
      aria-label={tr(label)}
      data-label={tr(label)}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
