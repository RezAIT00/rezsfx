# Verify and package Rez SFX

Run these commands at the root of a full source checkout with Node.js 20 or newer, npm and Python 3.11+. The checked-in catalog, measurements and audio are sufficient for the release. No upstream sound download is part of these commands. The npm installation and desktop tooling require access to the dependency registry.

```sh
npm ci --ignore-scripts
npm test
npm run test:browser
npm run test:director
npm run verify
npm run check
node tools/smoke.mjs --live
node tools/kit-docs.mjs
npm run pack:release
npm run pack:desktop
npm run release:assets
```

`test:browser` uses an installed Chrome browser on Linux and macOS, or Edge on Windows. Set `REZSFX_BROWSER` to another installed Chromium channel, such as `chrome` or `msedge`, when needed. It tests local playback, mobile width, offline paths, credit files, kit downloads and rejection of corrupt audio using local recordings.

`pack:release` checks the file lists for the light and offline tarballs. `pack:desktop` validates and packs the MCP bundle with a pinned MCPB CLI. Set `MCPB_CLI` to the absolute path of that CLI's JavaScript entry point to use a local installation. `release:assets` builds the browser, audio ZIP, demo, blind comparison and checksums. The ZIP builder extracts each audio entry in memory and compares it to its expected hash. Allow several GB of free disk space.

- `rezsfx-skill.zip` is a self-contained skill folder for agents that accept `SKILL.md`.
- `rezsfx-last-orders.zip` contains the silent game, its playable scored copy, an audition page and the exported WAVs, score and credits. `rezsfx-last-orders.wav` is the standalone preview.
- `rezsfx.tgz` and `rezsfx.mcpb` have a local catalog and use on-demand audio. The full source and `rezsfx-offline.tgz` include every indexed sound.
- `rezsfx.html` uses the versioned raw audio path. The page inside `rezsfx-library.zip` uses relative local files. The archive includes ready-to-use WAV kit folders under `kits/`.
- `rezsfx-kit-<id>.zip` contains one WAV kit with its event map and credits. The release builder verifies all references and hashes in each kit.
- `rezsfx-departure.wav`, `rezsfx-departure.json` and `rezsfx-departure-credits.txt` are the render, trace and credits for [the example](../examples/departure.json).
- `rezsfx-listening-test.html` contains the blind listening lab with all three comparisons.
- `SHA256SUMS.txt` covers the release assets. On Linux, run `sha256sum -c SHA256SUMS.txt` in a directory with the downloads. In PowerShell, use `Get-FileHash -Algorithm SHA256 -LiteralPath .\rezsfx.tgz` and compare the digest.

## Release checks

Update the pinned asset URLs in the skill and user guides when changing versions. Regenerate the [kit list](KITS.md) and commit the result. Keep the versions in `package.json`, `package-lock.json` and `tools/desktop/manifest.json` in sync. Set the source tag to `v<version>`. A lightweight build for that version can fetch audio only after the tag is available. Use the versioned release URLs for reproducible project installs.

Install both tarballs in fresh temporary projects. Pass the installed absolute entry point to `node tools/smoke.mjs /path/to/node_modules/rezsfx/bin/rezsfx.mjs`. Run the same check against an unpacked desktop bundle. Add `--live` to exercise the cockpit preview, a spaceship kit export and an attributed mix once the tag is public. Verify the public asset hashes. Check the ZIP offline with a fresh extraction.

## Update the live sound browser

[GitHub Pages](https://rezait00.github.io/rezsfx/) serves the root of the `gh-pages` branch. The page is a copy of a release, so publishing a new tag alone leaves the live catalog unchanged.

Run `node tools/pages.mjs --long-play` after building the release assets. It checks the browser checksum and versioned URLs, builds the Audio Director demo from the same game and adds the featured film link. Run `node tools/director-site/verify.mjs` to exercise the local page. Copy `index.html`, `browser.png`, `.nojekyll`, `LICENSE` and the entire `director/` folder from `build/pages/` to the root of `gh-pages`. Preserve the existing `long-play/` directory when refreshing the catalog. Verify the public tag and release downloads before pushing. After deployment run `node tools/director-site/verify.mjs --live`. Keep the offline ZIP's page local because its audio paths point to an extracted folder.

To refresh the film itself, use the finished Long Play delivery folder with its MP4s, listening audio, captions, single-file HTML mixer, isolated sound ZIP and credits. These commands use FFmpeg and FFprobe. The player build extracts the score and original FLAC edits from the mixer. It keeps those edits separate so the player can fetch them on demand.

```sh
node tools/long-play/media.mjs /path/to/LongPlay
node tools/long-play/build.mjs /path/to/LongPlay
node tools/pages.mjs --long-play
node tools/long-play/verify.mjs
```

Copy the generated `build/pages/long-play/` alongside the catalog when refreshing the film. Commit and push the site to `gh-pages`. After deployment, run `node tools/pages.mjs --long-play --verify` and `node tools/long-play/verify.mjs --live` to check the public files and exercise playback, layer controls, search and both listening modes. The browser check defaults to Edge. Set `REZSFX_BROWSER=chrome` to use Chrome.

## Publish the lightweight CLI to npm

Build the assets from a clean checkout. Publish the matching GitHub tag and verify that the tagged audio is available first. The lightweight CLI fetches audio from that tag. Use the exact tarball to keep the entire offline bank out of the registry package.

```sh
npm publish ./dist/rezsfx.tgz --dry-run --access public --ignore-scripts
npm publish ./dist/rezsfx.tgz --access public --ignore-scripts
npm view rezsfx version dist.integrity
```

From an empty project run `npx rezsfx auto spaceship --scene-only` and audition the output. In a game project test `npx rezsfx auto --dry-run` before exporting.

## Rebuild source banks only when needed

See the [source register](../SOURCES.md) and each collection's notice. Rebuilding source audio requires extra tools, storage and possibly upstream access. Keep source caches outside the repository. Rebuild the game, field and sports collections before Orbit. Build Close cuts from the installed field collection. After changing assets, run `python tools/analyze.py --refresh` with NumPy and SoundFile, then repeat the verification steps above. Audio encoder and numeric library versions can affect output bytes.
