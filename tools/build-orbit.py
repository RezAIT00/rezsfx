"""Render the original Rez SFX mixes using only CC0 samples already in the tree.

Requires Python 3.11+, numpy, scipy, soundfile. Run from any directory.
Times are in ms. Layer levels are peak-relative dB. No synthesized sources.
"""
from dataclasses import dataclass, asdict
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re

import numpy as np
from scipy import signal
from scipy.ndimage import map_coordinates
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'packs' / 'orbit'
RATE = 48000
GROUP = 'rez-orbit'
BANK = dict(id=GROUP, title='Orbit · Rez SFX', creator='Rez SFX',
            url='https://github.com/RezAIT00/rezsfx/tree/main/packs/orbit',
            license='CC0-1.0',
            changes='Cut, layered, filtered, panned and mixed from individual CC0 sources. See packs/orbit/layers.json.')
INDEX = {}
for directory in ['field','game','motion','studio','sport']:
    directory = ROOT / 'packs' / directory
    data = json.loads((directory / 'index.json').read_text(encoding='utf-8'))
    packs = {p['id']:p for p in data['packs']}
    for item in data['sounds']:
        metadata = packs[item['pack']] | item
        metadata['url'] = item.get('sourceUrl',metadata['url'])
        metadata['path'] = directory/item['file']
        INDEX[item['id']] = metadata


def expand(key):
    if isinstance(key,int):
        return next(k for k in INDEX if k.startswith('field-') and k.endswith('-'+str(key)))
    for short,full in [('k/','game-kenney-scifi-'),('i/','game-kenney-impact-impact-'),
                       ('m/','motion-'),('g/','game-')]:
        if key.startswith(short):
            return full+key[2:]
    return key


def frames(ms):
    return int(round(ms * RATE / 1000))


def amp(db):
    return 10 ** (db/20)


@lru_cache(maxsize=24)
def source(key):
    row = INDEX[key]
    if row['license'] != 'CC0-1.0':
        raise ValueError("Only CC0 sources can be used: " + key)
    if hashlib.sha256(row['path'].read_bytes()).hexdigest() != row['sha256']:
        raise ValueError('Input changed: ' + key)
    x, rate = sf.read(row['path'],always_2d=True)
    if rate != RATE:
        x = signal.resample_poly(x,RATE,rate,axis=0)
    return np.broadcast_to(x,(len(x),2))


@dataclass
class L:
    id: str
    db: float = 0
    at: float = 0
    speed: float = 1
    start: float = 0
    length: float = None
    attack: float = .6
    release: float = 32
    pan: float = 0
    end_pan: float = None
    end_speed: float = None
    hp: float = 28
    lp: float = 19400
    reverse: bool = False

    def __post_init__(self):
        self.id = expand(self.id)
        if self.id not in INDEX:
            raise KeyError(self.id)

    def render(self):
        x = source(self.id)[frames(self.start):]
        if self.length is not None:
            x = x[:frames(self.length)]
        if not len(x):
            raise ValueError('Empty layer ' + self.id)
        if self.reverse:
            x = x[::-1]
        if self.end_speed is not None:
            # Smooth Doppler curve. Integrate the playback rate into a time map.
            n = round((len(x)-1) / ((self.speed + self.end_speed) * .5))
            curve = (1+np.tanh(np.linspace(-3,3,n))) * .5
            t = np.cumsum(self.speed + (self.end_speed-self.speed)*curve)
            x = signal.sosfilt(signal.butter(5, .92 / max(1,self.speed,self.end_speed),
                                             output='sos'), x, axis=0)
            x = np.stack([map_coordinates(v,[t],order=3,mode='nearest') for v in x.T],axis=1)
        elif self.speed != 1:
            x = signal.resample_poly(x,1000,round(1000*self.speed),axis=0)
        sos = signal.butter(2,[self.hp,self.lp],btype='band',output='sos',fs=RATE)
        y = signal.sosfilt(sos,x,axis=0)
        # Cap sustained energy as well as the peak. Retain the original dynamics.
        y *= amp(self.db) / max(np.abs(y).max(), 4.2*np.sqrt(np.mean(y*y)), 1e-6)
        a, b = min(frames(self.attack), len(y)), min(frames(self.release),len(y))
        if a:
            y[:a] *= np.linspace(0,1,a)[:,None]**1.4
        if b:
            y[-b:] *= np.linspace(1,0,b)[:,None]**1.6
        pan = self.pan if self.end_pan is None else np.tanh(np.linspace(-3,3,len(y))) * (
            self.end_pan - self.pan) / 2 + (self.end_pan + self.pan)/2
        y[:,0] *= np.sqrt(1-pan)
        y[:,1] *= np.sqrt(1+pan)
        return y


