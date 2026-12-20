// Reuse the exact edits from the offline player without shipping a single giant page.
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const here=fileURLToPath(new URL('./',import.meta.url));
const dest=resolve(here,'../../build/pages/long-play');
const project=resolve(process.argv[2]);
const source=path=>readFileSync(join(here,path),'utf8');
const page=readFileSync(join(project,'Long-Play.html'),'utf8');
const start=page.indexOf('const tracks=');
assert(start>0);
let cursor=start;
function part(token,end){
  const a=page.indexOf(token,cursor)+token.length;
  cursor=page.indexOf(end,a);
  assert(a>=token.length&&cursor>a,token);
  return JSON.parse(page.slice(a,cursor));
}
const tracks=part('const tracks=',', cues=');
const cues=part(', cues=',', takes=');
const takes=part(', takes=',', variants=');
const variants=part(', variants=',', filmBytes=');
assert.equal(tracks.length,4);
assert.equal(takes.length,193);
assert.equal(cues.filter(c=>!c.continuation).length,312);
const notes=readFileSync(join(project,'CREDITS.txt'),'utf8');
const marks=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_chapters',join(dest,'reel.mp4')])).chapters;
assert.equal(marks.length,takes.length);
mkdirSync(join(dest,'audio'),{recursive:true});
function sound(b64){
  const raw=Buffer.from(b64,'base64');
  assert.equal(raw.subarray(0,4).toString(),'fLaC');
  const key=createHash('sha256').update(raw).digest('hex').slice(0,20);
  const path='audio/'+key+'.flac';
  writeFileSync(join(dest,path),raw);
  return path;
}
for(const track of tracks)track.audio=sound(track.audio);
for(const [i,t] of takes.entries()){
  assert(marks[i].tags.title.includes(t.title));
  t.sound=sound(t.sound);
  t.reel=Math.round(1000*Number(marks[i].start_time));
}
for(const v of Object.values(variants))v.sound=sound(v.sound);
for(const [from,to] of [['Listening-reel.m4a','listening-reel.m4a'],['Long-Play.vtt','film.vtt'],['Isolated-sounds.zip','isolated-sounds.zip'],['CREDITS.txt','credits.txt']]){
  assert(statSync(join(project,from)).size<95e6);
  copyFileSync(join(project,from),join(dest,to));
}
const metadata=[
  '<meta name="description" content="Watch Transport and explore its sound design. Solo the four stereo tracks or audition all 193 sounds in isolation.">',
  '<meta property="og:title" content="Transport / Long Play · Rez SFX">',
  '<meta property="og:description" content="One 80-second film. Explore all 193 sounds in the interactive mix.">',
  '<meta property="og:url" content="https://rezait00.github.io/rezsfx/long-play/">',
  '<meta property="og:type" content="website">',
  '<meta property="og:image" content="https://rezait00.github.io/rezsfx/long-play/poster.webp">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<link rel="icon" href="icon.svg" type="image/svg+xml">'
].join('\n');
const controls='<div id="extra">'+
 '<button id="reel"><svg viewBox="0 0 24 24"><path d="M4 13v-2a8 8 0 0116 0v2M4 12h4v8H4zM16 12h4v8h-4z"/></svg>Listening reel · 6:51</button>'+
 '<a href="isolated-sounds.zip" download><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>193 WAVs <span class="nav-long">· 45 MB</span></a>'+
 '<a href="film.mp4" download>MP4 ↓</a></div>';
let html=page.slice(0,page.indexOf('<script>'));
function insert(tag,repl){
  assert(html.includes(tag),'Missing '+tag);
  html=html.replace(tag,()=>repl);
}
insert('</title>','</title>\n'+metadata);
insert('</style>',source('web.css')+'\n</style>');
insert('<nav><button id="credits">','<nav><button id="guide">How it works</button><button id="credits">');
insert('href="https://rezait00.github.io/rezsfx/" target="_blank" rel="noopener">Sound library','href="../"><span class="nav-long">Sound </span>Library');
insert('playsinline muted preload="auto"', 'playsinline preload="none" poster="poster.webp" src="film.mp4" controls');
insert('</video>', '</video><button class="poster" aria-label="Play film" id="poster" hidden><svg viewBox="0 0 24 24"><path d="M6 4l13 8-13 8z"/></svg></button>');
insert('</footer>','</footer>\n'+controls);
const score=JSON.stringify({tracks,cues,takes,variants,notes}).replaceAll('<','\\u003c');
html+=source('about.html')+'\n<script id="score" type="application/json">'+score+'</script>\n<script src="player.js"></script></html>\n';
assert(!html.includes('file:///')&&!html.includes('C:\\')&&html.length<550000);
writeFileSync(join(dest,'index.html'),html);
writeFileSync(join(dest,'icon.svg'),JSON.parse(source('../../src/icons.json'))['audio-lines'].replace('currentColor','#ff7548'));
copyFileSync(join(here,'player.js'),join(dest,'player.js'));
console.log('Long Play',Buffer.byteLength(html),'HTML bytes,',takes.length,'auditions,',Object.keys(variants).length,'additional edits');
