// Rez SFX search vocabulary. Store phrases as single terms before inflection.
// These rewrites run on both the query and the metadata, within one field.
export const phrases = new Map(Object.entries({
  'sci fi': 'scifi', 'science fiction': 'scifi', 'space ship': 'spaceship',
  'space craft': 'spacecraft', 'star ship': 'starship', 'take off': 'takeoff',
  'fly by': 'flyby', 'pass by': 'passby', 'light saber': 'lightsaber',
  'foot step': 'footstep', 'foot steps': 'footsteps', 'foot fall': 'footfall',
  'foot falls': 'footfalls', 'gun shot': 'gunshot', 'gun shots': 'gunshots',
  'gun fire': 'gunfire', 'machine gun': 'machinegun', 'shot gun': 'shotgun',
  'assault rifle': 'rifle', 'bow and arrow': 'bow',
  'mouse over': 'mouseover', 'roll over': 'rollover', 'user interface': 'ui',
  'pick up': 'pickup', 'picking up': 'pickup', 'picked up': 'pickup', 'power up': 'powerup',
  'powering up': 'startup', 'starting up': 'startup', 'shutting down': 'shutdown',
  'level up': 'levelup', 'leveling up': 'levelup', 'game over': 'gameover',
  'one shot': 'oneshot', 'non looping': 'nonloop', 'non loop': 'nonloop',
  'hand to hand': 'melee', 'on foot': 'walk',
  'camp fire': 'campfire', 'fire ball': 'fireball', 'fire place': 'fireplace',
  'fire truck': 'firetruck', 'fire engine': 'firetruck',
  'thunder storm': 'thunderstorm', 'rain drops': 'raindrops',
  'rain fall': 'rainfall', 'water fall': 'waterfall', 'under water': 'underwater',
  'bird song': 'birdsong', 'room tone': 'roomtone', 'field recording': 'ambience',
  'door bell': 'doorbell', 'start up': 'startup',
  'shut down': 'shutdown', 'wind chime': 'windchime',
  'air lock': 'airlock', 'hyper space': 'hyperspace', 'warp speed': 'warp',
  'lift off': 'liftoff', 'power down': 'powerdown', 'near miss': 'nearmiss',
  'coffee shop': 'cafe', 'coffee house': 'cafe',
  'bare feet': 'barefoot', 'bare foot': 'barefoot', 'flip flops': 'sandals',
  'sub bass': 'bass', 'bass drum': 'kickdrum',
  'hi hat': 'hihat', 'kick drum': 'kickdrum', 'wood floor': 'wood',
  'car horn': 'carhorn', 'door knob': 'doorknob',
  'cash register': 'register', 'slot machine': 'slotmachine', 'coin get': 'pickup',
  'dragon breath': 'dragonbreath', 'force field': 'forcefield', 'walkie talkie': 'radio',
  'cell phone': 'phone', 'mobile phone': 'phone', 'foot wear': 'shoe',
  'mouse button': 'mouse', 'racing car': 'racecar', 'race car': 'racecar',
  'water drops': 'drip', 'rain drop': 'raindrop',
  'lightning bolt': 'lightning', 'night time': 'night', 'day time': 'day',
  'in the distance': 'distance', 'close up': 'near', 'room noise': 'roomtone',
  'chain mail': 'chainmail', 'magic wand': 'magic', 'power switch': 'switch',
  'background music': 'music', 'music bed': 'music', 'musical instrument': 'instrument',
  'snare drum': 'snare', 'fire works': 'fireworks', 'hi tech': 'futuristic'
}));

