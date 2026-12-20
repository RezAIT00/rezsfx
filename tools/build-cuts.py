"""Render short performance edits from CC0 field recordings already in the repo.

The two integers in a region are the in and out times in milliseconds.
Keep natural differences between contacts. Never pitch-shift or duplicate a
take to fill out a family. All derived files can be traced to one recording.
"""
import hashlib
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

root = Path(__file__).resolve().parents[1]
field = root / 'packs' / 'field'
dest = root / 'packs' / 'cuts'
(dest / 'audio').mkdir(parents=True, exist_ok=True)
data = json.loads((field / 'index.json').read_text(encoding='utf-8'))
assert data['packs'][0]['license'] == 'CC0-1.0'
sources = {int(s['id'].rsplit('-', 1)[1]): s for s in data['sounds']}
pack = dict(id='rez-cuts', title='Close cuts', license='CC0-1.0',
            creator='Freesound contributors (credited per recording)',
            url='https://github.com/RezAIT00/rezsfx/tree/main/packs/cuts',
            changes='Edited from Rez SFX field recordings. Selected individual actions, filtered low rumble, set gain, faded edges and rendered mono PCM.',
            dataset=data['packs'][0]['dataset'])
records = []


def cuts(number, family, title, category, words, ranges, release=45, attack=2):
    src = sources[number]
    file = field / src['file']
    if hashlib.sha256(file.read_bytes()).hexdigest() != src['sha256'] or src['pack'] != data['packs'][0]['id']:
        raise ValueError(src['id'])
    audio, rate = sf.read(file)
    filtered = sosfilt(butter(2, 32, btype='highpass', fs=rate, output='sos'), audio)
    regions = [tuple(map(int, s.split('-'))) for s in ranges.split()]
    for i, (start, end) in enumerate(regions):
        if start < 0 or end > src['durationMs'] or end - start < 50 or i and start < regions[i-1][1]:
            raise ValueError((src['id'], start, end))
        suffix = '-' + str(i+1) if len(regions)>1 else ''
        slug = family + suffix
        take = filtered[round(start*rate/1000):round(end*rate/1000)].copy()
        first = min(round(attack*rate/1000), len(take)//4)
        last = min(round(release*rate/1000), len(take)//3)
        take[:first] *= np.linspace(0., 1., first)
        take[-last:] *= np.linspace(1., 0., last)
        # Limit gain against both peak and short-term power. Retain the
        # transient, even for very brief sounds where RMS alone would clip.
        block = min(len(take), round(rate*.10))
        power = np.r_[0, np.cumsum(take**2)]
        rms = np.sqrt(np.max(power[block:]-power[:-block])/block)
        peak = np.max(np.abs(take))
        if peak < .005 or not np.isfinite(rms):
            raise ValueError(slug)
        take *= min(.67/peak, .145/rms)
        path = dest / 'audio' / (slug+'.wav')
        sf.write(path, take, rate, subtype='PCM_16')
        raw = path.read_bytes()
        label = title + (' · '+str(i+1) if suffix else '')
        tags = list(dict.fromkeys(words.split() + ['edited','one-shot']))
        records.append(dict(id='cut-'+slug, title=label, pack=pack['id'], family=family,
                            category=category, tags=tags, loop=False,
                            creator=src['creator'], url=src['sourceUrl'], original=src['original'],
                            originalSha256=src['originalSha256'], parentId=src['id'], parentSha256=src['sha256'],
                            startInParentMs=start, endInParentMs=end, file='audio/'+path.name,
                            durationMs=round(len(take)*1000/rate), bytes=len(raw),
                            sha256=hashlib.sha256(raw).hexdigest()))


def steps(number, family, title, words, ranges):
    cuts(number, family, title, 'footsteps', 'step footstep footsteps '+words, ranges, release=63)


# Terrain. Separate contacts in the same sequence make good alternating steps.
steps(30934,'mud','Footstep in sticky mud','mud wet squelch jungle mudstep',
      '907-1410 1963-2596 3128-3500 3840-4395')
steps(405632,'ice','Footstep on ice','ice frozen crunch snow',
      '68-558 588-967 1018-1576')
steps(249911,'puddle','Step in a puddle','splash puddle water wet walk',
      '1376-1909 3088-3580 3838-4305 4568-5050 5250-5760 6555-7110')
steps(249930,'splash-run','Running through a puddle','sprint run splash puddle water wet',
      '619-950 1018-1247 1302-1696 1701-1985 1993-2311 2724-3076')
steps(48248,'grass','Footstep in wet grass','wet grass lawn walk',
      '53-404 487-955 975-1495 1978-2365 2957-3422 3542-3990')
steps(335760,'rubber','Wet rubber footstep','rubber wet squeak',
      '109-460 706-1260 1400-1875 1955-2360 2760-3300 3480-3860')
steps(179339,'leaves','Boots on crunchy leaves','boot leaves autumn forest crunch walk',
      '244-659 853-1257 1422-1910 1926-2474 2549-2983 3163-3657')
steps(431893,'dust','Footstep on dusty ground','dust dirt ground gritty walk',
      '140-635 649-1053 1881-2270 2714-3053 3205-3672 5707-6116')
steps(187381,'snow','Walking in snow','walk snow ice winter crunch',
      '177-557 676-1096 1165-1512 2265-2611 3366-3696 4355-4738')
steps(208696,'glass','Boot crushing broken glass','glass smash broken boot crunch shards',
      '2112-2740')

# Indoors. Keep the surface, shoe and gait attached to each family.
steps(405112,'leather','Leather boot on wood','wood leather boot floor walk',
      '86-544 1090-1552 2140-2700 3103-3643 6443-6990 7280-7765')
steps(405114,'sneaker','Sneaker on wood','wood sneaker shoe floor walk',
      '1-470 915-1500 2301-2851 3425-3981')
steps(51145,'bare','Bare foot on wooden floor','barefoot bare wood floor walk',
      '536-855 978-1370 1438-1838 1881-2319 2365-2770 3260-3662')
steps(369638,'bare-run','Running barefoot on wood','wood barefoot run running floor',
      '429-719 730-1074 1081-1402 1407-1726 2066-2394 2414-2734')
steps(218292,'heels','Running in heels on tile','heel heels tile shoe run hard',
      '451-808 813-1135 1142-1477 1485-1815 1821-2175 2509-2845')
steps(50725,'tile','Walking on tile','tile stone floor hard walking',
      '3299-3655 3665-4042 4051-4398 5603-5973 5985-6341 6855-7340')
steps(234855,'carpet','Footstep on carpet','carpet indoor soft walk',
      '1016-1220 5054-5310 12242-12431 16991-17388 19269-19630 25415-25900')
steps(219673,'concrete','Footstep on concrete','concrete hard surface walk',
      '2812-3207 3397-3737 4315-4789 4794-5098 5262-5619')
steps(266528,'stairs','Climbing wooden stairs','stairs wood staircase climb',
      '1344-1818 2514-2854 3712-4080 4851-5300 6029-6481 7225-7610')

# Fast physical actions and impacts.
cuts(434339,'anvil','Hammer striking an anvil','impacts','hit strike forge metal hammer anvil clang',
     '2-1200 2154-3500 3931-5140 5504-6820 11923-13200 13534-14840',110)
cuts(420054,'hammer','Hammer hitting wood','impacts','hit hammer strike wood knock build',
     '1605-1908 2102-2615 2914-3282 3339-3670 3764-4103 4182-4585')
cuts(419927,'nail','Hammer driving a nail','impacts','hit wood nail hammer build',
     '475-950 1235-1840 1997-2458 3033-3500 3825-4390 4768-5250')
cuts(395282,'knock','Knock on wood','doors','wood door knock tap hit',
     '0-321 329-695 703-1048 1086-1417 1430-1761 1811-2161')
cuts(147589,'chain','Chain dropping','impacts','chain drop rattle metal links clang',
     '149-730 910-1483 1800-2399 2610-3200 3534-4150 4395-5100')
cuts(212698,'bottle','Glass bottle shattering','impacts','glass smash shatter bottle break','477-2112',125)
cuts(390775,'sword','Sword swing','weapons','sword swipe slash blade whoosh','145-457')
cuts(233044,'pump','Pump action shotgun','weapons','pump action shotgun gunshot blast fire',
     '1-1050 2051-3125 4020-4520 5392-5905',90)
cuts(233044,'rack','Racking a pump shotgun','weapons','pump action shotgun reload rack cock clack',
     '1155-1750 3200-3780 4568-5200 5934-6560',61)
cuts(273331,'drop','Water droplet','water','drop drip water plink',
     '300-800 993-1400 1540-1920 2075-2520 3242-3684 3802-4151')
cuts(378262,'plunge','Rock splashing into water','water','rock stone splash water drop plunge','1088-2610',135)
cuts(364701,'splash','Water splash','water','water splash slosh liquid',
     '0-525 854-1420 2417-3180 4247-4900',95)
cuts(346300,'car-crash','Car crash from inside','vehicles','car accident wreck crash collision glass impact','642-3720',200)
cuts(352134,'jet','Jet flyover','vehicles','plane jet airplane flyover pass overhead flyby','7072-22000',560,150)
cuts(382980,'hinge','Door hinge squeak','doors','door creak hinge squeak',
     '0-1300 1418-3470 3510-5760 5976-7620',100)

# Controls, desktop work and short reactions.
cuts(330900,'key','Mechanical keyboard key','objects','key mechanical keyboard typing click keypress',
     '717-987 2194-2432 3325-3550 4751-4930 5153-5386 5990-6280 6530-6782 7162-7382',22)
cuts(333575,'mouse','Computer mouse click','ui','mouse click interface computer button','137-317',30)
cuts(362817,'shutter','Camera shutter click','objects','photo camera shutter click snap',
     '320-762 1675-2150 3246-3603 3625-3956 3980-4316 4321-4780',27)
cuts(398275,'tick','Clock tick','objects','clock tick mechanical watch time ticktock',
     '23-287 309-591 909-1150 1217-1425',31)
cuts(390473,'snap','Finger snap','voices','human finger snap click','223-460')
cuts(389640,'laugh','Short laugh','voices','human laugh laughing male chuckle','270-1990 4026-5210',110)
cuts(381951,'scream','Human scream','voices','scream horror human cry yell','1242-2635',90)
cuts(391284,'cough','Human cough','voices','cough human throat','84-864 1160-1660',60)
cuts(398430,'howl','Wolf howl','creatures','wolf howl dog animal night','877-7810',160)
cuts(233146,'moo','Cow moo','creatures','cow moo farm animal cattle','409-1913',102)
cuts(400663,'cricket','Cricket chirp','creatures','cricket chirp insect night','205-991')
cuts(235175,'bird','Bird chirping','creatures','bird chirp sing call song',
     '794-3850 5510-8690 9330-11400',147)
cuts(381783,'meow','Cat meow','creatures','cat pet meow feline',
     '0-1170 1292-2759 2975-4071',80)

if len({s['sha256'] for s in records}) != len(records):
    raise ValueError('Repeated audio')
(dest/'index.json').write_bytes((json.dumps(dict(packs=[pack], sounds=records),
                                          indent=2, ensure_ascii=False)+'\n').encode())
print(len(records),'takes in',len({x['family'] for x in records}),'families')
