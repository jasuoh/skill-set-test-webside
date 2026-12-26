// Saves the poster and fallback stills straight from the browser mixer, so they match the canvas.
// Usage: node render/stills.mjs [hero tall bronze glass]   (needs playwright; run grade.py first)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const { url, close } = await serve();
const b = await chromium.launch();
const jobs = process.argv.slice(2).length ? process.argv.slice(2) : ['hero', 'tall', 'bronze', 'glass'];

async function open(sel, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
  p.on('pageerror', e => console.error('page error:', e.message));
  await p.goto(url);
  await p.evaluate(s => document.querySelector(s).scrollIntoView(), sel); await p.waitForSelector(`${sel}[data-ready]`, { state: 'attached', timeout: 40000 });
  await p.addStyleTag({ content: `body>*:not(main),h1{display:none!important}${sel}{position:fixed!important;inset:0!important;z-index:99;width:${w}px!important;height:${h}px!important}` });
  return p;
}
async function save(p, name) {
  await p.waitForTimeout(700);
  const png = (await p.screenshot()).toString('base64');
  const data = await p.evaluate(async s => {
    const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0);
    return c.toDataURL('image/webp', .88);
  }, png);
  writeFileSync(new URL(`../assets/plates/${name}.webp`, import.meta.url), Buffer.from(data.split(',')[1], 'base64'));
  console.log(name);
}
for (const j of jobs) {
  if (j === 'hero') await save(await open('#crown', 1920, 1080), 'hero');
  else if (j === 'tall') await save(await open('#crown', 1080, 1920), 'hero-tall');
  else {
    const p = await open('#kelch', 1760, 1100);
    if (j === 'glass') { await p.evaluate(() => document.querySelector('input[value=glass]').click()); await p.waitForTimeout(4000); }
    for (const i of [0, 1, 2, 3]) {
      await p.evaluate(i => document.querySelectorAll('.stops button')[i].click(), i);
      await save(p, `kelch-${j}-${i}`);
    }
  }
}
await b.close(); close();