// First word is the index key. Keep distinct sounds (growl vs roar, for
// example) separate here so an exact query can outrank a related suggestion.
const equivalents = [
  'footstep footfall step footsteps footfalls steps',
  'walk walked walking walks', 'run ran running runs', 'jog jogging jogged',
  'sneak sneaking stealthy tiptoe tiptoeing', 'shoe footwear shoes',
  'feet foot', 'knife knives', 'leaf leaves', 'wolf wolves', 'person people',
  'man men male', 'woman women female', 'child children kid kids',
  'voice vocal vocals voices', 'breath breathe breathing breaths',
  'impact impacts hit hits hitting struck strike strikes striking',
  'break breaking broken broke breaks', 'shatter shattered shattering shatters',
  'drop dropping dropped drops', 'slide slides sliding slid',
  'close closing closed closes shut shutting', 'open opening opened opens',
  'unlock unlocking unlocked', 'lock locking locked', 'draw drawing drew drawn',
  'unsheathe unsheath unsheathing unsheathed', 'swing swings swinging swung',
  'pickup collect collecting collected', 'throw throwing threw thrown',
  'fall falling fell', 'land landing landed', 'jump jumping jumped',
  'spin spinning spun', 'roll rolling rolled', 'drag dragging dragged',
  'shake shaking shook', 'bounce bouncing bounced', 'snap snapping snapped',
  'equip equipping equipped', 'reload reloading reloaded', 'type typing typed',
  'shoot shooting shoots fired firing gunfire gunshot gunshots',
  'gun guns firearm firearms', 'pistol pistols handgun handguns',
  'machinegun machineguns mg', 'smg submachinegun', 'laser lazers lazer lasers',
  'rifle rifles assaultrifle',
  'explosion explosions explode exploding exploded explosive explosives',
  'magic magical magicspell', 'cast casting casts', 'heal healing healed',
  'spaceship spaceships starship starships spacecraft', 'scifi futuristic',
  'vehicle vehicles', 'car cars automobile automobiles auto', 'bus buses',
  'airplane plane aeroplane aircraft', 'helicopter chopper',
  'accelerate accelerating acceleration accel', 'idle idling',
  'drive driving drove', 'brake braking brakes', 'rev revs revving revved',
  'machine machinery machines mechanical', 'electric electrical electricity',
  'ui interface gui ux hud', 'hover hovering hovered rollover mouseover',
  'select selection selecting selected', 'confirm confirmation confirming accept',
  'cancel cancellation cancelling canceling', 'notify notification notifications',
  'error failure fail failed denied invalid', 'success successful succeed',
  'coin coins currency money', 'armor armour', 'treasure loot',
  'ambient ambience ambiance atmospheric atmosphere soundscape background',
  'rain rainstorm rainfall raining rainy', 'wind windy', 'snow snowy snowing',
  'wave waves', 'ocean sea', 'stream creek brook', 'splash splashing splashes',
  'drip drips dripping', 'pour pouring', 'flow flowing', 'fire flame flames burning',
  'forest woods woodland', 'night nighttime nocturnal', 'city cities urban',
  'crowd crowds', 'bird birds', 'insect bug bugs insects', 'monster monsters monstrous', 'zombie zombies',
  'metal metallic metals', 'wood wooden timber hardwood floorboard floorboards', 'rock rocky rocks',
  'glass glasses', 'grass grassy grasses', 'stone stony stones',
  'gravel gravelly', 'dirt soil earthy', 'sand sandy', 'mud muddy',
  'cloth fabric textile', 'clothing clothes', 'ceramic pottery', 'plastic plastics', 'ice icy',
  'swoosh swish whoosh woosh swooshes whooshes swishes wooshes',
  'crash crashes crashing', 'punch punches punching', 'smash smashes smashing',
  'buzz buzzes buzzing', 'hiss hisses hissing', 'hum hums humming',
  'rattle rattling rattles', 'rustle rustling rustles', 'crackle crackling crackles',
  'whistle whistling whistles', 'rumble rumbling rumbles', 'jingle jingling jingles',
  'sparkle sparkling sparkles', 'scream screaming screams', 'laugh laughter laughing',
  'loop looping loopable looped loops seamless', 'soft softly gentle gently subtle',
  'quiet quietly faint', 'loud loudly', 'heavy heavily', 'light lightly', 'fast quick quickly rapidly rapid',
  'slow slowly', 'large big huge massive giant', 'small little tiny',
  'distance distant far', 'near nearby', 'dark ominous eerie spooky creepy scary',
  'slam slammed slamming',
  'sprint sprinting sprinted', 'boot boots', 'sneaker trainers sneakers trainer',
  'barefoot barefooted', 'flyby flybys passby flypast', 'liftoff takeoff',
  'hyperspace hyperdrive ftl', 'shield shields shielding',
  'thruster thrust thrusters', 'charge charging charged', 'recharge recharging recharged',
  'whizz whiz whizzing whizzes', 'whoop whooping', 'cry crying cried cries',
  'creature creatures', 'alien aliens', 'rocket rockets', 'blast blasting blasts',
  'damage damaged damaging', 'die dying dies', 'zoom zooming zoomed',
  'spark sparks sparking', 'spin spinning spun', 'clash clashing clashed',
  'rip ripping ripped rips', 'tear tearing torn', 'shuffle shuffled shuffling',
  'equip equipped equipping', 'write writing written', 'boil boiling boils',
  'sizzle sizzling', 'cook cooking', 'drink drinking', 'eat eating', 'kiss kissing',
  'sneeze sneezing sneezed', 'cough coughing coughed', 'snore snoring',
  'screech screeching', 'waterfall waterfalls', 'traffic roadway',
  'cafe coffeeshop cafe cafeteria coffeehouse', 'whisper whispering',
  'hihat hihats', 'shaker shakers', 'xylophone xylophones',
  'bass basses', 'gas gases', 'tennis', 'glass', 'bless', 'bus buses',
  'bicycle bicycles', 'firework fireworks', 'pavement sidewalk',
  'puddle puddles', 'ramp ramps', 'armor armored armoured',
];

