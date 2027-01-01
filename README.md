# Hand Gesture Music Player

Play music by moving your fingers in front of a webcam. The app tracks one hand in the browser and turns finger movements into notes. The higher your fingertip, the higher the note.

<img width="700" alt="The app tracking a hand. Labeled note bands run from C4 at the bottom to C5 at the top, and the G4, A4 and B4 bands are lit up as they play." src="docs/screenshot.png" />

## Run it

You need a webcam, a modern browser and an internet connection. There is nothing to install or build, but the page has to be served from `localhost` or HTTPS for the browser to allow camera access.

```sh
python3 -m http.server
```

Then open <http://localhost:8000>.

## Play

1. Choose an instrument and a scale.
2. Click **Start Camera** and allow camera access.
3. Wait for the test sound, which means the instrument is ready.
4. Hold one hand up so all of it is in view, then move your fingers.

The video is split into eight labeled bands, one for each note in the scale. When a finger moves, it plays the note for the band its fingertip is in, and that band lights up. Move several fingers at once to play a chord.

Notes are held until your next movement, or until your hand leaves the view. Moving your whole hand without bending your fingers is mostly ignored.

## Instruments

| Instrument | Sound | Chords |
| --- | --- | --- |
| Piano | Recorded samples | Yes |
| Synth | Synthesized | Yes |
| Marimba | Synthesized | Yes |
| Guitar | Synthesized | Yes |
| Bass | Synthesized | No, one note at a time, for up to 0.8 seconds |

If the piano samples can't be loaded, the app uses the synth instead and shows a message.

## Scales

| Scale | Range |
| --- | --- |
| C major | C4 to C5 |
| C pentatonic | C4 to E5 |
| G major | G3 to G4 |
| F major | F3 to F4 |
| D minor | D3 to D4 |
| A minor | A3 to A4 |

C pentatonic is a good one to start with, because its notes all sound good together.

## Adjust the sensitivity

Both settings are in `app.js`:

- `movementThreshold` in `detectFingerMovement`: raise it if notes play too easily, or lower it if movements are missed.
- `palmMovementThreshold` in `isPalmMovingSignificantly`: lower it if moving your whole hand plays notes.

The panel below the video shows live movement values to help with tuning.

## How it works

- [MediaPipe Hands](https://www.npmjs.com/package/@mediapipe/hands) finds 21 points on the hand in each video frame. This happens in the browser, and the app doesn't upload or save your video.
- `app.js` compares each frame with the last one to work out which fingers moved.
- [Tone.js](https://tonejs.github.io/) plays the notes.

The libraries, hand-tracking model and piano samples are loaded from public CDNs, which is why the app needs an internet connection.

| File | Contents |
| --- | --- |
| `index.html` | Page layout and library scripts |
| `app.js` | Hand tracking, note detection, sound and drawing |
| `styles.css` | Styles |

## Credits

The hand in the screenshot is adapted from [Left Hand of a Female Human](https://commons.wikimedia.org/wiki/File:Left_Hand_of_a_Female_Human.png) by Lezlie Rewatch (CC0).
