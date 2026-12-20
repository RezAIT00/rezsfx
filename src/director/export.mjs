import {readFile,realpath} from 'node:fs/promises';
import {basename,dirname,join} from 'node:path';
import {pcm16} from '../convert.mjs';
import {creditsFor} from '../credits.mjs';
import {sha} from '../engine.mjs';
import {decodePcm16,mixLayers} from '../mix.mjs';
import {directoryFor,newFiles} from '../storage.mjs';
import {planAudio} from './plan.mjs';
import {player} from './runtime.mjs';
import {rehearse} from './performance.mjs';

// Overlap the tail with the head and rotate the start past that overlap.
// The new last and first frames are adjacent in the original recording.
function crossfade(bytes){
  const audio=decodePcm16(bytes);
  const n=Math.min(16800,Math.floor(audio.samplesDecoded/4));
  if(n<48)throw Error('Loop is too short');
  const end=audio.samplesDecoded-n;
  for(const ch of audio.channelData){
    for(let i=0;i<n;i++){
      const a=i/(n-1);
      ch[end+i]=ch[end+i]*Math.cos(a*Math.PI/2)+ch[i]*Math.sin(a*Math.PI/2);
    }
  }
  audio.channelData=audio.channelData.map(c=>c.subarray(n));
  audio.samplesDecoded=end;
  return {data:pcm16(audio),crossfadeFrames:n};
}

// Match the strongest 80 ms of each layered take. Full-clip RMS would
// boost long, quiet tails at the expense of the next shot's attack.
function balanceTake(out){
  const audio=decodePcm16(out.data);
  let peak=0,loudest=0;
  const window=Math.min(audio.samplesDecoded,3840);
  for(let start=0;start+window<=audio.samplesDecoded;start+=960){
    let energy=0;
    for(const channel of audio.channelData){
      for(let i=start;i<start+window;i++)energy+=channel[i]**2;
    }
    loudest=Math.max(loudest,Math.sqrt(energy/(window*2)));
  }
  for(const channel of audio.channelData)for(const x of channel)peak=Math.max(peak,Math.abs(x));
  if(!peak||!loudest)return 0;
  const scale=Math.min(.86/peak,1.7,Math.max(.32,.17/loudest));
  for(const channel of audio.channelData)for(let i=0;i<channel.length;i++)channel[i]*=scale;
  out.data=pcm16(audio);
  return 20*Math.log10(scale);
}

async function render(plan,api){
  const audio=new Map(),sources=new Map();
  const events=Object.create(null);
  let bytes=0;
  for(const [i,cue] of plan.cues.entries()){
    const {name,gainDb,minGapMs,voices,loop}=cue;
    const takes=[];
    for(let j=0;j<cue.count;j++){
      const input=cue.layers.map(l=>l.variants[j%l.variants.length]);
      for(const {id} of input)if(!sources.has(id))sources.set(id,await api.info(id));
      const {layers,trimDb,data}=await mixLayers(input,api.audio);
      const natural=input.length===1&&sources.get(input[0].id).loop&&
        !input[0].startMs&&!input[0].atMs&&!input[0].speed&&input[0].lengthMs>=sources.get(input[0].id).durationMs;
      const out=loop&&!natural?crossfade(data):{data,crossfadeFrames:0};
      const balanceDb=cue.origin!=='override'&&['weapon','impact','distant'].includes(cue.role)?balanceTake(out):0;
      bytes+=out.data.length;
      if(bytes>64*1024*1024)throw Error('Scene exceeds 64 MiB of PCM. Use shorter layers or fewer events.');
      const id='cue-'+(i+1)+'-'+(j+1),file=id+'.wav';
      audio.set(file,out.data);
      takes.push({id,file,durationMs:(out.data.length-44)/192,loop,sha256:sha(out.data),
        layers,trimDb,balanceDb,crossfadeFrames:out.crossfadeFrames});
    }
    const auto=loop&&!plan.hooks.some(h=>h.name===name);
    const vary=!loop&&!cue.layers.some(l=>/^(ui|music|soundtrack|notifications|announcer|percussion)\./.test(l.source));
    events[name]={minGapMs,voices,gainDb,loop,auto,vary,takes,surfaces:cue.surfaces,
      routes:cue.routes,role:cue.role,onlyOn:/^warp[:.-]tunnel$/i.test(name)};
  }
  return {events,audio,sources:[...sources.values()]};
}

