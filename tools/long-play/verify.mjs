// Exercise both the local Pages artifacts and the public website with the same controls.
import { chromium } from 'playwright-core';
import { mkdir,stat,readFile,open } from 'node:fs/promises';
import assert from 'node:assert/strict';
const home='https://rezait00.github.io/rezsfx/';
const live=process.argv.includes('--live');
const browser=await chromium.launch({headless:true,channel:process.env.REZSFX_BROWSER||'msedge',args:['--disable-gpu']});
const page=await browser.newPage({viewport:{width:1430,height:875}});
const logs=new URL('../../build/web-test/',import.meta.url);
await mkdir(logs,{recursive:true});
const errors=[],hits=[];
page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])});
page.on('request',r=>hits.push(r.url()));
page.setDefaultTimeout(25000);
const $=sel=>page.locator(sel);
const shot=name=>page.screenshot({path:'build/web-test/'+name+'.png',fullPage:true});
if(!live)await page.route(home+'**',async route=>{
 const req=route.request();
 let name=req.url().split('?')[0].slice(home.length);
 if(!name||name.endsWith('/'))name+='index.html';
 const file=new URL('../../build/pages/'+name,import.meta.url);
 const type={html:'text/html; charset=utf-8',svg:'image/svg+xml',js:'text/javascript',webp:'image/webp',flac:'audio/flac',mp4:'video/mp4',vtt:'text/vtt',png:'image/png'}[name.split('.').pop()];
 try{
  const length=(await stat(file)).size;
  const range=req.headers().range;
  if(range){
   const [x,y]=range.slice(6).split('-');
   const a=Number(x),b=Math.min(y?Number(y):length-1,length-1,a+2**21-1);
   const fd=await open(file);
   const body=Buffer.alloc(b-a+1);
   try{await fd.read(body,0,body.length,a)}finally{await fd.close()}
   return route.fulfill({status:206,headers:{'accept-ranges':'bytes','content-range':'bytes '+a+'-'+b+'/'+length},contentType:type,body});
  }
  return route.fulfill({contentType:type,body:await readFile(file)})
 }catch{console.log('Missing',name);return route.abort()}
});
try{
 await page.goto(home,{waitUntil:'load'});
 await page.waitForSelector('#list .line');
 await shot('catalog');
 assert.match(await $('#summary').innerText(),/15,378/);
 assert.equal(await $('#feature').isVisible(),true);
 assert.equal(hits.some(x=>/\.(mp4|flac)$/.test(x)),false);
 await $('#query').fill('orbit-airlock-open');
 await page.waitForSelector('#feature',{state:'hidden'});
 await page.waitForSelector('#list [data-id="orbit-airlock-open"]');
 if(live){
  await $('#list [data-id="orbit-airlock-open"] .play').click();
  await page.waitForFunction(()=>document.getElementById('toggle').getAttribute('aria-label')==='Pause')
 }
 await $('#query').fill('');
 await page.waitForSelector('#feature');
 await page.setViewportSize({width:390,height:844});await shot('catalog-phone');
 await $('#feature').click();
 await page.waitForSelector('#poster');
 assert.equal(page.url(),home+'long-play/');
 assert.equal(hits.some(x=>/\.(mp4|flac)$/.test(x)),false);
 await shot('player-phone');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.setViewportSize({width:1430,height:875});await shot('player');
 await $('#poster').click();
 await page.waitForFunction(()=>video.currentTime>.3&&!video.paused);
 assert(await page.evaluate(()=>!video.muted&&video.duration===80&&video.videoHeight===1350));
 await $('#chapters button').nth(2).click();
 await page.waitForFunction(()=>video.currentTime>37.1 &&!video.seeking &&!video.paused);
 await $('#cc').click();
 await page.waitForFunction(()=>captions.track.activeCues.length>0);
 console.log('Caption count',await page.evaluate(()=>captions.track.cues.length));
 await page.getByRole('button',{name:'Solo Foley'}).click();
 await page.waitForFunction(()=>voices.length===1&&video.muted);
 await page.waitForTimeout(260);
 console.log('Solo sync',await page.evaluate(()=>[video.currentTime,ctx.currentTime-clock]));
 await $('#reset').click();
 assert(await page.evaluate(()=>!video.muted&&voices.length===0));
 await $('#play').click();
 await $('#guide').click();await shot('about');
 await page.locator('[data-example="mooring rope"]').click();
 await page.waitForSelector('.listen');
 await $('.listen').first().click();
 await page.waitForFunction(()=>!!player);
 await $('.go').first().click();
 await page.waitForFunction(()=>video.currentTime>=20.8 && video.currentTime<24 && !video.paused);
 await $('#browse').click();assert.equal(await $('.cue').count(),193);
 await $('#search').fill('bell');await $('#listenall').click();
 await page.waitForFunction(()=>!!player);
 await $('#skip').click();await page.waitForFunction(()=>!!player && rows.indexOf(active)===1);
 await page.keyboard.press('Escape');
 await $('#sheet').click();assert.equal(await $('.cue').count(),312);
 await $('#search').fill('jackpot');
 await $('.listen').first().click();await page.waitForFunction(()=>!!player);
 await page.keyboard.press('Escape');
 await $('#reel').click();
 await page.waitForFunction(()=>document.querySelector('.reel')?.currentTime>.12);
 assert.equal(await $('.reel-controls option').count(),193);
 await $('.reel-controls select').selectOption({index:134});
 await page.waitForFunction(()=>document.querySelector('.reel').currentTime>200&&!document.querySelector('.reel').seeking);
 await shot('reel');await page.keyboard.press('Escape');
 await $('#credits').click();assert((await $('#detail').innerText()).includes('FSD50K'));
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Solo Mechanics'}).click();
 await $('#play').click();
 await page.waitForFunction(()=>voices.length===1 && !video.paused && video.muted);
 await $('#reset').click();
 for (const sel of ['#loop','#chapters button:last-child'])await $(sel).click();
 await page.waitForFunction(()=>video.currentTime<2&&!video.paused);
 console.log('Auditions and layer files fetched',hits.filter(u=>u.endsWith('.flac')).length);
 assert.deepEqual(errors,[]);console.log(live?'Live website PASS':'Local website PASS')
}finally{await browser.close()}
