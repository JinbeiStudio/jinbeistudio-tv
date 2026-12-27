import type { EngineTrack, ServerSubtitle } from '@/lib/playback/engine';
import { sameLanguage } from '@/lib/languages';

/** A language the file doesn't name. */
const unknown = (lang?: string) => !lang || lang === 'und';

/** The file's own subtitle beats a server one of its language and kind, even one flagged default. */
export function embeddedFirst(
  picked: string | null,
  servers: ServerSubtitle[],
  subtitles: EngineTrack[]
): string | null {
  const offered = servers.find((s) => s.id === picked);
  if (!offered) return picked;
  const own = subtitles.find(
    (t) =>
      !t.external &&
      // The same kind too, so a forced or SDH pick doesn't become the full track.
      !!t.forced === !!offered.stream.IsForced &&
      !!t.hearingImpaired === !!offered.stream.IsHearingImpaired &&
      (unknown(offered.lang)
        ? unknown(t.lang)
        : sameLanguage(offered.lang, t.lang))
  );
  return own?.id ?? picked;
}
