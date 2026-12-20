// Direction is deterministic without a model. Each recipe refers to real takes,
// never oscillators. Overrides and host model suggestions go through the same resolver.
import {z} from 'zod';
import {layerSpec} from '../mix.mjs';

const name=z.string().regex(/^[a-zA-Z][\w.:-]{0,79}$/);
const source=z.string().trim().min(1).max(160);
const timeline=z.object({
  duration:z.number().positive().max(120),
  events:z.array(z.object({
    t:z.number().min(0).max(120),name,enemy:z.boolean().optional(),
    group:z.string().max(40).optional(),weapon:z.string().max(40).optional(),
    owner:z.union([z.string().max(80),z.number()]).optional(),on:z.boolean().optional(),
    intensity:z.number().optional(),volume:z.number().optional(),gain:z.number().optional(),
    distance:z.number().optional(),pan:z.number().optional(),surface:z.string().max(40).optional(),
    rel:z.array(z.number()).length(3).optional()
  })).min(1).max(5000)
});
const layer=layerSpec.omit({id:true}).partial().extend({
  source:source.optional().describe('kit.event or exact catalog ID'),
  query:source.optional().describe('Search the CC0 library for a short effect')
}).refine(a=>!!a.source!==!!a.query,'Supply exactly one source or query');
export const directorSpec=z.strictObject({
  scene:z.string().trim().max(1000).optional().describe('Scene, surfaces, genre and audible actions'),
  entry:z.string().min(1).max(512).optional().describe('Relative browser game entry under the output root'),
  sceneOnly:z.boolean().optional().describe('Ignore project files and design a standalone soundboard'),
  bankOnly:z.boolean().optional().describe('Build a replacement bank without adding playback code. Automatic when a game already has an event-driven mixer.'),
  timeline:timeline.optional().describe('Rehearse a real event log. Duration and t are seconds, rel is an optional camera-relative position in metres.'),
  folder:z.string().min(1).max(512).optional(),
  ignore:z.array(name).max(100).optional(),
  cues:z.array(z.strictObject({
    name, layers:z.array(layer).min(1).max(3), loop:z.boolean().optional(),
    gainDb:z.number().min(-48).max(0).optional(),voices:z.int().min(1).max(8).optional(),
    minGapMs:z.int().min(0).max(5000).optional()
  })).max(24).optional()
});

export const words=s=>s.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2')
  .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const norm=s=>words(s).replaceAll(' ','');
