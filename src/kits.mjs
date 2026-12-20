/** Human-selected event maps. The build and tests validate *every* referenced take. */
const takes = (base, tail) => tail.split(' ').map(id => base + id);
const series = (prefix, n) => Array.from({length:n}, (_,i) => prefix + (i+1));
const orbit = title => 'orbit-' + title;
const impact = (material, indices = '0 1 2 3') => takes('game-kenney-impact-impact-' + material + '-00',indices);
const shoes = (ground, indices) => takes('game-kenney-impact-footstep-' + ground + '-00',indices);
const event = (ids, minGapMs = 70, voices = 3, gainDb = -2) =>
  ({ ids: Array.isArray(ids) ? ids : [ids], minGapMs, voices, gainDb });
const bed = id => event(orbit(id), 0, 1, -8);
const foot = ids => event(ids, 95, 4, -4);
const ui = name => event(orbit(name), 80, 2, -4);
const fx = (name, gap, voices) => event(orbit(name), gap, voices);
const arcade = name => event('game-arcade-' + name + '-1', 70, 3, -8);

const cut = (family, n) => series('cut-'+family+'-',n);
const step = (family,n=6) => foot(cut(family,n));
const announce = name => event('game-kenney-voice-voice-female-'+name,300,1,-5);
const cards = (name,indices) => event(takes('game-kenney-casino-'+name+'-',indices),48,4,-4);
const station = name => event(takes('game-kenney-scifi-'+name+'-00','0 1 2'),100,3,-4);
const pulse = name => event('game-voltage-'+name,120,2,-5);
const motion = name => event('motion-'+name,90,2,-5);