def seamless(x,overlap):
    # Rotate the join into steady-state audio. The last and first frames
    # were originally consecutive samples. Preserve the tangent at the join.
    k = frames(overlap)
    n = len(x)-k
    t = np.linspace(0, np.pi*.5,k)[:,None]
    return np.vstack((x[k:n], x[n:]*np.cos(t)+x[:k]*np.sin(t)))


def space(x,level):
    # Sparse, asymmetric early reflections. A short room with a darker tail.
    y = np.zeros((len(x)+frames(187),2))
    y[:len(x)] = x
    low = signal.sosfilt(signal.butter(2,4600,fs=RATE,output='sos'),x,axis=0)
    for delay,db,pan in [(13,-1,-.73),(24,-1,.8),(41,-4,.37),(56,-6,-.59),
                         (83,-8,.86),(101,-10,-.62),(138,-13,.27),(187,-17,-.3)]:
        i = frames(delay)
        y[i:i+len(x)] += low[:,::-1] * amp(level+db) * np.sqrt([1-pan,1+pan])
    return y


results = []
receipts = {}


def cue(slug, title, category, tags, layers, *, loop_ms=0, cross=600,
        room=None, sync=None, family=None, target=-18):
    key = 'orbit-' + slug
    if key in receipts:
        raise ValueError('Repeated cue ' + key)
    rendered = [(frames(l.at),l.render()) for l in layers]
    n = max(i+len(x) for i,x in rendered)
    y = np.zeros((n,2))
    for i,x in rendered:
        y[i:i+len(x)] += x
    if room is not None:
        y = space(y,room)
    if loop_ms:
        end = frames(loop_ms+cross)
        if n < end:
            raise ValueError('Not enough audio to close loop ' + key)
        y = seamless(y[:end],cross)
    else:
        active = np.max(np.abs(y),axis=1) > np.max(np.abs(y)) * .0008
        end = min(len(y),len(y)-np.argmax(active[::-1])+frames(25))
        y = y[:end]
        k = min(len(y),frames(14))
        y[-k:] *= np.linspace(1,0,k)[:,None]
    y *= min(amp(-2.5)/np.abs(y).max(),amp(target)/np.sqrt(np.mean(y*y)))
    # PCM for gapless loops, one-shots and stereo transients. No encoder delay.
    filename = f'audio/{slug}.wav'
    file = DEST/filename
    sf.write(file,y,RATE,subtype='PCM_16')
    raw = file.read_bytes()
    results.append(dict(id=key,pack=GROUP,title=title,category=category,
        tags=list(dict.fromkeys(['designed', 'loop' if loop_ms else 'one-shot', *tags.split()])),
        original=file.name, file=filename,durationMs=round(1000*len(y)/RATE),
        sha256=hashlib.sha256(raw).hexdigest(), bytes=len(raw), loop=bool(loop_ms),
        family=family or slug, **({'syncMs':sync} if sync is not None else {})))
    receipts[key] = dict(layers=[asdict(l) for l in layers], roomDb=room,
                         loopMs=loop_ms, crossfadeMs=cross if loop_ms else 0, targetDb=target)


