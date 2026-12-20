/** Offline regression checks for the portable catalog and the on-demand UI.
 * Uses a real browser. The simulated network serves the checked-out files.
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { renderBrowser } from '../src/browse.mjs';
import { loadCatalog } from '../src/catalog.mjs';
import { publicBase, releaseBase } from '../src/distribution.mjs';
import { openLibrary } from '../src/library.mjs';

const dir = await mkdtemp(join(tmpdir(), 'Rez SFX portable test '));
const browser = await chromium.launch({channel:process.env.REZSFX_BROWSER || (process.platform==='win32'?'msedge':'chrome')});
const digest = bytes=>createHash('sha256').update(bytes).digest('hex');
const page = await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(12000);
const $=id=>page.locator('#'+id);
const downloaded = async action => {
  const [item] = await Promise.all([page.waitForEvent('download'),action()]);
  return {name:item.suggestedFilename(),data:await readFile(await item.path())};
};
try {
  const library=await openLibrary({outputRoot:dir});
  const {entries}=await loadCatalog();
  const files=new Map([...entries.values()].map(e=>[publicBase+e.relative,e]));
  const flyby=entries.get('orbit-flyby');
  const path=join(dir,'packs',flyby.relative);
  await mkdir(dirname(path),{recursive:true});
  await copyFile(flyby.path,path);
  await library.exportKit({id:'spaceship',folder:'kits/spaceship'});
  let corrupt=false;
  await page.route('https://**/*', async route=>{
    const entry=files.get(route.request().url());
    if(!entry)return route.abort();
    const body=await readFile(entry.path);
    if(corrupt)body[body.length-1]^=1;
    return route.fulfill({body,contentType:'audio/'+entry.sound.format,
      headers:{'access-control-allow-origin':'*'}});
  });
  for(const portable of [true,false]) {
    const output=join(dir,portable?'index.html':'remote.html');
    await writeFile(output,(await renderBrowser({base:portable?'packs/':publicBase})).html);
    const url=pathToFileURL(output).href;
    await page.goto(url);
    await $('toggle').click();
    await page.waitForFunction(()=>Number(document.querySelector('#seek').value)>0);
    await $('toggle').click();
    await $('licence').selectOption('CC-BY-4.0');
    const row=page.locator('#list .line').first();
    const id=await row.getAttribute('data-id');
    const entry=entries.get(id);
    assert.equal(entry.sound.license,'CC-BY-4.0');
    if(portable){
      const audio=join(dir,'packs',entry.relative);
      await mkdir(dirname(audio),{recursive:true});
      await copyFile(entry.path,audio);
      await row.getByRole('button',{name:'Show file and credits'}).click();
      assert.equal(await $('dialogTitle').innerText(),'Sound file');
      assert.equal(await page.locator('#detail .file').innerText(),audio.replaceAll('\\','/'));
      const link=page.locator('#detail a');
      assert.equal(await link.getAttribute('target'),'_blank');
      assert.equal(await link.getAttribute('href'),pathToFileURL(audio).href);
      assert.equal(page.url(),url);
    }else{
      const download=await downloaded(()=>row.getByRole('button',{name:'Download OGG'}).click());
      assert.equal(download.name,id+'.ogg');
      assert.equal(digest(download.data),entry.sound.sha256);
    }
    const {data}=await downloaded(()=>page.getByRole('button',{name:'Save credit',exact:true}).click());
    for(const needle of ['FoleySet','CC BY 4.0',entry.sound.creator,entry.sound.url]){
      assert.ok(data.toString().includes(needle),needle);
    }
    await $('close').click();
    await $('kits').click();
    assert.equal(await page.locator('#detail .kit').count(),(await library.kits()).kits.length);
    await page.locator('#detail .kit').first().click();
    assert.equal(await $('heading').innerText(),'Spaceship kit');
    assert.equal(await $('kitZip').isVisible(),!portable);
    assert.equal(await $('kitFolder').isVisible(),portable);
    if(portable){
      await $('kitFolder').click();
      assert.match(await page.locator('#detail .file').innerText(),/\/kits\/spaceship\/$/);
      await $('close').click();
    }else{
      assert.equal(await $('kitZip').getAttribute('href'),releaseBase+'rezsfx-kit-spaceship.zip');
      let downloads=0;
      page.on('download',()=>{downloads++});
      corrupt=true;
      await $('get').click();
      await page.getByText('Could not verify the download.',{exact:false}).waitFor();
      assert.equal(downloads,0);
    }
    await page.setViewportSize({width:390,height:850});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.setViewportSize({width:1440,height:900});
    assert.deepEqual(errors,[]);
    console.log(portable?'Portable browser passed.':'On-demand browser passed.');
  }
} finally {
  await browser.close();
  await rm(dir,{recursive:true,force:true});
}
