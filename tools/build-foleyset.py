"""Build the FoleySet bank from Zenodo and the authors' annotation table.

python tools/build-foleyset.py /path/to/cache
Dependencies: numpy, soundfile. The cache holds the original 2.16 GB zip.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import sys
import threading
from urllib.request import urlopen
import zipfile

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(sys.argv[1]).resolve()
DEST = ROOT / 'packs' / 'foleyset'
DATA = 'https://zenodo.org/records/20735877/files/FoleySet.zip?download=1'
REV = 'cf5026af0510464988e5a0db478f5531cf491950'
META = f'https://raw.githubusercontent.com/WangSun725/FoleySet-A-Multi-Level-Human-Annotated-Foley-Sound-Dataset/{REV}/metadata/foleyset_metadata.csv'
PACK = dict(id='foleyset', title='FoleySet', creator='Sunshiyu Wang and Alexander Lerch / Freesound contributors',
            license='CC-BY-4.0', url='https://zenodo.org/records/20735877',
            dataset='FoleySet by Sunshiyu Wang and Alexander Lerch, 2026. https://doi.org/10.5281/zenodo.20735877',
            changes='Dataset excerpts. Rez SFX adjusted edges and levels, added search tags and encoded the audio as Ogg Vorbis.')

CATEGORIES = {
    'Break/Drop':'impacts', 'Click':'objects', 'Clothing':'movement', 'Footstep':'footsteps',
    'Human':'voices', 'Liquid':'water', 'Material-Interaction':'objects', 'Metal':'objects',
    'Open/Close-Mechanism':'doors'
}
SPECIAL = {
    'GunMechanism':'weapons','Knife':'weapons','BulletDrop':'weapons','Sword':'weapons',
    'MetalClank':'impacts','PunchHit':'impacts','Fall':'impacts','SwitchToggle':'ui',
    'ButtonPress':'ui','MouseButtonClick':'ui','KeyboardTyping':'ui','Lock':'doors',
    'Latch':'doors','Knock':'doors','Pipe':'machines','Knob':'machines','MetalScape':'movement'
}
LABELS = {
    'Walk':'Walking footsteps','Run':'Running footsteps','SingleStep':'Single footstep',
    'MetalScape':'Metal scrape','EatDrink':'Eating or drinking','HeartBeat':'Heartbeat',
    'DoorOpenClose':'Door movement','DrawerOpenClose':'Drawer movement','WindowOpenClose':'Window movement',
    'MouseButtonClick':'Mouse click','Sword':'Sword movement','ZipperZip':'Zipper',
    'CoinJingle':'Coins jingling','PaperTear':'Tearing paper','GlassBreak':'Breaking glass',
    'BoneBreak':'Bone snap','GunMechanism':'Gun mechanism','SwitchToggle':'Switch toggle',
    'Fart':'Flatulence','BottleCrush':'Crushing a bottle','ClothRipping':'Ripping fabric',
    'ClothRubbing':'Cloth rustle','CanCrush':'Crushing a can','Snore':'Snoring','Magazine':'Magazine pages'
}
MATERIALS = ('gravel','snow','wood','wooden-floor','ice','puddle','dirt','carpet','mud','leaves','sand',
             'stone','marble','pebbles','grass','asphalt','metal','pavement','concrete','brick','ceramic',
             'tile','tiles','rubber','glass','velcro','vinyl','suede','steel','plastic','leather','water',
             'fabric','stairs','road','staircase','floorboards','linoleum','clothing','canvas','paper',
             'outdoor','indoor','bathroom','kitchen','forest','desert','hallway','corridor')
QUALIFIERS = ('barefoot','sneakers','boots','heels','high-heels','slippers','shoes','wet','dry','soft',
              'slow','heavy','fast','gentle','sharp','loud','crunch','deep','squeak','animal','cat','dog',
              'backpack','jacket','coffee','pen','jeans','keyboard','bottle','buckle','house','car',
              'rope','lock','window','hands','thud','clink','coughing','splash','stereo')
EXCLUDE = re.compile(r"redistribut|re-sell|resell|copyright|rights reserved|not sell|without permission|not allowed|"
                     r"elevenlabs|ai[- ]generated|made with ai|generative ai|stable audio|personal use only|"
                     r"not for commercial|share with the same license|share.?alike|royalty.free library|"
                     r"creative commons attribution|taken from (?:a |the )?(?:game|film|movie)|"
                     r"copyrighted|ripped from|extracted from (?:a |the )?(?:game|movie|film)", re.I)
TEXTURE = set('soft slow heavy fast gentle sharp loud crunch deep squeak thud clink dry wet crisp soft hard light'.split())
OBJECT = set('metal wood glass plastic steel ceramic silver rubber paper leather fabric aluminum cardboard brass bronze cloth iron tin'.split())
EXTRA = {
    'doors':'cabinet wooden car vehicle wardrobe house garden apartment hinge closet sliding kitchen bathroom handle gate door latch key furniture creak squeaky squeal bolt window padlock',
    'impacts':'fall crush smash crack snap body boxing face fist debris hammer bottle plate window tile cutlery punch slam crash shatter',
    'machines':'valve hose wheel twist turn drain tube push pull',
    'movement':'backpack bag shirt sweater suit jacket coat rip tear jeans linen silk cotton buckle belt pants trousers keys velcro gloves zip slide bag',
    'objects':'book pencil pen magazine page board writing marker kitchen bottle cup drink switch can chair balloon floor tape buckle buckle keychain paper rip coin currency money scissors tile hand wall table',
    'ui':'keyboard laptop typewriter computer mouse console click mechanical button typing switch controller tap button tactile electric smartphone light spacebar enter',
    'voices':'male female man woman boy girl adult cat dog animal breathing cough sleep sleeping sick cold food eating drinking crunch snoring lips mouth nose kiss panting inhale exhale wheeze coffee',
    'water':'coffee pour liquid tea beer wine bubbles sink drain bottle cup river stream rain pool bath ocean wave drop faucet lake kitchen bathroom swimming dripping shower tap bowl can hose underwater splash',
    'weapons':'blade dagger sword knife draw sheath slash unsheathe swing cut sharpening stab kitchen reload pistol rifle revolver firearm shotgun gun shell bullet casing gunlock clip bolt pump slide',
}
SURFACES = ['gravel pebble pebbles', 'concrete asphalt road pavement cement', 'snow', 'wood wooden wooden-floor floorboards hardwood', 'ice',
            'puddle puddles water','dirt earth mud soil', 'carpet','leaves leaf','sand','rock stone stonework cobblestone',
            'grass','metal steel','ceramic tile tiles marble','rubber','brick','linoleum']
SHOES = ['boots boot', 'sneakers trainers sneaker', 'heels high-heels','barefoot barefeet', 'slippers slipper']


def one_group(groups, words):
    matches = [set(group.split()) & words for group in groups]
    matches = [x for x in matches if x]
    return matches[0] if len(matches) == 1 else set()
SESSIONS = threading.local()


def acquire(name, url, method, checksum):
    file = CACHE / name
    if not file.exists():
        partial = file.with_suffix('.part')
        with urlopen(url, timeout=180) as source, partial.open('wb') as out:
            shutil.copyfileobj(source, out)
        partial.replace(file)
    with file.open('rb') as f:
        if hashlib.file_digest(f,method).hexdigest() != checksum:
            raise ValueError('Source checksum mismatch for ' + name)
    return file


def describe(row):
    sub = row['sub-category']
    category = SPECIAL.get(sub, CATEGORIES[row['category']])
    label = LABELS.get(sub, re.sub(r'(?<!^)([A-Z])', r' \1', sub).capitalize())
    # Parent tags can describe dozens of different takes. Keep only terms
    # relevant to this annotated excerpt. Drop ambiguous surface and shoe lists.
    raw = set(re.findall(r'[a-z]+(?:-[a-z]+){0,2}',row['original-tags'].lower()))
    tokens = raw | set(t for tag in raw for t in tag.split('-'))
    if category == 'footsteps':
        tokens = one_group(SURFACES,tokens) | one_group(SHOES,tokens) | (tokens & (
            TEXTURE | set('shoes stairs staircase stairwell outdoor outdoors indoor indoors hallway corridor crunching squeaky downhill uphill'.split())))
    else:
        allowed = set(EXTRA[category].split()) | TEXTURE
        if category != 'voices':
            allowed |= OBJECT
        if sub in ('DoorOpenClose','DrawerOpenClose','WindowOpenClose'):
            allowed |= {'open','close','opening','closing','closed'}
        tokens &= allowed
    for pair in [{'male','female'}, {'man','woman'}, {'slow','fast'}, {'hard','soft'}, {'wet','dry'}]:
        if pair <= tokens:
            tokens -= pair
    material = next((s for s in MATERIALS if s in tokens and s not in label.lower()),'')
    extra = next((s for s in QUALIFIERS if s in tokens and s not in label.lower() and s != 'stereo'),'')
    suffix = ', '.join(s.replace('-', ' ') for s in (material, extra) if s)
    if suffix:
        label += ' · ' + suffix
    kind = 'one-shot' if row['Oneshot-Multi'] == 'One-shot' else 'sequence'
    tags = ['foley', kind, *re.findall(r'[a-z]+',label.lower())]
    if category == 'footsteps':
        tags += ['footsteps', 'foot', 'step']
    tags += [s for s in sorted(tokens) if 2 < len(s) < 26]
    return label, category, list(dict.fromkeys(tags))[:28]


def encode(task):
    file, row = task
    if not hasattr(SESSIONS,'z'):
        SESSIONS.z = zipfile.ZipFile(file)
    name = row['name']
    assert re.fullmatch('[0-9]+[.]wav', name)
    raw = SESSIONS.z.read('FoleySet/audio/' + name)
    x, rate = sf.read(io.BytesIO(raw),dtype='float32')
    if x.ndim != 1 or rate != 44100 or len(x)<441 or not np.isfinite(x).all():
        return 'format'
    amplitude = np.abs(x)
    peak = float(amplitude.max())
    if peak < .002 or np.mean(amplitude >= .9999) > .01:
        return 'level'
    active = amplitude > max(.0001,peak*.007)
    x = x[max(0, np.argmax(active) - 530):len(x) - max(0,np.argmax(active[::-1]) - 3308)].copy()
    if len(x) < 441:
        return 'empty'
    if abs(np.mean(x)) > .02:
        return 'dc offset'
    x *= min(.79/peak, 10)
    x[:28] *= np.linspace(0,1,28)
    x[-220:] *= np.linspace(1,0,220)
    pcm = hashlib.sha256((x*32767).round().astype('<i2').tobytes()).hexdigest()
    # Package only the chosen excerpt, never the source recording or free text.
    path = f"audio/{name[:-4]}.ogg"
    output = DEST / path
    if not output.exists() or sf.info(output).frames != len(x):
        temp = output.with_suffix('.tmp')
        sf.write(temp,x,rate,format='OGG',subtype='VORBIS',compression_level=.55)
        if sf.info(temp).frames != len(x):
            raise ValueError('Vorbis frame count mismatch for ' + name)
        temp.replace(output)
    encoded = output.read_bytes()
    title, category, tags = describe(row)
    key = 'fs-' + name[:-4]
    title += ' / ' + name[:-4]
    info = dict(id=key, title=title, category=category, pack=PACK['id'], tags=tags, file=path,
                original=name, creator=row['username'], url='https://freesound.org/s/' + row['freesound-id'] + '/',
                durationMs=round(len(x)*1000/rate), bytes=len(encoded), sha256=hashlib.sha256(encoded).hexdigest(),
                originalSha256=hashlib.sha256(raw).hexdigest(), family='freesound-' + row['freesound-id'])
    return pcm, info


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    (DEST/'audio').mkdir(parents=True, exist_ok=True)
    meta = acquire('foleyset.csv',META,'sha256','5f8b58884a9eea57b7e104ec3b94c68b0abd48b2005aaa29ef2b91ac43407495')
    file = acquire('FoleySet.zip',DATA,'md5','9eb1b8230abf6741b9daa92fbd118cc5')
    with meta.open(encoding='utf-8') as fh:
        rows = list(csv.DictReader(fh))
    existing = set()
    for bank in ('field','game'):
        idx = ROOT / 'packs' / bank / 'index.json'
        if idx.exists():
            for sound in json.loads(idx.read_text(encoding='utf-8'))['sounds']:
                source_url = sound.get('sourceUrl',sound.get('url',''))
                if 'freesound.org/' in source_url:
                    existing.add(source_url.rstrip('/').split('/')[-1])
    tasks, exclusions = [], Counter()
    for row in rows:
        if row['freesound-id'] in existing:
            exclusions['already represented'] += 1
        elif EXCLUDE.search(row['description']) or row['username'] in {'InspectorJ','Joao_Janz','BurghRecords'}:
            exclusions['source review'] += 1
        else:
            tasks.append((file,row))
    print('Pending',len(tasks),exclusions,flush=True)
    sounds, seen = [], set()
    threading.stack_size(16*1024*1024)
    with ThreadPoolExecutor(max_workers=min(os.cpu_count() or 2, 8)) as pool:
        for i, result in enumerate(pool.map(encode,tasks)):
            if isinstance(result,str):
                exclusions[result] += 1
                continue
            pcm, entry = result
            if pcm in seen:
                exclusions['duplicate'] += 1
                (DEST / entry['file']).unlink()
                continue
            seen.add(pcm)
            sounds.append(entry)
            if i % 1000 == 0:
                print('Processed', i, flush=True)
    index = dict(packs=[PACK], sounds=sounds)
    data = '{\n  "packs": ' + json.dumps([PACK],ensure_ascii=False) + ',\n  "sounds": [\n'
    data += ',\n'.join('    ' + json.dumps(s,ensure_ascii=False,separators=(',',':')) for s in index['sounds'])
    (DEST/'index.json').write_text(data + '\n  ]\n}\n',encoding='utf-8')
    print('Excluded', exclusions)
    print(len(sounds), 'clips,', sum(s['bytes'] for s in sounds), 'bytes')


if __name__ == '__main__':
    main()
