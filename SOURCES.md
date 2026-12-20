# Sound sources and credits

The [MIT license](LICENSE) covers Rez SFX code and original recipe definitions. Audio has its own terms. The distribution includes 15,378 indexed clips representing about 16 hours and 48 minutes, plus 55 preparation files for the listening lab. Counts refer to files, including different events cut from a shared recording and mixes made from other clips.

| Collection | Sounds | Individual audio | Evidence |
| --- | ---: | --- | --- |
| Game effects | 3,358 | CC0 1.0 | [82 packs and creator notices](packs/game/NOTICES.md) · [source downloads and hashes](tools/game/sources.json) |
| Field recordings | 2,632 | CC0 1.0 | [FSD50K selection and collection credit](packs/field/NOTICE.md) · [per-recording evidence](tools/field/sources.tsv) |
| FoleySet | 8,773 | CC BY 4.0 | [Authors, sources and edits](packs/foleyset/NOTICE.md) · [individual contributors](packs/foleyset/index.json) |
| Motion and music | 296 | CC0 1.0 | [Soundza / SoundKit](packs/motion/NOTICE.md) · [upstream notice](packs/motion/LICENSE-AUDIO) |
| Close cuts | 192 | CC0 1.0 | [Field recording edits](packs/cuts/NOTICE.md) · [source time ranges](packs/cuts/index.json) |
| Orbit | 76 | CC0 1.0 | [Stereo mixes](packs/orbit/NOTICE.md) · [layer credits](packs/orbit/layers.json) |
| Court and range | 19 | CC0 1.0 | [Sports recordings](packs/sport/NOTICE.md) · [source register](tools/sport-sources.json) |
| The Lockbox | 32 | CC0 1.0 | [Kenney audio and edits](packs/studio/README.md) · [original notices](samples/notices) |

## When publishing a project

- **CC0 1.0** applies to 6,605 individual recordings and edits. Credit is appreciated. Read the [dedication](https://creativecommons.org/publicdomain/zero/1.0/). All **36 kits** use only these clips.
- **CC BY 4.0** applies to 8,773 FoleySet excerpts. Keep appropriate credit, the source and license links, and a record of changes. Add any further edits you make. Read the [license](https://creativecommons.org/licenses/by/4.0/) and [legal text](packs/foleyset/CC-BY-4.0.txt).
- **FSD50K** is a collection by Eduardo Fonseca, Xavier Favory, Jordi Pons, Frederic Font and Xavier Serra, [Zenodo 4060432](https://doi.org/10.5281/zenodo.4060432), licensed as a compilation under CC BY 4.0. Retain that collection credit with the compilation or a substantial selection. Each of the field clips selected here has an individual CC0 dedication.
- **FoleySet** is by Sunshiyu Wang and Alexander Lerch, [Zenodo 20735877](https://doi.org/10.5281/zenodo.20735877). The per-file records also name the original Freesound uploaders. Rez SFX treats these excerpts as attribution-required throughout search, export and mixing.
- The [browser icon notice](src/LUCIDE-LICENSE.txt) covers Lucide artwork. Desktop dependencies carry their respective licenses. See the bundled third-party notices in the desktop download.

CLI and MCP exports include a credits file. The browser can save credits for a selection. Keep that file with the project and make required credits available to the audience. If you only want CC0 clips, set `--license CC0-1.0` or the corresponding MCP filter. A creator's dedication does not resolve every issue around voices, locations, privacy, publicity, trademarks or incidental sounds. Check the actual material before release.

## Track a sound

The [Crossing demonstration](https://raw.githubusercontent.com/RezAIT00/rezsfx/main/showcase/rezsfx-crossing.wav) uses only CC0 inputs. Its mix is also dedicated under CC0 1.0. The [render record](https://github.com/RezAIT00/rezsfx/blob/main/showcase/rezsfx-crossing.json) and [credits](https://github.com/RezAIT00/rezsfx/blob/main/showcase/rezsfx-crossing-credits.txt) identify each input and edit. Demonstration renders are excluded from the catalog count.

Run `rezsfx info orbit-airlock-open --json` or use `sound_info`. The catalog stores a creator, source link, original name, pack, license and SHA-256 for each file. Each collection has an `index.json`. The manifest for an export identifies the output file digest separately from the catalog digest. Keep both when converting formats.

The project excludes candidate sounds with unclear redistribution rights or conflicting notices at review time. A license tag and a hash are evidence to review. If you notice incorrect attribution, an upstream license conflict or private content, [open an issue](https://github.com/RezAIT00/rezsfx/issues) with the ID and a source link. Avoid reposting the disputed audio.
