# Contribute a sound, a kit or a better match

A useful bug report includes the action you needed, the query, what came back, the intended playback rate and what you heard. For a bad cut, include the sound ID and the time of the problem. Avoid attaching recordings you cannot redistribute.

## Add a sound to the main catalog

1. Verify the original publisher and the terms for distributing the files themselves. A site allowing a sound in a game may prohibit redistribution as a sample bank. Prefer individually verified CC0 originals. For CC BY 4.0, preserve each credited party, source, modification statement, license link and applicable notices. Keep private libraries outside public contributions.
2. Look for existing takes and source IDs. Distinct file hashes alone cannot catch re-encodes. Listen for poor starts, truncated tails, repeats, clipping, noise, incidental speech and conflicting metadata.
3. Add a small, named group under `packs/<group>/` with `audio/`, `index.json` and a notice. Follow the [sports index](packs/sport/index.json) and [catalog validator](src/catalog.mjs). Use lower-case letters, digits and hyphens for IDs, which must be globally unique. Store file paths under `audio/`. Use mono or stereo PCM16 WAV or Ogg Vorbis.
4. Add a pack record with `id`, `title`, `creator`, `url` and `license`. Add `dataset` and `changes` for attributed material. A sound has `id`, `pack`, `file`, `title`, `category`, `tags`, `original`, `durationMs`, `bytes` and `sha256`. Provide the individual `creator` and `url` when they differ from the pack. Use `family` for related takes. Mark a verified loop `true` and a known one-shot `false`. Omit the flag if unknown.
5. Include an upstream receipt with the original digest and a repeatable preparation script whenever possible. Record the source boundaries of individual cuts. See [Close cuts](tools/build-cuts.py). Keep original notes and rights evidence. Add your collection to [SOURCES.md](SOURCES.md) and include its receipts in the release tools.
6. Install Node.js 20+ and run `npm ci --ignore-scripts`. In a Python environment with NumPy and SoundFile, run `python tools/analyze.py`. Run `npm test`, `npm run verify` and `node tools/smoke.mjs --live` from the repository root. These commands read local audio in a full checkout. Keep generated distribution and test outputs out of Git.
7. If adding an event map to [kits.mjs](src/kits.mjs), use only CC0 takes and up to 50 distinct clips. Set gap, volume and polyphony for real input rates. Audit the first 100 ms of unsynchronized one-shots. Test ordinary use and rapid input in the host.

## Improve retrieval

Include a realistic phrase, a positive example and a misleading near miss. Add checks to the [search fixtures](test/search.test.mjs) or [real prompts](test/prompts.test.mjs). A query should be allowed to miss when the material is absent. Avoid injecting unrelated tags or duplicated files to improve a score.

## Listening and review

The [listening lab](docs/STUDIO.md) uses a separate [local CC0 importer](docs/STUDIO-IMPORT.md). It is useful for testing a proposed edit against an older one. Use identical timing, match listening levels and let listeners reject both. Exported listening pages embed the recordings. Share only authorized audio.

If a sound appears mislabeled or restricted, report the ID and evidence in [the issue tracker](https://github.com/RezAIT00/rezsfx/issues) without reposting disputed material.