const kits = {
  spaceship: {
    title:'Starship flight and combat',
    events:{
      cockpit:bed('cockpit'), reactor:bed('reactor'), engine:bed('thruster'),
      open:fx('airlock-open',450), close:fx('airlock-close',450), step:foot(series('orbit-deck-',5)),
      launch:fx('launch',1000,1), boost:fx('boost',200), flyby:fx('flyby',350),
      pass:fx('freighter',750), jump:fx('jump',900,1),
      laser:event(takes('orbit-laser-','bolt pulse spark'),42,7,-5), cannon:fx('plasma',160),
      shieldUp:fx('shield-up',250), shieldHit:fx('shield-hit',100),
      damage:fx('asteroid',170), explode:fx('breach',350), railgun:fx('railgun',380),
      ready:fx('computer-ready',300,1), complete:fx('computer-mission-completed',500,1)
    }
  },
  footsteps: {
    title:'Footsteps on nine surfaces, jumps and landings',
    events:{
      metal:foot(series('orbit-deck-',5)), gravel:foot(series('orbit-gravel-',4)),
      run:foot(series('orbit-trainer-',5)), wood:foot(series('rez-boot-wood-',6)),
      concrete:foot(shoes('concrete','0 1 2 3 4')), grass:foot(shoes('grass','0 1 2 4')),
      snow:foot(shoes('snow','0 1 2 3 4')), carpet:foot(shoes('carpet','0 1 3')),
      sand:foot(takes('game-terrain-sand-','left-1 right-1 left-2 right-2')),
      stone:foot(takes('game-terrain-stone-','left-1 right-1 left-2 right-2')),
      jump:fx('leap',140), land:fx('landing',140)
    }
  },
  ui: {
    title:'Buttons, inventory and rewards',
    events:{
      hover:ui('hover'), click:ui('select'), confirm:ui('ok'), error:ui('error'),
      open:ui('inventory'), close:ui('stow'), coin:ui('loot'), levelUp:ui('level'),
      back:event('motion-back-1',100,2,-6), notify:event('motion-bright-notification-chime',220,2,-8),
      focus:event(series('rez-item-focus-',5),55,3,-6), equip:event(series('rez-item-equip-',3),90,2,-4)
    }
  },
  impacts: {
    title:'Collision, breakage and combat impacts',
    events:{
      metal:event(impact('metal-heavy')), clink:event(impact('metal-light')),
      wood:event(impact('wood-heavy')), plank:event(impact('plank-medium')),
      glass:event(impact('glass-medium')), soft:event(impact('soft-heavy')),
      punch:event(impact('punch-heavy')), hit:event(impact('punch-medium')),
      mine:event(impact('mining')), shatter:event(['field-big-smash-with-glass-break-171996','field-concrete-and-glass-breaking-in-dumpster-321143']),
      boom:fx('trailer',180), crash:fx('asteroid',180)
    }
  },
  fantasy: {
    title:'Fantasy combat, magic and monsters',
    events:{
      draw:event('field-drawing-a-sword-394338',180),
      slash:event(['cut-sword','field-fast-sword-swing-sound-60004','field-swosh-sword-swing-59992']),
      block:fx('parry'), shoot:fx('arrow'), hit:fx('arrow-hit'), heal:fx('heal',150),
      ice:fx('frost',130), fire:fx('fireball',130), portal:fx('portal',350), dragon:fx('dragon',600),
      roar:event(takes('game-fantasy-creature-roar-','01 02 03'),350,2),
      loot:ui('loot'), levelUp:ui('level')
    }
  },
  shooter: {
    title:'Firearms, near misses and explosions',
    events:{
      pistol:fx('handgun',75,6), shotgun:fx('shotgun',330), burst:fx('rifle',135,5), nearMiss:fx('whizz',60),
      strike:event(impact('metal-medium'),33,6,-5), ricochet:event(impact('metal-light'),45,5,-9),
      break:event('field-concrete-and-glass-breaking-in-dumpster-321143',110),
      blast:event('field-close-fireball-explosion-with-rolling-echo-251759',100),
      distant:event('field-deep-explosion-258195',180), damage:event(impact('punch-medium'),120),
      pump:event(cut('pump',4),240,3,-5), rack:event(cut('rack',4),290,2,-4)
    }
  },
  ambience: {
    title:'Continuous environment loops',
    events:{
      forest:bed('woodland'), wind:bed('canopy'), rain:bed('rain'), ocean:bed('shore'),
      fire:bed('camp'), underwater:bed('submerged'), city:bed('boulevard'), ship:bed('cockpit'),
      engine:bed('reactor'), thunder:event('field-thunder-rumble-234736',2800,2,-4)
    }
  },
  arcade: {
    title:'8-bit platformer',
    events:{
      move:arcade('menu-move'), select:arcade('menu-select'), error:arcade('error'),
      jump:arcade('jump'), fall:arcade('falling'), coin:arcade('coin-single'), bonus:arcade('coin-cluster'),
      power:arcade('power-up'), shoot:arcade('weapon-laser'), hit:arcade('damage-hit'),
      explode:arcade('explosion-short-hard'), enemy:arcade('death-scream-alien'), portal:arcade('portal'),
      defeat:event('game-shooter-game-over',450,1,-7)
    }
  },
  inventory: {
    title:'Chest, coins and equipment',
    events:{
      unlock:event(series('rez-lock-release-',3)), open:event(series('rez-chest-open-',2),180),
      take:event(series('rez-coins-take-',4)), shut:event(series('rez-chest-shut-',3),150),
      bagOpen:event(series('rez-bag-open-',2)), bagShut:event(series('rez-bag-shut-',2)),
      focus:event(series('rez-item-focus-',5),60,3,-5), equip:event(series('rez-item-equip-',3))
    }
  },
  trailer: {
    title:'Cinematic transitions and accents',
    events:{
      swoosh:event(takes('motion-','air-whoosh quick-air-whoosh fast-metal-whoosh light-rope-whoosh')),
      pan:event('motion-sliding-trailer-whoosh'), rise:event('motion-accelerating-cinematic-riser'),
      reverse:event('motion-reverse-whoosh'), drop:fx('drop'), boom:fx('trailer'),
      sweep:event('motion-ascending-space-sweep'), glitch:event('motion-digital-glitch-transition'),
      stinger:event('motion-metallic-riser-hit'), cut:event('motion-camera-shutter-click')
    }
  },
  sports: {
    title:'Basketball, tennis and archery',
    events:{
      bounce:event(series('orbit-ball-',4),75), rim:fx('rim'), catch:fx('catch'),
      serve:event('sport-smash'), return:event(series('sport-slice-',6),70), rally:event('sport-racket'),
      draw:event('sport-draw'), shoot:event(series('sport-archery-',9),150), hit:event('sport-arrow-hit')
    }
  },
  transport: {
    title:'Traffic, engines and emergency vehicles',
    events:{
      road:bed('boulevard'), idle:event('field-car-engine-idle-2-349171',550,1,-6),
      drive:event('field-car-engine-at-medium-rpm-from-inside-401547',750,1,-6),
      pass:event('field-single-car-pass-city-138277',300),
      brake:event('field-braking-car-348318',250), slam:event('field-car-door-slam-424031'),
      crash:event('cut-car-crash',400),
      siren:event('field-police-siren-431651',900,1,-9),
      bike:event('field-motorcycle-331895',300), bus:event('field-bus-engine-181900',600,1),
      train:event('field-rocky-mountains-train-horn-91558',600,1,-7),
      jet:event('cut-jet',1000,1,-6)
    }
  },
  wildlife: {
    title:'Animals, insects and bird calls',
    events:{
      bark:event(['field-dog-bark-118961','field-large-dog-barking-220904'],320),
      meow:event(cut('meow',3),420),
      howl:event('cut-howl',800,1), moo:event('cut-moo',700,1),
      horse:event('field-horse-gallop-197212',700,1),
      rooster:event('field-cock-rooster-cockerel-scream-sound-411424',700,1,-6),
      owl:event('field-owl-398734',600,1), chick:event(cut('bird',3),400),
      gull:event(['field-seagulls-370191','field-seagull-trill-and-whine-75195'],450),
      crow:event(['field-crow-caw-361470','field-crow-348192'],330),
      frog:event('field-frog-251938',600,1), cricket:event('cut-cricket',800,1,-9)
    }
  },
  office: {
    title:'Desktop devices and room details',
    events:{
      typing:event(cut('key',8),38,5,-6),
      mouse:event(['cut-mouse','motion-mouse-click-crisp'],60,3,-4),
      shutter:event(cut('shutter',6),135,2,-4),
      clock:event(cut('tick',4),100,2,-7), ring:event('field-phone-ring2-397161',600,1,-7),
      bell:event('field-doorbell-393333',350,1), knock:event(cut('knock',6),70,3),
      on:event('motion-light-switch-click'), off:event('motion-light-switch-click-off'),
      page:event(['game-fantasy-book-01','motion-book-page-flip']),
      printer:event('field-printer-271069',600,1,-5), typewriter:event('field-typewriter-very-old-typing-sounds-380133',300,1,-6)
    }
  },
  percussion: {
    title:'Acoustic hits, percussion and musical accents',
    events:{
      kick:event(['field-bass-kick-drum-normal-124999','field-big-round-soft-kick-drum-201161'],36,5),
      roll:event('field-drumroll-snare-short-50710',90,3), openHat:event('field-hi-hat-hit-open-425444',35,5),
      closedHat:event(['field-hi-hat-hit-closed-edge-425440','field-hi-hat-hit-closed-loose-425441'],32,5),
      crash:event('field-cymbal-hit-sustain-414027',80,3),
      ride:event(['field-20-ping-ride-hit-crash-soft-425451','field-22-ride-hit-crash-2-425447'],45,4),
      bell:event('field-cowbell-with-blastick-432202'), gong:event('field-small-gong-soft-hit-369428',200),
      shake:event('field-tambourine-432204',110),
      tabla:event('field-tabla-na-418377'), note:event('field-glockenspiel-c-soft-long-161552'),
      piano:event('field-piano-c-68440'), guitar:event('field-acoustic-guitar-c-chord-315706')
    }
  },
  reactions: {
    title:'Human gestures and audience reactions',
    events:{
      snap:event(['cut-snap','field-finger-snap-mono-01-364721'],80,3),
      laugh:event(cut('laugh',2),300,1),
      gasp:event(['field-gasp-341908','field-gasp-353924'],300,1),
      scream:event('cut-scream',340,1,-8), cough:event(['cut-cough-1','field-coughing-360460'],230,1),
      sneeze:event('field-sneeze-2-411548',350,1),
      cheer:event(['field-cheering-and-clapping-crowd-2-221567','field-crowd-cheering-and-applause-360620'],600,1,-7),
      applaud:event(['field-applause-medium-room-small-crowd-167688','field-small-crowd-applause-1-138113'],500,1,-6),
      crowd:event('field-restaurant-crowd-at-lunch-174229',700,1,-10)
    }
  },
  soundtrack: {
    title:'Music beds for scenes and menus',
    events:{
      menu:event('music-ambient-arp-pad',0,1,-10),
      home:event('music-at-home',0,1,-11),
      explore:event('music-happy-adventure',0,1,-11),
      dusk:event('music-prairie-nights',0,1,-11),
      orbit:event('music-cinematic-synth-pad',0,1,-11),
      tension:event('music-insistent',0,1,-12)
    }
  },
  trail: {
    title:'Footsteps through rain, mud, leaves and ice',
    events:{
      mud:step('mud',4), ice:step('ice',3), puddle:step('puddle'), splashRun:step('splash-run'),
      wetGrass:step('grass'), rubber:step('rubber'), leaves:step('leaves'),
      dust:step('dust'), snow:step('snow'), glass:foot('cut-glass')
    }
  },
  indoors: {
    title:'Footwear and floors',
    events:{
      boots:step('leather'), sneakers:step('sneaker',4), barefoot:step('bare'), run:step('bare-run'),
      heels:step('heels'), tile:step('tile'), carpet:step('carpet'), concrete:step('concrete',5)
    }
  },
  workshop: {
    title:'Hammer, forge and construction',
    events:{
      anvil:event(cut('anvil',6),98,4,-5), hammer:event(cut('hammer',6),85),
      nail:event(cut('nail',6),90), chain:event(cut('chain',6),100), plank:event(impact('plank-medium')),
      saw:event('game-loops-saw',120,1,-9), machine:event('game-loops-machine-04',120,1,-10),
      scrape:event(takes('game-equipment-handsaw-knife-scrape-0','1 2'),135), shatter:event('cut-bottle')
    }
  },
  water: {
    title:'Drips, splashes, currents and dives',
    events:{
      drop:event(cut('drop',6),35,5,-6), splash:event(cut('splash',4),70),
      step:step('puddle'), run:step('splash-run'), plunge:event('cut-plunge',230),
      bubbles:event(['field-bubbles-317654','field-bubbles-fast-217206'],220,2,-6),
      underwater:bed('submerged'), shore:bed('shore'), brook:event('field-water-brook-254878',500,1,-8),
      bigSplash:event('field-big-splash-316744',220)
    }
  },
  doors: {
    title:'Keys, locks, doors and drawers',
    events:{
      knock:event(cut('knock',6),75), keys:event('field-keys-grabbing-405531'),
      insert:event('game-equipment-keyhole-lockbox-insert-01'), turn:event('game-equipment-keyhole-lockbox-turn-01'),
      remove:event('game-equipment-keyhole-lockbox-remove-01'), unlock:event(series('rez-lock-release-',3)),
      creak:event(cut('hinge',4),265), slam:event('field-door-close-harsh-near-406595',170),
      drawerOpen:event('field-drawer-open-426769'), drawerShut:event('field-drawer-close-426770'),
      doorbell:event('field-doorbell-393333',550,1,-5)
    }
  },
  archer: {
    title:'Quiver, bow, arrows and light armor',
    events:{
      step:foot(takes('game-arsenal-boots-leather-step-0','2 3 4')), jump:event(takes('game-arsenal-boots-leather-jump-0','2 3')),
      belt:event(takes('game-arsenal-belt-buckle-0','1 2 3 4')), grab:event(takes('game-arsenal-arrow-grab-from-quiver-0','3 4 6 7')),
      replace:event(takes('game-arsenal-arrow-return-to-quiver-0','3 4 5 6 7')), draw:event('sport-draw',320),
      fire:fx('arrow',110), strike:fx('arrow-hit',90), shot:event(series('sport-archery-',9),200),
      knife:event(takes('game-arsenal-knife-unsheathe-0','3 4')), sheathe:event('game-arsenal-knife-sheathe-05')
    }
  },
  dungeon: {
    title:'Armor, wooden stairs and dungeon rooms',
    events:{
      cloth:foot(series('game-armor-step-cloth-',4)), leather:foot(takes('game-armor-step-leather-','1 2 33 4')),
      plate:foot(['game-armor-step-metal',...takes('game-armor-step-metal-','2 3 4')]),
      stairs:step('stairs'), stone:foot(takes('game-terrain-stone-','left-1 right-1 left-2 right-2')),
      chain:event(cut('chain',6)), torch:bed('camp'), drop:event(cut('drop',6),130,3,-7),
      blade:event(takes('game-fantasy-blade-0','1 2 3')), block:fx('parry',100),
      hurt:event(takes('game-fantasy-creature-hurt-0','1 2')), unlock:event(series('rez-lock-release-',3))
    }
  },
  magic: {
    title:'Spellbook, potions and elemental effects',
    events:{
      book:event(takes('game-fantasy-book-0','1 2 3 4'),120),
      cork:motion('magic-potion-cork-pop'), drink:event(takes('game-household-drink-0','2 3 4'),250),
      cast:event(takes('game-fantasy-spell-0','1 2')), heal:fx('heal',200), shimmer:motion('magic-shimmer-burst'),
      flames:event(takes('game-fantasy-spell-fire-0','1 2 3 4 5 6 7'),120), fireball:fx('fireball'),
      frost:fx('frost'), ward:fx('shield-up'), portal:fx('portal',390)
    }
  },
  power: {
    title:'Electricity, energy weapons and shields',
    events:{
      start:pulse('charge-start'), charge:pulse('charge'), reload:pulse('recharge'),
      arc:pulse('crackle-electricity-loop'), shield:pulse('shield-loop'), absorb:pulse('shield-hit'),
      strike:pulse('hit'), ground:pulse('ground-hit'), teleport:pulse('teleport-1'),
      boost:pulse('turbo'), shutdown:pulse('power-down')
    }
  },
  station: {
    title:'Space station doors, systems and alarms',
    events:{
      room:bed('reactor'), pump:event('game-loops-pump-01',80,1,-10), machine:event('game-loops-machine-02',80,1,-10),
      console:station('computer-noise'), open:station('door-open'), close:station('door-close'),
      drive:station('engine-circular'), field:station('force-field'), impact:station('impact-metal'),
      alarm:event('game-loops-alarm-01',110,1,-12), warning:event('field-2-tone-alarm-1-321677',250,1,-9),
      beam:station('laser-large'), breach:station('explosion-crunch')
    }
  },
  weather: {
    title:'Wind, rain on surfaces and thunder',
    events:{
      wind:bed('canopy'), trees:event('field-wind-leaves-371719',900,1,-9),
      rain:bed('rain'), tin:event('field-rain-on-a-tin-roof-390270',850,1,-8),
      tent:event('field-rain-on-canvas-348024',850,1,-8),
      roof:event('field-rain-on-car-roof-73260',850,1,-8), woods:event('field-rain-in-the-woods-338372',850,1,-9),
      rumble:event('field-thunder-rumble-234736',1850,2,-5), strike:event('field-thunder-at-close-range-354023',2200,2,-3),
      storm:event('field-thunderstorm-400384',2100,1,-8)
    }
  },
  notifications: {
    title:'Interface confirmations, alerts and notifications',
    events:{
      tap:motion('bubble-pop-ui-tap'), click:motion('digital-click'), back:motion('back-1'),
      confirm:motion('confirm-ui-chime'), accept:motion('success-beep'), reject:motion('clean-digital-error'),
      alert:motion('error-notification-tone'), message:motion('bright-bell-synth-notification'),
      mention:motion('chime-notification'), reward:motion('achievement-sparkle'),
      complete:motion('glockenspiel-success-chime')
    }
  },
  kitchen: {
    title:'Kitchen appliances, utensils and bottles',
    events:{
      burner:event('field-cooking-gas-burner-342637'), boil:event('game-loops-water-boiling',240,1,-8),
      kettle:event('field-kettle-boiling-203538',1000,1,-9), coffee:event('field-coffee-makers-bubbling-244797',450,1,-6),
      microwaveOpen:event('game-props-microwave-door-open'), microwaveClose:event('game-props-microwave-door-close'),
      ready:event('field-microwave-beeps-389214',380,1,-6), cut:event('game-equipment-apple-cut-01'),
      utensils:event('field-forks-and-spoons-378309'), uncork:event('game-equipment-bottle-glass-uncork-01'),
      drink:event(takes('game-household-drink-0','2 3 4'),300), break:event('cut-bottle')
    }
  },
  driving: {
    title:'Car interior and engine recordings',
    events:{
      open:event('game-car-door-door-opening'), sit:event('field-car-seat-movement-154757',180),
      slam:event('field-car-door-slam-424031'), stall:event('field-car-not-starting-216531',230,1),
      start:event('field-car-starting-and-idling-126036',500,1,-6), idle:event('field-engine-idle-385929',400,1,-7),
      revLow:event('field-engine-low-rev-385930',320,1,-7), revMid:event('field-engine-medium-rev-385931',320,1,-6),
      reverse:event('field-car-reverse-longer-369058',350,1,-6), wipers:event('field-car-wipers-interior-237381',420,1,-6),
      horn:event('field-car-sharp-horn-17124',125,1,-6), brake:event('field-braking-car-348318',240,1), crash:event('cut-car-crash',170)
    }
  },
  announcer: {
    title:'English countdown, rounds and results',
    events:{
      ready:announce('ready'), set:announce('set'), three:announce('3'), two:announce('2'),
      one:announce('1'), go:announce('go'), round:announce('round'), last:announce('final-round'),
      hurry:announce('hurry-up'), time:announce('time-over'), win:announce('you-win'),
      lose:announce('you-lose'), tie:announce('its-a-tie'), levelUp:announce('level-up'),
      best:announce('new-highscore'), over:announce('game-over')
    }
  },
  cartoon: {
    title:'Playful pops, appearances and reactions',
    events:{
      pop:motion('cartoon-pop'), balloon:motion('cartoon-balloon-pop'), squeak:motion('popping-squeak'),
      cork:motion('pop-lip-cork'), appear:motion('cartoon-pop-up-appearance'), zip:motion('cute-pop-up-zip'),
      wink:motion('cartoon-wink-sparkle'), approve:motion('cute-ui-confirm'), cancel:motion('cartoon-ui-cancel'),
      rewind:motion('vinyl-rewind'), scratch:motion('vinyl-scratch')
    }
  },
  cycling: {
    title:'Bicycle mechanics, road and bells',
    events:{
      bell:event(['field-bicycle-bell-206081','field-bike-bell-415298'],170,2,-5),
      spokes:event('field-bicycle-spokes-188035'), pedal:event('field-bike-pedal-267913'),
      chain:event('field-bike-chain-156193'), shift:event('field-bike-gear-shift-267910'), click:event('field-bike-click-378211'),
      gravel:event('field-bicycle-gravel-17923',280,1,-6), ride:event('field-bike-ride-378907',300,1,-5),
      leave:event('field-bike-ride-leave-378906',300,1,-5), crash:event('field-bike-wreck-78483',420)
    }
  },
  cards: {
    title:'Tabletop cards, chips and coins',
    events:{
      open:cards('cards-pack-open','2'), draw:cards('cards-pack-take-out','1 2'), fan:cards('card-fan','1'),
      deal:cards('card-slide','2 3 4 5 6 8'), place:cards('card-place','2 4'), discard:cards('card-shove','1 2 3 4'),
      handle:cards('chips-handle','1 2 3 4'), bet:cards('chip-lay','1'), collect:cards('chips-collide','2 4'),
      flip:event('game-equipment-coin-flip-01'), payout:event(series('rez-coins-take-',4))
    }
  },
  horror: {
    title:'Horror and suspense',
    events:{
      night:bed('woodland'), wind:bed('canopy'), hum:bed('reactor'),
      knock:event('field-door-knocking-angry-194365',500),
      creak:event(cut('hinge',4),350), slam:event('field-back-door-slam-421478',270),
      zombie:event(takes('game-zombies-zombie-','1 10 11'),240,3),
      creature:event(takes('game-creature-two-roar-','04 05 06'),350,2),
      scare:fx('trailer',450), tension:event('motion-glassy-tension-riser',320,1,-5)
    }
  }
};

