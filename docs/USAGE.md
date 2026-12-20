# Working with Rez SFX

## Select and export files

Install with `npm install https://github.com/RezAIT00/rezsfx/releases/download/v1.1.0/rezsfx.tgz` in a Node.js 20+ project. Use `npx rezsfx` **after this local install**. The examples below use the global CLI from the [quick start](../README.md).

```sh
rezsfx stats
rezsfx search "water droplet" --license CC0-1.0 --limit 3
rezsfx similar cut-drop-1 --limit 5
rezsfx info cut-drop-1 --json
rezsfx export cut-drop-1 cut-drop-2 --format wav --folder public/audio/rain
rezsfx kit spaceship --folder public/audio/ship
```

`--output-root` sets the base directory. By default it is the current working directory. Use `--folder` for a relative subdirectory with no leading slash, hidden segments or traversal. Existing output files are protected. A failed export removes the new files from that batch when possible. Inspect the error before retrying.

`export` defaults to original WAV or Ogg Vorbis. `kit` defaults to PCM16 WAV. Conversion uses the packaged decoder and preserves sample rate and channels. Keep the adjacent JSON and credit files. `--json` produces machine-readable CLI results. Errors go to stderr and set a nonzero exit status.

## Trigger events in a game

For the sample above, serve `public` as your project's static directory. Use the browser import with a bundler, or copy [player.mjs](../src/player.mjs) and [picker.mjs](../src/picker.mjs) together and import the player by its relative URL. They have no runtime dependency on the rest of the catalog.

```js
import { loadKit } from 'rezsfx/player';

let ship;
document.querySelector('#start').addEventListener('click', async () => {
  const audio = new AudioContext();
  await audio.resume();
  ship = await loadKit(audio, '/audio/ship/rezsfx-spaceship.json', { seed: 42 });
  ship.play('engine');
}, { once: true });

export function onFootContact() { ship?.play('step'); }
export function onFire(x) { ship?.play('laser', { pan: x, gainDb: -3 }); }
export function onLand() { ship?.stop('engine', 250); }
export function onExit() { ship?.dispose(); }
```

Use `pan` from −1 to 1. Connect to your own mixer by passing `destination` in the options. `ship.gain` is the kit's master AudioParam. `play` returns the ID and duration or a skip reason. `stop(event, fadeMs)` fades and frees that event. Omit the event to stop all voices. `dispose()` releases the kit. The caller owns the audio context and can reuse or close it.

`loadKit` preloads all selected files. Music and environmental kits can require substantial decoded memory. On mobile or in a streaming engine, load only the events you use. The default WAV export is a useful choice when your target cannot decode Vorbis.

### Another engine

Open `rezsfx-<kit>.json`. Each key in `events` has `minGapMs`, a maximum voice count `voices`, `gainDb` and a list of `takes`. Resolve each `file` relative to the manifest. The take carries its ID, `durationMs`, a `loop` flag and sometimes `syncMs`. To align a transient to an animation frame, start the clip that many milliseconds before the frame when the event is predictable.

```js
import { createPicker } from 'rezsfx/picker';

const pick = createPicker(manifest.events, 42);
function handleEvent(name, elapsedMs) {
  const take = pick(name, elapsedMs);
  if (take.skip) return;
  playInYourEngine(take.file, manifest.events[name].gainDb, take.loop);
}
```

Use a monotonic clock and keep the picker instance alive. It shuffles every take once before repeating and checks the boundary between shuffles. The host manages live loops and calls `pick.reset(name)` on stop. Avoid starting duplicates. The Web Audio player already does this.

## Render a layered effect

Save the score below as `gate.json`. Run `rezsfx mix gate.json --folder public/audio`. Audition `rezsfx-gate.wav` and edit the source score. For a longer example, see [Departure](../examples/departure.json).

```json
{
  "name": "gate",
  "layers": [
    { "id": "orbit-airlock-open", "gainDb": -3 },
    { "id": "cut-chain-2", "atMs": 165, "pan": -0.3, "gainDb": -9, "speed": 0.86 },
    { "id": "orbit-ok", "atMs": 1290, "gainDb": -7 }
  ]
}
```

| Layer property | Meaning |
| --- | --- |
| `id` | Exact catalog ID. Local paths and URLs are rejected. |
| `atMs` | Start time in the mix, default 0 |
| `startMs` | In point in the source, default 0 |
| `lengthMs` | Cap on the played duration after speed adjustment |
| `speed` | 0.5 to 2, default 1. Changes rate and pitch together. |
| `gainDb` | −60 to +12 dB, default 0 |
| `pan` | −1 left to 1 right, default 0 |
| `fadeInMs`, `fadeOutMs` | Fades over the resulting layer, defaults 1 and 18 ms |

Times are whole milliseconds. Use 1 to 16 layers and at most 30 seconds of output. Long layers need a `lengthMs` cap. The output is stereo 48 kHz PCM16. The renderer lowers all layers together when necessary to leave 1.5 dB of sample-peak headroom. The render manifest includes the resolved `layers`, source records, output digest and `trimDb`. To render a manifest again, extract its `layers` into a new score and choose a fresh name or folder.

## Node.js API

```js
import { openLibrary } from 'rezsfx';

const lib = await openLibrary({ outputRoot: process.cwd() });
const { results } = await lib.search({
  query: 'footstep on ice', license: 'CC0-1.0', maxMs: 650, limit: 3
});
if (results.length) {
  const ids = results.map(s => s.id);
  const { files, credits } = await lib.exportSounds({ ids, format: 'wav', folder: 'ice' });
  console.log(files, credits);
}
```

All library calls return promises. Keep one library open to reuse its search and acoustic indexes.

| Call | Purpose |
| --- | --- |
| `stats()`, `kits()`, `kits(id)` | Enumerate sources or inspect an event map |
| `search(options)`, `similar({ id, across, limit })` | Get a page of results, with optional filters |
| `info(id)` | Source metadata and measured signal properties |
| `preview(id, { startMs, lengthMs, format })` | Base64 audio with MIME type |
| `exportSounds({ ids, folder, format })` | Batch of 1–50 distinct files |
| `exportKit({ id, folder, format })` | Complete kit and event map |
| `exportMix({ name, layers, folder })` | Stereo mix and render record |
| `verify()`, `verify({ ids })` | Check bundled audio or named files. Named on-demand clips may download. |

See [search](SEARCH.md), [MCP](MCP.md) and [audio licensing](../SOURCES.md).
