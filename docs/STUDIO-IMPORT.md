# Import samples for the listening lab

This importer handles the small [listening lab](STUDIO.md) only. To extend the main library use the [contribution guide](../CONTRIBUTING.md). Run the commands from the repo root after installing dependencies.

## Import a local CC0 pack

1. Verify that the creator released the specific assets under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Check the actual source page and notice. Keep a copy of the notice as UTF-8 text. This importer accepts CC0 assets only.
2. Prepare short mono WAV files at 48 kHz in signed PCM16. Use a DAW to clean starts and tails. The importer accepts audible clips up to ten seconds each. If needed, a format conversion can be done with `ffmpeg -i input.ogg -ar 48000 -ac 1 -c:a pcm_s16le output.wav`.
3. Put a manifest beside the prepared files. Use unique pack and sample IDs with letters, digits, underscores and hyphens. Replace the illustrative values with the verified source details.

```json
{
  "pack": "desk-foley",
  "creator": "Creator name",
  "url": "https://example.org/desk-foley",
  "license": "CC0-1.0",
  "notice": "License.txt",
  "files": {
    "drawer_left": "drawer-left.wav",
    "drawer_right": "drawer-right.wav"
  }
}
```

4. Run `node foley.mjs import path/to/pack.json`. All referenced files must be inside the pack directory. The importer validates the list, copies the samples to `samples`, stores the notice and updates the index. It hashes the supplied WAV as the original. Preserve upstream originals and describe any conversion in the contribution.
5. Add a cue to [recipes.json](../recipes.json), give it precise search tags and choose a credible single-file reference. Record a trace in [scenes](../scenes). Test the cue at realistic repetition rates and beside another important sound.
6. Run `node --test` and `node foley.mjs build`. Listen to both versions. Describe what you improved and where you still hear a problem. Keep generated builds out of the source commit.

## Review checklist

- Verify original authorship, source URL, license and the exact files covered.
- Listen to the source, exported take, scene and rapid repeats. Check quiet sections for hum, harsh cuts and noise.
- A loud mix can sway preference. Match levels, randomize labels and keep an option to reject both versions.
- Exported listening pages embed the actual audio. Share them only when you can distribute everything they contain.
- Keep direct audio inputs local. Never include tokens or private paths in a public manifest.