export function createKits(entries) {
  const index = new Map();
  for (const [id, { title, events }] of Object.entries(kits)) {
    const ids = [...new Set(Object.values(events).flatMap(e => e.ids))];
    if (!ids.length || ids.length > 50) throw new Error('Invalid kit size: ' + id);
    for (const key of ids) {
      const sound = entries.get(key)?.sound;
      if (!sound || sound.license !== 'CC0-1.0') throw new Error('Missing CC0 take: ' + key);
    }
    index.set(id,{ id, title, ids, events });
  }
  return {
    list() {
      return { kits:[...index.values()].map(({id,title,events,ids}) =>
        ({id,title,events:Object.keys(events),sounds:ids.length,license:'CC0-1.0'})) };
    },
    get(id) {
      if (!index.has(id)) throw new Error('Unknown sound kit. Use kits to list the available IDs.');
      return structuredClone(index.get(id));
    }
  };
}

export function mapEvents(kit, records) {
  const byId = new Map(records.map(({source,file}) => [source.id, {
    id:source.id, file, durationMs:source.durationMs, loop:source.loop === true,
    ...(source.syncMs != null ? {syncMs:source.syncMs} : {})
  }]));
  return Object.fromEntries(Object.entries(kit.events).map(([key, { ids,...rules }]) => [
    key,{ ...rules, takes:ids.map(id => byId.get(id)) }
  ]));
}