def starship():
    ship = 'spaceship spacecraft starship sci-fi futuristic space '
    cue('thruster', 'Spaceship engine · thruster loop', 'space', ship+'engine propulsion continuous drive cruise rocket afterburner', [
        L('k/thruster-fire-001',-4,speed=.79,hp=115,pan=.28),
        L(219466,-2,speed=.74,start=8000,length=5500,lp=2700,pan=-.18),
        L('k/space-engine-large-000',-5,speed=.77,lp=560),
        L(325845,-10,speed=.69,start=3500,length=5000,hp=90,lp=700,pan=-.34)
    ],loop_ms=5000,cross=900,target=-21)
    cue('cockpit', 'Spaceship cockpit ambience', 'space', ship+'cabin interior hum air room-tone idle engine console ventilation', [
        L(136251,-12,start=700,length=9600,speed=.89,pan=-.45,hp=120,lp=2900),
        L(325845,-3,start=900,length=8700,speed=.89,pan=.16,lp=520),
        L('k/computer-noise-002',-37,1335,.83,start=630,length=320,pan=-.65,hp=430,lp=1800),
        L('k/space-engine-low-001',-7,speed=.54,lp=470),
        L('m/sci-fi-glitch-blip',-34,4500,.84,pan=.7,lp=1800)
    ],loop_ms=8000,cross=830,target=-25)
    cue('reactor', 'Reactor room idle drone', 'space', ship+'engine reactor drone generator ambient hum station interior low rumble idle', [
        L(119067,-21,start=1000,length=7000,speed=.81,pan=.35,lp=1200),
        L('k/space-engine-low-003',-3,speed=.73,hp=45,lp=780,pan=-.38),
        L('k/space-engine-large-002',-6,speed=.68,lp=380),
        L('k/force-field-002',-19,3360,.54,pan=.48,attack=220,release=465)
    ],loop_ms=6000,cross=700,target=-23)
    cue('boost','Maneuvering thruster burst','space',ship+'booster jet engine boost dash blast short rocket propulsion',[
        L(388565,-4,start=66,length=530,speed=1.29,release=225),
        L('k/thruster-fire-003',-2,21,1.06,length=970,attack=25,release=544),
        L('m/deep-bass-thump',-4,10,1.42,lp=650),
        L('m/compressed-air-whoosh',-7,28,.69,pan=-.32,end_pan=.35)
    ],room=-20,sync=30)
    cue('launch','Spaceship launch and ascent','space',ship+'rocket engine ignition blast takeoff liftoff shuttle boost',[
        L(388565,-6,speed=.85,length=930,release=350,hp=200),
        L('k/space-engine-low-002',-7,80,.58,length=2050,attack=370,release=1200,end_speed=1.35),
        L(251759,-2,757,.75,lp=2200),
        L(219466,-4,485,.71,start=6800,length=4600,attack=770,release=1900,end_speed=1.16),
        L('k/thruster-fire-002',-6,830,.83,length=3920,attack=150,release=1740,pan=.17),
        L('m/ascending-space-sweep',-21,60,1.21,lp=1600,pan=-.35,end_pan=.35)
    ],room=-17,sync=780)
    cue('flyby','Spaceship flyby · interceptor','space',ship+'fly-by passby doppler fighter jet fast pass engine fly whoosh',[
        L(352134,-3,start=6970,length=5130,attack=640,speed=1.48,end_speed=.74,release=1420,pan=-.84,end_pan=.9),
        L('k/space-engine-small-002',-5,875,1.89,length=2100,end_speed=.83,attack=650,release=680,pan=-.93,end_pan=.95),
        L('m/air-whoosh',-6,1210,.73,pan=-.78,end_pan=.83),
        L('m/muffled-sub-drop',-4,1400,1.29,lp=430,pan=.14)
    ],room=-16,sync=1600)
    cue('freighter','Heavy freighter flyby','space',ship+'flyby engine deep pass-by slow carrier cruiser doppler ship rumble',[
        L(325845,-6,start=1400,length=6200,speed=.97,end_speed=.57,attack=2190,release=3060,pan=.93,end_pan=-.86,lp=2200),
        L('k/space-engine-large-001',-4,570,1.08,end_speed=.5,attack=2300,release=2500,pan=.76,end_pan=-.87),
        L(234736,-6,1575,.88,start=2720,length=4780,attack=1300,release=2500,lp=470),
        L('m/sliding-trailer-whoosh',-9,2220,.65,pan=.72,end_pan=-.76)
    ],sync=3620,target=-21)
    cue('retro-jump','Retro warp drive','space',ship+'retro jump warp FTL speed hyperdrive teleport wormhole portal',[
        L('g/warp-warp-engine-engage-0',-5,speed=1.22,length=4080,release=935),
        L('m/ascending-space-sweep',-9,speed=1.71,length=3150,attack=160,release=120),
        L('k/space-engine-003',-4,105,.64,length=1810,attack=1150,release=45,end_speed=1.65),
        L(336009,-3,1725,.87),L('m/explosive-impact-whoosh',-7,1600,1.01),
        L('m/distant-bass-boom',-2,1750,.83,lp=580)
    ],room=-14,sync=1745)
    cue('jump','Hyperspace jump','space',ship+'jump warp drive FTL speed hyperdrive teleport wormhole portal cinematic',[
        L('g/warp-warp-engine-engage-0',-3,speed=1.13,length=4720,attack=125,release=1610),
        L(325845,-6,37,.78,start=3600,length=2200,attack=1210,release=70,end_speed=1.92,lp=1400),
        L('m/reverse-impact-riser',-10,161,1.38,length=1780,attack=730,release=53),
        L('k/force-field-003',-12,716,.69,length=907,attack=445,release=35,end_speed=1.83,lp=2200),
        L(336009,-3,1535,.75),L('m/cinematic-braam',-5,1460,.9),
        L('m/distant-bass-boom',-2,1550,.89,lp=660),
        L(219466,-9,1541,1.23,start=8240,length=3180,attack=16,release=1650,end_speed=.57,lp=2400)
    ],room=-13,sync=1557)
    cue('airlock-open','Airlock door opening','doors',ship+'pressure airlock open door hatch pneumatic release hiss slide',[
        L(361823,-2,start=187,length=312,speed=.73),
        L(140036,-10,35,1.32,start=110,length=1750,hp=240,release=480),
        L(257906,-4,125,1.24,start=1520,length=1570,attack=48,lp=7500),
        L('k/door-open-000',-17,130,.48,lp=1800),L(424031,-3,986,.72,lp=1900),
        L(433597,-11,1060,.84,pan=-.34)
    ],room=-15,sync=20)
    cue('airlock-close','Airlock door closing and sealing','doors',ship+'door hatch slide close lock slam pneumatic seal hiss',[
        L('k/door-close-001',-17,speed=.51,lp=1650),L(388565,-12,4,1.08,start=50,length=1050,hp=460,release=500),
        L(205658,-2,20,1.1,start=2450,length=1400,attack=30),
        L(345066,-1,602,.79,start=40),L(146209,-4,583,.95,length=563),
        L('g/fantasy-lock-02',-7,871,.68,pan=.17)
    ],room=-15,sync=656)
    cue('plasma','Plasma cannon','weapons',ship+'gun laser blaster shot energy plasma cannon shoot beam pulse heavy',[
        L(336009,-3,speed=1.29,hp=270),
        L('k/laser-large-001',-3,4,.67),L('m/deep-bass-thump',-5,9,.88),
        L('k/force-field-000',-8,40,.82,release=570,pan=-.25,end_pan=.52)
    ],room=-13,sync=15)
    cue('railgun','Railgun · charged projectile','weapons',ship+'rail gun cannon missile shoot energy shot heavy magnetic recoil cinematic',[
        L('m/reverse-impact-riser',-9,speed=1.84,start=900,length=636,release=39),
        L(433597,-7,speed=.69),L(231245,-2,343,.82,start=6066,length=1170,release=458),
        L('k/laser-large-003',-10,348,.52,hp=166,lp=2700),
        L('m/metallic-riser-hit',-7,103,.98,start=299,length=1020),
        L('m/deep-bass-thump',-4,345,.78,lp=500)
    ],room=-14,sync=363)
    for name,model,speed,metal,tail in [('pulse',0,1.03,3,1),('bolt',2,.92,1,3),('spark',4,1.18,4,2)]:
        cue('laser-'+name, 'Laser shot · '+name,'weapons',ship+'gun blaster laser shot shoot bolt rifle zap energy pulse',[
            L(f'k/laser-small-00{model}',-1,speed=speed),
            L(f'i/metal-medium-00{metal}',-8,speed=1.28,hp=380),
            L(f'k/impact-metal-00{tail}',-7,5,1.18,length=398,release=168,lp=1250),
            L('m/quick-air-whoosh',-8,17,1.35,pan=-.32,end_pan=.33)
        ],room=-17,sync=12,family='laser')
    cue('shield-up','Shield recharge','space',ship+'shield charge recharge deploy restore energy activate force-field powerup',[
        L('m/glassy-reverse-sweep',-6,speed=.69),
        L('g/shield-space-shield-sounds-4',-5,94,.92,attack=66),
        L('k/force-field-003',-4,498,1.01,attack=100,release=407),
        L('m/confirmation-1',-10,998,.76,pan=.19)
    ],room=-18,sync=566)
    cue('shield-hit','Deflector shield hit','space',ship+'shield impact absorb ricochet force-field block damage energy',[
        L('k/impact-metal-002',-3),L('k/force-field-002',-3,8,1.36),
        L('g/shield-space-shield-sounds-8',-6,36,1.44,release=660,pan=.46,end_pan=-.7),
        L('m/deep-bass-thump',-5,10,1.55)
    ],room=-16,sync=14)
    cue('asteroid','Asteroid collision · hull damage','impacts',ship+'asteroid collision crash rock metal debris ship hit damage hull meteor heavy',[
        L('k/impact-metal-000',-2,speed=.59),L(424031,-4,18,.84),
        L('k/explosion-crunch-003',-6,41,.84,pan=-.35),
        L(321143,-8,91,.78,pan=.45,hp=170),
        L(234736,-3,4,.98,start=3620,length=3200,attack=64,release=1750,lp=260)
    ],room=-14,sync=42)
    cue('breach','Spaceship explosion · hull breach','explosions',ship+'explosion metal destruction reactor meltdown blast debris boom rupture',[
        L(251759,-2,speed=.85),L('k/explosion-crunch-004',-4,61,.83,pan=.28),
        L('k/low-frequency-explosion-000',-6,35,.67),
        L(212698,-9,310,.85,start=485,pan=-.64),L(140036,-14,210,.78,pan=.55,release=1940)
    ],room=-11,sync=25)