export const forms = new Map();
for (const group of equivalents) {
  const [key, ...aliases] = group.split(' ');
  for (const word of [key, ...aliases]) forms.set(word, key);
}

// Common regular verbs. Avoid blind suffix stripping (glass, gas, grass, etc.).
for (const verb of `
  bang bark beep blow boom chirp clang clap click clink clunk creak croak crunch
  dash ding growl howl knock launch move pick play press pull push roar start
  scrape scratch shout slam snarl squeak stab stomp tap tick turn whisper
`.trim().split(/\s+/)) {
  const stem = verb.replace(/e$/, '') + (['clap', 'slam', 'stab', 'tap'].includes(verb) ? verb.at(-1) : '');
  for (const suffix of ['ed', 'ing']) {
    if (!forms.has(stem + suffix)) forms.set(stem + suffix, verb);
  }
}

// Directional query expansions, one hop only. For instance "metal" can find
// brass, while "brass" should never retrieve every metal in the library.
export const related = {
  footstep: 'walk run jog stomp boot shoe feet',
  walk: 'footstep stroll', run: 'sprint jog footstep', jog: 'run footstep',
  sprint: 'run fast', boot: 'footstep shoe', shoe: 'boot footstep', feet: 'footstep',
  sneak: 'footstep walk', stomp: 'footstep', movement: 'move',
  gravel: 'pebble rock rubble', concrete: 'pavement asphalt cement',
  stone: 'rock cobble cobblestone concrete', rock: 'stone boulder',
  dirt: 'ground earth mud', grass: 'lawn foliage', snow: 'powder',
  metal: 'steel iron bronze brass aluminum aluminium chain armor',
  steel: 'metal iron', iron: 'metal steel', wood: 'plank board log oak parquet',
  plank: 'wood board', glass: 'window pane windshield', window: 'glass windshield',
  cloth: 'clothing garment', leather: 'hide',
  impact: 'smash collision slam thud thump bang bash clang clank clunk punch crash',
  slam: 'bang impact close', bang: 'slam impact', thud: 'thump impact',
  clang: 'clank ring impact', clank: 'clang clunk', clink: 'ting chink',
  break: 'shatter smash crack snap destroy', shatter: 'break smash',
  punch: 'boxing fist impact', swoosh: 'swing sweep swipe air whip',
  sword: 'blade katana sabre saber rapier', knife: 'dagger blade',
  draw: 'unsheathe equip pull', unsheathe: 'draw', sheath: 'sheathe holster',
  shoot: 'blaster', gun: 'pistol rifle shotgun machinegun smg revolver shoot',
  pistol: 'revolver', rifle: 'sniper carbine', machinegun: 'smg automatic',
  laser: 'blaster phaser plasma zap pew', blaster: 'laser phaser',
  explosion: 'boom blast detonation bomb grenade', blast: 'explosion boom',
  spaceship: 'space starfighter ufo thruster rocket scifi', space: 'spaceship scifi cosmic',
  scifi: 'space spaceship robot mech laser', thruster: 'thrust propulsion booster engine jet afterburner',
  engine: 'motor thruster propulsion rev', motor: 'engine', car: 'sedan',
  vehicle: 'car truck bus motorcycle train firetruck', truck: 'firetruck', motorcycle: 'motorbike bike',
  liftoff: 'launch ascent', flyby: 'doppler flypast', machine: 'motor gear mechanism',
  startup: 'start ignition powerup', start: 'startup ignition', shutdown: 'stop powerdown',
  robot: 'android robotic mech automaton', electric: 'zap spark shock',
  hyperspace: 'warp jump', warp: 'hyperspace teleporter teleport', spacecraft: 'spaceship',
  launch: 'liftoff ignition', cockpit: 'cabin', forcefield: 'shield', shield: 'forcefield',
  charge: 'recharge', recharge: 'charge', boost: 'booster acceleration thruster',
  whizz: 'ricochet zip', nearmiss: 'whizz flyby', arrow: 'archery', bow: 'archery bowstring',
  cannon: 'artillery', laserbeam: 'laser', weapon: 'gun sword knife blaster bow',
  collision: 'crash impact', debris: 'shatter rubble fragment',
  dragonbreath: 'dragon', fireball: 'fire spell', frost: 'ice freeze', lightning: 'electric thunder',
  inventory: 'item ui menu backpack bag slot', ui: 'menu button inventory',
  hover: 'highlight select tick switch cursor', select: 'click confirm press',
  click: 'tap press', confirm: 'success ok select', cancel: 'back reject',
  negative: 'cancel denied reject wrong fail', positive: 'success confirm win',
  deny: 'error reject', menu: 'ui', reward: 'levelup pickup win', item: 'inventory',
  notify: 'alert ping chime message', error: 'negative reject warning',
  success: 'positive win reward confirm', gameover: 'death defeat lose',
  levelup: 'upgrade reward success fanfare', powerup: 'bonus upgrade pickup',
  pickup: 'grab treasure coin item', treasure: 'coin chest gem gold',
  coin: 'gold cash', chest: 'lockbox box trunk', door: 'gate hatch',
  close: 'slam', lock: 'latch bolt', unlock: 'unlatch key', creak: 'squeak groan',
  magic: 'spell enchant fantasy wizard sorcery', spell: 'magic cast fireball',
  heal: 'health potion restore', teleport: 'warp portal',
  monster: 'creature beast demon zombie alien orc goblin dragon ogre troll',
  creature: 'monster animal beast', growl: 'snarl roar grunt', roar: 'growl bellow',
  voice: 'speech talk dialogue', scream: 'yell shriek shout', shout: 'yell scream',
  talk: 'speech chatter conversation', audience: 'crowd applause', applause: 'clap',
  horn: 'carhorn honk', carhorn: 'honk', siren: 'alarm',
  bike: 'bicycle motorcycle', racecar: 'car racing', metro: 'subway train',
  drum: 'snare kickdrum tom percussion', kickdrum: 'kick', piano: 'pianoforte',
  instrument: 'musical', instrumentals: 'music', phone: 'telephone mobile',
  soccer: 'football', racket: 'racquet', sneaker: 'shoe', puddle: 'water',
  cook: 'kitchen frying sizzle', boil: 'bubbling', cafe: 'restaurant',
  hurt: 'pain damage grunt ouch', death: 'die dying dead', jump: 'hop leap',
  ambient: 'roomtone environment field', forest: 'jungle tree rainforest',
  bird: 'birdsong chirp sparrow crow seagull', birdsong: 'bird chirp',
  insect: 'cricket cicada bee mosquito', city: 'street traffic downtown',
  rain: 'raindrop drizzle downpour thunderstorm shower', storm: 'thunderstorm thunder lightning',
  thunder: 'thunderstorm', wind: 'gust breeze gale', water: 'river stream ocean lake splash drip wave',
  ocean: 'beach surf wave shore', wave: 'surf ocean', river: 'stream',
  fire: 'campfire fireplace bonfire blaze', campfire: 'fire bonfire fireplace',
  music: 'soundtrack score', musical: 'instrument', sport: 'ball',
  quiet: 'soft', soft: 'quiet light', light: 'soft', heavy: 'hard large deep',
  large: 'heavy', deep: 'low bass', short: 'brief', dark: 'horror haunted',
};