const layerOf=(source,gainDb,atMs=0,extra={})=>({source,...(gainDb==null?{}:{gainDb}),atMs,...extra});
const cue=(...list)=>({layers:list.map(x=>typeof x==='string'?layerOf(x):x)});
const bed=(source,gainDb,pan=0)=>({...cue(layerOf(source,0,0,{pan})),loop:true,gainDb});
const recipes={
  openDoor:cue('doors.creak',layerOf('doors.unlock',-6,0,{speed:1.13})),
  closeDoor:cue('doors.slam',layerOf('impacts.wood',-9,80,{speed:.85})),
  tankard:cue(layerOf('impacts.wood',-3),layerOf('impacts.glass',-6,28,{speed:.78})),
  chair:cue(layerOf('game-arsenal-sword-table-leg-scrape-01',0,0,{lengthMs:1250,speed:1.12}),layerOf('impacts.wood',-10,812)),
  pour:cue('game-equipment-water-pour-01'),
  explosion:{...cue(layerOf('shooter.blast',-2,0,{lengthMs:1650,fadeOutMs:440}),
    layerOf('impacts.metal',-7,8,{speed:.7}),layerOf('motion-muffled-sub-drop',-10,20,{lengthMs:800,fadeOutMs:220})),voices:2,minGapMs:170,role:'impact'},
  sword:cue('fantasy.slash',layerOf('trailer.swoosh',-9,17,{speed:1.22})),
  // Short mechanical transients distinguish a close weapon from distant fire.
  // The bright pitch sweep sits behind the impact and never rings for a full burst.
  laser:{...cue(layerOf('spaceship.laser',-9,4,{speed:.74,lengthMs:210,fadeOutMs:100}),
    layerOf('field-gunshot-2-164646',1,0,{speed:.78,lengthMs:215,fadeOutMs:112})),
    minGapMs:57,voices:4,gainDb:-5,role:'weapon'},
  hostile:{...cue(layerOf('orbit-shotgun',-2,0,{speed:1.14,lengthMs:330,fadeOutMs:230}),
    layerOf('spaceship.laser',-13,9,{speed:.65,lengthMs:162,fadeOutMs:85}),
    layerOf('orbit-whizz',-7,45,{speed:1.24,lengthMs:190,fadeOutMs:98})),
    minGapMs:125,voices:3,gainDb:-6,role:'distant'},
  cannon:{...cue(layerOf('field-cannon-boom10-186930',-2,0,{speed:1.42,lengthMs:390,fadeOutMs:220}),
    layerOf('impacts.metal',-8,0,{speed:.72}),layerOf('orbit-plasma',-12,9,{speed:.78,lengthMs:255,fadeOutMs:134})),
    minGapMs:79,voices:5,gainDb:-5,role:'weapon'},
  missile:{...cue(layerOf('game-future-rocket-01',-2,0,{lengthMs:1100,fadeOutMs:415}),
    layerOf('shooter.rack',-7,0,{lengthMs:255,fadeOutMs:90})),minGapMs:195,voices:2,gainDb:-5,role:'weapon'},
  shieldHit:{...cue(layerOf('spaceship.shieldHit',-6,5,{lengthMs:460,fadeOutMs:190}),
    layerOf('impacts.metal',-3,0,{speed:.7}),layerOf('impacts.soft',-3,9,{speed:.72})),voices:2,minGapMs:114,role:'impact'},
  touchdown:{...cue(layerOf('spaceship.close',-2,0,{startMs:598,speed:.8}),
    layerOf('impacts.metal',-7,60,{speed:.56}),layerOf('orbit-drop',-8,0,{lengthMs:1200,fadeOutMs:500})),role:'impact'},
  warp:cue(layerOf('spaceship.jump',0,0,{startMs:1490}),layerOf('shooter.blast',-10,64,{lengthMs:1670,fadeOutMs:450})),
  arrive:cue(layerOf('orbit-portal',-9,0,{startMs:903,lengthMs:840,fadeOutMs:480}),
    layerOf('impacts.soft',-4,55,{speed:.64}),layerOf('field-thunder-crack-347853',-3,12,{lengthMs:2400,fadeOutMs:940})),
  flyby:{...cue(layerOf('field-jet-fly-by-401255',-2,0,{startMs:290,speed:1.12,lengthMs:4360,fadeOutMs:1280,fadeInMs:410}),
    layerOf('spaceship.flyby',-10,0,{startMs:260,speed:.94,lengthMs:3200,fadeOutMs:960,fadeInMs:230})),minGapMs:1150,voices:2,gainDb:-3},
  boost:{...cue(layerOf('game-rocket-rocket-engine-001',-12,0,{startMs:1270,lengthMs:1050,fadeInMs:35,fadeOutMs:680,speed:1.31}),
    layerOf('spaceship.boost',-9,0,{speed:.74,lengthMs:720,fadeOutMs:410}),
    layerOf('impacts.soft',-4,0,{speed:.7})),minGapMs:380,voices:2,gainDb:-4},
  spool:cue(layerOf('motion-filtered-sci-fi-riser',-6,0,{startMs:180,speed:.78,lengthMs:1800,fadeOutMs:100}),
    layerOf('spaceship.jump',-5,0,{startMs:0,speed:.9,lengthMs:1720,fadeOutMs:60})),
  breach:{...cue(layerOf('spaceship.explode',-2,0,{lengthMs:2800,fadeOutMs:900}),
    layerOf('impacts.metal',-4,0,{speed:.72}),layerOf('shooter.distant',-7,61,{lengthMs:1950,fadeOutMs:700})),minGapMs:210,voices:2,role:'impact'}
};
const scenes=[
  [/\b(tavern|pub|inn|saloon|alehouse)\b/,'tavern','wood',['step','openDoor','pullChair','setTankard','pourAle','laugh','closeDoor']],
  [/\b(spaceship|starship|spacecraft|space|starfighter|cockpit|sci fi|orbital|galaxy|interstellar)\b/,'spaceship','metal',
    ['launch','boost','fireLaser','firePlasma','enemy:fire','missile:launch','shieldHit','flyby','explode',
      'warp:start','warp:tunnel','warp:arrived','landed']],
  [/\b(dungeon|crypt|castle|cavern)\b/,'dungeon','stone',['step','unlock','openDoor','swingSword','block','takeDamage']],
  [/\b(forest|woods|woodland|jungle)\b/,'forest','grass',['step','jump','land','owl']],
  [/\b(harbor|harbour|port|beach|seaside|ocean|docks)\b/,'harbor','sand',['step','gull','splash']],
  [/\b(arcade|platformer|retro|pixel)\b/,'arcade','concrete',['jump','collectCoin','powerUp','hit','gameOver']],
  [/\b(car|driving|racing|race|racer)\b/,'driving','concrete',['startEngine','revEngine','honk','brake','crash']],
  [/\b(shooter|fps|pistol|rifle)\b/,'shooter','concrete',['step','shoot','reload','ricochet','takeDamage','explode']],
  [/\b(wizard|fantasy|dragon|magic|medieval)\b/,'fantasy','stone',['step','castSpell','swingSword','heal','dragon']],
  [/\b(kitchen|cooking|cook)\b/,'kitchen','wood',['burner','boil','cut','utensils','pourWater']],
  [/\b(horror|haunted|zombie)\b/,'horror','wood',['step','knock','openDoor','zombie','scream']],
  [/\b(underwater|submarine|diving)\b/,'water','metal',['plunge','bubbles','splash']]
];
const surfaces={wood:'wood',wooden:'wood',floorboards:'wood',planks:'wood',gravel:'gravel',grass:'grass',grassy:'grass',
  metal:'metal',metallic:'metal',steel:'metal',snow:'snow',sand:'sand',concrete:'concrete',stone:'stone',carpet:'carpet',
  mud:'trail.mud',leaves:'trail.leaves',ice:'trail.ice',puddle:'trail.puddle',tile:'indoors.tile',water:'water.step'};