async function preview(events,audio){
  const all=Object.values(events);
  const beds=all.filter(e=>e.loop).slice(0,5);
  const hits=all.filter(e=>!e.loop).slice(0,16-beds.length);
  const score=[];
  let at=550;
  for(const e of hits){
    const take=e.takes[0];
    score.push({id:take.file,atMs:at,gainDb:e.gainDb,lengthMs:Math.min(4000,29000-at),fadeOutMs:90});
    at+=Math.round(Math.max(850,Math.min(1540,take.durationMs+320)));
  }
  const lengthMs=Math.max(7000,at+1500);
  for(const e of beds)score.unshift({id:e.takes[0].file,gainDb:e.gainDb,fadeInMs:320,fadeOutMs:700,lengthMs});
  const mix=await mixLayers(score,id=>{
    const data=audio.get(id);
    if(!beds.some(e=>e.takes[0].file===id)||data.length>=lengthMs*192+44)return data;
    const pcm=decodePcm16(data);
    pcm.samplesDecoded=lengthMs*48;
    pcm.channelData=pcm.channelData.map(ch=>{
      const channel=new Float32Array(pcm.samplesDecoded);
      for(let i=0;i<channel.length;i+=ch.length)channel.set(ch.subarray(0,channel.length-i),i);
      return channel;
    });
    return pcm16(pcm);
  });
  return mix;
}

function waveform(data){
  const peaks=new Array(200).fill(0),samples=(data.length-44)/2;
  for(let i=0;i<samples;i++){
    const index=Math.floor(i*peaks.length/samples);
    peaks[index]=Math.max(peaks[index],Math.abs(data.readInt16LE(44+i*2))/32768);
  }
  return peaks;
}

async function makePage(plan,mix,takes){
  const template=await readFile(new URL('./audition.html',import.meta.url),'utf8');
  const cues=plan.cues.map(({name,count,loop,layers})=>{
    const hook=plan.hooks.find(h=>h.name===name);
    return {name,count,loop,layers:layers.map(l=>l.source),where:hook?hook.file+':'+hook.line:''};
  });
  const json=JSON.stringify({cues,style:plan.style,takes,hooks:plan.hooks.length,bankOnly:plan.bankOnly,
    played:mix.played,logged:plan.timeline?.events,peaks:waveform(mix.data),duration:mix.durationMs/1000});
  const page=plan.timeline?template.replaceAll('preview.wav','rehearsal.wav'):template;
  return page.replace('__DATA__',()=>json.replaceAll('<','\\u003c'));
}

export async function exportAudioScene(api,options,sample){
  const {plan,copies,timeline}=await planAudio(api,options,sample);
  if(!plan.cues.length)throw Error('No audio cues. Run auto in a game project, pass --entry src/main.ts, or try auto --scene-only "spaceship".');
  const {events,audio,sources}=await render(plan,api);
  const run=timeline?rehearse(events,audio,timeline):null;
  const mix=await preview(events,audio);
  const {data,...previewInfo}=mix;
  const page=await makePage(plan,run??mix,audio.size);
  const record={schema:1,kit:'director',events,plan,sources,
    preview:{...previewInfo,file:'preview.wav',sha256:sha(data)}};
  if(run){
    const {data:bytes,...meta}=run;
    record.rehearsal={...meta,file:'rehearsal.wav',sha256:sha(bytes)};
  }
  const directory=await directoryFor(api.root,plan.folder);
  const root=await realpath(api.root);
  // Nest exclusive writers so a conflict on any companion file also rolls
  // back the siblings, rendered assets and manifest created by this run.
  async function writeCopy(i){
    if(i===copies.length)return;
    const {file,text}=copies[i];
    const dir=dirname(file)==='.'?root:await directoryFor(root,dirname(file));
    return newFiles(dir,async add=>{
      await add(basename(file),text);
      await writeCopy(i+1);
    });
  }
  return newFiles(directory,async add=>{
    const manifest=await add('scene.json',JSON.stringify(record,null,2)+'\n');
    const credits=await add('credits.txt','Rez SFX / edited, layered and resampled to stereo PCM. See scene.json for edits and sources.\n\n'+creditsFor(sources));
    for(const [file,bytes] of audio)await add(file,bytes);
    const runtime=await add('rezsfx.js',player(events,audio));
    const preview=await add('preview.wav',data);
    const rehearsal=run?{path:await add('rehearsal.wav',run.data),played:run.played,skipped:run.skipped}:undefined;
    const audition=await add('audition.html',page);
    await writeCopy(0);
    const game=copies.find(c=>c.original===plan.entry)?.file;
    return {...plan,directory,manifest,credits,runtime,preview,audition,takes:audio.size,rehearsal,
      game:game?join(root,game):null};
  });
}
