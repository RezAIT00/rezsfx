"""Build the Rez SFX game bank from pinned, individually reviewed downloads."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import tempfile
import time
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen
import zipfile

import numpy as np
import py7zr
from py7zr.io import BytesIOFactory
import soundfile as sf

HERE = Path(__file__).resolve().parent
BANK = HERE.parents[1] / 'packs' / 'game'
SOURCES = json.loads((HERE / 'sources.json').read_text(encoding='utf-8'))
AUDIO = {'.wav', '.ogg', '.mp3', '.flac', '.aif', '.aiff'}
LIMIT = 8_000_000


def digest(data):
    return hashlib.sha256(data).hexdigest()


def acquire(cache, download):
    """Authenticate against the reviewed digest before opening an archive."""
    target = cache / download['sha256']
    for attempt in range(4):
        try:
            if target.exists():
                data = target.read_bytes()
            else:
                with urlopen(download['url'], timeout=180) as response:
                    data = response.read()
            if digest(data) != download['sha256']:
                raise ValueError(f"Changed download: {download['url']}")
            if not target.exists():
                target.write_bytes(data)
            return target
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def members(path, url):
    """Read only regular audio members. No archive paths are written to disk."""
    name = unquote(urlsplit(url).path.rsplit('/', 1)[1])
    if name.endswith('.zip'):
        with zipfile.ZipFile(path) as archive:
            for n in sorted(archive.namelist()):
                if Path(n).suffix.lower() in AUDIO:
                    yield n, archive.read(n)
    elif name.endswith('.7z'):
        with py7zr.SevenZipFile(path) as archive:
            data = BytesIOFactory(256 * 1024 * 1024)
            names = [n for n in archive.getnames() if Path(n).suffix.lower() in AUDIO]
            archive.extract(targets=names, factory=data)
            for n in sorted(names):
                yield n, data.get(n).read()
    else:
        yield name, path.read_bytes()


# Alternate edits identified by comparing time-aligned decoded waveforms.
SKIP_TAKES = {
    'game-kenney-impact': {'impactPunch_heavy_004.ogg', 'impactPunch_medium_004.ogg',
                           'footstep_grass_003.ogg'},
    'game-rpg': {'shade15.wav'},
    'game-arcade': {'sfx_exp_long6.wav'},
    'game-break': {'bfh1_wood_hit_02.ogg'},
    'game-material': {'metal6.aif'},
    'game-accessory': {'vial-glass-round-uncork-02.wav'},
}


def clips(cache, pack):
    for source in pack['downloads']:
        path = acquire(cache, source)
        for name, data in members(path, source['url']):
            low = name.lower()
            if (Path(name).name in SKIP_TAKES.get(pack['id'], ()) or
                    '__macosx' in low or Path(name).name.startswith('.') or
                    re.search('preview|demo|soundtrack|music|fanfare', low) or
                    (pack['id'] in ('game-doors', 'game-terrain') and low.endswith('.flac')) or
                    low == 'misc lasers.mp3'):
                continue
            yield name, data


# High peaks after Vorbis decoding. Apply headroom once, from the original source.
HEADROOM = {
    'OGG/metalPot3.ogg',
    'RPG Sound Pack/interface/interface4.wav',
    'RPG Sound Pack/interface/interface5.wav',
}


def encode(item):
    name, data = item
    gain = ['-af', 'volume=-6dB'] if name in HEADROOM else []
    if gain or not (data.startswith(b'OggS') and b'vorbis' in data[:100]):
        # Serial number and metadata otherwise vary even for identical input.
        cmd = ['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-map', '0:a:0',
               '-map_metadata', '-1', *gain, '-c:a', 'libvorbis', '-q:a', '5',
               '-fflags', '+bitexact', '-f', 'ogg', 'pipe:1']
        data = subprocess.check_output(cmd, input=data)
    pcm, rate = sf.read(BytesIO(data), dtype='float32', always_2d=True)
    if len(pcm) == 0 or not np.isfinite(pcm).all() or np.abs(pcm).max() < 0.001:
        raise ValueError(f'Invalid or silent clip: {name}')
    duration = round(1000 * len(pcm) / rate)
    if not 0 < len(data) < LIMIT or duration <= 0:
        raise ValueError(f'Invalid size: {name}')
    # Estimate brightness on the strongest 40 ms, ignoring differences in gain.
    peak = np.argmax(np.abs(pcm))
    center, channel = divmod(int(peak), pcm.shape[1])
    radius = rate // 50
    window = pcm[max(0, center - radius):center + radius, channel]
    power = np.abs(np.fft.rfft(window * np.hanning(len(window)))) ** 2
    hz = np.fft.rfftfreq(len(window), d=1 / rate)
    centroid = np.dot(hz, power) / max(power.sum(), 1e-12)
    tone = 'bassy' if centroid < 250 else 'bright' if centroid > 3000 else 'midrange'
    length = 'short' if duration <= 500 else 'long' if duration >= 5000 else 'medium-length'
    return name, data, duration, digest(pcm.tobytes()), [length, tone]


# Match complete tokens, prioritizing the action over its material.
RULES = [
    ('footsteps', 'footstep footsteps step steps walking walk running run'),
    ('creatures', 'creature monster npc beast dragon zombie goblin'),
    ('magic', 'spell magic magical'),
    ('doors', 'door doors'),
    ('explosions', 'explosion explosions explode detonation blast bomb'),
    ('weapons', 'laser phaser shot shots shoot gun rifle fireball arrow bow sword blade '
                'knife attack punch slash melee weapon weapons swing seax'),
    ('impacts', 'impact hit falling break breaking smash punch clang crash'),
    ('weather', 'thunder rain storm wind'),
    ('water', 'bubble bubbles splash water pouring drip drops'),
    ('space', 'spaceship thruster warp rocket teleport'),
    ('vehicles', 'car highway traffic truck'),
    ('machines', 'machine engine pump drill construction tools motor'),
    ('ambience', 'ambient ambience'),
    ('ui', 'interface beep switch coin menu button pickup jump powerup message'),
    ('movement', 'whoosh swish swoosh rustle cloth'),
]
FIXED = {'voices', 'creatures', 'footsteps', 'doors', 'nature', 'vehicles', 'weather', 'fire'}
RELATED = {
    'footsteps': 'footstep walk movement',
    'impacts': 'hit collision',
    'weapons': 'combat',
    'ui': 'interface',
    'space': 'sci-fi',
    'magic': 'spell cast',
    'voices': 'voice character',
    'explosions': 'blast boom',
    'creatures': 'creature',
    'doors': 'door',
}
SYNONYMS = {
    'laser': 'blaster beam zap', 'phaser': 'blaster ray', 'engine': 'motor',
    'thruster': 'propulsion engine', 'rocket': 'propulsion', 'warp': 'hyperspace jump',
    'power': 'energy', 'computer': 'terminal', 'glitch': 'digital distortion',
    'steps': 'footsteps', 'snow': 'winter', 'wood': 'wooden', 'stone': 'rock',
    'punch': 'fist melee', 'cloth': 'fabric', 'knife': 'blade', 'sword': 'blade',
    'book': 'paper page', 'coins': 'money currency', 'coin': 'money currency',
    'card': 'deck playing', 'die': 'death', 'metal': 'metallic', 'bell': 'ring', 'slime': 'squelch goo',
    'dice': 'roll tabletop',
    'click': 'button press', 'switch': 'toggle', 'rollover': 'hover',
    'error': 'failure alert', 'confirmation': 'success accept', 'select': 'choose',
    'open': 'opening', 'close': 'closing', 'breaking': 'break shatter',
    'splash': 'liquid wet', 'fire': 'flame', 'loop': 'looping', 'war': 'combat radio',
    'hurt': 'pain damage', 'roar': 'growl', 'zombie': 'undead', 'win': 'victory',
    'lose': 'defeat', 'level': 'stage', 'alarm': 'alert warning', 'gun': 'firearm',
}


def describe(pack, original):
    group = pack['id'][5:]
    stem = Path(original).stem
    if stem == 'sfx_wpn_laser 10':  # Distinct from sfx_wpn_laser10.wav
        stem += '_alt'
    if group in ('kenney-voice', 'rpg', 'sorceress'):
        stem = ' '.join([*Path(original).parts[:-1], stem])
    if group == 'arcade':
        stem = re.sub('^sfx_(sounds?_|movement_)?', '', stem.lower())
        stem = re.sub(r'(footsteps|ladder|stairs)([ab])$', r'\1 \2', stem)
        stem = re.sub(r'(footsteps|ladder|stairs|alarm|car|engine|helicopter|plain)loop', r'\1 loop', stem)
    if group == 'household' and 'Stationery' in stem:
        stem = 'Paper ' + stem
    if group == 'scifi':
        stem = stem.replace('sfx', 'Sci Fi Effect')
    stem = re.sub(r"(?i)RPG Voice Starter Pack|RPG Sound Pack|sfx100v2_|bfh1_|qubodup-|Corsica_S-|Fantozzi-|"
                  r"marker #|'", '', stem)
    stem = re.sub(r'(?<=[a-z])(?=[A-Z])|(?<=\d)(?=[a-zA-Z])|(?<=[a-zA-Z])(?=\d)', ' ', stem)
    words = re.findall('[a-z]+|[0-9]+', stem.lower())
    expand = {'exp': 'explosion', 'wpn': 'weapon', 'deathscream': 'death scream',
              'grenadewhistle': 'grenade whistle', 'missilelaunch': 'missile launch',
              'dooropen': 'door open', 'poweron': 'power on', 'noammo': 'no ammo',
              'singleshot': 'single shot', 'mechanicalnoise': 'mechanical noise',
              'lowhealth': 'low health', 'machinegun': 'machine gun', 'slightscream': 'slight scream',
              'refereewhistle': 'referee whistle', 'fw': 'firework', 'coinflip': 'coin flip',
              'lth': 'leather', 'mnstr': 'monster', 'swosh': 'swoosh', 'mouseclick': 'mouse click',
              'mouserelease': 'mouse release', 'supressing': 'suppressing', 'alienshoot': 'alien shoot',
              'chargestart': 'charge start', 'crackleelectricityloop': 'crackle electricity loop',
              'deathboom': 'death boom', 'groundhit': 'ground hit', 'killconfirmed': 'kill confirmed',
              'powerdown': 'power down', 'powerup': 'power up', 'shieldhit': 'shield hit',
              'shieldloop': 'shield loop', 'snaploop': 'snap loop', 'startengine': 'start engine',
              'warpout': 'warp out'}
    if group == 'terrain':
        expand.update(l='left', r='right')
    words = ' '.join(expand.get(k, k) for k in words).split()
    labels = {'steps': 'footstep', 'portal': 'space portal', 'rain': 'rain loop',
              'subway': 'subway', 'bamboo': 'bamboo', 'kenney-voice': 'voice',
              'kenney-fighter': 'fighter', 'metal-steps': 'concrete', 'siren': 'flood',
              'hover': 'vehicle', 'shore': 'beach', 'hearth': 'fireplace', 'night': 'night'}
    if group in labels:
        words = labels[group].split() + words
    terms = set(words)
    category = pack['category']
    if category not in FIXED and group not in ('kenney-casino', 'kenney-impact', 'kenney-interface',
                                               'kenney-ui', 'gui', 'shield', 'reward', 'rumble'):
        for target, keys in RULES:
            if not terms.isdisjoint(keys.split()):
                category = target
                break
    if 'footstep' in terms:
        category = 'footsteps'
    if group == 'arcade':
        if 'sfx_movement_' in original and not terms.intersection({'footsteps', 'door'}):
            category = 'movement'
        if 'scream' in terms:
            category = 'voices' if 'human' in terms else 'creatures'
        if 'vehicle' in terms:
            category = 'vehicles'
        if 'weapon' in terms:
            category = 'weapons'
    if group == 'kenney-scifi' and terms.intersection({'thruster', 'engine'}):
        category = 'space'
    if group == 'arcade' and 'falling' in terms:
        category = 'movement'
    if group == 'solar':
        category = 'ambience'
    if group == 'shooter' and 'over' in terms:
        category = 'ui'
    if group == 'fireworks':
        category = 'explosions'
    if group == 'kenney-digital' and category == 'space' and 'space' not in terms:
        category = 'ui'
    if group in ('accessory', 'equipment', 'rpg') and 'coin' in terms:
        category = 'objects'
    if group in ('arsenal', 'equipment') and 'jump' in terms:
        category = 'movement'
    tags = [category, *pack['tags'], *RELATED.get(category, '').split()]
    if group == 'kenney-scifi' and category == 'space' and 'engine' in terms:
        tags.extend(['propulsion', 'spacecraft', 'ship'])
    if group == 'arcade' and 'loop' in terms:
        tags.append('seamless')
    if group in ('kenney-voice', 'kenney-fighter') and words[-1].isnumeric():
        tags.extend(['number', 'countdown'])
    if 'power' in terms and 'up' in terms:
        tags.append('powerup')
    if group == 'arcade' and 'vehicle' in terms and 'breaks' in terms:
        tags.append('brakes')
    for k in words:
        if k.isnumeric() or k in {'a', 'the', 'and', 'my', 'me', 'of', 'on', 'it', 'sfx',
                                   'fx', 'sound', 'sounds', 'misc', 'other', 'wav', 'ogg', 'or', 'sci', 'fi', 'we', 'you'}:
            continue
        tags.append(k)
        if (k == 'die' and group in ('kenney-casino', 'accessory')) or (
                k == 'fire' and category in ('weapons', 'voices', 'space')):
            continue
        tags.extend(SYNONYMS.get(k, '').split())
    return ' '.join(words).title(), category, list(dict.fromkeys(tags)), '-'.join(words)


def build(cache, output, workers):
    packs, sounds = [], []
    ids, seen = set(), set()
    (output / 'audio').mkdir(exist_ok=True, parents=True)
    with ThreadPoolExecutor(workers) as pool:
        for pack in SOURCES:
            count = len(sounds)
            for name, audio, ms, signature, traits in pool.map(encode, clips(cache, pack)):
                if signature in seen:
                    print('Skipping duplicate', name)
                    continue
                seen.add(signature)
                title, category, tags, slug = describe(pack, name)
                key = pack['id'] + '-' + slug
                if key in ids:
                    raise ValueError(f'Duplicate ID: {key}, {name}')
                ids.add(key)
                file = 'audio/' + key[5:] + '.ogg'
                (output / file).write_bytes(audio)
                sounds.append(dict(id=key, pack=pack['id'], title=title, category=category,
                                   tags=list(dict.fromkeys(tags + traits)), file=file, original=name, durationMs=ms,
                                   sha256=digest(audio), bytes=len(audio)))
                if 'loop' in tags:
                    sounds[-1]['loop'] = True
            if count == len(sounds):
                raise ValueError(f"Empty pack {pack['id']}")
            packs.append({k: pack[k] for k in ('id', 'title', 'creator', 'url', 'license')})
            print(pack['id'], len(sounds) - count, flush=True)
    if sum(s['bytes'] for s in sounds) >= 450_000_000:
        raise ValueError('Bank over budget')
    (output / 'index.json').write_text(json.dumps(dict(packs=packs, sounds=sounds),
                                                  ensure_ascii=False, indent=2) + '\n',
                                       encoding='utf-8', newline='\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=Path(tempfile.gettempdir()) / 'rezsfx-game')
    parser.add_argument('--output', type=Path, default=BANK)
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True, parents=True)
    build(args.cache, args.output, args.workers)