const surface=text=>text.split(' ').map(w=>Object.hasOwn(surfaces,w)?surfaces[w]:null).find(Boolean);
const rules=[
  [/\b(step|steps|footstep|footsteps|footfall|walk|walking|stride)\b/,'step'],
  [/\b(tankard|mug|stein|toast|clink|cup)\b/,'tankard'],
  [/\b(chair|stool)\b/,'chair'],[/\bpour(ing)?\b/,'pour'],
  [/\b(unlock|unlocked)\b/,'doors.unlock'],[/\bknock(ing)?\b/,'doors.knock'],
  [/\b(door|gate|hatch)s?\b/,'door'],[/\b(coin|coins|gem|gems|gold|treasure)\b/,'coin'],
  [/\b(pick up|pickup|item collected|collect item|loot)\b/,'inventory.take'],
  [/\b(jump|leap|jumped)\b/,'jump'],[/\b(land|landed|landing|touchdown)\b/,'footsteps.land'],
  [/\b(run|sprint)\b/,'footsteps.run'],[/\b(dash|dodge|whoosh|swoosh)\b/,'trailer.swoosh'],
  [/\b(shield hit|hit shield|shield damage|absorb)\b/,'shieldHit'],[/\bshield\b/,'spaceship.shieldUp'],
  [/\b(laser|lasers|blaster|pew|zap)\b/,'laser'],[/\b(launch|liftoff|take off)\b/,'spaceship.launch'],
  [/\b(boost|accelerate|afterburner)\b/,'spaceship.boost'],[/\b(flyby|fly by)\b/,'spaceship.flyby'],
  [/\b(start engine|engine start|ignition)\b/,'driving.start'],[/\brev\b/,'driving.revMid'],[/\bhonk\b/,'driving.horn'],
  [/\b(shatter|break glass|glass break)\b/,'impacts.shatter'],[/\b(explode|explosion|blast|detonate|boom)\b/,'explosion'],
  [/\b(shoot|shooting|fire|gunshot|shot|fire weapon)\b/,'shoot'],[/\breload\b/,'shooter.rack'],
  [/\b(attack|swing|slash|sword)\b/,'sword'],[/\b(block|parry)\b/,'fantasy.block'],
  [/\b(hit|impact|collision|collide|punch|smash|strike)\b/,'hit'],
  [/\b(damage|hurt|damaged|injured)\b/,'damage'],[/\b(die|death|died|defeat|game over)\b/,'arcade.defeat'],
  [/\b(cast|spell)\b/,'magic.cast'],[/\bheal\b/,'magic.heal'],[/\b(power up|powerup)\b/,'arcade.power'],
  [/\b(level up|levelup)\b/,'ui.levelUp'],[/\b(win|victory|success|complete)\b/,'notifications.complete'],
  [/\b(confirm|accept|select)\b/,'ui.confirm'],[/\b(error|fail|reject)\b/,'ui.error'],
  [/\bclick\b/,'ui.click'],[/\bhover\b/,'ui.hover'],[/\b(bell|chime)\b/,'office.bell'],
  [/\b(wolf|howl)\b/,'wildlife.howl'],[/\b(dog|bark)\b/,'wildlife.bark'],[/\b(cat|meow)\b/,'wildlife.meow'],
  [/\b(applause|clap)\b/,'reactions.applaud'],[/\bsplash\b/,'water.splash']
];

