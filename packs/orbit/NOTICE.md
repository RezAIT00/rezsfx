# Orbit

These sample-based mixes and edited takes are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). See the [legal code](../field/CC0-1.0.txt). Every input is an individual CC0 clip. The [layer manifest](layers.json) lists source credits, digests and the full edit for each cue. Consult the [field recording notice](../field/NOTICE.md) for the FSD50K compilation credit and the [game bank credits](../game/NOTICES.md) for Kenney’s voice performers.

Run `python tools/build-orbit.py` with NumPy, SciPy and SoundFile after installing the full bank. Speed curves, offsets, cuts, gain, pan, high and low pass filters, reflections and crossfades are baked into 48 kHz stereo PCM16 files. Loop boundaries sit in continuous audio. One-shot sync points are suggested visual cues in milliseconds from the file start.

Footsteps and ball contacts are edited as individual events. The different takes in each family come from different contacts or source layers. Creature sounds and spacecraft are artistic designs. A ship’s airlock combines real doors, pneumatic brakes and a filtered game effect.
