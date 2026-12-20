'use strict';
const {tracks,cues,takes,variants,notes}=JSON.parse(document.getElementById('score').textContent);
const $=id=>document.getElementById(id);
const video=$('film'), seek=$('seek'), dialog=$('dialog');
video.controls=false;
const icon=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
const triangle=icon('M6 4l13 8-13 8z');
const stamp=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');

const elem=(tag,cls,txt)=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e};
const press=(btn,state)=>btn.setAttribute('aria-pressed',String(state));

const captions=document.createElement('track');
captions.kind='captions';captions.label='Full mix';captions.srclang='en';
captions.src='film.vtt';
video.append(captions);
captions.track.mode='hidden';
$('cc').onclick=()=>{
 const state=captions.track.mode!=='showing';
 captions.track.mode=state?'showing':'hidden';press($('cc'),state)
};
video.onerror=()=>$('err').textContent='This browser cannot play H.264 video. Open the file in a recent version of Chrome, Edge or Safari.';
let silence=false,ctx,playing=false,clock=0,timer=0,voices=[],intent=0;
let split=false, buffering=false;
const stems=()=>tracks.some(t=>t.muted||t.solo);
function route(){
 // Native AAC starts immediately. The music-free stems only load on a mix change.
 split=stems();
 video.muted=silence||split;
 if(!split){quiet();$('err').textContent='';return}
 if(!playing&&!buffering)return;
 const req=++intent;
 quiet();
 if(silence){$('err').textContent='';return}
 $('err').textContent='Loading sound layers…';
 audioReady().then(()=>{
   if(req!==intent)return;
   $('err').textContent='';startAtPicture();
 }).catch(()=>{if(req===intent)restoreMaster()})
}
function restoreMaster(){
 reset();
 $('err').textContent='Could not load the layers. Playing the full soundtrack. Try solo again to retry.'
}
function mix(){
 const solo=tracks.some(t=>t.solo);
 for(const t of tracks){
  const audible=!silence&&!t.muted&&(!solo||t.solo);
  press(t.m,t.muted);press(t.s,t.solo);
  t.row.classList.toggle('off',!audible);
  if(t.gain)t.gain.gain.setTargetAtTime(+audible,ctx.currentTime,.006);
 }
 $('reset').disabled=!silence&&!tracks.some(t=>t.solo||t.muted);
}
for(const t of tracks) {
 const row=t.row=elem('div','strip','');row.style.setProperty('--color',t.color);
 const wave=elem('button','wave','');
 wave.title='Seek on '+t.label+' waveform';wave.setAttribute('aria-label',wave.title);
 const path=t.wave.map((v,i)=>v?'M'+(i*2)+' '+(100-v)+'h1.6v'+(2*v)+'h-1.6z':'').join('');
 wave.innerHTML='<svg aria-hidden="true" viewBox="0 0 1200 200" preserveAspectRatio="none"><path d="'+path+'"/></svg>';
 t.cursor=elem("span","cursor","");wave.append(t.cursor);
 wave.onclick=e=>{const r=wave.getBoundingClientRect();jump(e.detail?(e.clientX-r.left)/r.width*80:t.first/1000)};
 const actions=elem('div','actions','');
 for(const [id,name] of [['m','Mute'],['s','Solo']]){
  const btn=t[id]=elem('button','',id.toUpperCase());btn.title=name+' '+t.label;btn.setAttribute('aria-label',btn.title);
  btn.onclick=()=>{
   if(silence)globalMute(false);
   if(id==='m'){t.muted=!t.muted;if(t.muted)t.solo=false}
   else {t.solo=!t.solo;if(t.solo)t.muted=false}
   mix();route()
  };
  actions.append(btn)
 }
 t.muted=t.solo=false;row.append(elem('span','label',t.label),wave,actions);$('channels').append(row)
}
function globalMute(state){
 silence=state;
 press($('mute'),silence);
 $('mute').innerHTML=icon('M3 9h4l5-4v14l-5-4H3z'+(silence?'M16 10l5 5m-5 0 5-5':'M15 8Q19 12 15 16M18 5Q25 12 18 19'));
 $('mute').title=(silence?'Restore audio':'Mute all')+' (M)';
}
$('mute').onclick=()=>{globalMute(!silence);mix();route()};
function reset(){globalMute(false);for(const t of tracks)t.muted=t.solo=false;mix();route()}
$('reset').onclick=reset;reset();
function context(){
 if(!ctx)ctx=new AudioContext({sampleRate:48000});
 return ctx.resume()
}
async function sound(url){
 const response=await fetch(url);
 if(!response.ok)throw Error('Could not load audio. Try again.');
 return ctx.decodeAudioData(await response.arrayBuffer())
}
async function audioReady(){
 await context();
 const selected=tracks.some(t=>t.solo);
 await Promise.all(tracks.filter(t=>!t.muted&&(!selected||t.solo)).map(async t=>{
  if(!t.buffer){
   t.request??=sound(t.audio).finally(()=>t.request=null);
   t.buffer=await t.request;
   if(!t.gain){t.gain=ctx.createGain();t.gain.connect(ctx.destination)}
  }
 }));
 mix()
}
function quiet(){for(const v of voices){v.stop();v.disconnect()}voices=[]}
function startAtPicture(){
 quiet();
 if(!split||silence||!playing||video.paused||video.seeking||video.ended||!ctx||video.readyState<3)return;
 const solo=tracks.some(t=>t.solo);
 const now=ctx.currentTime+.012, time=Math.min(80,video.currentTime+.012);
 clock=now-time;
 for(const t of tracks){

  if(!t.buffer||t.muted||(solo&&!t.solo))continue;
  const v=ctx.createBufferSource();v.buffer=t.buffer;v.connect(t.gain);v.start(now,time);voices.push(v)
 }
}
function ui(){
 const pos=video.currentTime||0;
 $('poster').hidden=playing||buffering||pos>0&&!video.ended;
 for(const t of tracks)t.cursor.style.transform='translate3d('+Math.min(pos*1.25,99.7)+'%,0,0)';
 if(+seek.value!==Math.round(pos*100)/100)seek.value=pos;
 const value=stamp(pos);
 const current=chapters.filter(b=>+b.dataset.time<=pos).at(-1);
 for(const b of chapters)if(b.getAttribute('aria-current')!==String(b===current))b.setAttribute('aria-current',String(b===current));
 if($('elapsed').textContent!==value)$('elapsed').textContent=value;
 seek.style.setProperty('--cue',Math.min(pos*1.25,100)+'%');
 const name=playing||buffering?'Pause':'Play';
 if($('play').getAttribute('aria-label')!==name||!$('play').firstChild){
  $('play').setAttribute('aria-label',name);$('play').title=name+' (Space)';
  $('play').innerHTML=playing?icon('M6 5h4v14H6zm8 0h4v14h-4z'):triangle
 }
}
function tick(){
 ui();
 if(playing&&voices.length&&Math.abs(ctx.currentTime-clock-video.currentTime)>.085)startAtPicture();
 if(playing)timer=setTimeout(tick,125)
}
function stop(){
 intent++;playing=buffering=false;video.pause();quiet();clearTimeout(timer);ui();
 if($('err').textContent.startsWith('Loading'))$('err').textContent=''
}
async function play(){
 const request=++intent;
 if(video.ended||video.currentTime>=79.999)video.currentTime=0;
 buffering=true;
 $('err').textContent='';ui();
 try{
  video.muted=split||silence;
  if(split&&!silence){
    $('err').textContent='Loading sound layers…';
    try{await audioReady()}catch{restoreMaster()}
    if(request!==intent&&!buffering)return;
    if($('err').textContent.startsWith('Loading'))$('err').textContent='';
  }
  await video.play();
  if(video.paused)return;
  buffering=false;playing=true;
  startAtPicture();clearTimeout(timer);tick()
 }catch(e){
  if(e.name==='AbortError'&&request!==intent)return;
  stop();$('err').textContent='Playback failed. '+e.message
 }
}
function toggle(){if(playing||buffering||!video.paused)stop();else play()}
function jump(pos){quiet();video.currentTime=Math.max(0,Math.min(80,pos));ui()}
video.onwaiting=quiet;
video.oncanplay=()=>{if(playing&&!voices.length)startAtPicture()};
video.onseeking=quiet;
video.onplaying=video.onseeked=()=>{startAtPicture();ui()};
video.onended=()=>{stop();if($('loop').getAttribute('aria-pressed')==='true'){jump(0);play()}};
video.onpause=()=>{if(playing&&!video.ended)stop()};
$('poster').onclick=$('play').onclick=video.onclick=toggle;
$('loop').onclick=()=>press($('loop'),$('loop').getAttribute('aria-pressed')!=='true');
$('restart').onclick=()=>jump(0);
seek.oninput=()=>jump(+seek.value);
$('expand').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if($('screen').requestFullscreen)await $('screen').requestFullscreen();
 else if(video.webkitEnterFullscreen)video.webkitEnterFullscreen();
};
document.addEventListener('keydown',e=>{
 if(dialog.open||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.code==='KeyM'&&!e.repeat)$('mute').click();
 if(e.code==='Space'&&!e.repeat&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
 if(e.target!==seek && ['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();jump(video.currentTime+(e.code==='ArrowLeft'?-1:1))}
});
const chapters=[...document.querySelectorAll('#chapters button')];
for(const b of chapters)b.onclick=()=>{jump(+b.dataset.time);if(!playing)play()};
const chapterNames={booth:'Booth',coast:'Harbor',arcade:'Pinball',flight:'Chase',stop:'Return'};
const assets=new Map(takes.map((s,i)=>[s.id,{...s,index:i}]));
const placed=cues.filter(c=>!c.continuation);
const roles=new Map(takes.map(t=>[t.id,placed.filter(c=>c.id===t.id).map(c=>c.action+' '+chapterNames[c.scene]+' '+tracks[c.track].label).join(' ')]));
const library=$('library'),search=$('search'),detail=$('detail'),all=$('listenall'),now=$('now');
const glyph=icon('M6 6h12v12H6z');
let items=[],rows=[],active=null,session=0,nextTimer=0,player=null,automatic=false,isSheet=false;
const help='Select a time to play the film';
function finish(){
 session++;clearTimeout(nextTimer);
 if(player){player.onended=null;player.stop();player.disconnect();player=null}
 if(active){active.row.classList.remove('on');active.b.innerHTML=triangle;active.b.setAttribute('aria-pressed','false')}
 active=null;automatic=false;$('skip').disabled=true;now.textContent=help;all.innerHTML=triangle+'Play all'
}
async function listen(i,sequence=false){
 finish();if(i>=rows.length)return;
 const run=session;
 automatic=sequence;active=rows[i];
 const {row,b,src}=active;
 $('skip').disabled=i+1>=rows.length;
 row.classList.add('on');b.innerHTML=glyph;b.setAttribute('aria-pressed','true');
 all.innerHTML=glyph+'Stop';
 now.textContent=(i+1)+' / '+rows.length+'  '+src.title;
 if(sequence){
  const zone=dialog.getBoundingClientRect(),where=row.getBoundingClientRect();
  if(where.top<zone.top+dialog.firstElementChild.offsetHeight||where.bottom>zone.bottom)
   dialog.scrollTop+=where.top-zone.top-dialog.firstElementChild.offsetHeight-8;
 }
 try{
  await context();
  const clip=await sound(src.sound);
  if(run!==session)return;
  player=ctx.createBufferSource();player.buffer=clip;player.connect(ctx.destination);
  player.onended=()=>{
   if(run!==session)return;
   if(automatic&&i+1<rows.length)nextTimer=setTimeout(()=>listen(i+1,true),320);
   else finish()
  };player.start()
 }catch(e){if(run===session){finish();now.textContent=e.message}}
}
function results(){
 finish();detail.replaceChildren();rows=[];dialog.scrollTop=0;
 const terms=search.value.toLowerCase().trim().split(/\s+/);
 for(const c of items){
  const src={...assets.get(c.id),...isSheet?variants[c.variant]:{}},t=tracks[c.track],scene=chapterNames[c.scene];
  const index=[src.id,src.title,src.creator,src.category,...src.tags,t.label,scene,isSheet?c.action:roles.get(c.id)].join(' ').toLowerCase();
  if(!terms.every(s=>index.includes(s)))continue;
  const i=rows.length;
  const row=elem('div','cue','');row.style.setProperty('--color',t.color);
  const b=elem('button','listen','');b.innerHTML=triangle;
  b.title='Listen alone · '+src.title; b.setAttribute('aria-label',b.title);press(b,false);
  b.onclick=()=>{if(active?.b===b)finish();else listen(i)};
  const info=elem('div','','');info.title=src.id;
  const desc=elem('span','cueId','');
  desc.append(elem('span','index',scene),' / '+t.label+' / '+(src.auditionMs/1000).toFixed(2)+'s');
  info.append(elem('b','',isSheet?c.action:src.title),desc);
  if(isSheet)info.append(elem('span','cueId',src.title+'  ·  '+c.speed+'×'));
  const go=elem('button','go',stamp(c.start/1000)+'.'+String(Math.floor(c.start%1000/10)).padStart(2,'0'));
  go.title='Play scene at '+go.textContent;go.setAttribute('aria-label',go.title);
  go.onclick=()=>{finish();dialog.close();reset();jump(Math.max(0,c.start/1000-.18));play()};
  const a=elem('a','','');a.href=src.url;a.target='_blank';a.rel='noopener';a.title='Source by '+src.creator+' · '+src.id;
  a.setAttribute('aria-label',a.title);a.innerHTML=icon('M5 19 19 5M5 5h14v14');
  row.append(b,info,go,a);detail.append(row);rows.push({row,b,src})
 }
 all.disabled=!rows.length;
 $('count').textContent=rows.length+(isSheet?' cues':' sounds');
 if(!rows.length)detail.append(elem('p','','No matching sounds. Try a chapter name or a different word.'))
}
$('skip').onclick=()=>{if(active)listen(rows.indexOf(active)+1,automatic)};
search.oninput=results;
all.onclick=()=>{if(active)finish();else listen(0,true)};
$('close').onclick=()=>dialog.close();
dialog.onclose=finish;
function openModal(name,mode){
 stop();finish();$('title').textContent=name;detail.replaceChildren();library.hidden=!mode;dialog.showModal();dialog.scrollTop=0;
 if(mode){isSheet=mode==='sheet';items=isSheet?placed:placed.filter((c,i)=>placed.findIndex(x=>x.id===c.id)===i);search.value='';results()}
}
$('browse').onclick=()=>openModal('Isolated sounds','sounds');
$('sheet').onclick=()=>openModal('Cue sheet','sheet');
$('guide').onclick=()=>{
 openModal('How it works');
 detail.append($('about').content.cloneNode(true));
 for(const b of detail.querySelectorAll('[data-example]'))b.onclick=()=>{
   dialog.close();$('sheet').click();search.value=b.dataset.example;results()
 }
};
$('reel').onclick=()=>{
 openModal('Listening reel');
 dialog.classList.add('wide');
 const film=elem('video','reel','');film.controls=true;film.playsInline=true;film.src='reel.mp4';
 detail.append(film);
 const chooser=elem('select','','');chooser.setAttribute('aria-label','Jump to a sound');
 for(const [i,t] of takes.entries())chooser.add(new Option(String(i+1).padStart(3,'0')+'   '+t.title,t.reel/1000));
 chooser.onchange=()=>{film.currentTime=Number(chooser.value);film.play().catch(()=>{})};
 film.ontimeupdate=()=>{if(document.activeElement!==chooser)chooser.selectedIndex=Math.max(0,takes.findLastIndex(t=>t.reel<=film.currentTime*1000))};
 const controls=elem('div','reel-controls','');
 const link=elem('a','','Download audio');link.href='listening-reel.m4a';link.download='';
 controls.append(chooser,link);detail.append(controls);
 film.play().catch(()=>{});
};
dialog.addEventListener('close',()=>{
 dialog.classList.remove('wide');
 const f=detail.querySelector('video');if(f){f.pause();f.removeAttribute('src');f.load();f.remove()}
});
$('credits').onclick=()=>{
 openModal('Sound credits');
 const link=elem('a','export','Download credits');link.href='credits.txt';link.download='';detail.append(link);
 const p=elem('p','',notes);p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';detail.append(p)
};
ui();