def movement():
    # Hand-separated impacts, each from a different recorded stride. These are
    # single animation events, with shoe, contact and equipment kept in sync.
    for i, (surface,start,weight) in enumerate([(223154,47,.95),(166510,5,.91),(422743,546,.93),(422747,55,.97)]):
        cue(f'gravel-{i+1}', f'Boots on gravel · step {i+1}', 'footsteps','boots gravel dirt outdoor ground rock crunch walking hike footstep single', [
            L(surface,-3,start=start,length=397,speed=weight,release=105),
            L(f'g/terrain-stone-{"left" if i%2==0 else "right"}-{1+i//2}',-5,7,.92,hp=60,lp=1500),
            L('g/rpg-inventory-cloth',-15,32,weight,release=140,hp=320,lp=5400)
        ],family='boots-gravel',sync=36,target=-22)
    for i,heel in enumerate([1735,2276,2831,3387,3935]):
        cue(f'deck-{i+1}',f'Boot on a metal deck · step {i+1}','footsteps','metal boots footsteps walk steel spaceship clang armor single grated floor',[
            L(50724,-2,start=heel,length=368,release=122),
            L(f'g/metal-steps-concrete-metal-steps-{i+1:02}',-6,14,.84),
            L(f'g/kenney-impact-footstep-concrete-00{i}',-4,5,.74,lp=1300),
            L('g/rpg-inventory-chainmail-1',-17,50,.97,start=30,length=291,pan=.23,release=124)
        ],family='boots-deck',sync=28,room=-20,target=-22)
    for i,heel in enumerate([342,915,1582,2144,2554]):
        cue(f'trainer-{i+1}',f'Running sneakers on concrete · step {i+1}','footsteps','sneakers trainer shoes feet run asphalt pavement jog sprint concrete single footstep',[
            L(389658,-8,start=heel,length=195,hp=450,release=68),
            L(f'g/kenney-impact-footstep-concrete-00{i}',-3,speed=1.07),
            L('m/fast-cloth-whoosh',-18,7,1.32,start=47,length=242,hp=780,release=78)
        ],family='running-concrete',sync=21,target=-22)
    cue('landing','Heavy landing on concrete','footsteps','jump land boots concrete heavy double landing parkour drop movement',[
        L('g/kenney-impact-footstep-concrete-001',-4,0,.89),
        L('g/kenney-impact-footstep-concrete-004',-4,57,.82),
        L('i/punch-heavy-003',-6,19,.73,lp=420),
        L('g/rpg-inventory-cloth-heavy',-9,74,1.07),
        L(166510,-13,105,1.06,pan=.37,hp=1350)
    ],room=-17,sync=28)
    cue('leap','Boot push-off and jump','movement','boots jump leap takeoff parkour run kick dash whoosh',[
        L('g/terrain-stone-right-3',-4,speed=.9),
        L('m/light-rope-whoosh',-4,23,.83,pan=-.25,end_pan=.38),
        L('g/rpg-inventory-cloth',-7,66,1.1)
    ],sync=24,target=-20)
    for i,at in enumerate([2246,3332,7930,8816]):
        cue(f'ball-{i+1}',f'Basketball bounce · {i+1}','sports','basketball ball bounce bouncing dribble court sports outdoor single',[
            L(381410,-2,start=at,length=374,release=110,hp=60),
        ],family='basketball',sync=35,target=-20)
    cue('rim','Basketball hits the rim','sports','basketball shoot hoop basketball rim metal miss rebound basket clang',[
        L(381410,-3,start=1646,length=438,release=124),
        L('i/metal-medium-000',-10,26,.93)
    ],family='basketball-rim',sync=35,room=-18,target=-20)
    cue('catch','Catching a basketball','sports','ball catch palm tap smack basketball sports',[
        L(88499,-3,start=13994,length=458,release=174),
        L('g/rpg-inventory-cloth',-14,28,.94)
    ],sync=35,target=-20)


