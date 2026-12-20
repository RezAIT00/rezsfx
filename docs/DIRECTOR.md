# Automatic sound direction

Run `rezsfx auto` in a browser game. It reads the local script graph, detects actions, chooses recordings, renders variations and creates a playable sibling entry. Your original files stay intact. Open the printed game path through your usual development server or bundler. A plain browser game without modules can run directly from disk.

Try the [live game](https://rezait00.github.io/rezsfx/director/) or [download the example](https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx-last-orders.zip). For your own project, use Node.js 20+ and run `npm install https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx.tgz`, then `npx rezsfx auto`. For a one-off run use `npx --yes https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx.tgz auto`. From a full checkout use `node bin/rezsfx.mjs` in place of `rezsfx`.

## Try a silent game

Copy [Last Orders](../examples/tavern/) to a clean project directory. From the repository root, you can also run the following commands against the example in place.

```sh
node bin/rezsfx.mjs auto --output-root examples/tavern --dry-run
node bin/rezsfx.mjs auto --output-root examples/tavern
```

Compare `index.html` and `index.rezsfx.html`. Knock twice, go inside and walk to the bar. Three contacts should play different wooden steps with changing stereo position. Try both ways of getting a drink. The original game has no Rez SFX calls or audio files.

For another game, point the root at its directory. Use a short scene description to set the material and mood when those are unclear from its title.

```sh
rezsfx auto "spaceship cockpit" --output-root ./game --entry index.html
rezsfx auto "forest trail on gravel" --entry src/main.ts --dry-run --json
rezsfx auto "medieval tavern with rain outside" --scene-only --folder tavern
```

`--scene-only` skips project inspection and creates a standalone soundboard. Without a detected entry, a description or custom cues can also produce a standalone scene. A different final folder name such as `--folder audio/alt` creates a new sibling suffix, for example `index.alt.html`. Exports never replace files. Use a fresh suffix for subsequent runs.

## Rehearse a gameplay recording

A shot that sounds good in isolation can bury the music during sustained fire. Record the events the game actually emits, with `t` and `duration` in seconds. To try a short example, save this as `events.json`.

```json
{
  "duration": 4,
  "events": [
    {"t": 0.25, "name": "weapon:fire"},
    {"t": 0.35, "name": "weapon:fire"},
    {"t": 0.45, "name": "weapon:fire", "weapon": "plasma"},
    {"t": 0.55, "name": "weapon:fire", "enemy": true, "rel": [-350, 0, -200]},
    {"t": 0.82, "name": "player:hit"},
    {"t": 1.2, "name": "combat:explosion"}
  ]
}
```

```sh
rezsfx auto spaceship --scene-only --timeline events.json --dry-run
rezsfx auto spaceship --scene-only --timeline events.json --folder flight
```

Open `flight/audition.html`. The waveform plays `rehearsal.wav`, a stereo effects track at the logged times. `preview.wav` is still the short montage. Look under `rehearsal` in `scene.json` for take choices, gain, panning, playback rates, peak trim and skip counts. The dry run counts matching names before cooldowns and voice limits. Provide up to 5,000 events over 120 seconds. Events outside the track are invalid. The rehearsal uses a fixed seed and omits automatic background loops, the game's own music and its mixer processing. Compare it with your full game mix before shipping.

Spaceship weapons use separate takes for `enemy: true`, `weapon: "plasma"` and `group: "secondary"`. Bursts ease back after the opening transient. Nearby hits briefly reduce incoming fire. `rel` is the camera-relative position in metres, with positive X to the right and positive Z behind the listener. Use `pan` from −1 to 1 or `distance` in listener ranges to override the spatial calculation. Use `gain`, `volume` or `intensity` to scale the event. Zero silences it.

## Work with existing audio

When two or more emitted events already have recognizable audio listeners, the director defaults to `bankOnly`. It writes the soundboard, WAVs, player and manifest, leaving the existing mixer and game entry untouched. You can also request `--bank-only`. Map `events[name].takes` in the manifest to your sample loader, respect the cue's `gainDb`, `minGapMs` and `voices`, then test the game with music enabled. Each take already includes its layer edits and `balanceDb` adjustment. Avoid applying those twice.

For projects with three or more recognizable namespaced game events the director favors those events over inferred function hooks. This keeps a physics `step` from firing a footstep every frame. Inspect the dry run for missing actions. Use `cues` to opt a function back in or `ignore` to silence an unwanted event. Use a new `--folder` when comparing passes.

## How the AI participates

The local command works offline with the full bank. It uses static analysis, curated action mappings, scene presets, catalog search and measured signal levels. It does not run a language model. The light package fetches selected recordings from the versioned bank and verifies their hashes. Playback uses the rendered WAVs embedded in the local player.

An AI agent connected through [MCP](MCP.md) can direct a scene in one call to `export_audio_scene`. Give it the project root at server startup. For a full pass, have it call `plan_audio`, inspect ambiguous actions in the project, supply custom `cues` or `ignore` entries, export, run the game and verify the result. No user has to pick individual samples.

With `useModel: true` on either tool, a sampling-capable MCP host can also match up to 48 unresolved action names in one request. The request includes action names, a style label and the available kit choices. The host controls approval and the model. Rez SFX accepts only known action names and kit choices from this response. It sends no code, paths, scene prose or audio in that sampling request. If sampling is absent, fails or returns invalid JSON, local choices remain available. Sampling is off unless requested. Review what your own agent shares with its provider.

## Custom direction

Pass this object to either MCP tool, save it as `score.json` for `rezsfx auto --spec score.json`, or use the Node API. The exact action name must match the function or literal event. An unmatched custom cue remains available on the soundboard. A loop with no hook starts on the first user gesture.

```json
{
  "scene": "a tavern with a wood floor",
  "ignore": ["previewItem"],
  "cues": [
    {
      "name": "serveGuest",
      "minGapMs": 180,
      "gainDb": -3,
      "layers": [
        {"source": "impacts.wood"},
        {"source": "impacts.glass", "atMs": 35, "speed": 0.81, "gainDb": -5}
      ]
    },
    {"name": "arrive", "layers": [{"query": "horse gallop"}]}
  ]
}
```

Each layer takes one `source` (a `kit.event` or exact sound ID) or a `query` for short CC0 matches. Possible edits include `atMs`, `startMs`, `lengthMs`, `speed`, `pan`, `gainDb`, `fadeInMs` and `fadeOutMs`. Cues accept `loop`, `gainDb`, `minGapMs` and `voices`. Defaults use up to four takes per one-shot and one per loop. Automatic kit and catalog choices are CC0. An exact ID may have other terms. Ship `credits.txt` with the game.

```js
import {openLibrary} from 'rezsfx';
const bank = await openLibrary({outputRoot: './game'});
const options = {scene: 'spaceship', entry: 'index.html'};
const report = await bank.planAudio(options);
const result = await bank.exportAudioScene(options);
console.log(report.unresolved, result.game, result.audition);
```

## What ships

- `rezsfx/scene.json` records hook locations, rules, sample IDs, edits, digests and provenance. The `events` map also works with [loadKit](USAGE.md).
- `rezsfx/rezsfx.js` is the self-contained Web Audio player. For a web build using this player, ship the generated game files, their unchanged dependencies, the player and credits. The individual WAVs are useful for a different playback engine.
- `rezsfx/audition.html` plays each cue and the rendered rehearsal when available. Otherwise it plays `preview.wav`, a short montage of up to 16 layers. The soundboard has every cue.
- `index.rezsfx.html` and changed script siblings refer to each other. JavaScript and TypeScript entry points without HTML import the player as a side effect and need an ES module build. Use your usual build and test commands with the new entry. Include generated files in the build when deploying.

The player starts after browser audio unlock. It uses shuffled takes, cooldowns, voice limits, subtle rate variation, gain and a compressor. Function parameters and event payloads can provide `pan` from −1 to 1, normalized `intensity`, `distance` or screen-space `x`. A `surface` value can switch footsteps when the project contains known material strings such as `"gravel"` or `"wood"`. For world coordinates call `RezSFX.setListener(x,y,z,range)` and pass positions in the same units. This is stereo panning and distance attenuation. It does not model room geometry or occlusion.

Use `RezSFX.play(name, options)`, `stop(name)`, `pause()`, `resume()`, `mute(true)` and `stats()`. The window emits `rezsfx:play` with cue ID, file, gain as `volume` and pan. Verify actual audio and gameplay as well as those events.

## Boundaries and checks

- Automatic wiring targets browser HTML, JS, MJS, JSX, TS and TSX. It follows local scripts, literal relative imports and re-exports. It can hook named functions, methods, arrows, literal `emit`, `trigger`, `publish`, `broadcast`, `dispatch` and DOM custom events. It skips common render loops, leading early-return guards and recognizable existing audio calls.
- Names alone can be ambiguous. Check `covered`, `unresolved` and `warnings`. Dynamic actions, anonymous handlers, aliases, remote scripts, framework templates, custom loaders, CSP restrictions and code hidden in bundles may require your agent to add explicit hooks. Use source entries. Test generated code with your compiler. Native engines can consume the exported WAVs and manifest with their own playback APIs.
- The scanner parses without running the game. It rejects traversal, links, unsafe filenames, changed scripts protected by integrity hashes and base URL overrides. Only open games you trust. The game itself runs when you launch it.
- Limits are 256 source files, 1 MiB per file, 8 MiB total, 24 cues, three layers per cue, 50 rendered takes and 64 MiB of PCM. The embedded player adds another copy encoded as base64. Use separate scenes for larger games.
- Run `npm test` for the CLI, library and MCP tests. Run `npm run test:director` for a real-browser signal and gameplay check. Set `REZSFX_BROWSER` to a Playwright Chromium channel if needed.