export function direction(kits,description){
  const text=words(description);
  const [,style,ground,palette]=scenes.find(([re])=>re.test(text))??[null,'neutral','concrete',[]];
  const index=new Map(),exact=new Map(),unique=new Map();
  for(const k of kits.list().kits){
    for(const [key,data] of Object.entries(kits.get(k.id).events)){
      const ref=k.id+'.'+key;
      index.set(ref,data);exact.set(norm(ref),ref);
      unique.set(norm(key),unique.has(norm(key))?null:ref);
    }
  }
  const space=style==='spaceship',retro=style==='arcade';
  function match(name){
    const full=words(name);
    if(/^(?:input|settings|quality|governor|debug|network|analytics)\b/.test(full)||
      /\b(?:async|progress|requested|request|listener|helper|config|count|cooldown|timer|state|enabled|target|vector|physics|matrix|key|handler|buffer|texture|geometry|material|shader|batch|test)\b/.test(full))return;
    if(space){
      const flight={
        'warp start':'spool','warp tunnel':'warp','warp jump':'warp','warp arrived':'arrive',
        'warp denied':'ui.error','player hit':'shieldHit','combat hit':'shooter.strike',
        'player destroyed':'breach','enemy destroyed':'breach','combat explosion':'breach',
        'weapon fire':'laser','weapon fire secondary':'missile','weapon fire enemy':'hostile',
        'enemy fire':'hostile','enemy laser':'hostile',
        'mining fracture':'impacts.crash','combat beam':'power.strike','mission complete':'notifications.complete',
        'discovery':'notifications.reward','player revived':'power.start',
        'autopilot done':'ui.confirm','game start':'ui.confirm','loot':'inventory.take','scan':'trailer.glitch'
      };
      let specific=Object.hasOwn(flight,full)?flight[full]:null;
      if(!specific){
        if(/\b(flyby|fly by)\b/.test(full))specific='flyby';
        if(/\b(boost|afterburner)\b/.test(full))specific='boost';
        if(/\b(land|landed|landing|touchdown)\b/.test(full))specific='touchdown';
        if(/\b(missile|rocket)\b/.test(full))specific='missile';
        if(/\b(plasma|cannon)\b/.test(full))specific='cannon';
        if(/\b(takeoff|take off)\b/.test(full))specific='spaceship.launch';
        if(/\b(railgun|rail gun|lance)\b/.test(full))specific='spaceship.railgun';
      }
      if(specific)return recipes[specific]??cue(specific);
    }
    const action=words(name).replace(/^(?:(?:on|play|handle|trigger|player|enemy|hero|do|sfx|sound|emit|event) )+/,'');
    if(/^(on|off|go|last|set|return|three|two|one|best|over|home|back|move|time|leave|pass|start|end|ready|cut|replace|handle|round|turn)$/.test(action))return;
    if(!action||/^(?:get|set(?! tankard| mug| cup)|is|can|check|draw|load|render|update|animate|calculate|test|has|should|detect|prepare|reset|compute|build|create|init|bind|find|stop|pause|resume|request|before|debug)\b/.test(action))return;
    const explicit=exact.get(norm(action));
    if(explicit)return cue(explicit);
    const specific=exact.get(norm(style+action));
    if(specific&&!['step','jump','hit','laser','shieldhit','explode'].includes(norm(action)))return cue(specific);
    const material=surface(action);
    const floor=material??surface(text)??ground;
    const type=rules.find(([regex])=>regex.test(action))?.[1];
    const overrides={
      step:floor.includes('.')?floor:'footsteps.'+floor,
      door:/\b(close|closed|shut|slam)\b/.test(action)?(space?'spaceship.close':'closeDoor'):(space?'spaceship.open':'openDoor'),
      jump:space?'spaceship.jump':retro?'arcade.jump':'footsteps.jump',
      coin:retro?'arcade.coin':'ui.coin',
      damage:space?'spaceship.damage':retro?'arcade.hit':'dungeon.hurt',
      hit:material&&index.has('impacts.'+material)?'impacts.'+material:retro?'arcade.hit':'impacts.hit',
      shoot:space?'laser':retro?'arcade.shoot':/\bbow\b/.test(action)?'archer.fire':'shooter.pistol',
      explosion:space?'breach':retro?'arcade.explode':'explosion'
    };
    const ref=overrides[type]??type??unique.get(norm(action));
    if(ref&&!/^(?:soundtrack|ambience)\./.test(ref)){
      if(Object.hasOwn(recipes,ref))return recipes[ref];
      if(type==='shoot'&&!retro)return {...cue(ref),role:'weapon'};
      if(type==='hit'&&!retro)return {...cue(ref),role:'impact'};
      return cue(ref);
    }
  }
  const beds=new Map();
  const add=(name,id,db,pan)=>beds.set(name,bed(id,db,pan));
  if(style==='tavern'||/\b(crowd|conversation|chatter|restaurant)\b/.test(text))add('roomTone','reactions.crowd',-15,.12);
  if(style==='tavern'||style==='dungeon'||/\b(fireplace|bonfire|campfire|hearth|crackling fire)\b/.test(text))add('hearth','ambience.fire',-8,-.46);
  if(space)add('cabin','ambience.ship',-8);
  if(style==='forest'||style==='horror')add('woods','ambience.forest',-7);
  if(style==='harbor'||/\bwaves\b/.test(text))add('waves','ambience.ocean',-8);
  if(style==='water')add('submerged','ambience.underwater',-7);
  if(/\b(city|traffic|street)\b/.test(text))add('street','ambience.city',-10);
  if(/\b(wind|windy|storm)\b/.test(text))add('wind','ambience.wind',-11);
  if(/\b(rain|rainy|raining|storm|thunderstorm)\b/.test(text))add('rain','ambience.rain',style==='tavern'?-12:-7,.35);
  const actions=new Set(palette);
  for(const word of text.split(' ')){
    if(['fire','space','door','water','rain','wind','crowd','forest','ocean','engine','ship','underwater','city','metal','wood','glass','stone','open','close','ice','jumped'].includes(word))continue;
    if(match(word)&&!palette.some(x=>match(x)?.layers[0].source===match(word)?.layers[0].source))actions.add(word);
  }
  if(/\bdoors?\b/.test(text)){actions.add('openDoor');actions.add('closeDoor')}
  if(/\bthunder(storm)?\b/.test(text))actions.add('thunder');
  const floors=new Map();
  for(const [word,value] of Object.entries(surfaces)){
    floors.set(word,value.includes('.')?value:'footsteps.'+value);
  }
  return {index,style,match,beds,actions,floors,recipes};
}