def action():
    cue('rifle','Automatic rifle burst','weapons','burst automatic gun machine-gun rifle assault combat three shot rapid shooting gunfire',[
        L(231245,-1,start=786,length=305,speed=1.08,release=107),
        L(231245,-2,89,1.09,start=6065,length=386,release=167),
        L(231245,-2,177,1.05,start=8016,length=1400,release=540),
        L(249146,-8,2,1.18,start=35,length=352,hp=145,lp=2500,release=56)
    ],room=-17,sync=17)
    cue('handgun','Handgun shot · alley','weapons','pistol gun shot single handgun gunshot firearm firing shoot close crack echo',[
        L(147317,-3,start=948,length=1950,release=650),
        L(344142,-4,start=55,length=410,lp=3500),L('i/metal-light-002',-16,339,1.24,pan=.58),
        L('i/metal-medium-000',-21,454,1.27,pan=.66)
    ],room=-14,sync=22)
    cue('shotgun','Shotgun blast and pump','weapons','shotgun gun shot pump reload rack shell blast weapon shoot heavy',[
        L(164667,-2,start=82),L(336009,-6,3,.82,lp=2350),
        L(433597,-4,624,.78),L(361823,-9,737,1.17,start=163,length=276),
        L('i/metal-light-000',-19,1047,1.47,pan=-.46,hp=960,release=146)
    ],room=-18,sync=31)
    cue('whizz','Bullet whizz past the ear','weapons','bullet whizz whiz flyby near-miss passby supersonic crack ricochet zip shot whoosh',[
        L(59992,-3,speed=1.72,end_speed=.87,pan=-.97,end_pan=.96),
        L('m/high-cello-bow-swoosh',-8,0,1.85,pan=-.89,end_pan=.9,end_speed=.96,hp=530),
        L(344142,-9,25,1.42,start=55,length=141,hp=1650,release=53)
    ],room=-20,sync=67)
    cue('arrow','Bow release and arrow flight','weapons','bow arrow archery archer bowstring shot fire shoot release longbow projectile',[
        L('sport-archery-4',-2,speed=.91,start=7,length=387,lp=8400,release=164),
        L('i/wood-heavy-000',-9,6,1.38,hp=180),
        L('g/equipment-arrow-feathers-01',-10,23,1.19),
        L('m/light-rope-whoosh',-4,52,1.35,pan=-.28,end_pan=.41,end_speed=.91)
    ],room=-15,sync=8)
    cue('arrow-hit','Arrow hits wood','weapons','archery arrow impact hit thud wooden wood target stuck',[
        L('i/wood-heavy-002',-2,speed=.81),
        L('m/bamboo-swoosh-3',-10,4,1.68,start=94,length=310),
        L('g/kenney-interface-pluck-001',-12,35,.73),
        L('g/arsenal-arrow-feathers-03',-13,27,1.16)
    ],room=-15,sync=10)
    cue('parry','Sword parry · steel blades','weapons','sword block parry clash blade metal steel hit melee ring clang',[
        L(326800,-1,start=0,speed=.79),L('i/metal-heavy-001',-8,12,.84),
        L(394338,-12,31,.78,start=486,length=790,pan=.36),
        L('i/punch-heavy-002',-9,5,.87,lp=320)
    ],room=-13,sync=18)
    cue('dragon','Dragon breathes fire','creatures','dragon monster creature fire breath fireball roar flame attack beast fantasy',[
        L(434049,-2,speed=.61,start=1550,length=1150,attack=84,release=253,lp=5200),
        L('g/creature-two-roar-05',-2,57,.68,lp=2200),
        L('g/creature-roar-02',-4,492,.55,hp=120),
        L(244229,-16,615,.8,start=5180,length=2020,attack=198,release=820,lp=2100),
        L(251759,-5,746,.82,hp=55,lp=2900),
        L(86342,-7,893,.72,start=2900,length=2740,attack=140,release=1080,pan=.29)
    ],room=-14,sync=765)
    cue('frost','Ice spell · crystal shatter','magic','magic ice freeze frost icy blizzard cast spell crystal shatter shards',[
        L('m/glassy-reverse-sweep',-5,speed=1.37),
        L(212698,-4,285,1.35,start=469,hp=455),L('i/glass-medium-002',-7,348,.81,pan=.35),
        L('m/magical-sparkle-shimmer',-14,351,1.48,length=2570,release=790,pan=-.36),
        L('i/punch-heavy-000',-5,305,.85,lp=430)
    ],room=-13,sync=318)
    cue('fireball','Casting a fireball','magic','fireball cast fire flame flameball magic spell explosion launch wizard',[
        L('g/fantasy-spell-fire-03',-5,speed=.86),L(386379,-5,24,.91),
        L(401609,-5,136,.76),
        L('m/bamboo-swoosh-3',-4,102,.94,pan=-.31,end_pan=.46)
    ],room=-16,sync=131)
    cue('heal','Healing spell · bloom','magic','heal healing health restore regen fantasy cast magic spell potion recovery sparkle buff',[
        L('m/achievement-sparkle',-9,225,.72,lp=2900),
        L('m/glassy-reverse-sweep',-5,32,1.21),
        L('m/magical-sparkle-shimmer',-13,126,1.46,length=3300,pan=.24,release=520),
        L(317654,-10,361,1.13,pan=-.51,hp=190)
    ],room=-17,sync=330,target=-21)
    cue('portal','Portal opening · teleport','magic','portal warp teleport cast magic spell travel space whoosh energy open',[
        L('m/reverse-whoosh',-4,speed=1.58),
        L('g/spells-magical-2',-7,141,.72,pan=-.25,end_pan=.36),
        L('k/force-field-001',-5,685,.73,attack=135),L('m/space-swoosh',-7,840,.88,pan=-.3,end_pan=.4)
    ],room=-13,sync=972)
    cue('trailer','Cinematic boom · steel and thunder','impacts','cinematic deep bass boom trailer transition epic impact explosion slam hit heavy dramatic sub',[
        L('m/distant-bass-boom',-2,speed=.87),
        L(336009,-4,2,.67,hp=122,lp=5600),L(146209,-6,6,.68,start=79,length=689,pan=.17),
        L(234736,-6,10,.82,start=1880,length=4600,attack=68,release=2400),
    ],room=-11,sync=37)
    cue('drop','Deep bass drop','impacts','bass sub drop cinematic low impact trailer boom transition rumble subwoofer downward',[
        L('m/muffled-sub-drop',-2,speed=1.04),
        L('m/deep-bass-thump',-4,23,.95),L('m/reverse-impact-riser',-13,29,1.1,reverse=True,lp=2100)
    ],room=-19,sync=36)



