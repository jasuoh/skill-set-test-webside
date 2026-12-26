import { request, STAGES } from './api.js';

const $ = s => document.querySelector(s), form = $('#order');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
let pieces = [];

const piece = () => pieces.find(p => p.id === form.piece.value);
const plate = (p, material, hour) => {
  const glass = /glass/i.test(material) && p.glassLit;
  if (p.id === 'kelch') return `kelch-${glass ? 'glass' : 'bronze'}-${{ Daylight: 0, Dusk: 2, Night: 3 }[hour]}`;
  return hour === 'Daylight' ? p.day : p.lit;
};

/* ---------- picture: the new state fades in over the old one ---------- */
let shown = '';
async function preview() {
  const p = piece(), name = plate(p, form.material.value, form.hour.value), front = $('#preview-front'), back = $('#preview-back');
  if (name === shown) return; shown = name;
  const src = `assets/plates/${name}.webp`, im = new Image(); im.src = src; await im.decode().catch(() => {});
  if (shown !== name) return;
  back.src = front.src; front.classList.remove('in'); front.src = src;
  front.alt = `${p.name} in ${form.material.value.toLowerCase()}, ${{ Daylight: 'by daylight', Dusk: 'at dusk', Night: 'at night' }[form.hour.value]}.`;
  front.getBoundingClientRect(); front.classList.add('in');
}

/* ---------- elevation to scale, 100 units to the metre ---------- */
const arch = (w, h, r) => `M${-w} 0V${-(h - r)}A${w} ${r} 0 0 1 ${w} ${-(h - r)}V0`;
const dome = (y, r, h, t) => `<path transform="translate(0 ${-y}) rotate(${t})" d="M${-r} 0A${r} ${h} 0 0 1 ${r} 0Z"/>`;
const DRAW = {
  kelch: () => `<path d="M0 0V-212M-29 0H29"/>` + [[42, 47, 30, -5], [80, 31, 22, 7], [105, 56, 33, -4], [149, 24, 19, 8], [174, 36, 25, 5]].map(a => dome(...a)).join(''),
  tor: () => `<path d="${arch(131, 290, 131)}"/><path d="${arch(108, 246, 108)}"/><path d="${arch(88, 208, 88)}"/>`,
  saeule: () => { let y = 16, o = '<path d="M-40 0H40V-15H-40Z"/>'; for (let i = 0; i < 13; i++) { const r = 30 + 13 * Math.sin(i / 12 * Math.PI * 2.7 + .4); o += `<rect x="${-r}" y="${-y - 14.2}" width="${2 * r}" height="14.2" rx="4"/>`; y += 17.6; } return o; },
  halm: () => '<path d="M-46 0H46"/>' + [-62, -48, -36, -25, -13, 0, 14, 27, 39, 52, 64].map((x, i) => `<path d="M${x * .28} 0Q${x * .6} -150 ${x} ${-[205, 262, 230, 285, 215, 310, 240, 296, 225, 272, 210][i]}"/>`).join(''),
  mond: () => '<circle cy="-102" r="102"/><circle cx="118" cy="-30" r="30"/>',
  lot: r => [[-62, 118, 30], [40, 86, 23], [2, 216, 42], [86, 178, 19], [-98, 272, 20], [55, 300, 27]].map(([x, y, s]) => { const t = Math.min(y, r - s - 20); return `<path d="M${x} ${-r}V${-t - s}"/><circle cx="${x}" cy="${-t}" r="${s}"/>`; }).join(''),
  falte: () => '<path d="' + Array.from({ length: 13 }, (_, i) => { const x = -240 + i * 37; return `M${x} -5H${x + 27}V-255H${x}ZM${x + 27} -5L${x + 36} -12V-248L${x + 27} -255`; }).join('') + '"/>'
};
function elevation() {
  const p = piece(), room = +form.room.value, r = room * 100, w = 760, x = p.id === 'falte' || p.id === 'tor' ? 360 : 330;
  const px = p.id === 'falte' ? 680 : 560, svg = $('#scale');
  svg.setAttribute('preserveAspectRatio', 'xMinYMax meet');
  svg.setAttribute('viewBox', `18 ${-r - 2} ${w - 36} ${r + 4}`);
  svg.innerHTML = `<path class="room" d="M20 0V${-r}H740V0Z"/>
    <g class="man"><circle cx="${px}" cy="-159" r="11"/><path d="M${px - 17} -140Q${px} -150 ${px + 17} -140L${px + 13} -78L${px + 9} 0H${px + 2}L${px} -74L${px - 2} 0H${px - 9}L${px - 13} -78Z"/></g>
    <g class="work" transform="translate(${p.id === 'falte' ? 290 : x} 0)">${DRAW[p.id](r)}</g>`;
  $('#scale-text').textContent = `${p.name} beside a person of 1.70 m, to scale.`;
  const spare = room - p.height, ok = spare >= .095;
  $('#room-out').textContent = `${room.toFixed(1)} m`;
  form.room.setAttribute('aria-valuetext', `${room.toFixed(1)} metres`);
  $('#room-help').textContent = p.id === 'lot' && ok ? 'Lot is hung to suit the room.' : ok ? `${p.name} is ${p.height.toFixed(1)} m high. That leaves ${spare.toFixed(1)} m above it.`
    : `${p.name} needs at least ${(p.height + .1).toFixed(1)} m. Choose a lower piece or a higher room.`;
  $('#room-help').classList.toggle('bad', !ok);
}

