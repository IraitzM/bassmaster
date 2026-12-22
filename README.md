<p align="center">
  <img src="public/mark.svg" width="96" alt="Bassmaster logo">
</p>

<h1 align="center">Bassmaster</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-57ebba.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white" alt="TypeScript 5.9">
  <img src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/bundled%20with-esbuild-ffcf00" alt="Bundled with esbuild">
</p>

Bassmaster is a local practice studio for four-string electric bass. Play a passage slowly, mark a loop, and follow a synchronized transcription, chord chart and fretboard. The included one-minute study, **Midnight Changes**, is an original synthesized performance with an authored score.

The code uses the [MIT license](LICENSE). See [Preparing an open-source release](#preparing-an-open-source-release) for music rights, YouTube restrictions and distribution checks.

## Start

After building, open `dist/index.html` directly for the demo and audio-file practice. This file contains the app, analyzer, artwork and fonts. Keep a copy to use offline.

For the YouTube player and tab sharing, use a recent desktop Chromium browser and serve the app locally. With Node.js 24 and npm installed, run these commands in the project directory.

```sh
npm ci
npm start
```

Open [Bassmaster on this computer](http://127.0.0.1:5173). Press Ctrl+C in the terminal to stop the server. You can also serve the built file with `python3 -m http.server 5173 --bind 127.0.0.1 --directory dist`.

## Transcribe a passage

Use music you created, have permission to transcribe, or can otherwise use lawfully. Check the recording, composition, performance and source terms separately. A browser sharing prompt only grants technical access. Get the rights needed before publishing a score, recording or arrangement.

1. For automatic analysis, choose **New session → Audio file**. Drop a WAV, MP3 or other browser-supported recording into the window. An isolated bass part or a short passage of 10–30 seconds is easiest to check. The limits are 10 minutes and 200 MB per file.
2. Enter a name. Under **Analysis settings**, set the tempo if known, the number of quarter-note beats per bar, and the first downbeat in seconds. Choose a chord every bar or half bar. Select Higher for a prominent line above the bass.
3. Choose **Transcribe audio**. Listen back and correct the draft in **Edit**. Your new session also appears in **Library**.

The full development build has two additional inputs.

- **YouTube** opens an [embedded player](https://developers.google.com/youtube/iframe_api_reference) for playback and manual transcription. Paste a link, optionally with a start time, and choose **Open video**. Use **Edit** to add notes and chords. Respect [YouTube's terms](https://www.youtube.com/t/terms) and embedding restrictions. A link alone supplies no audio samples for analysis.
- **Tab audio** can record a permitted source, such as your own browser-based synthesizer. Check both the source's terms and the necessary rights first. Select **Share tab audio**, choose the source tab, enable audio sharing and stop after the passage. The [browser sharing API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia) requires a compatible desktop browser. Do not use this feature to bypass playback, copying or embedding restrictions.

## Read and print a lead sheet

Select **Library → Lead sheet** beside any saved solo, or switch between **Studio** and **Lead sheet** in the top bar. The demo is ready to read. A new video session needs at least one note or chord first. Changes saved in Studio appear in the same score.

- **Solo + chords** shows a bass-clef staff with chord changes, rests, accidentals and ties. Electric bass sounds an octave below the written notes. A colored bar follows playback. Click a measure to seek or a note to jump to its attack.
- **Chords only** replaces the line with rhythm slashes. Try playing your own line over bars 5–8 of the demo, then compare it to the recorded phrase.
- **Print / PDF** prints the visible arrangement without the player or highlighting. Choose Save as PDF in the browser's print dialog to keep a copy.
- **MusicXML** downloads the full solo and harmony as an editable [MusicXML](https://www.w3.org/2021/06/musicxml40/) score, even from the chord chart. The Studio export menu also opens this view.

The sheet rounds to sixteenths, shortens overlapping notes at the next attack and fills brief gaps between plucks. When several notes land on one grid point, the first is shown with a warning about omitted attacks. Chords on the same grid point use the last change. Swing, tuplets, slides and bends need review in a notation editor. Playback and CSV retain the source timing. Video charts span the bars with annotations, so a long introduction need not fill the page.

## Practice the included study

- Press Space. The demo has bars 5–8 looped at 0.75×. Drag the A and B markers or edit their time fields. Click a chord to go to its bar. A seek outside the loop turns looping off.
- In bar 6, play B on fret 4 of the G string. It is the major third of G7. Hear how the later B♭ approaches C in the next bar, then try replacing B♭ with B and compare the two resolutions.
- Switch between **Tab** and **Notes**. While paused, click a note to hear it. Colored circles in Harmony and the fretboard also play pitches. Use **Intervals** to see degrees relative to the chord root.
- Select the scale name to compare alternatives. Green marks chord tones, violet marks other notes of the selected scale, and orange marks notes outside both. The scale list reports how many of the played notes each scale explains.
- Slow down to 0.5×. Once you can sing and play the phrase, gradually increase speed. Try moving the same intervals to a different root.

## Correct and keep your work

Use **Edit** to select a note or chord. Click a string to add a note on a sixteenth-note grid, then refine the time in seconds. To add a chord partway through a bar, seek to the change first and choose **Edit → Chord at …**. A chord lasts until the next change. Zoom in for fast runs.

Click the tempo or key to adjust the beat grid without moving the notes. **Session options → Analyze again** reruns detection and replaces the score, including manual corrections. Export first if needed.

**Library** keeps sessions and audio in this browser's IndexedDB. Play position, loop and speed use local storage. Browser profiles, file URLs and different localhost addresses can have separate libraries. Clearing site data can remove them. A warning appears if session storage fails. **Export** downloads plain-text tab rounded to sixteenth notes or a CSV with note and chord timing. The CSV preserves finer timing and scale choices.

Keyboard controls include Space for playback, A and B for loop points, L for looping, arrow keys for five-second jumps, Shift plus an arrow for a tenth of a second, brackets for speed and ? for help.

## Analysis and limitations

A Web Worker processes a mono mix, tracks spectral peaks in overlapping windows, groups pitch estimates into notes, and scores candidate chords from pitch-class energy. The beat estimator assumes steady tempo. The bass range covers E1–C4 and Higher covers E2–G4. The detector follows one prominent line. It can pick up kick drums, other instruments, octave errors or harmonics, especially in dense mixes. It does not separate stems. Correct chord guesses by ear, particularly on solo bass without accompaniment.

Scale suggestions rank chord coverage, played notes and the estimated key. They cannot establish what an improviser intended. A fingering is one way to play the pitch in standard E–A–D–G tuning. The tab grid starts at the configured downbeat. Set this to zero to include a pickup in the grid.

Local playback uses [pitch preservation](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preservesPitch). Available YouTube speeds come from the player. Loop boundaries are subject to browser scheduling and video seek accuracy. YouTube playback contacts YouTube. Analysis and editing run on your device.

### Use and responsibility

Bassmaster is a practice aid. Check its estimates by ear. You are responsible for the material you import, record, transcribe and share. The software grants no rights to third-party music or recordings. To the extent applicable law permits, the developers provide this software without warranties and disclaim liability for loss or damage caused by misuse. This notice preserves all rights and liabilities that the law does not allow anyone to waive. It is separate from the software license.

## Development

- `npm run dev` serves the studio and rebuilds on edits. Refresh the browser to see changes.
- `npm run build` type-checks and bundles the full standalone page with esbuild. `npm run build:files` builds the separate file-only edition.
- `npm test` rebuilds and tests the music logic, synthesized audio and simulated browser workflow. The integration test runs the actual bundled worker code with simulated media, storage and player APIs.
- `npm run test:browser` runs the separate Playwright smoke test and writes desktop and mobile screenshots in dist. It needs a working Playwright Chromium installation (`npx playwright install chromium`).

## License

Bassmaster is released under the [MIT License](LICENSE). Both standalone builds include the project license and notices for React, React DOM, Scheduler, Lucide and the Inter font. The demo cover art is described in [ARTWORK.md](ARTWORK.md).
