// Small, seekable streams for Pages. Keep the original AAC packets in both exports.
import {execFileSync} from 'node:child_process';
import {mkdirSync, statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const dest=fileURLToPath(new URL('../../build/pages/long-play/',import.meta.url));
const project=resolve(process.argv[2]);
mkdirSync(dest,{recursive:true});
function encode(name,args){
  const file=join(dest,name);
  execFileSync('ffmpeg',['-v','error','-nostdin','-y',...args,file],{stdio:'inherit'});
  const size=statSync(file).size;
  assert(size>0&&size<95e6,name+' file size');
  console.log(name,size);
}
const film=join(project,'Long-Play.mp4');
const reel=join(project,'Listening-reel.mp4');
for(const [name,at,width] of [
  ['poster',2.57,960],['deck',9.28,480],['harbor',18.2,480],
  ['pinball',46.25,480],['chase',13.34,480]
]){
  encode(name+'.webp',['-ss',String(at),'-i',film,'-frames:v','1','-vf','scale='+width+':-2:flags=lanczos','-c:v','libwebp','-quality','89']);
}
if(!process.argv.includes('--stills')){
  for(const [src,name,rate,filter,gop] of [[film,'film.mp4',4650,'setsar=1',90],[reel,'reel.mp4',1440,'scale=1280:720:flags=lanczos',45]]){
    encode(name,['-threads','6','-i',src,'-map','0:v:0','-map','0:a:0','-map_metadata','0','-map_chapters','0',
      '-c:a','copy','-c:v','libx264','-threads','14','-preset','fast','-crf',src===film?'20':'22',
      '-g',String(gop),'-vf',filter,'-pix_fmt','yuv420p','-maxrate',rate+'k','-bufsize',rate*2+'k','-movflags','+faststart']);
  }
}
