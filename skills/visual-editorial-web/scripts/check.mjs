// Checks the mechanical rules of SKILL.md against a built page.
// Usage: node skills/visual-editorial-web/scripts/check.mjs [page.html] [style.css ...] [script.js ...]
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2), pick = (re, d) => args.filter(a => re.test(a))[0] ? args.filter(a => re.test(a)) : [d];
const read = files => files.map(f => readFileSync(f, 'utf8')).join('\n');
const strip = s => s.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');
const [html] = pick(/\.html$/, 'index.html');
const H = strip(read([html])), C = strip(read(pick(/\.css$/, 'assets/site.css'))), J = read(pick(/\.js$/, 'assets/site.js'));
const fails = [];
const rule = (ok, msg) => { if (!ok) fails.push(msg); };

// contrast of every ground and text pair the skill allows
const tok = Object.fromEntries([...C.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map(m => [m[1], m[2]]));
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
  .map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4))
  .reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
for (const [fg, bg, min] of [
  ['ink', 'chalk', 4.5], ['ink', 'plaster', 4.5], ['ink-soft', 'chalk', 4.5], ['ink-soft', 'plaster', 4.5],
  ['bronze', 'chalk', 4.5], ['mist', 'patina', 4.5], ['mist-soft', 'patina', 4.5], ['mist', 'patina-lift', 4.5],
  ['filament', 'patina', 3], ['chalk', 'bronze', 4.5]]) {
  if (!tok[fg] || !tok[bg]) { fails.push(`missing colour token --${tok[fg] ? bg : fg}`); continue; }
  const r = ratio(tok[fg], tok[bg]);
  rule(r >= min, `--${fg} on --${bg} is ${r.toFixed(2)}:1, needs ${min}:1`);
}

// banned CSS
for (const [re, msg] of [
  [/box-shadow|text-shadow/, 'shadow'], [/backdrop-filter/, 'backdrop-filter'], [/gradient\(/, 'CSS gradient'],
  [/text-transform:\s*uppercase/, 'uppercase text'], [/transition:\s*all/, 'transition: all'], [/ease-in\b(?!-)/, 'ease-in'],
  [/scroll-behavior:\s*smooth/, 'smooth scroll'], [/outline:\s*(none|0)\b/, 'focus outline removed']]) rule(!re.test(C), `banned: ${msg}`);

// colours only from tokens
const outside = C.replace(/:root\s*{[^}]*}/, '').match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi);
rule(!outside, `colour outside the tokens: ${outside}`);

// required CSS and HTML
rule(/prefers-reduced-motion/.test(C) && (/prefers-reduced-motion/.test(J) || !/requestAnimationFrame/.test(J)), 'reduced motion not handled in both CSS and JS');
rule(/tabular-nums/.test(C), 'tabular figures missing');
rule(/:focus-visible/.test(C), 'visible focus missing');
rule((H.match(/<h1[\s>]/g) || []).length === 1, 'needs exactly one h1');
for (const t of ['header', 'nav', 'main', 'footer']) rule(new RegExp(`<${t}[\\s>]`).test(H), `missing <${t}>`);
rule(/class="skip"/.test(H), 'skip link missing');
for (const [tag] of H.matchAll(/<img\b[^>]*>/g)) {
  rule(/\salt="/.test(tag), `img without alt: ${tag.slice(0, 70)}`);
  rule(/\swidth="\d+"/.test(tag) && /\sheight="\d+"/.test(tag), `img without size: ${tag.slice(0, 70)}`);
}
const text = H.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ');
rule(!/[→·↗]/.test(text), 'arrow or middle dot in text');
rule(!/\b(elevate|crafted|timeless|seamless|unleash|curated)\b/i.test(text), 'cliché word');

const ratios = new Set([...H.matchAll(/--ratio:\s*([\d.]+\s*\/\s*[\d.]+)/g)].map(m => m[1]));
rule(!/class="gallery"/.test(H) || ratios.size >= 3, `gallery uses ${ratios.size} picture ratios, needs 3`);

if (fails.length) { console.error(fails.map(f => `✗ ${f}`).join('\n')); process.exit(1); }
console.log(`All mechanical rules pass (${Object.keys(tok).length} colour tokens checked). Now do the review in section 9.`);
