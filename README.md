# Analog Warmth

A Chrome and Firefox extension that gives the audio of YouTube, and of any page with `<video>`/`<audio>`, an analog character: tube, tape, vinyl or console.

![The four presets: Tube, Tape, Vinyl and Console](docs/images/hero.png)

Tested in Zen Browser (Firefox-based). The popup's interface text is in Spanish.

## Features

- **4 presets:** Tube, Tape, Vinyl and Console.
- **9 fine controls:** Drive, Warmth, Bright, Glue, Wow, Noise, Width, Mix and Output.
- **Fair A/B:** the original and the processed sound are level-matched automatically, so "louder" never fools your ears.
- **70s hi-fi popup:** live needle VU meters and a visual theme for each preset (glowing valve, spinning cassette reels, turning record, LED meters).
- **Never mutes a page:** if a media element can't be processed safely, it plays untouched.

## The presets

| Preset | Character | Visual theme |
|---|---|---|
| **Tube** | Asymmetric valve saturation (2nd harmonic), extra body, slightly softened highs | Glowing valve |
| **Tape** | Soft tape saturation, low-end "head bump", rounded highs, gentle glue, wow & flutter, tape hiss | Cassette whose reels waver with WOW |
| **Vinyl** | Light saturation, warm mids, softened highs, mono bass, slightly narrower image, crackle | Spinning record |
| **Console** | Subtle saturation, strong glue compression, channel crosstalk, neutral tone | Green/amber/red LED meters |

Each preset is only a starting point: move any knob and it shows as *modificado* (modified) until you press RESET.

<p align="center">
  <img src="docs/images/in-action-vinyl.png" alt="Analog Warmth processing a song on YouTube with a modified Vinyl preset" width="360"><br>
  <em>Running on YouTube in Zen Browser: Vinyl preset with the crackle turned up.</em>
</p>

## Installation (developer mode)

Download the code (*Code* → *Download ZIP* on GitHub, `git clone`, or the `.zip` from [Releases](../../releases)) and unzip it.

**Chrome:** open `chrome://extensions`, turn on *Developer mode*, click *Load unpacked* and choose this folder.

**Firefox (128+):** open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on…* and choose `manifest.json`. If the audio isn't processed, go to `about:addons` → Analog Warmth → *Permissions* and allow access to all websites. Temporary add-ons are removed when Firefox closes.

Reload any tabs that were already open.

## Usage

- **POWER:** turns the processing on or off.
- **Selector:** TUBE · TAPE · VINYL · CONSOLE.
- **Knobs:** drag vertically or use the mouse wheel (hold Shift for fine adjustment), or use the arrow keys. Double-click a knob to return it to the preset value. RESET restores the whole preset.
- **SOURCE / TAPE MONITOR:** hold it to hear the original; click to latch it. Global shortcut: `Alt+Shift+A`. You can change it in `chrome://extensions/shortcuts`, or in Firefox under `about:addons` → gear icon → *Manage Extension Shortcuts*.
- The volume of the original and the processed sound is matched automatically, so the A/B comparison is fair. It starts from a per-preset estimate and settles within a couple of seconds.

## Manual test checklist

Browser behaviour can't be tested automatically. Repeat these checks in Chrome **and** Firefox after loading the extension and reloading open tabs. Status messages are shown here as they appear in the popup (in Spanish), with a translation.

**YouTube and popup**

1. Play a YouTube video. No `[Analog Warmth]` warnings appear in the tab's console.
2. Listen: the sound is a little warmer and rounder, with no dropouts.
3. Press `Alt+Shift+A` several times. It switches between the original and the processed sound without clicks, at a similar volume from the first second.
4. Skip to the next video without reloading. Processing continues.
5. If the status says "Haz clic en la página para activar" (*click the page to activate*), which happens when a tab hasn't been clicked yet, click the page and check that processing starts.
6. With the popup open, the status shows "Procesando · youtube.com" (*processing*) and the needles move with the music.
7. Change presets. You should see a glowing valve (Tube), a cassette with reels that turn and waver as WOW goes up (Tape), a spinning record (Vinyl), and green/amber/red LEDs (Console). The change makes no click.
8. Knobs: check vertical drag, mouse wheel, and arrow keys (Shift = fine). Double-click returns a knob to the preset value. An amber dot appears next to a modified label, along with "(modificado)" (*modified*) and an active RESET.
9. SOURCE / TAPE MONITOR: a short click latches it; holding it for more than 300 ms returns it on release. There are no audible clicks.
10. POWER turns processing off (dimmed faceplate, darkened meters, original sound) and back on.
11. Closing and reopening the popup keeps the preset and settings.
12. On `chrome://extensions`, `about:addons` or any other internal browser page, the status says "Página no accesible" (*page not accessible*). The extension can't run there, and reloading changes nothing.

**Other cases**

13. A page with `<audio>` served from its own origin (for example a file from `npm run serve`, or an MP3 on your own server) is processed.
14. A page with cross-origin audio without CORS (for example Bandcamp, which serves audio from its CDN) keeps playing, and the status says "No compatible en esta página" (*not supported on this page*).
15. YouTube ads, the miniplayer and fullscreen keep playing sound.
16. DRM content (for example Spotify Web or Netflix) keeps playing normally, and the status says "No compatible en esta página".
17. With NOISE turned up, raising, lowering or muting the player's volume moves the hiss and crackle with it, and muting silences them.
18. Firefox on YouTube: "[Analog Warmth] no se pudo cargar" (*could not load*) does not appear in the tab's console, so the modules loaded correctly.

## Development

- Unit tests: `npm test` (Node 22, no dependencies).
- DSP harness: run `npm run serve` and open `http://localhost:8080/test/harness/`.
- Icons: `npm run icons`.
- Design and implementation plan (in Spanish): `docs/superpowers/specs/2026-12-01-analog-warmth-design.md` and `docs/superpowers/plans/2026-12-01-analog-warmth.md`.

## Known limitations

- Cross-origin media without CORS is not processed; the page keeps playing normally. The same applies to a same-origin URL that redirects to another origin, which is checked with a `HEAD` request before capture.
- DRM-protected (EME) media is not processed; it keeps playing normally.
- If an element that is already being processed switches its source to a cross-origin URL without CORS, or to DRM, it stays silent until the page is reloaded, because a Web Audio capture can't be undone. The extension logs a warning in the console and the status changes to "No compatible en esta página".
- Media inside Shadow DOM is not detected.
- If the tab hasn't received any click, the browser won't let the audio start. The status then says "Haz clic en la página para activar" (*click the page to activate*).

## License

The code is released under the [MIT](LICENSE) license. The fonts bundled in `popup/fonts/` (Fraunces and IBM Plex Mono) are distributed under the SIL Open Font License; their license texts are included next to them.
