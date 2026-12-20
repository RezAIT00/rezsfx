# Rebuild the Rez SFX game bank

The installed sounds and index need no Python dependencies. These tools are for maintainers. Run from the repository root with Python 3.14 and FFmpeg with libvorbis on PATH. This edition used FFmpeg 9.0.1 and the versions below.

```sh
python -m pip install numpy==2.5.5 soundfile==0.14.0 py7zr==1.1.4
python tools/game/verify.py
python tools/game/build.py
python tools/game/verify.py
```

Verification is offline. It decodes each file and checks duration, format, signal, uniqueness, size, content digest, source linkage and coverage of the audio directory.

The builder downloads the individual files in [sources.json](sources.json), caches them by SHA-256 in the temporary directory and checks the pinned digest before reading any archive. Use `--cache DIR` to keep those inputs across builds or work offline with a populated cache. Use `--output DIR` to build an independent copy. The default output is [packs/game](../../packs/game). A build overwrites its generated files and leaves unrelated files untouched. Use an empty output directory when changing the selection to identify retired clips. Binary encodings can differ across FFmpeg builds.

## Review a source change

1. Check the author's license field, description, attachment list and any notices inside the archive. Record the specific CC0 release, creator, individual attachment URLs and hashes. See the [release notes and credits](../../packs/game/NOTICES.md) for scope and exceptions. Do not automatically accept a changed archive.
2. Select one format per sound. Skip previews, jingles, demos, project files and macOS resource forks. Retain original Ogg Vorbis where available except for the documented headroom adjustments. Encode other audio at Vorbis quality 5 with bitexact container output. The first occurrence of each decoded float32 sample stream wins. The near-duplicate exclusion list also removes highly correlated takes found by comparing normalized waveforms at small offsets.
3. Inspect new filename conventions, labels and categories in the generated index. Search tags combine pack context, filename tokens and synonyms with duration and timbre. Short means up to 500 ms and long means at least 5 seconds. The timbre tag estimates the spectral centroid around the peak, with thresholds at 250 Hz and 3 kHz. These are search hints. A loop flag reflects source naming or the author's description. Its absence leaves looping unspecified.
4. Run verification after rebuilding and check any unexpected change to counts, IDs or source attribution.
