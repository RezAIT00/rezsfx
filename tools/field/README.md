# Rebuild the Rez SFX field bank

For the original build, Python 3.14 ran with NumPy 2.5.5, SoundFile 0.14.0, libsndfile 1.2.2 and FFmpeg 9.0.1 with libvorbis. Use a local virtual environment with NumPy and SoundFile installed. Put an FFmpeg build with libvorbis on PATH.

Run these commands from the repository root.

```sh
python tools/field/rebuild.py --verify
python tools/field/rebuild.py --cache ../rezsfx-field-cache
python tools/field/rebuild.py --verify
```

The first command checks the installed bank offline. It decodes every file, checks channel count, rate, duration, sample peaks, duplicate hashes, filenames, sizes, tags, IDs and digests against the index and source table. It does not contact the publisher.

The second command rebuilds the audio and index in place. It verifies a pinned copy of the publisher's license metadata before acquiring the individual CC0 WAVs. ZIP byte ranges in [sources.tsv](sources.tsv) let it download just the selected members from the original Zenodo release. It checks each member name and WAV digest, then encodes the audio and regenerates the index. A persistent external cache makes interruptions resumable. Omit `--cache` to use temporary storage.

Allow at least 4 GB of free space for source files. Network acquisition takes time because the script spaces requests and honors rate limits. Cached rebuilds can run offline. The FFmpeg bit-exact options stabilize Ogg serial numbers. Different builds or encoder versions may still produce different hashes. Review the resulting changes before replacing a published release.

The source table is the curated input. Its audio digests refer to the distributed WAVs, which may differ from the files originally uploaded to Freesound. See the [source and license notice](../../packs/field/NOTICE.md) for details.
