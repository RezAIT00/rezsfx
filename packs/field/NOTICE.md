# Rez SFX field recordings

Every bundled sound is an individual Freesound upload marked [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) in the publisher's license records. The [legal text](CC0-1.0.txt) is included. Each sound credits the uploader in [index.json](index.json) and links to the original Freesound page. Some pages may move or disappear after publication. The dated release is the reference for this selection.

## Evidence and credit

The Music Technology Group at Universitat Pompeu Fabra distributed the source WAVs in the [FSD50K release on Zenodo](https://doi.org/10.5281/zenodo.4060432). It documents individual licenses separately from the license for the collection. The full collection includes works under other licenses. Only entries with the exact public-domain dedication URL for CC0 1.0 were selected here.

The [source table](../../tools/field/sources.tsv) stores the numeric Freesound ID, the corresponding license URI, the release partition, the archive part, the ZIP member offset and compressed length in bytes, and the SHA-256 of the decompressed source WAV. The index records that same digest as `originalSha256`. The `sha256` field covers the bundled Ogg file. The `original` field preserves the title supplied by the uploader. Technical details in that title may describe the earlier recording, including a different format or number of channels.

To audit a source, open [FSD50K.metadata.zip](https://zenodo.org/records/4060432/files/FSD50K.metadata.zip). Find the ID under `FSD50K.metadata/{split}_clips_info_FSD50K.json` using the table's `dev` or `eval` split. Check the `license`, `uploader` and `title` fields. The metadata ZIP has SHA-256 `9a738e032546f9a2c6e3d04566928d04a65fb79b422cc9d78bb781723537bd19`.

**Collection credit.** Eduardo Fonseca, Xavier Favory, Jordi Pons, Frederic Font and Xavier Serra, [FSD50K, an open dataset of human-labeled sound events](https://ieeexplore.ieee.org/document/9645159), IEEE/ACM Transactions on Audio, Speech, and Language Processing, vol. 30, pp. 829–852, 2022. The [collection as a whole](https://zenodo.org/records/4060432) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain this credit when distributing material from that compilation. The individual CC0 recordings do not require attribution.

## Processing and use

Rez SFX selects individual recordings and creates new titles, categories and search tags. The release WAVs are mono, 44.1 kHz. Processing removes excess silence, corrects substantial DC offset, adjusts gain with headroom, eases the edges and encodes Ogg Vorbis at quality 5, or quality 4 for clips over 15 seconds. The selection includes real locations, performed Foley and designed effects. For example, a sword swing can be performed with bamboo. A title indicates the intended sound.

Recordings may include incidental voices or background activity. Review them in context before shipping. CC0 does not waive other people's privacy, publicity or trademark rights. Clips are not certified as seamless loops.

See the [rebuild guide](../../tools/field/README.md) for acquisition and verification.
