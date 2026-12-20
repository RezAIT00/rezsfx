# Motion effects and music

The [SoundKit registry by Soundza](https://github.com/soundza/soundkit/tree/c9ec55f61fcbc784f1f0d1390c7a6f79b0e68cd4) and [audio license](LICENSE-AUDIO) identify the sounds under `registry/soundza/sounds/` and their linked downloads as [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Individual asset files also contain the dedication. The descriptive count in the upstream license file predates some registry additions. The [importer](../../tools/build-motion.py) checks each individual notice and the upstream non-AI flag at the pinned revision.

Rez SFX includes the selected effects and music as separate packs, preserves the source sync points where available, transcodes to Ogg Vorbis and adds search labels. Loop flags for music are publisher metadata. The [index](index.json) links the individual source pages and records SHA-256 digests for the original files and distributed versions. Audio outside the CC0 registry is excluded.

Rebuild with `python tools/build-motion.py ../rezsfx-cache` from the root. Install NumPy, SoundFile and FFmpeg with MP3 and Vorbis support. The music conversion lowers gain by 2 dB for headroom. Keep the published index for checking original digests.
