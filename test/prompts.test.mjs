import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from '../src/library.mjs';

// A regression suite, not a listening panel. The first three results must
// contain the requested kind of action. Prefer literal evidence to synonyms.
const examples = {
  space:[
    ['spaceship thruster loop',/thruster/],['spaceship engine',/engine/],
    ['spaceship cockpit ambience',/cockpit/],['spaceship flyby',/flyby/],
    ['shield recharge',/shield/],['spaceship launch',/launch/],
    ['jump to hyperspace',/warp|hyperspace/],['reactor hum',/reactor/],
    ['starship afterburner',/thruster/],['warp drive',/warp|jump/]
  ],
  footsteps:[
    ['boots on gravel',/gravel/],['walking across wooden floorboards',/wood|board/],
    ['heavy metal steps',/metal/],['sneakers running on concrete',/running.*concrete/],
    ['running in snow',/running.*snow/],['walking on wet pavement',/pavement/],
    ['bare feet',/bare/],['boots splashing in puddles',/puddle/],
    ['walking on sand',/sand/],['single footstep on grass',/grass/],
    ['landing on concrete',/landing/],['footsteps in mud',/mud/],
    ['steps on carpet',/carpet/],['walking through leaves',/leaves/]
  ],
  weapons:[
    ['laser shot',/laser/],['plasma cannon',/plasma/],['sword clash',/sword|parry/],
    ['bow and arrow',/archery|bow/],['shotgun',/shotgun/],['bullet whizz',/bullet/],
    ['pistol reload',/mechanism|reload/],['sci-fi gun',/laser|plasma|railgun/],
    ['automatic rifle',/rifle/],['draw a sword',/sword|blade/],['sword swing',/sword/],
    ['railgun',/railgun/],['arrow hits wood',/arrow/]
  ],
  impacts:[
    ['asteroid collision',/asteroid/],['punch impact',/punch/],['heavy metal impact',/metal/],
    ['wood breaking',/wood/],['glass shatter',/glass/],['cinematic boom',/boom/],
    ['deep bass drop',/bass/],['breaking ice',/ice/]
  ],
  explosions:[['spaceship explosion',/ship|space/],['fireworks',/firework/],['explosion',/expl/]],
  ui:[
    ['soft ui click',/click/],['button hover',/hover/],['level up',/level/],
    ['negative error',/error/],['inventory open',/inventory/],['coin pickup',/coin/],
    ['typing',/keyboard|typing/],['game over',/game over/],['confirm button',/confirm/],
    ['mouse click',/mouse/],['notification',/notification|chime/]
  ],
  doors:[['airlock door',/airlock/],['creaking gate',/door|gate/],['door slam',/slam/],['door opening',/door/]],
  magic:[['fireball spell',/fire/],['healing spell',/heal/],['frost spell',/frost|ice/],['teleport',/portal|teleport/]],
  creatures:[['monster roar',/roar|dragon/],['dragon fire',/dragon/],['zombie',/zombie/],
    ['dog bark',/dog|bark/],['cat meowing',/meow|cat/],['wolf howl',/wolf/]],
  weather:[['wind loop',/wind/],['rain against glass',/rain/],['thunder',/thunder/],['rain loop',/rain/]],
  nature:[['birds chirping',/bird|chirp/],['cricket',/cricket/],['owl',/owl/],['seagull',/gull/]],
  ambience:[['underwater ambience',/underwater/],['coffee shop',/cafe|restaurant|coffee/],
    ['city traffic',/city|traffic/],['forest night',/forest/]],
  water:[['ocean waves',/ocean|wave/],['boiling water',/boil/],['splash',/splash/],['babbling brook',/brook/]],
  fire:[['campfire',/fire/],['torch ignition',/torch/]],
  movement:[['long swoosh',/swoosh|whoosh/],['cloth rustling',/cloth/]],
  objects:[['zipper',/zip/],['camera shutter',/camera/],['coin dropping',/coin/],['paper tear',/paper/],['glass ding',/glass/]],
  vehicles:[['jet takeoff',/jet/],['car engine',/car|engine/],['train horn',/train/],
    ['helicopter',/helicopter/],['car crash',/car/],['motorcycle',/motorcycle/],['police siren',/police/]],
  voices:[['robot voice',/robot/],['heartbeat',/heartbeat/],['cough',/cough/],['sneeze',/sneeze/]],
  sports:[['basketball bounce',/basketball/],['tennis smash',/tennis/],['skateboard',/skate/]],
  machines:[['coffee grinder',/coffee/],['typewriter',/typewriter/],['drill',/drill/]],
  musical:[['drum hit',/drum|cymbal/],['piano',/piano/],['acoustic guitar',/guitar/],['tambourine',/tambourine/]],
  music:[['ambient background music',/ambient/],['orchestral music',/orchestra/]]
};

const lib = await openLibrary();
const count = Object.values(examples).flat().length;
test(count+' plain-language prompts include a matching action and category in the first three results', async()=>{
  const failures = [];
  for (const [category, cases] of Object.entries(examples)) {
    for (const [query,pattern] of cases) {
      const {results} = await lib.search({query,limit:3});
      if (!results.some(r=>r.category===category && pattern.test(r.title.toLowerCase()))) {
        failures.push(query+' -> '+results.map(r=>r.category+'/'+r.title.slice(0,28)).join(', '));
      }
    }
  }
  assert.deepEqual(failures,[]);
});

test('contradictory and unsupported searches keep important constraints', async()=>{
  for (const query of ['xylophant on gravel','jet engine under a xylophant','unicorn flipping a pancake','zzzz-no-such-sound']) {
    assert.equal((await lib.search({query})).total,0);
  }
  const {results} = await lib.search({query:'sneakers running on concrete',limit:20});
  assert.ok(results.every(r=>!/walking|snow|gravel/i.test(r.title)));
  assert.ok((await lib.search({query:'robot voice'})).results.every(r=>r.category==='voices'));
});
