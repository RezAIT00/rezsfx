# Rez SFX

**15,378 sounds for games, apps and film.** Give a coding agent a library it can search, hear and export through MCP. Pick a kit and trigger events like `step`, `shieldHit` or `reload`. Each export includes the audio, a machine-readable manifest and credits.

**[Open the live sound browser](https://rezait00.github.io/rezsfx/)** · [Hear a spacecraft launch](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-departure.wav) · [Hear footsteps change surfaces](https://raw.githubusercontent.com/RezAIT00/rezsfx/main/showcase/rezsfx-crossing.wav) · [Connect an AI agent](docs/MCP.md) · [Get the entire offline library](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-library.zip)

## Add sound automatically

**[Play Last Orders](https://rezait00.github.io/rezsfx/director/)** · [Audition the 12 cues](https://rezait00.github.io/rezsfx/director/rezsfx/audition.html) · [Download the playable demo](https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx-last-orders.zip)

[Audio Director](docs/DIRECTOR.md) finds actions in a browser game, picks recordings and creates a playable copy with variations, stereo positioning and ambience. Run this in the game directory with Node.js 20+.

```sh
npx --yes https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx.tgz auto
```

Open the generated entry through your usual game workflow. Original files are preserved. Try `--dry-run` to inspect the plan or add `"rainy medieval tavern" --scene-only` for a standalone soundboard. An [MCP agent](docs/MCP.md) can direct the scene with `plan_audio` and `export_audio_scene`. The CLI works without a model.

**Already have a mixer?** The director detects audio listeners and can export a replacement bank without doubling playback. Give it a [game event log](docs/DIRECTOR.md#rehearse-a-gameplay-recording) with `--timeline events.json` to hear the mix at gameplay speed. The audition page plays the rehearsal, and `scene.json` explains which takes played and which events were skipped.

## Try it in a project

Drag a [spaceship](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-kit-spaceship.zip), [footsteps](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-kit-footsteps.zip) or [impacts](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-kit-impacts.zip) kit into your project after extracting the ZIP. [All 36 WAV kits](docs/KITS.md) are available individually.

To do the same thing from a terminal with Node.js 20 or newer, run this in your project directory.

```sh
npx --yes https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx.tgz kit spaceship
```

You get 26 WAV files, credits and `sounds/spaceship/rezsfx-spaceship.json`. The event map covers 20 actions including engine loops, an airlock, five deck footsteps, lasers, shields and a jump. The command protects existing files. Use a different `--folder` to export another copy.

To keep the CLI installed, use npm with the GitHub release URL.

```sh
npm install -g https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx.tgz

rezsfx search "footsteps on gravel" --max-ms 650 --license CC0-1.0
rezsfx similar orbit-deck-1 --limit 4
rezsfx kit impacts
rezsfx browse
```

Open the HTML path printed by `browse`. Play a clip, inspect its waveform, find similar takes, save favorites and copy an export command. No API key or AI subscription is needed. On Windows, `npm.cmd`, `npx.cmd` and `rezsfx.cmd` work if PowerShell blocks script shims.

[![Rez SFX library showing the waveform player, search, filters and source licenses](docs/browser.png)](https://rezait00.github.io/rezsfx/)

## Choose how to use Rez SFX

| What you want | How to start |
| --- | --- |
| Audition clips without installing anything | [Open the live catalog](https://rezait00.github.io/rezsfx/) or save [rezsfx.html](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx.html) for later. Both load audio on demand. |
| A reusable agent skill | Extract [rezsfx-skill.zip](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-skill.zip) into a compatible skills directory. The [skill](skills/rezsfx/SKILL.md) supports both MCP and the CLI. |
| An MCP extension | Open [rezsfx.mcpb](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx.mcpb) in a compatible desktop host and choose a project folder. [Manual setup](docs/MCP.md) works with stdio clients. |
| Every audio file and a browser, offline | Extract [rezsfx-library.zip](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-library.zip) and open `index.html`. Keep `packs/` and `kits/` beside the page. All WAV kits are included. |
| The CLI, Node API and MCP server with all audio installed | Run `npm install -g https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-offline.tgz`. Install dependencies once, then work offline. |
| The editable repository | Clone this repo, run `npm ci --ignore-scripts` and use `node bin/rezsfx.mjs kits`. The audio is in Git. No LFS setup is needed. |

The standard npm download and desktop extension include the full search index and 32 local Lockbox takes. Audio requests fetch other files from the release tag on GitHub. The CLI and MCP server verify file sizes and SHA-256 before using them. Search and similarity run locally. [Release downloads and checksums](https://github.com/RezAIT00/rezsfx/releases/latest).

## Give your agent this brief

> Use Rez SFX to add footsteps that follow the character's surface and pace. Start with the footsteps, trail and indoors kits. Trigger one contact per animation marker, rotate recordings, and keep jumps separate from landings. Test walking, running and a sudden stop. Return a short audition, the files you changed and the credits.

Start with [MCP setup](docs/MCP.md) and the [agent guide](AGENT_GUIDE.md). The eleven tools support automatic sound direction, discovery, text and acoustic search, inspection, audio previews, batch export, kit installation and layered mixing.

## 36 kits and 406 events

[Download any kit and see its events](docs/KITS.md). All kits use CC0 sounds. Run `rezsfx kits` for sizes or `rezsfx kits trail` for the exact takes behind each event.

| Scene | Kit IDs |
| --- | --- |
| Movement and contact | `footsteps` · `trail` · `indoors` · `impacts` · `workshop` · `doors` |
| Flight and combat | `spaceship` · `station` · `power` · `shooter` · `archer` · `sports` |
| Worlds and characters | `fantasy` · `dungeon` · `magic` · `horror` · `wildlife` · `reactions` |
| Environments and vehicles | `ambience` · `weather` · `water` · `transport` · `driving` · `cycling` |
| Apps and games | `ui` · `notifications` · `inventory` · `arcade` · `cards` · `announcer` |
| Everyday scenes and editing | `office` · `kitchen` · `cartoon` · `trailer` · `percussion` · `soundtrack` |

There are 90 source packs and 22 categories. They include 3,091 footstep clips, 1,054 impacts, 1,147 UI sounds, 590 weapon effects, 438 vehicle recordings and effects, 173 space sounds and 24 music beds. Some clips are full passages, some are individual contacts, and some are authored mixes. `rezsfx stats` shows the complete breakdown.

## What makes the difference

A convincing footstep can still sound mechanical when the same file plays on every frame. The [Web Audio player](docs/USAGE.md) preloads a kit, shuffles its takes, avoids immediate repeats where alternatives exist, limits simultaneous voices and manages loop stops. Other engines can use the WAVs and event maps directly.

Two editable examples show how to build a scene.

- [Crossing](https://raw.githubusercontent.com/RezAIT00/rezsfx/main/showcase/rezsfx-crossing.wav) moves from leaves to mud to a sprint through water. The [score](examples/crossing.json) shortens the gap between contacts as the pace picks up. Listen for the jump, landing and chain rattle. [Render manifest](showcase/rezsfx-crossing.json) · [Credits](showcase/rezsfx-crossing-credits.txt).
- [Departure](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-departure.wav) takes you from a reactor room through an airlock and into orbit. The [17-second score](examples/departure.json) places 16 layers with position, gain and fades.

Run either score from the repository root, or pass its JSON directly to the MCP tool `export_mix`.

```sh
node bin/rezsfx.mjs mix examples/departure.json
node bin/rezsfx.mjs mix examples/crossing.json
node bin/rezsfx.mjs export orbit-airlock-open cut-puddle-1 --format wav --folder assets/sfx
```

Hear how repetition and timing change a scene in the [blind listening test](https://github.com/RezAIT00/rezsfx/releases/latest/download/rezsfx-listening-test.html). Open the downloaded file, press **P**, then switch between **A** and **B**. You can reject both. The [listening lab](docs/STUDIO.md) includes editable recipes and event traces.

## Rights and quality

Code uses [MIT](LICENSE). The catalog contains **6,605 CC0** clips and **8,773 CC BY 4.0** excerpts. Include the exported credits when publishing material with attribution requirements. Review [sources and compilation credits](SOURCES.md), especially when redistributing a collection. Counts use distinct file hashes. Multiple clips can share a recording.

`npm test` checks real exports, playback rules, search on 121 sample prompts, attribution, audio data and MCP behavior. `npm run verify` checks the installed audio. These checks cannot settle creative fit or guarantee coverage of every sound. Audition the final mix in context.

[Search guide](docs/SEARCH.md) · [JS, playback and mixing](docs/USAGE.md) · [Design](DESIGN.md) · [Contribute sounds](CONTRIBUTING.md) · [Rebuild a release](docs/RELEASE.md)
