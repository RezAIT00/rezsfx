"""Check the game bank offline, including decoded audio and source coverage."""
from collections import Counter
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re

import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
BANK = HERE.parents[1] / 'packs' / 'game'
GROUPS = set('footsteps impacts space weapons vehicles machines ui magic creatures voices '
             'ambience nature water fire weather movement doors objects explosions sports '
             'musical other'.split())


def verify():
    sources = json.loads((HERE / 'sources.json').read_text(encoding='utf-8'))
    bank = json.loads((BANK / 'index.json').read_text(encoding='utf-8'))
    packs = {p['id']: p for p in bank['packs']}
    assert len(sources) == len(packs) == len(bank['packs'])
    for p in sources:
        assert p['license'] == 'CC0-1.0' and p['url'].startswith('https://')
        assert {k: p[k] for k in ('id', 'title', 'url', 'license', 'creator')} == packs[p['id']]
        assert p['downloads'] and all(d['url'].startswith('https://') and
                                      re.fullmatch('[a-f0-9]{64}', d['sha256']) for d in p['downloads'])
    paths, ids, fingerprints = set(), set(), set()
    assert {s['pack'] for s in bank['sounds']} == packs.keys()
    for row in bank['sounds']:
        key = row['id']
        assert re.fullmatch('game-[a-z0-9-]+', key) and key.startswith(row['pack'] + '-')
        assert key not in ids and row['file'] == 'audio/' + key[5:] + '.ogg'
        assert row['category'] in GROUPS and row['title'] and row['original']
        assert len(set(row['tags'])) == len(row['tags']) >= 3
        ids.add(key)
        path = BANK / row['file']
        paths.add(path)
        data = path.read_bytes()
        assert sha256(data).hexdigest() == row['sha256'], key
        assert 0 < len(data) == row['bytes'] < 8_000_000
        assert sf.info(BytesIO(data)).subtype == 'VORBIS', key
        pcm, rate = sf.read(BytesIO(data), dtype='float32', always_2d=True)
        assert round(len(pcm) * 1000 / rate) == row['durationMs'] > 0, key
        assert np.isfinite(pcm).all() and np.abs(pcm).max() >= 0.001, key
        assert np.mean(np.max(np.abs(pcm), axis=1) > 1) <= 0.01, key
        signature = sha256(pcm.tobytes()).digest()
        assert signature not in fingerprints, key
        fingerprints.add(signature)
    assert paths == set((BANK / 'audio').iterdir())
    size = sum(row['bytes'] for row in bank['sounds'])
    assert size < 450_000_000
    print(len(ids), 'sounds,', len(packs), 'packs,', size, 'bytes')
    print(Counter(r['category'] for r in bank['sounds']))


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run without -O to enable verification.')
    verify()
