"""Recompute the small, browser-friendly waveform/quality index from the actual assets."""
import argparse
import base64
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

root = Path(__file__).resolve().parents[1]
target = root / "src" / "measurements.json"
N = 96


def signature(x, rate):
    """Compact, level-independent timbre features. No external model needed."""
    frames = len(x)
    size = int(2 ** round(np.log2(rate*.042)))
    count = max(1,min(56,2*frames//size))
    starts = np.linspace(0,max(0,frames-size),count,dtype=int)
    if frames < size:
        x = np.pad(x,((0,size-frames),(0,0)))
    window = np.hanning(size).astype('float32')
    chunks = x[starts[:,None] + np.arange(size)]
    # Sum power over channels. Averaging channels first can cancel wide sounds.
    power = np.abs(np.fft.rfft(chunks*window[None,:,None],axis=1))**2
    energy = power.sum(axis=(0,2),dtype=np.float64)
    edges = np.geomspace(25,18000,21)
    edges[-1] = np.inf
    bands = np.clip(np.searchsorted(edges,np.fft.rfftfreq(size,1/rate))-1,0,19)
    e = np.bincount(bands,weights=energy,minlength=20)
    # The fourth root keeps low-level transient detail without making
    # the distance metric sensitive to simple gain changes.
    feature = np.power(e/max(e.sum(),1e-18),.25)
    return base64.b64encode(np.rint(255*feature).astype('uint8')).decode()


def measure(pair):
    path, item = pair
    source = path / item["file"]
    raw = source.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    assert digest == item["sha256"] and len(raw) == item["bytes"], source
    x, sr = sf.read(source, dtype="float32", always_2d=True)
    n, channels = x.shape
    if not n or not np.isfinite(x).all():
        raise ValueError(f"No finite samples in {source}")
    duration = round(n * 1000 / sr)
    if abs(item["durationMs"] - duration) > 30:
        raise ValueError(f"{source} duration {duration} vs {item['durationMs']}")
    level = np.abs(x).max(axis=1)
    maximum = float(level.max())
    if maximum < 0.0001:
        raise ValueError(f"Inaudible sample {source}")
    # Estimate the active region relative to the peak. Preserve 5 ms of attack.
    active = level > max(maximum * 0.02, 0.0002)
    first = max(0, round(np.argmax(active) * 1000 / sr) - 5)
    end = round((n - np.argmax(active[::-1])) * 1000 / sr)
    top = round(np.argmax(level)*1000/sr)
    # Keep a compact set of peaks with square-root display response.
    bins = np.minimum(np.arange(N) * n // N, n-1)
    envelope = np.maximum.reduceat(level, bins)
    wave = base64.b64encode(np.rint(np.sqrt(envelope / maximum) * 255).astype('uint8')).decode()
    peak_db = round(float(20*np.log10(maximum)), 1)
    rms_db = round(float(10*np.log10(np.mean(np.square(x), dtype=np.float64))), 1)
    full = round(float(np.mean(level >= 1.0)), 5)
    return item["id"], [digest[:16], wave, sr, channels, first, end, top, peak_db, rms_db, full, signature(x,sr)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--refresh', action='store_true', help='Ignore cached hashes')
    args = parser.parse_args()
    cache = json.loads(target.read_text()) if target.exists() and not args.refresh else {}
    rows = [(p.parent,s) for p in sorted((root/'packs').glob('*/index.json'))
            for s in json.loads(p.read_text(encoding='utf-8'))['sounds']]
    results = {}
    todo = []
    for p,s in rows:
        if s['id'] in cache and len(cache[s['id']])==11 and cache[s['id']][0] == s['sha256'][:16]:
            results[s['id']] = cache[s['id']]
        else:
            todo.append((p,s))
    with ThreadPoolExecutor(max_workers=6) as pool:
        for key, value in pool.map(measure, todo):
            results[key] = value
    if len(results) != len(rows):
        raise ValueError('Duplicate sound IDs')
    text = '{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v,separators=(',',':'))
                               for k,v in sorted(results.items())) + '\n}\n'
    target.write_text(text, encoding='utf-8')
    print(f"Analyzed {len(todo)} new recordings, {len(results)} total.")
    print("Long starts (>250 ms):", sum(v[4]>250 for v in results.values()))
    print("Peak above full scale (>1% frames):", sum(v[9]>.01 for v in results.values()))


if __name__ == "__main__":
    main()
