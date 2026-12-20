# Court and range

Six individual recordings from **arcandio**, **JoeDinesSound**, **Paveroux**, **jamesdrake89**, **Breviceps** and **gprosser** were marked [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) on their respective Freesound pages. The [source register](../../tools/sport-sources.json) identifies the page, uploader, original title, preview URL, license path and source digest for each one. See the [legal code](../field/CC0-1.0.txt).

Rez SFX decoded the HQ MP3 previews, cut individual hits and releases, adjusted levels, faded edges and saved PCM16 WAVs. Source sample rates and channel layouts are retained. The [index](index.json) includes the in point of each edit, original SHA-256 and output SHA-256. Some shots include both launch and contact at a short range.

To rebuild from the matching high-quality previews, save each as its numeric Freesound ID with the .mp3 extension in a cache folder and run `python tools/build-sport.py ../rezsfx-cache` from the root. The build requires NumPy and SoundFile with MP3 support.
