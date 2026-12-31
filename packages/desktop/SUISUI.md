# Suisui in the Mac app

[Suisui](https://github.com/JinbeiStudio/jinbeistudio-suisui) lets a Mac send standard (TV-led) Dolby Vision to a TV over
HDMI, which macOS doesn't offer: the TV does its own Dolby Vision processing. Apple silicon and macOS 15 or later only.
Intel Macs, older macOS, other systems and films without Dolby Vision play through the app's usual mpv.

## How it works

1. `app/src/platform/macos.rs` (`suisui_options`) gives mpv the bundled `suisui.lua` when it is there.
2. For a Dolby Vision film, the script asks `suisui-mode` what the TV offers. If it takes TV-led Dolby Vision, mpv's video
   output becomes `dvtunnel`, and the TV switches to Dolby Vision at the film's frame rate, with its Dolby sound format.
3. `libsuisui-cb1` rebuilds each frame with its Dolby Vision data. It goes straight to the display, past macOS's desktop.
4. macOS can't draw over that picture, so `libsuisui-webkit` draws our page into it, frosted glass included. It moves at
   the film's rate (24 images a second), not 60.
5. `suisui-cover` hides the desktop meanwhile. When the film ends, or the app quits or crashes, the TV gets its mode back.

HDR10, HLG and SDR films keep the usual output; the script only switches the TV to their range and frame rate.
If anything is missing (no TV, no Dolby Vision), the film plays as it did without Suisui.

What the web app knows: the shell sends `player-output` with `tvLed` when mpv's output changes (`core/src/player.rs`), and
`packages/web/src/lib/playback/tv-led.ts` keeps it. It is used to hide the mini player: a TV-led film fills the TV.

### On the Mac's own screen

Suisui only ever switches or draws on an external display. With none plugged in, a MacBook plays every film on its own
screen as it did without Suisui.

With a TV plugged in, a Dolby Vision film goes to the TV when it takes TV-led Dolby Vision, even if the app's window is
on the MacBook's screen. HDR10, HLG and SDR films may also switch the TV's mode then, as the app doesn't tell the script
which screen its window is on. To play on the MacBook, unplug the TV or turn Suisui off (see the end).

## What is shipped

The [AIOStreams/libs](https://github.com/AIOStreams/libs) package stays as released. Suisui's add-on (about 9 MB) is laid
over it by `scripts/fetch-libs-macos.sh`: its own files, and one replacement `libmpv.2.dylib`, which is their mpv with
Suisui's patches. `scripts/make-app-macos.sh` puts them in the bundle.

`libs-macos.pin` pins both:

| Line | |
| --- | --- |
| `libs=` | the AIOStreams/libs release |
| `suisui=` | the Suisui release, e.g. `v0.2.2` |
| `suisui_arm64=` | SHA-256 of `suisui-addon-aiostreams-<libs>-<suisui>-macos-arm64.zip` |

**An add-on only goes with the libs release in its name.** The fetch script stops when they differ.

## Updating

**A new Suisui release, same libs:** change `suisui=` and `suisui_arm64=` (`shasum -a 256` of the downloaded zip), then
test as below.

**AIOStreams updates `libs=`** (usually when merging upstream):

1. In Suisui's repo, set the new versions in `players/mpv/aiostreams.pin`: mpv's tag on the second line, the libs release
   on the third. If Suisui's patches no longer apply to that mpv, they are fixed there.
2. Release Suisui, then pin that release here along with the new `libs=`.

Not ready yet? Keep the old `libs=` with its add-on. Or take the new `libs=` and leave `suisui=` and `suisui_arm64=`
empty: the app then builds and plays without Suisui.

## Testing

```sh
./scripts/fetch-libs-macos.sh arm64        # SUISUI_ADDON=<zip> takes a local add-on
cargo build --release
./scripts/make-app-macos.sh 0.0.0 stage    # needs web/dist-standalone
```

Then, in Suisui's repo, with the screen unlocked (a window opens for about 15 seconds):

```sh
SUISUI_APP=<path to stage/AIOStreams.app> tests/run.sh recipe
```

It plays a film in the real app on a simulated LG C4, with a small test page in place of ours. Only a real TV shows the
Dolby Vision and Atmos badges, the sound, and how the controls look over a film.

## When something is wrong

- **No Dolby Vision:** run `AIOStreams.app/Contents/Frameworks/suisui-mode info`. `dolbytv no` means the TV doesn't offer
  it on that input: check the TV's HDMI Deep Colour setting, and the cable or adapter.
- **No Atmos:** turn on passthrough in the app's Audio settings.
- **The script runs twice** (`[suisui]` and `[suisui2]` in the log): delete the copy in the user's
  `AIOStreams Desktop/mpv/scripts` folder.
- **To turn Suisui off:** put `enabled=no` (and `match_range=no`, `match_rate=no`) in
  `AIOStreams Desktop/mpv/script-opts/suisui.conf`.

Bugs in the picture, the TV's mode or the add-on are fixed in Suisui's repo; how the app loads it and the page's own
controls are fixed here.
