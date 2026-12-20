"""Build the motion/audio UI bank. Run from the repo with Python, soundfile and numpy."""
import concurrent.futures
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import time
import threading
from urllib.request import urlopen
from urllib.error import HTTPError
import zipfile

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "packs" / "motion"
CACHE = Path(sys.argv[1])
ENCODER = threading.Lock()
NETWORK = threading.Lock()
REV = "c9ec55f61fcbc784f1f0d1390c7a6f79b0e68cd4"
URL = "https://github.com/soundza/soundkit"
previous = {}
CATEGORY = {
    "click": "ui", "whoosh": "movement", "riser": "movement", "notification": "ui",
    "pop": "ui", "error": "ui", "glitch": "ui", "accent": "impacts",
    "misc": "objects", "logo": "musical", "magic": "magic", "impact": "impacts", "typing": "ui"
}
EXTRAS = {
    "whoosh": ["swoosh", "transition", "swipe"], "riser": ["build", "transition", "swell"],
    "notification": ["chime", "alert"], "pop": ["animation", "popup"], "error": ["denied", "failure"],
    "glitch": ["digital", "distortion"], "accent": ["emphasis"], "logo": ["stinger", "reveal"],
    "magic": ["sparkle"], "typing": ["keyboard"], "click": ["interface"], "impact": ["hit"]
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def acquire(url, file):
    if not file.exists():
        for retry in range(4):
            try:
                with NETWORK:
                    time.sleep(1.25)
                    with urlopen(url, timeout=60) as response:
                        data = response.read()
                file.write_bytes(data)
                break
            except HTTPError as error:
                if retry == 3 or error.code not in (429, 500, 502, 503, 504):
                    raise
                delay = error.headers.get("Retry-After", "")
                with NETWORK:
                    time.sleep(int(delay) if delay.isdecimal() else 60 * (retry+1))
            except OSError:
                if retry == 3:
                    raise
                time.sleep(2**retry)
    return file.read_bytes()


def build(item):
    key, meta, group = item["name"], item["meta"], item["categories"][0]
    assert re.fullmatch("[a-z0-9-]+", key)
    music = group == "music"
    source_name = key + (".mp3" if music else ".wav")
    path = CACHE / source_name
    url = meta["download"]
    assert url == "https://soundza.com/soundkit/" + source_name
    data = acquire(url, path)
    if source_name in previous and previous[source_name] != digest(data):
        raise ValueError("Source changed since the pinned release: " + key)
    file = "audio/" + key + ".ogg"
    target = DEST / file
    if music:
        # Stream long tracks through FFmpeg. Limit peak gain to leave room
        # for codec overshoot and avoid buffering an entire album in memory.
        if not target.exists() or source_name not in previous:
            temp = target.with_suffix(".tmp")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-nostdin", "-i", str(path),
                            "-map", "0:a:0", "-af", "volume=-2dB", "-map_metadata", "-1",
                            "-c:a", "libvorbis", "-q:a", "5", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                            "-f", "ogg", str(temp)],check=True)
            if abs(sf.info(temp).duration*1000 - meta["durationMs"]) > 1200:
                raise ValueError("Unexpected duration: " + key)
            temp.replace(target)
        encoded = target.read_bytes()
        return dict(id="music-" + key, title=item["title"], pack="music-soundkit",
                    category="music", tags=["music","soundtrack","score","background","instrumental",*key.split("-")],
                    file=file, original=source_name, url=meta["page"].split("?")[0],
                    originalSha256=digest(data), sha256=digest(encoded), bytes=len(encoded),
                    durationMs=round(sf.info(target).duration*1000), loop=meta["loop"])
    x, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    assert len(x) and np.isfinite(x).all() and np.max(np.abs(x)) > 0.001
    if not target.exists() or sf.info(target).frames != len(x):
        with ENCODER:
            temp = target.with_suffix(".tmp")
            sf.write(temp, x, sr, format="OGG", subtype="VORBIS", compression_level=0.4)
            assert sf.info(temp).frames == len(x)
            temp.replace(target)
    encoded = target.read_bytes()
    tags = [group, *EXTRAS.get(group, []), *key.split("-"), "one-shot"]
    return dict(id="motion-" + key, title=item["title"], pack="motion-soundkit",
                category=CATEGORY[group], tags=list(dict.fromkeys(t for t in tags if not t.isdigit())),
                file=file, original=key + ".wav", url=meta["page"].split("?")[0],
                originalSha256=digest(data), sha256=digest(encoded), bytes=len(encoded),
                durationMs=round(len(x)*1000/sr), syncMs=meta["syncMs"], loop=False)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    (DEST / "audio").mkdir(parents=True, exist_ok=True)
    if (DEST / "index.json").exists():
        previous.update({s["original"]:s["originalSha256"] for s in
                         json.loads((DEST / "index.json").read_text(encoding="utf8"))["sounds"]})
    source = acquire("https://codeload.github.com/soundza/soundkit/zip/" + REV, CACHE / "soundkit.zip")
    with zipfile.ZipFile(io.BytesIO(source)) as z:
        root = "soundkit-" + REV + "/"
        (DEST / "LICENSE-AUDIO").write_bytes(z.read(root + "LICENSE-AUDIO"))
        items = json.loads(z.read(root + "registry.json"))["items"]
        # Freeze the selection for this edition. The last bed was unavailable.
        items = [v for v in items if v["name"] != "techno-drive"
                 and v.get("meta", {}).get("download", "").endswith((".wav",".mp3"))
                 and v["meta"].get("ai") is False and v["categories"][0] in set(CATEGORY) | {"music"}]
        for v in items:
            name = v["files"][0]["path"]
            if not name.startswith("registry/soundza/sounds/") or b"CC0 1.0" not in z.read(root + name):
                raise ValueError("Missing CC0 notice: " + name)
    threading.stack_size(16 * 1024 * 1024)  # libvorbis can exhaust a Windows worker's default stack
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        sounds = list(pool.map(build, items))
    pack = dict(id="motion-soundkit", title="SoundKit • Motion and UI", creator="Soundza / SoundKit contributors",
                url=URL + "/tree/" + REV, license="CC0-1.0")
    found = set()
    unique = []
    for sound in sounds:
        if sound["originalSha256"] not in found:
            unique.append(sound)
            found.add(sound["originalSha256"])
    music_pack = pack | dict(id="music-soundkit", title="SoundKit · Music beds")
    index = dict(packs=[pack,music_pack], sounds=unique)
    (DEST / "index.json").write_bytes((json.dumps(index, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(len(unique), "sounds in motion", sum(s["bytes"] for s in unique), "bytes")


if __name__ == "__main__":
    main()
