"""Rebuild the Rez SFX field library from individually licensed recordings."""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import time
import urllib.request
import wave
import zipfile
import zlib

import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
PACK = HERE.parents[1] / "packs" / "field"
RECORD = "https://zenodo.org/records/4060432"
CC0 = "http://creativecommons.org/publicdomain/zero/1.0/"
META_SHA = "9a738e032546f9a2c6e3d04566928d04a65fb79b422cc9d78bb781723537bd19"
RATE = 44100


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_metadata(cache):
    path = cache / "FSD50K.metadata.zip"
    if not path.exists():
        with urllib.request.urlopen(RECORD + "/files/" + path.name, timeout=90) as response:
            data = response.read()
        if digest(data) != META_SHA:
            raise ValueError("Unexpected metadata download")
        path.write_bytes(data)
    data = path.read_bytes()
    if digest(data) != META_SHA:
        raise ValueError("Invalid cached metadata")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        return {split: json.loads(archive.read(
            f"FSD50K.metadata/{split}_clips_info_FSD50K.json"
        )) for split in ("dev", "eval")}


def download(row):
    # Offsets point to ZIP local headers in the original multipart release.
    # Every selected member fits in one part. Never fetch whole audio archives.
    start = int(row["offset"])
    size = int(row["compressed"])
    name = f"FSD50K.{row['split']}_audio.{row['part']}"
    request = urllib.request.Request(RECORD + "/files/" + name, headers={
        "Range": f"bytes={start}-{start + size + 127}"
    })
    for attempt in range(4):
        time.sleep(0.8)
        try:
            with urllib.request.urlopen(request, timeout=75) as response:
                if response.status != 206:
                    raise ValueError("Zenodo did not serve a byte range")
                data = response.read(size + 128)
            break
        except OSError as error:
            if attempt == 3:
                raise
            headers = getattr(error, "headers", {})
            time.sleep(max(2 ** attempt, int(headers.get("Retry-After", 0))))
    n, extra = struct.unpack_from("<HH", data, 26)
    member = f"FSD50K.{row['split']}_audio/{row['id']}.wav".encode()
    if data[:4] != b"PK\x03\x04" or data[30:30+n] != member:
        raise ValueError(f"Wrong member for {member}")
    offset = 30 + n + extra
    return zlib.decompress(data[offset:offset+size], -15)


def encode(raw):
    with wave.open(io.BytesIO(raw)) as wav:
        if (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) != (RATE, 1, 2):
            raise ValueError("Unexpected source format")
        audio = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2") / 32768.
    if np.mean(np.abs(audio) >= .9999) > .0005:
        raise ValueError("Excess clipping")
    dc = float(np.mean(audio))
    if abs(dc) > .001:
        audio -= dc
    peak = float(np.max(np.abs(audio)))
    if peak < .014:
        raise ValueError("Very low recording level")
    active = np.flatnonzero(np.abs(audio) > peak * .002)
    audio = audio[max(0, active[0] - 1102):active[-1] + 3529]
    # Retain dynamic range. Ease the cut edges and keep headroom for lossy decoding.
    rms = float(np.sqrt(np.mean(audio ** 2)))
    audio *= min(.67 / peak, .125 / rms, 32.)
    audio[:44] *= np.linspace(0., 1., 44)
    audio[-353:] *= np.linspace(1., 0., 353)
    quality = "4" if len(audio) > RATE * 15 else "5"
    result = subprocess.run([
        "ffmpeg", "-v", "error", "-nostdin", "-f", "f32le", "-ar", str(RATE),
        "-ac", "1", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "libvorbis",
        "-q:a", quality, "-fflags", "+bitexact", "-flags:a", "+bitexact",
        "-f", "ogg", "pipe:1"
    ], input=audio.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True)
    return result.stdout


def check(data):
    with sf.SoundFile(io.BytesIO(data)) as stream:
        if (stream.subtype, stream.channels, stream.samplerate) != ("VORBIS", 1, RATE):
            raise ValueError("Wrong encoding")
        audio = stream.read(dtype="float32")
        if audio.size != stream.frames or not np.all(np.isfinite(audio)):
            raise ValueError("Invalid audio")
    peak = np.max(np.abs(audio))
    if not .03 < peak < 1 or len(data) >= 8_000_000:
        raise ValueError(f"Unexpected peak {peak} or size {len(data)}")
    return round(audio.size * 1000 / RATE)


