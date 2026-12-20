;(function install(events,files,createPicker,createPerformance){
  const base=files?null:new URL('.',document.currentScript.src);
  const pick=createPerformance(events,createPicker,Math.floor(Math.random()*4294967296));
  const active=new Set(),buffers=new Map(),pending=new Map();
  const skipped=Object.create(null);
  let ctx,master,bedBus,limiter,listener,muted=false,paused=false,started=false;
  let lastError=null,played=0,last=null;
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
  function issue(error){lastError=String(error?.message??error);console.warn('Rez SFX',lastError)}
  function volume(){
    if(master)master.gain.setTargetAtTime(muted?0:.86,ctx.currentTime,.012);
  }
  function visibility(){
    if(!ctx)return;
    if(paused||document.hidden)ctx.suspend().catch(issue);
    else ctx.resume().catch(issue);
  }
  function start(){
    if(paused||document.hidden)return;
    try{
      if(!ctx){
        ctx=new AudioContext({latencyHint:'interactive'});
        master=ctx.createGain();
        bedBus=ctx.createGain();bedBus.connect(master);
        master.gain.value=muted?0:.86;
        limiter=ctx.createDynamicsCompressor();
        limiter.threshold.value=-9;limiter.knee.value=7;limiter.ratio.value=8;
        limiter.attack.value=.003;limiter.release.value=.18;
        master.connect(limiter).connect(ctx.destination);
      }
      if(ctx.state!=='running')ctx.resume().catch(issue);
      if(started)return;
      started=true;
      for(const [id,event] of Object.entries(events))if(event.auto)play(id);
    }catch(e){issue(e)}
  }
  function unlock(){if(!ctx||ctx.state!=='running')start()}
  function load(file){
    if(!buffers.has(file)){
      if(base){
        const request=fetch(new URL(file,base)).then(response=>{
          if(!response.ok)throw Error('Unable to load '+file+' ('+response.status+')');
          return response.arrayBuffer();
        }).then(bytes=>ctx.decodeAudioData(bytes)).catch(e=>{buffers.delete(file);throw e});
        buffers.set(file,request);
        return request;
      }
      const raw=atob(files[file]),bytes=new Uint8Array(raw.length);
      for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
      buffers.set(file,ctx.decodeAudioData(bytes.buffer));
      delete files[file];
    }
    return buffers.get(file);
  }
  function play(id,data){
    try{
      if(!Object.hasOwn(events,id)||paused||document.hidden)return;
      if(!started){
        if(!navigator.userActivation?.isActive)return;
        start();if(!started)return;
      }
      if(events[id].loop&&(pending.has(id)||[...active].some(a=>a.id===id)))return;
      const now=ctx.currentTime;
      const decision=pick(id,now*1000,data,listener,document.querySelector('canvas')?.width||window.innerWidth);
      if(decision.skip){skipped[decision.skip]=(skipped[decision.skip]??0)+1;return}
      id=decision.id;
      const {pan,gain:volume,take,rate,cutoff,priority}=decision;
      const token={};
      if(!pending.has(id))pending.set(id,new Set());
      pending.get(id).add(token);
      const remove=()=>{
        const set=pending.get(id);
        if(!set?.delete(token))return false;
        if(!set.size)pending.delete(id);
        return true;
      };
      load(take.file).then(buffer=>{
        if(!remove())return;
        const src=ctx.createBufferSource(),level=ctx.createGain(),stereo=ctx.createStereoPanner();
        src.buffer=buffer;src.loop=take.loop;

        if(take.loop){
          level.gain.value=0;
          level.gain.linearRampToValueAtTime(volume,ctx.currentTime+.35);
        }else{
          level.gain.value=volume;
          src.playbackRate.value=rate;
          if(priority){
            const t=ctx.currentTime;
            bedBus.gain.cancelScheduledValues(t);
            bedBus.gain.setTargetAtTime(.58,t,.012);
            bedBus.gain.setTargetAtTime(1,t+.11,.18);
          }
        }
        stereo.pan.value=pan;
        if(cutoff<19900){
          const eq=ctx.createBiquadFilter();eq.type='lowpass';eq.frequency.value=cutoff;eq.Q.value=-3;
          src.connect(eq).connect(stereo);
        }else src.connect(stereo);
        stereo.connect(level).connect(take.loop?bedBus:master);
        const voice={id,src,level};
        src.onended=()=>{active.delete(voice);src.disconnect();level.disconnect();stereo.disconnect()};
        src.start();active.add(voice);
        played++;last={id,file:take.file,pan,volume,rate,cutoff,loop:take.loop};
        window.dispatchEvent(new CustomEvent('rezsfx:play',{detail:{...last}}));
      }).catch(e=>{remove();issue(e)});
    }catch(e){issue(e)}
  }
  function stop(id){
    if(id===undefined)pending.clear();else pending.delete(id);
    for(const voice of active){
      if(id!==undefined&&voice.id!==id)continue;
      active.delete(voice);
      voice.level.gain.cancelScheduledValues(ctx.currentTime);
      voice.level.gain.setTargetAtTime(0,ctx.currentTime,.012);
      voice.src.stop(ctx.currentTime+.065);
    }
    pick.reset(id);
  }
  const controls={
    start,play,stop,tap:(id,payload)=>{play(id,payload);return payload},
    setListener(x,y=0,z=0,range=10){
      listener=[x,y,z,range].every(Number.isFinite)&&range>0?{x,y,z,range}:null;
    },
    mute(value=true){muted=!!value;volume()},
    pause(){paused=true;visibility()},
    resume(){paused=false;start();visibility()},
    stats:()=>({state:ctx?.state??'locked',played,last,lastError,muted,paused,skipped:{...skipped},
      active:[...active].map(a=>a.id),pending:[...pending.keys()]})
  };
  window.RezSFX=controls;
  for(const name of ['keydown','pointerdown','touchend','click'])window.addEventListener(name,unlock,{capture:true,passive:true});
  document.addEventListener('visibilitychange',visibility);
})({"door:knock":{"minGapMs":75,"voices":3,"gainDb":-2,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-1-1","file":"cue-1-1.wav","durationMs":311,"loop":false,"sha256":"7d10d18c85292cb6006b44b54008fa7ebcb7133e010a6c34f0568e1b887c522a","layers":[{"id":"cut-knock-1","atMs":0,"startMs":10,"lengthMs":6000,"gainDb":2.9,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-1-2","file":"cue-1-2.wav","durationMs":357.0208333333333,"loop":false,"sha256":"1b4426a7c9a1bfa4fa32f2166c18b21b161a5eca9fa4635e9e0b1d28abfa2649","layers":[{"id":"cut-knock-2","atMs":0,"startMs":9,"lengthMs":6000,"gainDb":2.6,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-1-3","file":"cue-1-3.wav","durationMs":338.0208333333333,"loop":false,"sha256":"84121c7700c7158e61409ece5ad6266d2d539d741365b205a81eae5d6ef6dc19","layers":[{"id":"cut-knock-3","atMs":0,"startMs":7,"lengthMs":6000,"gainDb":3.7,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-1-4","file":"cue-1-4.wav","durationMs":316,"loop":false,"sha256":"a43c4c5e34838aac801d0ca9edc147d0fbb0f53ae70ac6bc1b11bf5aa2b7ac29","layers":[{"id":"cut-knock-4","atMs":0,"startMs":15,"lengthMs":6000,"gainDb":3.4,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"openDoor":{"minGapMs":265,"voices":3,"gainDb":-2,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-2-1","file":"cue-2-1.wav","durationMs":1300,"loop":false,"sha256":"06bb0732bd108662f7d382da036cddbd15340e326d17bf684af023ced3d2598c","layers":[{"id":"cut-hinge-1","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-2.5,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"rez-lock-release-1","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":1.13,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-2-2","file":"cue-2-2.wav","durationMs":2048.0208333333335,"loop":false,"sha256":"9a1f0273ae17f518ae2814aa7f9cf1d107354ca45625696fd019b7dbb72ca959","layers":[{"id":"cut-hinge-2","atMs":0,"startMs":4,"lengthMs":6000,"gainDb":-2.2,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"rez-lock-release-2","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":1.13,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-2-3","file":"cue-2-3.wav","durationMs":2250,"loop":false,"sha256":"3d46593e3e91013266839b40329c426991e83885cc3aa9f2b54ad77f67f11d34","layers":[{"id":"cut-hinge-3","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":0.3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"rez-lock-release-3","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":1.13,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-2-4","file":"cue-2-4.wav","durationMs":1644,"loop":false,"sha256":"3f163c68108d58d39c6818c5af4b3fa49ade51e769c4741c49662a05114fb1de","layers":[{"id":"cut-hinge-4","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"rez-lock-release-1","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":1.13,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"step":{"minGapMs":95,"voices":4,"gainDb":-4,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-3-1","file":"cue-3-1.wav","durationMs":273,"loop":false,"sha256":"304f0ec36184ec495ccb13bbb90d5bb9a3793b722216eb96226a9b82285b148a","layers":[{"id":"rez-boot-wood-1","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":3.3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-3-2","file":"cue-3-2.wav","durationMs":283,"loop":false,"sha256":"1876a609cade313e5e41a729034ea4179257074ba447935d582904beba886855","layers":[{"id":"rez-boot-wood-2","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":3.4,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-3-3","file":"cue-3-3.wav","durationMs":275,"loop":false,"sha256":"3a3717d7586a6a424b69b9dfa6fe81e353ea5b5fef58e62abb6b808218729b2c","layers":[{"id":"rez-boot-wood-3","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":3.8,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-3-4","file":"cue-3-4.wav","durationMs":287.7083333333333,"loop":false,"sha256":"51222b5d6816f13a85d88e5cc300e7e74cc15d1b0bfe0237a78f3be4079acaba","layers":[{"id":"rez-boot-wood-4","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":3.8,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"pullChair":{"minGapMs":80,"voices":3,"gainDb":-3,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-4-1","file":"cue-4-1.wav","durationMs":1250,"loop":false,"sha256":"ef3e1c7db19445e155c475d73aa7bb28745a7dd2c659331c69c6fa25b472a7bb","layers":[{"id":"game-arsenal-sword-table-leg-scrape-01","atMs":0,"startMs":89,"lengthMs":1250,"gainDb":0,"pan":0,"speed":1.12,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-000","atMs":812,"startMs":0,"lengthMs":6000,"gainDb":-10,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":-0.728,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-4-2","file":"cue-4-2.wav","durationMs":1250,"loop":false,"sha256":"3243e7bf94fd0b2dec1cc4f3c2e73139522b8feb2e2241af3d1106add9fc1dec","layers":[{"id":"game-arsenal-sword-table-leg-scrape-01","atMs":0,"startMs":89,"lengthMs":1250,"gainDb":0,"pan":0,"speed":1.12,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-001","atMs":812,"startMs":0,"lengthMs":6000,"gainDb":-10,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":-0.728,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-4-3","file":"cue-4-3.wav","durationMs":1250,"loop":false,"sha256":"5393619b5ba6ce0d6f5ec0f1a1583c25b0524005b1540b84bcdfb0a27cf648f7","layers":[{"id":"game-arsenal-sword-table-leg-scrape-01","atMs":0,"startMs":89,"lengthMs":1250,"gainDb":0,"pan":0,"speed":1.12,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-002","atMs":812,"startMs":0,"lengthMs":6000,"gainDb":-10,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":-0.728,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-4-4","file":"cue-4-4.wav","durationMs":1250,"loop":false,"sha256":"343896cbd7bc9b2c5752fd499bdab672e7da40f4b723f9227e806d40ff757e77","layers":[{"id":"game-arsenal-sword-table-leg-scrape-01","atMs":0,"startMs":89,"lengthMs":1250,"gainDb":0,"pan":0,"speed":1.12,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-003","atMs":812,"startMs":0,"lengthMs":6000,"gainDb":-10,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":-0.728,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"payCoin":{"minGapMs":80,"voices":2,"gainDb":-4,"loop":false,"auto":false,"vary":false,"takes":[{"id":"cue-5-1","file":"cue-5-1.wav","durationMs":630.4791666666666,"loop":false,"sha256":"5af2a30bed781ffacf8f6e58274979d3a56c52004df6248e8062844d38a2cc74","layers":[{"id":"orbit-loot","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-1,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"laugh":{"minGapMs":300,"voices":1,"gainDb":-2,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-6-1","file":"cue-6-1.wav","durationMs":1698.0208333333333,"loop":false,"sha256":"1bd08f43d41f3a1f358cdfad395819b89e2ed4dd07ea84d312179dc2ab3f659f","layers":[{"id":"cut-laugh-1","atMs":0,"startMs":22,"lengthMs":6000,"gainDb":2.5,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-6-2","file":"cue-6-2.wav","durationMs":1170,"loop":false,"sha256":"7ba84aa70e3aad31a723bd5dffcd21078c716f1bcdaeabb9582d4bd06003aec6","layers":[{"id":"cut-laugh-2","atMs":0,"startMs":14,"lengthMs":6000,"gainDb":-2.3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"pourAle":{"minGapMs":80,"voices":3,"gainDb":-3,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-7-1","file":"cue-7-1.wav","durationMs":1463.2083333333333,"loop":false,"sha256":"63f6f08a585e52420031a2458cc265ea8924e98a2ac420b7b0806f87108cc9d2","layers":[{"id":"game-equipment-water-pour-01","atMs":0,"startMs":147,"lengthMs":6000,"gainDb":2.2,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35}],"trimDb":-3.853,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"setTankard":{"minGapMs":70,"voices":3,"gainDb":-2,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-8-1","file":"cue-8-1.wav","durationMs":724.625,"loop":false,"sha256":"339cc1d8f2005c3bb36df3fa5c67440942a120d140f2e28e9e362283aebbdb87","layers":[{"id":"game-kenney-impact-impact-wood-heavy-000","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-glass-medium-000","atMs":28,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":0.78,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-8-2","file":"cue-8-2.wav","durationMs":724.625,"loop":false,"sha256":"c7aa411e0bb0f704ebbbda7628504980479640ebd751b2986a40109d7d86bf69","layers":[{"id":"game-kenney-impact-impact-wood-heavy-001","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-glass-medium-001","atMs":28,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":0.78,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-8-3","file":"cue-8-3.wav","durationMs":724.625,"loop":false,"sha256":"d970af5ddde265642183599b211f8e7a503dc0fdf49204dd616f2c2f4b4fc89a","layers":[{"id":"game-kenney-impact-impact-wood-heavy-002","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-glass-medium-002","atMs":28,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":0.78,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-8-4","file":"cue-8-4.wav","durationMs":724.625,"loop":false,"sha256":"5e16b96783a422f8aa30867f67221fd32882d590f133f809e43dd085475555d7","layers":[{"id":"game-kenney-impact-impact-wood-heavy-003","atMs":0,"startMs":0,"lengthMs":6000,"gainDb":-3,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-glass-medium-003","atMs":28,"startMs":0,"lengthMs":6000,"gainDb":-6,"pan":0,"speed":0.78,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"closeDoor":{"minGapMs":170,"voices":3,"gainDb":-2,"loop":false,"auto":false,"vary":true,"takes":[{"id":"cue-9-1","file":"cue-9-1.wav","durationMs":1053.7916666666667,"loop":false,"sha256":"c8b7de2c8b51ca40cbfe0b23bd701e2136f05f20f5018de6f00bbc301a880b7b","layers":[{"id":"field-door-close-harsh-near-406595","atMs":0,"startMs":25,"lengthMs":6000,"gainDb":-1.8,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-000","atMs":80,"startMs":0,"lengthMs":6000,"gainDb":-9,"pan":0,"speed":0.85,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-9-2","file":"cue-9-2.wav","durationMs":1053.7916666666667,"loop":false,"sha256":"4e3d1bbfd1dc9c5ac2b664a79f84beb84043c391b7147e1443e707e122d380b1","layers":[{"id":"field-door-close-harsh-near-406595","atMs":0,"startMs":25,"lengthMs":6000,"gainDb":-1.8,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-001","atMs":80,"startMs":0,"lengthMs":6000,"gainDb":-9,"pan":0,"speed":0.85,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-9-3","file":"cue-9-3.wav","durationMs":1053.7916666666667,"loop":false,"sha256":"97e4ea65fc1982d90a179c15bbe2c5221193ddba1dccd6546ca7035757e1ef3b","layers":[{"id":"field-door-close-harsh-near-406595","atMs":0,"startMs":25,"lengthMs":6000,"gainDb":-1.8,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-002","atMs":80,"startMs":0,"lengthMs":6000,"gainDb":-9,"pan":0,"speed":0.85,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0},{"id":"cue-9-4","file":"cue-9-4.wav","durationMs":1053.7916666666667,"loop":false,"sha256":"0ea080b4e59133802a10c951f16dd517e7d74abbdcebd7c535af4cb9fe730510","layers":[{"id":"field-door-close-harsh-near-406595","atMs":0,"startMs":25,"lengthMs":6000,"gainDb":-1.8,"pan":0,"speed":1,"fadeInMs":1,"fadeOutMs":35},{"id":"game-kenney-impact-impact-wood-heavy-003","atMs":80,"startMs":0,"lengthMs":6000,"gainDb":-9,"pan":0,"speed":0.85,"fadeInMs":1,"fadeOutMs":35}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"effect","onlyOn":false},"roomTone":{"minGapMs":700,"voices":1,"gainDb":-15,"loop":true,"auto":true,"vary":false,"takes":[{"id":"cue-10-1","file":"cue-10-1.wav","durationMs":18483.375,"loop":true,"sha256":"c369a0f0b955b8bae27552ccf486a8e0390ec4eccf6beea89c6cd0415d888c30","layers":[{"id":"field-restaurant-crowd-at-lunch-174229","atMs":0,"startMs":0,"lengthMs":20000,"gainDb":0,"pan":0.12,"speed":1,"fadeInMs":0,"fadeOutMs":0}],"trimDb":0,"balanceDb":0,"crossfadeFrames":16800}],"role":"bed","onlyOn":false},"hearth":{"minGapMs":0,"voices":1,"gainDb":-8,"loop":true,"auto":true,"vary":false,"takes":[{"id":"cue-11-1","file":"cue-11-1.wav","durationMs":12000,"loop":true,"sha256":"e4ed26b86180d870e3106fe9d773878677602573f4bb0f56fccc34530f03c7a5","layers":[{"id":"orbit-camp","atMs":0,"startMs":0,"lengthMs":20000,"gainDb":0,"pan":-0.46,"speed":1,"fadeInMs":0,"fadeOutMs":0}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"bed","onlyOn":false},"rain":{"minGapMs":0,"voices":1,"gainDb":-12,"loop":true,"auto":true,"vary":false,"takes":[{"id":"cue-12-1","file":"cue-12-1.wav","durationMs":12000,"loop":true,"sha256":"9c2619a164e339d71f9d9bcf80a5124f4774fff3a4a8588608e75f24757da7ae","layers":[{"id":"orbit-rain","atMs":0,"startMs":0,"lengthMs":20000,"gainDb":0,"pan":0.35,"speed":1,"fadeInMs":0,"fadeOutMs":0}],"trimDb":0,"balanceDb":0,"crossfadeFrames":0}],"role":"bed","onlyOn":false}},null,function createPicker(bank, seed = 1) {
  const states = new Map();
  let lastTime = -Infinity;
  function nextInt(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }

  function trigger(id, ms) {
    if (!Object.hasOwn(bank, id)) throw new Error('No sound for ' + id);
    if (!Number.isFinite(ms) || ms < 0 || ms < lastTime) throw new Error('Invalid event time');
    lastTime = ms;
    const { minGapMs, voices, takes } = bank[id];
    if (!states.has(id)) states.set(id, { last: -Infinity, live: [], bag: [] });
    const s = states.get(id);
    if (ms - s.last < minGapMs) return { skip: 'cooldown' };
    s.live = s.live.filter(end => end > ms);
    if (s.live.length >= voices) return { skip: 'voice limit' };
    if (!s.bag.length) {
      s.bag = takes.slice();
      for (let i = s.bag.length - 1; i > 0; --i) {
        const j = nextInt(i + 1);
        [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]];
      }
      // Guard the boundary between two shuffles as well.
      if (s.bag.length > 1 && s.bag.at(-1) === s.previous) {
        s.bag.unshift(s.bag.pop());
      }
    }
    const take = s.bag.pop();
    s.previous = take;
    s.last = ms;
    s.live.push(ms + take.durationMs);
    return take;
  }
  // Stopping a looping voice frees its slot immediately. Preserve the
  // shuffle order so the next trigger can still avoid the previous take.
  trigger.reset = id => {
    for (const [key,state] of states) {
      if (id !== undefined && key !== id) continue;
      state.live = [];
      state.last = -Infinity;
    }
  };
  return trigger;
},function createPerformance(events,picker,seed=1){
  const pick=picker(events,seed);
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const recent=new Map();
  let live=[];
  let duckUntil=0;
  function trigger(name,ms,data={},listener,width){
    if(!Object.hasOwn(events,name))return {skip:'unmapped'};
    const p=data?.detail??data??{};
    const event=events[name];
    const remote=p.enemy===true||(typeof p.owner==='string'&&p.owner!=='player'&&p.owner!=='local');
    const group=p.group==='secondary'?'secondary':remote?'enemy':p.weapon==='plasma'?'plasma':'';
    const material=typeof p.surface==='string'?p.surface.toLowerCase():'';
    const id=event.surfaces&&Object.hasOwn(event.surfaces,material)?event.surfaces[material]:event.routes?.[group]??name;
    const evt=events[id];
    if(evt.onlyOn&&p.on===false)return {skip:'inactive'};
    const pov=p.rel;
    const pos=p.position??p.pos??p;
    const [x,y,z]=Array.isArray(pos)?pos:[pos.x,pos.y,pos.z];
    let pan=0,distance=0,behind=false;
    if(Array.isArray(pov)&&pov.length===3&&pov.every(Number.isFinite)){
      const dist=Math.hypot(...pov);
      pan=.92*pov[0]/Math.max(1,dist);
      distance=dist/1000;
      behind=pov[2]>0;
    }else if(listener&&Number.isFinite(x)){
      const dx=x-listener.x;
      const dy=Number.isFinite(y)?y-listener.y:0;
      const dz=Number.isFinite(z)?z-listener.z:0;
      distance=Math.hypot(dx,dy,dz)/listener.range;
      pan=dx/listener.range;
    }else if(Number.isFinite(p.x)&&width>0&&!Number.isFinite(p.z))pan=p.x*2/width-1;
    if(Number.isFinite(p.pan))pan=p.pan;
    if(Number.isFinite(p.distance))distance=Math.max(0,p.distance);
    const force=[p.intensity,p.volume,p.force,p.gain].find(Number.isFinite)??1;
    if(force<=0)return {skip:'silent'};
    const attack=evt.role==='weapon'||evt.role==='distant';
    const distant=evt.role==='distant'||(attack&&remote);
    live=live.filter(v=>v.end>ms);
    if(!evt.loop&&live.length>=(distant?5:attack?8:16))return {skip:'mix budget'};
    const take=pick(id,ms);
    if(take.skip)return take;
    const prev=recent.get(id);
    // Accumulate energy over a burst and recover between bursts. Leave the
    // opening transient intact, then make space for incoming hits and UI.
    const density=prev?Math.exp(-(ms-prev.ms)/220)*(prev.density+1):0;
    recent.set(id,{ms,density});
    const overlap=live.filter(v=>v.id===id).length;
    const burst=attack?1/Math.sqrt(1+density*.6+overlap*.35):1/Math.sqrt(1+overlap*.36);
    const priority=evt.role==='impact';
    const emphasis=distant ? (ms<duckUntil ? .42 : .8) : (attack&&ms<duckUntil ? .78 : 1);
    if(priority)duckUntil=ms+215;
    const gain=10**(evt.gainDb/20)*burst*emphasis*clamp(force,0,1.35)/(1+distance*.8);
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const rate=evt.vary?1+(seed/4294967296-.5)*(attack ? .082 : .046):1;
    if(!evt.loop)live.push({id,end:ms+take.durationMs/rate});
    const cutoff=clamp((distant?13500:20500)/(1+distance*.72),1600,behind?5400:20000);
    return {id,take,gain,pan:clamp(pan,-1,1),rate,cutoff,priority};
  }
  trigger.reset=id=>{
    pick.reset(id);
    if(id===undefined){recent.clear();live=[];duckUntil=0}
    else {recent.delete(id);live=live.filter(v=>v.id!==id)}
  };
  return trigger;
});
