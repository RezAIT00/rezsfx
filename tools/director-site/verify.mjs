import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {releaseBase} from '../../src/distribution.mjs';

const root='https://rezait00.github.io/rezsfx/';
const live=process.argv.includes('--live');
const browser=await chromium.launch({channel:process.env.REZSFX_BROWSER||(process.platform==='win32'?'msedge':'chrome'),args:['--disable-gpu']});
const page=await browser.newPage({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
page.setDefaultTimeout(20000);
await mkdir('build/web-test',{recursive:true});
const shot=name=>page.screenshot({path:'build/web-test/'+name+'.png',fullPage:true});
const click=name=>page.getByRole('button',{name,exact:true}).click();
if(!live)await page.route(root+'**',async route=>{
  const rel=route.request().url().slice(root.length).split('?')[0].replace(/(^|\/)$/,'$1index.html');
  const contentType={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',webp:'image/webp',wav:'audio/wav',json:'application/json'}[rel.split('.').pop()];
  try{
    const body=await readFile(new URL('../../build/pages/'+rel,import.meta.url));
    await route.fulfill({body,contentType});
  }catch{await route.fulfill({status:404})}
});
await page.addInitScript(()=>{
  const original=AudioContext.prototype.createDynamicsCompressor;
  AudioContext.prototype.createDynamicsCompressor=function(){
    const node=original.call(this),analyzer=this.createAnalyser();
    node.connect(analyzer);window.meter=analyzer;return node;
  };
  window.peak=()=>{
    if(!window.meter)return 0;
    const data=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(data);
    return Math.max(...data.map(Math.abs));
  };
});
try{
  await page.goto(root,{waitUntil:'load'});
  await page.waitForSelector('#director');await shot('home');
  await page.locator('#setup').click();
  assert.ok((await page.locator('#detail').innerText()).includes(releaseBase+'rezsfx.tgz auto'));
  await page.keyboard.press('Escape');
  await page.locator('#query').fill('jump');await page.waitForSelector('#highlights',{state:'hidden'});
  await page.locator('#query').fill('');await page.waitForSelector('#highlights');
  await page.setViewportSize({width:390,height:844});await shot('home-phone');
  await page.locator('#director').click();
  await page.waitForURL(root+'director/');
  await page.waitForSelector('#scored');await shot('director-phone');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('.get').getAttribute('href'),releaseBase+'rezsfx-last-orders.zip');
  await page.setViewportSize({width:1440,height:900});
  await shot('director');
  await click('Knock twice');
  await page.waitForFunction(()=>document.querySelectorAll('.log').length===2&&peak()>.001);
  await page.waitForFunction(()=>document.querySelectorAll('#beds .on').length===3);
  await click('Original');
  await page.waitForFunction(()=>RezSFX.stats().muted&&peak()<.0001);
  await click('Go inside');
  await page.waitForFunction(()=>RezSFX.stats().last.id==='openDoor');
  await click('Scored');
  await page.waitForFunction(()=>peak()>.001);
  await click('Walk to the bar');
  await page.waitForFunction(()=>[...document.querySelectorAll('.log b')].filter(x=>x.textContent==='Wooden step').length===3);
  await page.waitForFunction(()=>document.getAnimations().length===0);
  await shot('scored');
  assert.equal(await page.locator('.log').count(),3);
  assert.equal(new Set(await page.locator('.log time').allTextContents()).size,3);
  await page.locator('#copy').click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'npx --yes '+releaseBase+'rezsfx.tgz auto');
  await page.locator('.audition').click();
  await page.waitForSelector('#cues .pad');
  assert.equal(await page.locator('.pad').count(),12);
  await page.locator('#cues .pad').first().click();
  await page.waitForFunction(()=>RezSFX.stats().active.length&&peak()>.001);
  assert.deepEqual(errors,[]);
  console.log(live?'Public':'Staged','catalog, mobile layout, silent/scored switch, Web Audio output, footsteps, copy and audition passed');
}finally{await browser.close()}