def read_selection():
    with (HERE / "sources.tsv").open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source, delimiter="\t"))


def record(row, meta, data):
    key, title, category = row["id"], row["title"], row["category"]
    slug = re.sub("[^a-z0-9]+", "-", title.lower()).strip("-")
    slug = f"{slug}-{key}"
    return {
        "id": "field-" + slug,
        "pack": "field-freesound",
        "title": title,
        "category": category,
        "tags": row["tags"].split(),
        "file": f"audio/{slug}.ogg",
        "original": meta["title"],
        "originalSha256": row["sha256"],
        "creator": meta["uploader"],
        "sourceUrl": f"https://freesound.org/s/{key}/",
        "durationMs": check(data),
        "sha256": digest(data),
        "bytes": len(data),
    }


def write_pack(directory, rows, metadata, provide_audio):
    sounds = []
    hashes = set()
    (directory / "audio").mkdir(parents=True, exist_ok=True)
    for row in rows:
        meta = metadata[row["split"]][row["id"]]
        if meta["license"] != CC0 or row["license"] != CC0:
            raise ValueError(f"Non-CC0 source {row['id']}")
        data = provide_audio(row)
        entry = record(row, meta, data)
        if entry["sha256"] in hashes:
            raise ValueError("Duplicate audio " + entry["id"])
        hashes.add(entry["sha256"])
        sounds.append(entry)
        path = directory / entry["file"]
        if not path.exists() or digest(path.read_bytes()) != entry["sha256"]:
            path.write_bytes(data)
    total = sum(sound["bytes"] for sound in sounds)
    if not sounds or total >= 450_000_000:
        raise ValueError("Unexpected pack size")
    index = {
        "packs": [{
            "id": "field-freesound",
            "title": "Field recordings and Foley from Freesound",
            "creator": "Freesound contributors (credited per recording)",
            "url": RECORD,
            "license": "CC0-1.0",
            "dataset": "FSD50K, Fonseca et al. (2022), doi:10.5281/zenodo.4060432. CC BY 4.0 for the collection. Individual recordings selected here are CC0.",
            "changes": "Selected individual CC0 clips, adjusted levels and edges, encoded mono Ogg Vorbis, and added search labels.",
        }],
        "sounds": sounds,
    }
    encoded = json.dumps(index, ensure_ascii=False, indent=2) + "\n"
    (directory / "index.json").write_bytes(encoded.encode("utf-8"))
    print(f"{len(sounds)} verified clips, {total:,} bytes")


def verify():
    index = json.loads((PACK / "index.json").read_text(encoding="utf-8"))
    rows = read_selection()
    entries = index["sounds"]
    if len(rows) != len(entries) or len(set(x["sha256"] for x in entries)) != len(rows):
        raise ValueError("Duplicate or missing recordings")
    if {PACK / x["file"] for x in entries} != set((PACK / "audio").iterdir()):
        raise ValueError("Manifest and audio directory disagree")
    for row, entry in zip(rows, entries):
        data = (PACK / entry["file"]).read_bytes()
        meta = {"title": entry["original"], "uploader": entry["creator"]}
        if row["license"] != CC0 or entry != record(row, meta, data):
            raise ValueError("Invalid catalog entry " + entry["id"])
    print(f"Decoded and checked {len(rows)} clips")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="Check installed audio offline")
    parser.add_argument("--cache", type=Path, help="Reuse source WAVs in this external directory")
    args = parser.parse_args()
    if args.verify:
        verify()
        return
    with tempfile.TemporaryDirectory() as temp:
        cache = args.cache or Path(temp)
        cache.mkdir(exist_ok=True, parents=True)
        metadata = read_metadata(cache)

        def provide_audio(row):
            path = cache / (row["id"] + ".wav")
            raw = path.read_bytes() if path.exists() else download(row)
            if digest(raw) != row["sha256"]:
                raise ValueError(f"Unexpected input for {row['id']}")
            if not path.exists():
                path.write_bytes(raw)
            return encode(raw)

        write_pack(PACK, read_selection(), metadata, provide_audio)


if __name__ == "__main__":
    main()
