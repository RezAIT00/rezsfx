import {createPicker} from '../picker.mjs';
import {pcm16} from '../convert.mjs';
import {decodePcm16} from '../mix.mjs';

// Shared decisions for offline rehearsals and Web Audio. Keep this function
// self-contained because the browser exporter embeds it in rezsfx.js.
export function createPerformance(events,picker,seed=1){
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
}

// Rehearse the actual event spacing. This renders an effects stem without
// adding music or inferring explosions and hits from an empty stretch.
export function rehearse(events,audio,timeline){
  const schedule=createPerformance(events,createPicker,71);
  const sampleRate=48000,n=Math.ceil(timeline.duration*sampleRate);
  const channels=[new Float32Array(n),new Float32Array(n)];
  const buffers=new Map(),counts=Object.create(null),skipped=Object.create(null),triggers=[];
  let work=0;
  for(const action of [...timeline.events].sort((a,b)=>a.t-b.t)){
    if(action.t>=timeline.duration)throw Error('Event time outside rehearsal duration');
    const decision=schedule(action.name,action.t*1000,action);
    if(decision.skip){
      const reason=decision.skip;
      skipped[reason]=(skipped[reason]??0)+1;
      continue;
    }
    const {take,id,pan,rate,gain,cutoff}=decision;
    if(!buffers.has(take.file))buffers.set(take.file,decodePcm16(audio.get(take.file)));
    const clip=buffers.get(take.file);
    const start=Math.round(action.t*sampleRate);
    const len=Math.min(n-start,Math.floor((clip.samplesDecoded-1)/rate));
    work+=len;
    if(work>48_000*600)throw Error('Rehearsal too dense. Split the recording into shorter scenes.');
    const a=cutoff>=19900?1:1-Math.exp(-2*Math.PI*cutoff/sampleRate);
    let left=0,right=0;
    const [L,R]=clip.channelData;
    const theta=Math.abs(pan)*Math.PI/2;
    const hold=Math.cos(theta),send=Math.sin(theta);
    for(let i=0;i<len;i++){
      const t=i*rate,k=Math.floor(t),f=t-k;
      left+=a*(L[k]*(1-f)+L[k+1]*f-left);
      right+=a*(R[k]*(1-f)+R[k+1]*f-right);
      const v=gain*Math.min(1,(n-start-i)/720);
      channels[0][start+i]+=v*(pan>0?left*hold:left+right*send);
      channels[1][start+i]+=v*(pan<0?right*hold:right+left*send);
    }
    counts[id]=(counts[id]??0)+1;
    triggers.push({t:action.t,id,file:take.file,gain,pan,rate,cutoff});
  }
  let peak=0;
  for(const ch of channels)for(const x of ch)peak=Math.max(peak,Math.abs(x));
  if(!Number.isFinite(peak)||peak<.0001)throw Error('No audible timeline matches. Check --dry-run and map the logged event names with --spec.');
  const scale=Math.min(1,.85/peak);
  for(const ch of channels)for(let i=0;i<n;i++)ch[i]*=scale;
  return {data:pcm16({sampleRate,channelData:channels,samplesDecoded:n}),durationMs:n/48,
    played:triggers.length,counts,skipped,trimDb:20*Math.log10(scale),triggers};
}
