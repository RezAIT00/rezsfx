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

with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    z.writestr('START-HERE.txt',
        'Rez SFX\n\nExtract this entire ZIP before opening index.html in a browser.\n'
        'Keep packs/ beside index.html. Search, play and save sounds offline.\n'
        'Individual files are inside packs/<collection>/audio/.\n'
        'See SOURCES.md and the notices under packs/ for credits and licenses.\n'
        'For CC BY 4.0 clips, publish the matching credits with your project.\n'
        'For editing, game kits, WAV conversion and MCP go to https://github.com/RezAIT00/rezsfx\n')
    for name,path in files.items():
        z.write(path,name,compress_type=zipfile.ZIP_STORED if path.suffix=='.ogg' else zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(out) as z:
    if len(z.namelist())!=len(files)+1 or z.testzip():
        raise ValueError('Archive failed verification')
    for name,digest in audio.items():
        if hashlib.sha256(z.read(name)).hexdigest()!=digest:
            raise ValueError('Invalid ZIP audio '+name)
print('Verified',len(audio),'archived audio files')
