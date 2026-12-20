"""Cut individual archery and tennis actions from six CC0 field recordings.
Supply a folder with the six original HQ MP3 previews named {Freesound id}.mp3.
Use the URLs and checksums in sport-sources.json. No login or API key in code.
"""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'packs' / 'sport'
CACHE = Path(sys.argv[1])
SOURCES = json.loads((ROOT / 'tools' / 'sport-sources.json').read_text())
PACK = dict(id='sport-court-range', title='Court and range', license='CC0-1.0',
            creator='Freesound contributors (credited per recording)',
            url='https://github.com/RezAIT00/rezsfx/tree/main/packs/sport',
            changes='Selected individual recordings, cut and faded single actions, set gain and decoded HQ previews to PCM.')
RECORDS = []


def take(id,slug,title,tags,starts,length):
    src = next(i for i in SOURCES if int(i['id'])==id)
    fn = CACHE / (str(id)+'.mp3')
    if src['lic']!='publicdomain/zero/1.0/' or hashlib.sha256(fn.read_bytes()).hexdigest()!=src['sha256']:
        raise ValueError('Check source file and CC0 dedication for '+str(id))
    data,rate = sf.read(fn,always_2d=True)
    for i,ms in enumerate(starts):
        number = str(i+1)
        name = slug + ('-'+number if len(starts)>1 else '')
        label = title + (' · '+number if len(starts)>1 else '')
        x = data[round(rate*ms/1000):round(rate*(ms+length)/1000)].copy()
        x *= min(.76/np.max(np.abs(x)),.14/np.sqrt(np.mean(x*x)))
        x[:40] *= np.linspace(0.,1.,40)[:,None]
        k = min(round(.09*rate),len(x)//4)
        x[-k:] *= np.linspace(1.,0.,k)[:,None]
        file = 'audio/'+name+'.wav'
        sf.write(DEST/file,x,rate,subtype='PCM_16')
        raw = (DEST/file).read_bytes()
        RECORDS.append(dict(id='sport-'+name,pack=PACK['id'],family=slug,title=label,category='sports',
                            creator=src['creator'],url=src['url'],tags=tags.split()+['one-shot'],loop=False,
                            file=file,original=src['title'].split(' - ',1)[1].rsplit(' by ',1)[0],
                            originalSha256=src['sha256'],startInSourceMs=ms,durationMs=round(len(x)*1000/rate),
                            sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw)))


(DEST/'audio').mkdir(parents=True,exist_ok=True)
take(347884,'archery','Bow release and arrow strike','bow shoot arrow release archery impact target bowstring',
     [2530,11444,20640,29918,39677,48710,57652,66212,74526],817)
take(534956,'arrow-hit','Arrow hits a wooden shed','arrow impact wood strike archery longbow',[56],1290)
take(490556,'draw','Drawing a bow','bow string draw arrow stretch archery tension',[0],2380)
take(662270,'slice','Tennis slice','tennis slice racket ball strike hit serve court',[133,1930,2673,3760,4474,5215],590)
take(457039,'racket','Racket hits a ball','racket ball tennis sport impact hit',[0],190)
take(412863,'smash','Tennis smash','tennis racket ball smash strike hit arcade',[0],1290)
(DEST/'index.json').write_bytes((json.dumps(dict(packs=[PACK],sounds=RECORDS),ensure_ascii=False,indent=2)+'\n').encode('utf-8'))
print(len(RECORDS),'one-shots')
