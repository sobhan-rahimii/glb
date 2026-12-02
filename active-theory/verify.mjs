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
await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:5173/',{waitUntil:'networkidle'});
await page.waitForTimeout(2000);
await fs.mkdir('qa',{recursive:true});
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
console.log('errors',JSON.stringify(errors));
await browser.close();
if(errors.length)process.exitCode=1;
