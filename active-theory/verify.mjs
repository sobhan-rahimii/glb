import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-proxy-server', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors=[];
page.on('pageerror', e=>errors.push(e.message));
page.on('console', m=>{if(m.type()==='error')errors.push(m.text());});
await fs.mkdir('qa',{recursive:true});
const url=process.env.PREVIEW_URL || 'http://127.0.0.1:5173/';
await page.route('**/brand/logo.json',async route=>{
  await new Promise(resolve=>setTimeout(resolve,1300));await route.continue();
});
await page.goto(url,{waitUntil:'domcontentloaded'});
await page.waitForTimeout(700);
if(!await page.locator('#experience').evaluate(e=>e.inert))throw Error('Experience is interactive before loading completes');
if(await page.locator('#loader').getAttribute('aria-valuenow')==='100')throw Error('Loader completed before the brand asset loaded');
await page.screenshot({path:'qa/loading.png'});
await page.waitForFunction(()=>document.documentElement.dataset.loading==='complete');
await page.waitForFunction(()=>!document.querySelector('#loader'));
await page.waitForTimeout(2200);
if(await page.locator('#experience').evaluate(e=>e.inert))throw Error('Experience remained inert after loading');
if(await page.locator('html').getAttribute('data-brand')!=='building-construction')throw Error('Custom 3D logo did not load');
if(await page.locator('html').getAttribute('data-scene')!=='ready')throw Error('3D scene failed on a WebGL-capable browser');
await page.screenshot({path:'qa/desktop.png'});
console.log('desktop',await page.evaluate(()=>({scene:document.documentElement.dataset.scene,canvas:!!document.querySelector('canvas'),overflow:document.documentElement.scrollWidth>innerWidth})));
await page.getByRole('button',{name:'Work',exact:true}).click();
await page.waitForTimeout(800);
if(!await page.locator('#work-panel').evaluate(e=>e.classList.contains('open')&&!e.inert))throw Error('Work did not open');
await page.screenshot({path:'qa/work.png'});
await page.keyboard.press('Escape');
await page.getByRole('button',{name:'Contact',exact:true}).click();
if(!await page.locator('#contact-panel').evaluate(e=>e.classList.contains('open')&&!e.inert))throw Error('Contact did not open');
await page.keyboard.press('Escape');
await page.evaluate(()=>document.activeElement?.blur());
await page.setViewportSize({width:390,height:844});
await page.waitForTimeout(1200);
await page.screenshot({path:'qa/mobile.png'});
console.log('mobile',await page.evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,nav:document.querySelector('nav').getBoundingClientRect().toJSON()})));
await page.mouse.move(180,420);
await page.mouse.wheel(0,350);
await page.waitForTimeout(800);
if(!await page.locator('#work-panel').evaluate(e=>e.classList.contains('open')))throw Error('Scroll interaction did not open Work');
// Unsupported GPUs must still reveal the supplied brand, not the old reference logo.
const fallbackPage=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
await fallbackPage.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:original.call(this,type,...args);};
});
await fallbackPage.goto(url,{waitUntil:'networkidle'});
await fallbackPage.waitForFunction(()=>document.documentElement.dataset.loading==='complete');
if(await fallbackPage.locator('html').getAttribute('data-scene')!=='fallback')throw Error('WebGL fallback not shown');
if(!await fallbackPage.locator('#fallback img').evaluate(e=>e.complete&&e.naturalWidth>0))throw Error('Fallback brand image failed');
await fallbackPage.screenshot({path:'qa/fallback.png'});
console.log('loader, custom brand, panels, scroll, and WebGL fallback passed');
console.log('errors',JSON.stringify(errors));
await browser.close();
if(errors.length)process.exitCode=1;
