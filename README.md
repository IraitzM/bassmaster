# Bassmaster

Bassmaster is a local practice studio for four-string electric bass. Play a passage slowly, mark a loop, and follow a synchronized transcription, chord chart and fretboard. The included one-minute study, **Midnight Changes**, is an original synthesized performance with an authored score.

## Start

Open [dist/index.html](dist/index.html) directly for the demo and audio-file practice. This file contains the app, analyzer, artwork and fonts. Keep a copy to use offline.

For the YouTube player and tab sharing, use a recent desktop Chromium browser and serve the app locally. With Node.js 24 and npm installed, run the following in the project directory. This workspace already has the dependencies, so you can skip the first command here.

```sh
npm ci
npm start
```

Open [Bassmaster on this computer](http://127.0.0.1:5173). Press Ctrl+C in the terminal to stop the server. You can also serve the built file with `python3 -m http.server 5173 --bind 127.0.0.1 --directory dist`.

## Transcribe a passage

1. Choose **New session → YouTube** and paste a video link. **Open video** gives you the embedded player, speed control, looping and manual editing. Links with a start time are supported. Some videos have embedding disabled.
2. For automatic analysis, select **Transcribe via tab audio** after pasting a link or **Transcribe audio** in the video workspace. Open the linked video in a separate tab and pause just before the solo. This route also works when embedding is unavailable.
3. Choose **Share tab audio**, select the tab that contains the video and enable audio sharing in the browser picker. Play at normal speed. Return to Bassmaster and press **Stop** before the next passage. Only record material you have permission to use.
4. Set a name. Under **Analysis settings**, enter the tempo if known, set the number of quarter-note beats per bar, and enter the time of the first downbeat in seconds. You can analyze one chord per bar or one per half-bar. Choose Higher for a prominent line above the bass.
5. Press **Transcribe audio**. The excerpt becomes a new session. Check the notes against the recording. The input is limited to 10 minutes and files to 200 MB. Short excerpts of 10–30 seconds are easier to correct.

**New session → Audio file** accepts WAV, MP3 and other formats the browser can decode. Tab sharing requires a browser that can include audio from a specific tab. The [YouTube embedded player](https://developers.google.com/youtube/iframe_api_reference) supplies transport controls. The app gets sound for analysis from an imported file or [explicit tab sharing](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia). A pasted URL alone does not give the app audio samples.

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

## Development

- `npm run dev` serves the studio and rebuilds on edits. Refresh the browser to see changes.
- `npm run build` type-checks and bundles the standalone page with esbuild.
- `npm test` rebuilds and tests the music logic, synthesized audio and simulated browser workflow. The integration test runs the actual bundled worker code with simulated media, storage and player APIs.
- `npm run test:browser` runs the separate Playwright smoke test and writes desktop and mobile screenshots in dist. It needs a working Playwright Chromium installation (`npx playwright install chromium`).

The standalone build includes notices for React, Lucide and the Inter font. The [cover art notes](ARTWORK.md) describe the demo sleeve.
