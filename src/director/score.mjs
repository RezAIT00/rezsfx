// Direction is deterministic without a model. Each recipe refers to real takes,
// never oscillators. Overrides and host model suggestions go through the same resolver.
import {z} from 'zod';
import {layerSpec} from '../mix.mjs';

const name=z.string().regex(/^[a-zA-Z][\w.:-]{0,79}$/);
const source=z.string().trim().min(1).max(160);
const layer=layerSpec.omit({id:true}).partial().extend({
  source:source.optional().describe('kit.event or exact catalog ID'),
  query:source.optional().describe('Search the CC0 library for a short effect')
}).refine(a=>!!a.source!==!!a.query,'Supply exactly one source or query');
export const directorSpec=z.strictObject({
  scene:z.string().trim().max(1000).optional().describe('Scene, surfaces, genre and audible actions'),
  entry:z.string().min(1).max(512).optional().describe('Relative browser game entry under the output root'),
  sceneOnly:z.boolean().optional().describe('Ignore project files and design a standalone soundboard'),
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
  explosion:cue('impacts.boom',layerOf('shooter.blast',-6,45,{speed:.85})),
  sword:cue('fantasy.slash',layerOf('trailer.swoosh',-9,17,{speed:1.22})),
  laser:cue('spaceship.laser',layerOf('power.arc',-12,40)),
  shieldHit:cue('spaceship.shieldHit',layerOf('impacts.metal',-9,15))
};
const scenes=[
  [/\b(tavern|pub|inn|saloon|alehouse)\b/,'tavern','wood',['step','openDoor','pullChair','setTankard','pourAle','laugh','closeDoor']],
  [/\b(spaceship|starship|spacecraft|space|starfighter|cockpit|sci fi|orbital)\b/,'spaceship','metal',
    ['launch','boost','fireLaser','shieldHit','flyby','explode']],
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
      explosion:space?'spaceship.explode':retro?'arcade.explode':'explosion'
    };
    const ref=overrides[type]??type??unique.get(norm(action));
    if(ref)return Object.hasOwn(recipes,ref)?recipes[ref]:cue(ref);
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
  return {index,style,match,beds,actions,floors};
}
