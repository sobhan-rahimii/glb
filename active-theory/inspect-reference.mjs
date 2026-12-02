import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  await fs.mkdir('../research/frames', { recursive: true });
  const resources = [];
  const saves=[];
  page.on('response', r => {
    if(r.url().includes('activetheory'))resources.push({url:r.url(),status:r.status()});
    if(r.ok() && /app\.\d+\.js|modules\.\d+\.js|uil\.\d+\.json|\.woff2$/.test(r.url())) {
      saves.push(r.body().then(b=>fs.writeFile('../research/frames/'+r.url().split('/').pop(),b)).catch(()=>{}));
    }
  });
  page.on('pageerror', e=>console.log('Reference error:',e.message.slice(0,500)));
  try { await page.goto(process.argv[2] || 'https://activetheory.net/', { waitUntil: 'commit', timeout: 20000 }); }
  catch(error) { console.log('Navigation:',error.message); }
  for(let i=0;i<16;i++) {
    await page.screenshot({path:`../research/frames/reference-${i}.png`,timeout:10000});
    console.log('Frame',i,await page.evaluate(()=>({text:document.querySelector('.LoaderView')?.innerText?.slice(-150),canvas:!!document.querySelector('canvas'),fonts:document.fonts.status})));
    await page.waitForTimeout(2000);
  }
  await fs.writeFile('../research/frames/reference.html', await page.content());
  await fs.writeFile('../research/frames/resources.json',JSON.stringify(resources,null,2));
  console.log('Loader inspection',await page.evaluate(()=>[...document.querySelectorAll('.LoaderView, .LoaderView *')].map(e=>({class:e.className,text:e.textContent,style:e.getAttribute('style'),box:e.getBoundingClientRect().toJSON()}))));
  await Promise.allSettled(saves);
} finally { await browser.close(); }
