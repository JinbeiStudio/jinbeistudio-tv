# tvOS style

Jinbei Studio's look for the AIOStreams web app, after Apple TV's: the home, title pages, the menu and the player, on
computers and TVs. Every other page, every pop-up and all phones and tablets are the app's own. It is a setting
(**Settings → Theme → Interface**: tvOS or AIOStreams), kept per device, and follows the app's theme settings.

## How it plugs in

Everything of ours is in this folder (and `jinbei-build.ts` for the build), so that upstream merges cleanly. The app's
own files hold one-line hooks only:

| App file                            | Hook                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `main.tsx`                          | `setupJinbei()`: our CSS, language switch, new-version notice                               |
| `app.tsx`                           | `<Sea />`, the background behind every page                                                 |
| `router.tsx`                        | `HomePage` and `ItemPage` come from `pages.tsx`, which picks ours or the app's              |
| `components/shell/layout.tsx`       | `TvosLayers` (the menu around the pages), `TvosPlayerParts`, `useTvosWash`                  |
| `app/settings/*`                    | `InterfaceStyleCard`, `TvRemoteSwitch`, our lines in About                                  |
| `features/player/*`                 | `remoteDriven` in place of `tvLayout` for the keys                                          |
| `lib/playback/track-picks.ts`       | `embeddedFirst()`: a file's own subtitles before a server's                                 |
| `components/media/card-preview.tsx` | `open-card.ts`: a card rested on opens and shuts gently, its edge kept                      |
| `components/media/cards.tsx`        | `AppPosterCard`: the app's poster and landscape cards drawn as our home's (`card-face.tsx`) |
| `packages/ui` `palette.ts`          | `DEFAULT_ACCENT`, Apple's blue; its shades are in `styles/accent.css`                       |

## Rules that keep updates easy

- New code goes here; an app file gets an import and one line. Never re-indent the app's code: hide what our style
  replaces from CSS (`styles/app-screens.css`) rather than wrapping it in a condition.
- Put our import **after** the app's own: its files depend on the order they load in, and loading one of ours first
  leaves a black page that the type check and the build don't notice. Always open the app once after a merge.
- Our words go in `i18n.ts`, never in the app's catalogs. Our settings go in `settings.ts`.
- The CSS relies on the app's `data-ui` / `data-name` hooks; look for renamed ones after an update.
