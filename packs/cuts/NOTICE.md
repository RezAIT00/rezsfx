# Close cuts

192 edits in 47 families, drawn from the individual [field recordings](../field/NOTICE.md) released under [CC0 1.0](../field/CC0-1.0.txt). These edits use the same dedication. Keep the FSD50K compilation credit with redistributed collection data.

The [index](index.json) lists each uploader, Freesound URL, original source hash and the exact parent file ID, hash and time range in Rez SFX. The range is measured in milliseconds in the bundled field recording. The parent recording may already have had excess silence removed. Each take uses a different passage.

Run `python tools/build-cuts.py` from the repository root with NumPy, SoundFile and SciPy. The [edit list](../../tools/build-cuts.py) specifies each in point and out point. The renderer attenuates low rumble, sets gain against both peak and short-term power, and fades both edges. It preserves the original timing, pitch and sample rate of the cut. Some outdoor recordings retain room tone or distant activity.