function materials() {
  $('#materials div').innerHTML = piece().materials.map((m, i) => `<label><input type="radio" name="material" value="${m}"${i ? '' : ' checked'}><span>${m}</span></label>`).join('');
}
const update = () => { preview(); elevation(); };

/* ---------- send ---------- */
function errors(list) {
  for (const id of ['name', 'place']) { $(`#${id}-error`).textContent = list[id] || ''; form[id].toggleAttribute('aria-invalid', !!list[id]); if (list[id]) form[id].setAttribute('aria-invalid', 'true'); }
  const first = ['room', 'name', 'place'].find(k => list[k]); if (first) form[first].focus();
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  const b = form.querySelector('.main'); if (b.disabled) return; b.disabled = true; b.textContent = 'Sending';
  const f = new FormData(form), r = await request('POST', '/commissions', { ...Object.fromEntries(f), room: +form.room.value });
  b.disabled = false; b.textContent = 'Send request';
  if (!r.ok) return errors(r.data.errors || {});
  errors({});
  const p = piece(), when = new Date(Date.now() + p.weeks * 6048e5).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  $('#done-title').innerHTML = `Request <span class="keep">${r.data.ref}</span> is in`;
  $('#done-text').innerHTML = `${esc(p.name)} in ${esc(r.data.material.toLowerCase())} for ${esc(r.data.place)}. It takes about ${p.weeks} weeks to make, so it could be installed in ${when}.`;
  $('#done-steps').innerHTML = STAGES.map((s, i) => `<li${i ? '' : ' aria-current="step"'}>${s}</li>`).join('');
  $('#done-desk').href = `desk.html#${r.data.ref}`;
  form.hidden = true; $('#done').hidden = false; $('#done').focus({ preventScroll: true }); if (scrollY > 0) scrollTo(0, 0);
});
$('#again').addEventListener('click', () => { form.name.value = form.place.value = form.note.value = ''; $('#done').hidden = true; form.hidden = false; form.name.focus(); });
form.addEventListener('input', e => { if (e.target.name === 'piece') materials(); if (/piece|material|hour|room/.test(e.target.name)) update(); else if (e.target.hasAttribute('aria-invalid') && e.target.value.trim()) { e.target.removeAttribute('aria-invalid'); $(`#${e.target.id}-error`).textContent = ''; } });

/* ---------- start ---------- */
const { data } = await request('GET', '/pieces'); pieces = data;
const want = location.hash.slice(1), start = pieces.some(p => p.id === want) ? want : 'kelch';
$('#pieces').innerHTML = pieces.map(p => `<label><input type="radio" name="piece" value="${p.id}"${p.id === start ? ' checked' : ''}><img src="assets/plates/thumb-${p.id}.webp" width="200" height="200" alt=""><span>${p.name}</span></label>`).join('');
materials(); update(); document.documentElement.dataset.ready = '';
