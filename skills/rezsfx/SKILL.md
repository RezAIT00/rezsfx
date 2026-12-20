---
name: rezsfx
description: Find, audition, edit and integrate sample-based sound effects for games, interactive apps and video with Rez SFX. Use for adding missing audio cues, replacing placeholders, making repeated events sound natural or building short soundscapes.
---

# Rez SFX

Check the project's sound palette and playback code first. Respect an existing direction, including intentional silence or synthesis. Identify what moves, the material it contacts, how often it happens and the moment the listener should hear.

## Direct the whole project

When the user wants automatic sound, take responsibility for discovery, choices, integration and verification. Use `plan_audio` or `rezsfx auto --dry-run --json` in the game root when available. Infer the scene from the project. Check unresolved actions in the code, including contact frames, success branches and surfaces. Keep silent helpers out of the score. The MCP option `useModel: true` requests host sampling for unresolved names if permitted. You can also resolve those actions directly with your own reasoning and the search tools.

Call `export_audio_scene` with the same options and any needed `ignore` and `cues` overrides. For example, use `{"cues":[{"name":"serveGuest","layers":[{"source":"impacts.wood"},{"source":"impacts.glass","atMs":35,"gainDb":-6}]}]}`. The CLI accepts the same JSON via `rezsfx auto --spec score.json`. Use `sceneOnly: true` for a new soundscape. Skip project scanning if the requested task is just a sample lookup.

Run the returned game entry through the existing project workflow. Check that actions fire exactly once, blocked actions stay silent, spatial movement and alternate takes work, and pause, mute and resume behave. Fix missing or ambiguous hooks and rerun checks. For native engines, use the WAVs and manifest with the project's own playback code. Return a playable result and label any gaps.

When a game already has audio, check the plan's `bankOnly` flag and wire the bank into its existing mixer. Preserve its music, controls and spatial routing. Avoid stacking another player. If an event log is available, pass `timeline` with `duration` and `events` in seconds to both tools or use `--timeline events.json`. Listen to `rehearsal.wav` and the actual game with its music. Check sustained bursts, overlapping hits, loudness across takes and the `rehearsal.skipped` counts before reporting success.

## Access the bank

Use the Rez SFX MCP tools when available. Otherwise use an installed `rezsfx` CLI, a local `node node_modules/rezsfx/bin/rezsfx.mjs`, or this pinned npm command with Node.js 20+ when network use is appropriate.

```sh
npx --yes https://github.com/RezAIT00/rezsfx/releases/download/v1.3.0/rezsfx.tgz auto --dry-run --json
```

Replace the trailing `auto --dry-run --json` with a command below. The light package downloads selected sounds from GitHub. Use an installed full bank for offline work. Keep the project's dependencies and global configuration unchanged unless requested.

## Select sounds

- Use `sound_kits` or `kits [id]` to inspect existing event maps. Try `footsteps`, `trail` and `indoors` for contact sounds, `impacts` and `workshop` for collisions, `spaceship` and `station` for sci-fi scenes, or `ui` and `notifications` for interfaces.
- Use `search_sounds` or `search "boots on gravel" --max-ms 650 --license CC0-1.0 --limit 5 --json`. Use exact returned IDs. Prefer a distinct short contact over a long field recording for an animation event. If the request is a sequence, look for separate actions. An empty result is a reason to refine the wording or report the gap.
- Use `similar_sounds` or `similar orbit-deck-1 --limit 4 --json` for other performances with related timbre. Inspect `sound_info` or `info ID --json`. Check lead-in, length, loop status, license and any deliberate `syncMs`.
- Audition with `preview_sound`, the exported audio or `browse`. If the host cannot listen, report what was checked technically and supply the audition for human review.

## Produce and verify the result

Use `export_kit` or `kit spaceship --folder assets/audio/ship` for WAVs and an event map. Use `export_sounds` or `export cut-mud-1 cut-mud-2 --format wav --folder assets/audio/mud` for selected files. Keep existing assets intact by exporting to a fresh relative folder. Put only needed files in the shipped game. Keep each manifest and credit file, include attribution for CC BY 4.0 and note subsequent edits.

For a layered cue, use `export_mix` or `mix score.json`. Place the source's action at the intended visual contact. Use `startMs` for the source in point and `atMs` for time on the output timeline. Keep the output within 30 seconds and 16 layers. For example, a door can signal readiness just before it finishes opening.

```json
{"name":"gate","layers":[{"id":"orbit-airlock-open"},{"id":"orbit-ok","atMs":1290,"gainDb":-7}]}
```

Wire events to actual actions and contact markers. Rotate different recordings without immediate repeats, enforce `minGapMs` and `voices` and apply `gainDb`. Start a loop once and fade or stop on exit. For browser projects with Rez SFX installed, see [Web Audio and picker usage](https://github.com/RezAIT00/rezsfx/blob/v1.3.0/docs/USAGE.md).

Exercise the result at normal and rapid trigger rates, through pauses, exits and overlapping events. Verify that the project resolves the exported files and that the most important cue remains audible. Return the integrated changes, a playable example when practical, the credits and any limitations.
