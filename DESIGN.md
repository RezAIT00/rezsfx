# Why sound from a coding agent can feel wrong

A generated pitch sweep can work for a digital control. A heavy door needs a latch, the movement of the panel, the stop and the room it sits in. Timing matters as much as the source. A great recording triggered repeatedly on every input frame can sound like a machine gun.

Rez SFX gives the developer and the agent four ways to change the result.

## Choose a performance

[Text search](src/search.mjs) ranks labeled sources and actions. Start with what moved and what it touched. Keep hard constraints such as a license or duration separate. An empty result is a valid outcome. [Acoustic similarity](src/similar.mjs) uses measurements from the actual audio to find neighboring takes after a promising selection.

A full recording can include many actions, pauses, birds or conversation. [Close cuts](packs/cuts/NOTICE.md) isolates individual contacts, keyboard events, tools, splashes and other performances. Multiple cuts from one parent are identified as such. The catalog preserves the original recording as well.

## Shape the cue

For a lockbox, a metallic click says the lock moved. A hinge and a stop tell the listener when the lid reaches the end of its travel. Two candidate creaks used in the listening lab had a horn-like ending. The final hinge uses movement from a longer recording, with a separate lid impact. This was an editorial choice. The underlying [recipe](recipes.json) is editable.

[Orbit](packs/orbit/NOTICE.md) extends that method to fictional objects. The airlock combines doors and pneumatic brakes with a game effect. A spacecraft engine can start with machinery, then use filtering and motion to give it scale. A [score](examples/departure.json) specifies exactly when the parts play. The renderer writes the edits and source credits with the WAV.

## Trigger it in context

A [kit](src/kits.mjs) maps a game action to real takes, a cooldown, a voice limit and a starting gain. A [seeded picker](src/picker.mjs) rotates takes and avoids repeating across two shuffles. A [Web Audio adapter](src/player.mjs) handles actual playback. The engine still decides distance, collision intensity, room acoustics, surface and the time of each event.

Make a trace before playback policy suppresses any triggers. A deliberate skip on a repeated menu hover may make the equip sound easier to hear. A missing landing can make the controls feel broken.

## Compare what the player hears

The [listening lab](docs/STUDIO.md) lets the listener switch between two versions of the same event sequence, with matched levels and a blind vote. Keep the same timing and seed when revising. For a controlled comparison change one variable at a time. Include quiet and busy sequences, music, speech and a long stretch of repeated actions in the game itself.

[Tests](test) cover technical properties including distinct file hashes, onset limits for immediate kit actions, playback policy, level bounds, checksums, seam measurements on authored loops and candidate retrieval. The search prompts are known regression examples. A checksum cannot detect two similar performances. A seam measurement cannot establish that a loop stays interesting. There is no independent listening-panel result or claim of universal coverage.

A practical evaluation compares a project's current sound, one well-chosen recording and the proposed design. Randomize the order. Ask what happened, which version someone would ship and whether they still like it after repeated inputs. Record ties, rejections, missed actions and concrete reasons. Keep the simpler version when it works just as well.
