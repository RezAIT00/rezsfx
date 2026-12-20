"""Package and verify the standalone audio ZIP. Only explicitly indexed audio enters."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
page, out = map(Path,sys.argv[1:])
audio = {}
files = {'index.html':page}
skill = root / 'skills' / 'rezsfx'
game = page.parent / 'last-orders'
demo = out.parent / 'rezsfx-last-orders.zip'
with zipfile.ZipFile(demo,'w',compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr('last-orders/README.txt',
        'Extract the entire folder. Open index.rezsfx.html to play with audio, or index.html for the silent game.\n'
        'Open rezsfx/audition.html for individual cues. The mix, scene.json and credits.txt are in rezsfx/.\n')
    for item in sorted(game.rglob('*')):
        if item.is_file():
            z.write(item,'last-orders/'+item.relative_to(game).as_posix())
with zipfile.ZipFile(demo) as z:
    if z.testzip() or 'last-orders/index.rezsfx.html' not in z.namelist():
        raise ValueError('Invalid game archive')
    bank = json.loads(z.read('last-orders/rezsfx/scene.json'))
    for event in bank['events'].values():
        for take in event['takes']:
            if hashlib.sha256(z.read('last-orders/rezsfx/'+take['file'])).hexdigest()!=take['sha256']:
                raise ValueError('Invalid Last Orders take')
with zipfile.ZipFile(out.parent/'rezsfx-skill.zip','w',compression=zipfile.ZIP_DEFLATED) as z:
    for name in ('SKILL.md','agents/openai.yaml'):
        z.write(skill/name, 'rezsfx/'+name)
        files['skills/rezsfx/'+name] = skill/name
for index in sorted((root/'packs').glob('*/index.json')):
    for item in json.loads(index.read_text(encoding='utf-8'))['sounds']:
        path=index.parent/item['file']
        relative=path.relative_to(root).as_posix()
        if relative in files or not path.is_file():
            raise ValueError('Missing or duplicate file: '+relative)
        files[relative]=path
        audio[relative]=item['sha256']
for group in ('packs','samples/notices'):
    for path in sorted((root/group).rglob('*')):
        if path.is_file() and 'audio' not in path.relative_to(root).parts and (path.suffix in ('.json','.md','.txt') or path.name=='LICENSE-AUDIO'):
            files[path.relative_to(root).as_posix()]=path
for name in ('LICENSE','SOURCES.md','src/LUCIDE-LICENSE.txt','tools/field/sources.tsv',
             'tools/sport-sources.json','tools/game/sources.json','recipes.json','samples/index.json'):
    files[name]=root/name

# These kits use the same exports as the CLI and MCP. Each individual archive
# has its own top-level directory, so extracting several cannot mix their files.
kit_audio = {}
for directory in sorted((page.parent/'kits').iterdir()):
    stem = 'rezsfx-' + directory.name
    manifest = directory/(stem+'.json')
    credits = directory/(stem+'-credits.txt')
    bank = json.loads(manifest.read_text(encoding='utf-8'))
    if bank['kit'] != directory.name or not bank['events'] or not credits.stat().st_size:
        raise ValueError('Incomplete kit '+stem)
    entries = {record['file']:record['sha256'] for record in bank['sounds']}
    takes = {take['file'] for event in bank['events'].values() for take in event['takes']}
    if takes != set(entries) or not all(name.endswith('.wav') for name in entries):
        raise ValueError('Incomplete kit references '+stem)
    names = sorted([*entries,manifest.name,credits.name])
    archive = out.parent / ('rezsfx-kit-'+directory.name+'.zip')
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as z:
        for name in names:
            filename = directory.name + '/' + name
            z.write(directory/name,filename)
            files['kits/'+filename] = directory/name
            if name in entries:
                kit_audio['kits/'+filename] = entries[name]
    with zipfile.ZipFile(archive) as z:
        if z.testzip() or len(z.namelist()) != len(names):
            raise ValueError('Bad kit archive '+stem)
        for name,digest in entries.items():
            if hashlib.sha256(z.read(directory.name+'/'+name)).hexdigest() != digest:
                raise ValueError('Wrong kit audio '+name)

with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    z.writestr('START-HERE.txt',
        'Rez SFX\n\nExtract this entire ZIP before opening index.html in a browser.\n'
        'Keep packs/ and kits/ beside index.html. Search, play and locate sounds offline.\n'
        'Drag a folder from kits/ into your project for WAVs, an event map and credits.\n'
        'Individual files are inside packs/<collection>/audio/.\n'
        'See SOURCES.md and the notices under packs/ for credits and licenses.\n'
        'For CC BY 4.0 clips, publish the matching credits with your project.\n'
        'For editing, WAV conversion and MCP go to https://github.com/RezAIT00/rezsfx\n')
    for name,path in files.items():
        z.write(path,name,compress_type=zipfile.ZIP_STORED if path.suffix=='.ogg' else zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(out) as z:
    if len(z.namelist())!=len(files)+1 or z.testzip():
        raise ValueError('Archive failed verification')
    for name,digest in (audio | kit_audio).items():
        if hashlib.sha256(z.read(name)).hexdigest()!=digest:
            raise ValueError('Invalid ZIP audio '+name)
print('Verified',len(audio),'catalog files and',len(kit_audio),'kit WAV files')