// Favor the expected category when the same words describe different events.
// A hint may break a tie, but never introduces a candidate.
export const categories = {
  footstep: 'footsteps', walk: 'footsteps', stomp: 'footsteps', impact: 'impacts',
  spaceship: 'space', thruster: 'space', laser: 'weapons', gun: 'weapons', sword: 'weapons',
  car: 'vehicles', train: 'vehicles', machine: 'machines', ui: 'ui', inventory: 'ui',
  magic: 'magic', spell: 'magic', monster: 'creatures', voice: 'voices', ambient: 'ambience',
  run: 'footsteps', boot: 'footsteps', jump: 'movement', swoosh: 'movement',
  click: 'ui', hover: 'ui', gameover: 'ui', levelup: 'ui', powerup: 'ui', button: 'ui',
  error: 'ui', notify: 'ui', select: 'ui', reward: 'ui', pickup: 'ui',
  type: 'ui', keyboard: 'ui', music: 'music', soundtrack: 'music',
  piano: 'musical', guitar: 'musical', drum: 'musical', bass: 'musical',
  city: 'ambience', cafe: 'ambience', night: 'ambience', airlock: 'doors',
  helicopter: 'vehicles', airplane: 'vehicles', engine: 'vehicles', shield: 'space',
  arrow: 'weapons', bullet: 'weapons', ball: 'sports', tennis: 'sports', skateboard: 'sports',
  bird: 'nature', birdsong: 'nature', insect: 'nature', forest: 'nature', water: 'water',
  fire: 'fire', rain: 'weather', thunder: 'weather', door: 'doors', explosion: 'explosions'
};

// Supporting details can improve a result, but a surface alone must not
// satisfy "footsteps on gravel". When alone these terms remain searchable.
export const details = new Set(`
  soft quiet loud heavy light medium hard fast slow large small distance near
  deep high low long short sharp dull dark bright clean dry wet muffled crunchy
  hollow crisp single multiple double smooth dramatic realistic cinematic
  punchy powerful satisfying cute retro arcade fantasy scifi ambient subtle cool
  modern minimal realistic natural clean nice tiny snappy crunchy warm gritty epic
  detailed smooth bright closeup expressive fun organic small short sharp beautiful
  floor ground path surface trail road
`.trim().split(/\s+/));
