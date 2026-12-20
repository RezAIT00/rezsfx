# Rez SFX game audio

The audio in this bank is available under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) ([legal text](https://creativecommons.org/publicdomain/zero/1.0/legalcode)). Credit is appreciated and optional. CC0 does not convey an endorsement or release trademark, privacy or publicity rights.

Each sound in [index.json](index.json) gives the original filename or archive member and the pack ID. The pack record identifies the creator, source page and license. The [download manifest](../../tools/game/sources.json) pins the individual downloads by SHA-256. The license field on each linked OpenGameArt submission covers the attached sound files selected here. The selection excludes preview players, screenshots, commentary, other collections linked by authors and source project files.

## Credits and scope

- **Kenney Vleugels / [Kenney](https://kenney.nl/)** published the RPG, UI, Digital, Voiceover, Casino, Interface, Fighter Voiceover and Sci-Fi sound packs on [OpenGameArt](https://opengameart.org/users/kenney). These editions can differ from later releases in file names, counts and formats. The UI and Digital readmes allow personal and commercial use and thank users for optional credit. Their individual submission pages specify CC0. Voiceover Pack credits Jeffrey M. Smith and Giselle.
- **Impact Sounds 1.0** comes from a [pinned copy of the Kenney ZIP](https://github.com/mge372585-png/kenney-audio-packs/blob/72299517d40a4b0f04e2bb9cfc425ad4f9203813/kenney_impact-sounds.zip). Kenney's included [license notice](impact-license.txt) dated 19 December 2019 covers the sounds in that archive. The original [pack page](https://kenney.nl/assets/impact-sounds) is listed for reference.
- **Juhani Junkala / SubspaceAudio** released the 512-sound retro collection under CC0, confirmed in the archive's INFO.txt. This bank omits the three fanfares. The author's separately advertised commercial collections are outside this release.
- **Vehicle / Jan Schupke** included CC0 notices with the Tinysized, Weapons and Apparel, and Accessory libraries. Matching takes across the three appear once.
- **Corsica_S** authorized **Iwan Gabovitch / qubodup** to extract and release the snow, gravel and snowshoe steps under CC0. The accompanying readmes identify Freesound recordings 28661, 28662 and 29876. The terrain footsteps are Fantozzi's CC0 sounds selected by qubodup. HaelDB offers the armor footsteps under multiple licenses, including the CC0 option used here.
- **qubodup** also credits his bamboo swishes to Iwan Gabovitch. His vocal strain set is marked CC0 from 30 August 2024. **Cici Fyre / cicifyre** supplied the female RPG voice set.
- Individual credits for all other creators accompany their packs in the index. Pack titles reflect upstream submissions, even when their advertised count differs from the number of usable files.

## Processing

Original Vorbis audio is retained byte for byte except for Kenney?s metalPot3.ogg. That clip and artisticdude?s interface4.wav and interface5.wav receive 6 dB of attenuation before Vorbis encoding to reduce peaks above full scale. Converted clips use FFmpeg at quality 5. The build removes preview tracks, alternate encodings, duplicate decoded samples and selected near-identical takes. Search labels and acoustic descriptors are supplied by Rez SFX.
