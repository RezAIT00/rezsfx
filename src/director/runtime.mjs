import {createPerformance} from './performance.mjs';
import {createPicker} from '../picker.mjs';

// Local exports embed PCM for offline use. The hosted demo can load its own
// WAVs on demand so its first frame doesn't wait for a multi-megabyte script.
function install(events,files,createPicker,createPerformance){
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
}

export function player(events,audio){
  const files=audio===null?null:Object.fromEntries([...audio].map(([file,bytes])=>[file,bytes.toString('base64')]));
  return ';('+install.toString()+')('+JSON.stringify(events)+','+JSON.stringify(files)+','+createPicker.toString()+','+createPerformance.toString()+');\n';
}