def landscapes():
    cue('rain','Rain on a window · interior','weather','rain glass window soft steady indoor droplets raindrops storm ambient room cabin',[
        L(236292,-3,start=1800,length=13900,hp=72,lp=12000,pan=-.56),
        L(119500,-8,start=710,length=14000,hp=135,lp=4000,pan=.67),
        L(232731,-7,start=9800,length=14000,hp=72,lp=2600,pan=.29)
    ],loop_ms=12000,cross=1250,target=-24)
    cue('woodland','Forest at night · crickets and wind','ambience','forest night woodland crickets insect frog wind breeze summer trees outdoors nature jungle ambient',[
        L(202749,-4,start=1400,length=14300,pan=.61,hp=1100,lp=12000),
        L(20351,-10,start=150,length=11000,speed=.84,pan=-.65,hp=210,lp=6900),
        L(238040,-5,start=330,length=8550,speed=.68,pan=-.24,lp=3900)
    ],loop_ms=10500,cross=1260,target=-24)
    cue('canopy','Wind in tall trees','weather','wind tree gust forest nature breeze rustling woodland canopy leaves ambient outdoor',[
        L(238040,-3,start=180,length=8900,speed=.91,pan=-.53),
        L(371719,-6,start=620,length=10900,pan=.64),
        L(405135,-11,start=1220,length=12100,pan=.12,hp=320)
    ],loop_ms=8000,cross=1240,target=-24)
    cue('shore','Ocean waves · rocky shoreline','water','ocean waves surf sea beach shore coast seaside splash ambient nature water tide',[
        L(123816,-3,start=180,length=12400,pan=-.41),
        L(418366,-6,start=700,length=10700,speed=.85,pan=.54,hp=92,lp=11000)
    ],loop_ms=10000,cross=1600,target=-23)
    cue('camp','Campfire and embers','fire','campfire fire fireplace crackling sparks flames embers hearth bonfire log burning ambient',[
        L(400900,-4,start=1250,length=16500,pan=.4,hp=65),
        L(86342,-6,start=4530,length=14500,pan=-.54,hp=125,lp=10700),
        L(249418,-7,start=2850,length=12760,speed=.81,hp=53,lp=900)
    ],loop_ms=12000,cross=1250,target=-23)
    cue('submerged','Underwater ambience · bubbles','ambience','water ocean swim underwater bubbles diving submerged ambient muffled deep submerged liquid',[
        L(352903,-6,start=600,length=10800,speed=.82,hp=42,lp=550,pan=.32),
        L(139768,-14,start=1800,length=13000,speed=.74,hp=120,lp=2400,pan=-.52),
        L(217206,-12,start=3000,length=11500,speed=.6,hp=92,lp=1700,pan=.65),
        L(418366,-7,start=220,length=9700,speed=.69,hp=51,lp=345,pan=-.15)
    ],loop_ms=10000,cross=970,target=-23)
    cue('boulevard','City traffic · roadside','ambience','city urban road traffic cityscape cars transport downtown street highway passby ambient outdoors',[
        L(235541,-3,start=2240,length=17500,pan=.38),
        L(251960,-6,start=2490,length=16900,pan=-.64,hp=125,lp=3600),
        L(378258,-8,start=3150,length=14800,hp=59,lp=1800)
    ],loop_ms=12000,cross=1350,target=-24)


