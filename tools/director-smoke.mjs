import assert from 'node:assert/strict';
import {mkdtemp,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {openLibrary} from '../src/library.mjs';

const root=await mkdtemp(join(tmpdir(),'rezsfx-director-'));
const browser=await chromium.launch({channel:process.env.REZSFX_BROWSER||(process.platform==='win32'?'msedge':'chrome'),args:['--disable-gpu']});
try{
  await cp(new URL('../examples/tavern/',import.meta.url),root,{recursive:true});
  const api=await openLibrary({outputRoot:root});
  const result=await api.exportAudioScene();
  const page=await browser.newPage({viewport:{width:1060,height:852}});
  page.setDefaultTimeout(6500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(!req.url().startsWith('file:'))errors.push(req.url())});
  await page.addInitScript(()=>{
    window.historyOfSounds=[];
    window.addEventListener('rezsfx:play',e=>window.historyOfSounds.push(e.detail));
    const create=AudioContext.prototype.createDynamicsCompressor;
    AudioContext.prototype.createDynamicsCompressor=function(){
      const node=create.call(this),analyzer=this.createAnalyser();
      node.connect(analyzer);window.meter=analyzer;
      return node;
    };
    window.peak=()=>{
      if(!window.meter)return 0;
      const data=new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    };
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const shot=async name=>{
    if(process.env.REZSFX_SHOTS)await page.screenshot({path:join(process.env.REZSFX_SHOTS,name+'.png'),fullPage:true});
  };
  await page.goto(pathToFileURL(result.game).href);
  await shot('game');
  assert.equal(await page.evaluate(()=>RezSFX.stats().state),'locked');
  await click('Knock twice');
  await page.waitForFunction(()=>historyOfSounds.filter(s=>s.id==='door:knock').length===2);
  await page.waitForFunction(()=>peak()>.002);
  await page.evaluate(()=>step(250));
  assert.ok(await page.evaluate(()=>!historyOfSounds.some(s=>s.id==='step')));
  await click('Go inside');
  await click('Walk to the bar');
  await page.waitForFunction(()=>historyOfSounds.filter(s=>s.id==='step').length===3);
  const steps=await page.evaluate(()=>historyOfSounds.filter(s=>s.id==='step'));
  assert.equal(new Set(steps.map(s=>s.file)).size,3);
  assert.ok(steps[0].pan<steps[1].pan&&steps[1].pan<steps[2].pan);
  for(const caption of ['Pull up a chair','Pay one coin','Fill the mug','Set the tankard down','Leave the inn'])await click(caption);
  await page.waitForFunction(()=>historyOfSounds.some(s=>s.id==='closeDoor')&&!RezSFX.stats().pending.length);
  const log=await page.evaluate(()=>historyOfSounds.map(s=>s.id));
  for(const key of ['openDoor','pullChair','payCoin','pourAle','setTankard','roomTone','hearth','rain']){
    assert.equal(log.filter(s=>s===key).length,1,key);
  }
  await page.evaluate(()=>RezSFX.mute());
  await page.waitForFunction(()=>peak()<.0001);
  await page.evaluate(()=>{RezSFX.stop();RezSFX.mute(false);RezSFX.pause()});
  await page.waitForFunction(()=>RezSFX.stats().state==='suspended');
  await page.evaluate(()=>{RezSFX.resume();RezSFX.setListener(0,0,0,10);RezSFX.play('step',{x:10});RezSFX.play('step',{x:5})});
  await page.waitForFunction(()=>RezSFX.stats().last.pan===1&&peak()>.002);
  const stats=await page.evaluate(()=>RezSFX.stats());
  assert.equal(stats.played,log.length+1);
  assert.equal(stats.lastError,null);
  assert.equal(stats.active.includes('roomTone'),false);
  await page.goto(pathToFileURL(result.audition).href);
  await shot('audition');
  assert.equal(await page.locator('.pad').count(),result.cues.length);
  await click('Play mix');
  await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
  await click('Pause mix');
  await page.locator('#cues button').first().click();
  await page.waitForFunction(()=>historyOfSounds.some(s=>!s.loop)&&peak()>.002);
  await page.setViewportSize({width:375,height:812});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=375));
  await shot('mobile');
  assert.deepEqual(errors,[]);
  console.log('Offline playback, signal, gating, panning, variation, mute, cooldown, mix and mobile passed.',log.join(', '));
}finally{
  await browser.close();
  await rm(root,{recursive:true,force:true});
}
