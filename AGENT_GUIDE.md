# How to add sound with Rez SFX

Use the project's existing palette first. For missing sounds, [connect the MCP server](docs/MCP.md) or run the CLI. The full source checkout uses `node bin/rezsfx.mjs` in place of `rezsfx`.

For complete sound design, start with the [Audio Director](docs/DIRECTOR.md) when available. Call `plan_audio` on the project. Read the unresolved action definitions, choose suitable sounds, and use `export_audio_scene` with semantic overrides. Run the generated entry, check signal and timing, and handle missed events yourself. Keep the original game intact. Use the individual tools below for extra layers and non-browser engines.

1. **Name the action.** Identify the material, weight, contact point, distance, trigger frequency and the other sounds that must stay audible. A step, a landing and an inventory notification have different timing.
2. **Check kits.** Use `sound_kits` or `rezsfx kits`. If a kit fits the scene, inspect its events and export into the project's asset directory. `footsteps`, `trail` and `indoors` give different surfaces. `spaceship` and `station` cover flight and ship interiors.
3. **Fill gaps.** Run `search_sounds` with a source and an action. Set exact license, loop and length filters where needed. Use `similar_sounds` to find alternatives. Inspect `sound_info` for start time, peak, provenance and any suggested `syncMs`. Empty results are useful. Report a missing sound instead of substituting an arbitrary beep.
4. **Audition the sound.** Use `preview_sound` or the browser. Long field clips may contain multiple actions. Prefer close cuts or use `export_mix` to edit the in point and tail. Layer only the parts you can name. Keep a clean single take when it works.
5. **Wire real events.** Play a footstep on a contact frame, a collision on impact, a button on a state change. Use a shuffled group of performances for repeats. Enforce cooldowns and voice limits. Start loops once and stop them on state exit, scene change and teardown. Support mute and volume settings. In browsers, unlock audio with a user gesture.
6. **Check the result.** Rehearse ordinary input, rapid repeats, pauses and overlapping cues in the host application. Check that an important event survives a burst of low-priority sounds. Preview on speakers as well as headphones when possible. Say explicitly if you could only make technical checks.
7. **Return the work.** Give the files, playback mapping, audition and test results. Preserve the export manifest and required [credits](SOURCES.md). Record anything that still needs review.

## Example handoff

For a ship entering orbit, use `export_kit` with `{"id":"spaceship","folder":"assets/audio/ship"}`. Start `cockpit` in the interior. Trigger `open` when the door moves and `step` on each footfall. Stop `cockpit` when the camera cuts outside. Keep `launch` separate from the sustained `engine` loop. Use the [departure score](examples/departure.json) to audition the sequence.

For a disputed change, keep the old render, timing and seed. Use the [listening lab](docs/STUDIO.md) for blind comparisons and report ties or rejection of both takes. A successful render or a high search rank does not prove that a listener will prefer it.