def interface():
    for key,words in [('ready','Ready'),('go','Go'),('power-up','Power up'),
                      ('mission-completed','Mission completed'),('mission-failed','Mission failed')]:
        line = 'g/kenney-voice-voice-female-' + key
        cue('computer-'+key,'Robot voice · '+words,'voices','robot voice scifi spaceship computer radio intercom announcement '+key,[
            L(line,-2,24,.88,hp=220,lp=4350),
            L(line,-8,40,.845,hp=190,lp=2510,pan=-.41),
            L(line,-10,54,.924,hp=510,lp=3800,pan=.47),
            L('m/digital-glitch-hit',-18,speed=1.52,length=177,release=91,hp=1000)
        ],room=-18,sync=29,target=-21)
    cue('inventory','Inventory open · leather pouch','ui','inventory open bag menu backpack items leather pouch zip interface rpg',[
        L('g/equipment-quiver-leather-squeeze-01',-3,speed=1.2,hp=145),
        L('g/rpg-inventory-cloth-heavy',-6,20,1.07),
        L('g/equipment-cloth-pouch-shake-01',-12,125,1.43,hp=450,pan=.3),
        L('g/fantasy-lock-01',-7,2,1.26)
    ],sync=10,target=-23)
    cue('stow','Inventory close · leather pouch','ui','inventory close bag menu backpack pouch rpg items interface leather',[
        L('g/rpg-inventory-cloth',-5,speed=1.48),
        L('g/equipment-quiver-leather-squeeze-02',-4,13,1.26,start=550,length=364,release=87),
        L('g/fantasy-lock-03',-5,162,1.17)
    ],sync=173,target=-23)
    cue('loot','Coin pickup · small change','ui','pickup loot pick-up gold coin collect reward money rpg item coins',[
        L('g/rpg-inventory-coin-3',-4,speed=1.16),
        L('g/rpg-inventory-coin',-6,54,1.36,pan=.23),
        L('m/modern-ui-hover',-15,63,1.41)
    ],room=-22,sync=6,target=-23)
    cue('hover','Soft button hover','ui','ui hover highlight mouseover menu cursor button navigation tick soft minimal interface',[
        L('m/modern-ui-hover',-9,speed=.95,lp=2100),
        L('m/short-ui-click',-5,speed=1.34,length=80,release=36,lp=3700)
    ],sync=4,target=-26)
    cue('select','Tactile UI click','ui','button UI click select press soft tactile menu interface tap input',[
        L(333575,-3,speed=1.41,length=84,release=31),
        L('m/menu-selection-click',-9,9,.84,lp=2700)
    ],sync=5,target=-24)
    cue('ok','UI confirm · accepted','ui','button ui confirm select success positive accept menu ok interface completion notification',[
        L('m/menu-selection-click',-3,speed=1.12),
        L('m/confirmation-1',-12,22,.91,lp=4200)
    ],sync=11,target=-24)
    cue('error','Negative error · denied','ui','ui alert warning negative deny error denied reject incorrect fail invalid wrong blocked interface notification failure',[
        L('m/minimalist-sci-fi-ui-error',-6,speed=.91,lp=4800),
        L('m/short-ui-click',-6,speed=.8,lp=2600)
    ],sync=6,target=-23)
    cue('level','Level up · reward chime','ui','rpg levelup level-up game achievement sparkle success reward new item win trophy unlock upgrade',[
        L('m/achievement-sparkle',-5,47,1.08),
        L('g/rpg-inventory-coin-2',-6,speed=1.15),
        L('m/airy-sweep',-9,speed=1.49,length=780)
    ],room=-18,sync=55,target=-22)



def main():
    (DEST/'audio').mkdir(parents=True,exist_ok=True)
    starship()
    movement()
    action()
    landscapes()
    interface()
    sources = {l['id'] for recipe in receipts.values() for l in recipe['layers']}
    bibliography = {i:{attr: INDEX[i][attr] for attr in ['title','creator','license','url','sha256']} for i in sorted(sources)}
    for name, data in [('index',dict(packs=[BANK],sounds=results)),
                       ('layers',dict(sources=bibliography,mixes=receipts))]:
        (DEST/(name+'.json')).write_bytes((json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode('utf-8'))
    print(len(results),'mixes from',len(sources),'CC0 clips,',sum(r['bytes'] for r in results),'bytes')


if __name__=='__main__':
    main()
