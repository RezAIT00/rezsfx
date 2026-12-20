# The Lockbox listening lab

This separate experiment in the [Rez SFX repository](../README.md) uses nine editable cues. Run these commands from the repository root. The listening lab itself only needs Node.js. For the entire test suite run `npm ci --ignore-scripts` first.

**Give a coding agent a sound library, an event log and a listening test.**

A single footstep can sound convincing. Play it sixteen times and you might hear a drum machine. Rez SFX renders a short sequence at the actual event times, then lets you judge two versions blind. It runs offline with Node.js 20 or newer, with no packages to install and no API keys.

## Listen first

```sh
node foley.mjs build
```

Open `build/listen.html` directly in a browser. Press **P** to play, then **A** and **B** to switch takes at the same instant. Vote to reveal the versions. Try **Neither** if both need work. **Save notes** downloads your verdicts and comments with hashes of the exact audio you heard. Save before closing the page.

| Scene | Listen for |
| --- | --- |
| The lockbox | Can you tell when the catch releases, the lid reaches its stop and the coins change hands? |
| Inventory rush | Does moving quickly through slots bury the moment you equip the blade? |
| Sixteen steps | Is the repeated pattern distracting when walking turns into running? |

Each pair shares an event list. One version uses a single prepared sample per action and plays every request. The other uses edited takes, a shuffle bag, cooldowns and voice limits. This compares two complete approaches. To isolate one change, keep the same bank, seed and trace, edit a single parameter and use the revision test below.

## Give it to an agent

Point your coding agent to [AGENT_GUIDE.md](../AGENT_GUIDE.md). For example, ask it to make the lockbox feel smaller, keep the footsteps unchanged and return an audition against the previous version.

```sh
node foley.mjs find "wooden chest open"
node foley.mjs check
node foley.mjs build scenes/01-lockbox.json
node --test
```

- **find** ranks exact keyword overlaps with cue IDs and tags. No arguments lists all cues. No matches prints `[]` and exits with code 2. Check the matched terms before accepting a partial hit.
- **check** renders in memory and exits nonzero for broken source records, unsupported licenses, changed source bytes, identical takes within a cue, unknown cues, missed required hits, cut-off endings and designed mixes above −1 dBFS sample peak. It checks only the supplied traces and seeds.
- **build** runs the same checks and writes the bank, rendered WAVs, a decision report per trace and the self-contained player. With no paths, it renders every JSON trace in [scenes](../scenes).
- **compare** makes a blind test from two existing time-aligned, equal-length WAVs. The files must be 0.4–60 seconds long, mono, 48 kHz, signed 16-bit PCM. For a first run, use the example below and open `build/compare.html`.

```sh
node foley.mjs compare build/lockbox.stock.wav build/lockbox.designed.wav
```

Use the current report and bank as the list of outputs. Rerunning a smaller build leaves unrelated files in the build directory.

## Write a test for a sound

Save this as `walk.json` and run `node foley.mjs build walk.json`.

```json
{
  "name": "walk",
  "title": "Two steps",
  "brief": "The second step should land more softly.",
  "seed": 42,
  "durationMs": 1400,
  "events": [
    {"ms": 90, "cue": "boot.wood"},
    {"ms": 530, "cue": "boot.wood", "gainDb": -4}
  ]
}
```

Capture events before any sound selection or throttling in the application. Use elapsed milliseconds in nondecreasing order. Keep each trace between 400 ms and 60 seconds with at most 1,000 events. Give the last sound time to decay. An event can have `gainDb` from −48 to 0 and `optional: true` if a cooldown or voice limit may suppress it. Missing cues always fail.

## Shape the sound

In [recipes.json](../recipes.json), a cue names a stock reference, its playback limits, the number of takes and a peak target. Each layer names a physical role and a list of samples. Optional controls are `offsetMs` into the file, `delayMs` after the trigger, `limitMs` of output, `rate` for linked speed and pitch, `lowpassHz` and `levelDb`. Lists cycle by take index. Each take is peak normalized after its layers are mixed. Use the cue's `peakDb` to set the overall level.

For a smaller lock, lower the **case** and **bolt** relative to the **key**. For a less shrill latch, lower the **catch** filter cutoff. Change one thing, render the same sequence and compare.

## Use the results

The shipped starter bank has 55 source WAVs, nine cues and 32 rendered takes. The browser listening copies have matched gain. Ship the individual files under `build/sounds` for interactive use.

- `bank.json` maps each cue to its timing rules, takes, input layers and hashes.
- `sources.json` records provenance for the source clips used by the build.
- `picker.mjs` exports the same deterministic selection logic the renderer uses. Keep one instance per event stream. Pass a monotonic clock and play returned files once. A skip is intentional.

```js
import { createPicker } from './sounds/picker.mjs';

const bank = await fetch('./sounds/bank.json').then(r => r.json());
const pick = createPicker(bank, 42);

export function onStep(elapsedMs, playPreloaded) {
  const take = pick('boot.wood', elapsedMs);
  if (take.file) playPreloaded('./sounds/' + take.file);
}
```

Here the host owns preloading, audio unlock, spatialization and playback. Apply any per-event gain in the host. Other engines can consume the WAVs and reproduce the [picker](../src/picker.mjs) rules.

## Sources and limits

The [sample index](../samples/index.json) and [original notices](../samples/notices) document Kenney's [RPG Audio](https://kenney.nl/assets/rpg-audio), [Impact Sounds](https://kenney.nl/assets/impact-sounds) and [Casino Audio](https://kenney.nl/assets/casino-audio). Selected OGG files were folded to mono, resampled to 48 kHz, high-pass filtered at 39 Hz, trimmed, faded and scaled for the starter bank. The index records both original and prepared SHA-256 hashes. The sounds are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The code and recipes use the [MIT license](../LICENSE).

See [the lab importer](STUDIO-IMPORT.md) to import another bank. The CLI checks declared licenses and file integrity. Human review establishes whether the source is authorized for redistribution.

The loudness estimator uses K-weighting and gated windows. It is intended for comparison, and the peak check measures sample peaks. Listen for timbre, event timing, fatigue and masking. No test here can decide whether the sound suits your project.

[Design notes](../DESIGN.md)
