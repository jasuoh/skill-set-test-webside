import { request, traffic, STAGES } from './api.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const date = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const count = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
let rows = [], pieces = {}, stage = 'All', query = '', open = location.hash.slice(1);

const match = r => (stage === 'All' || r.stage === stage) && [r.ref, r.name, r.place, pieces[r.piece].name].join(' ').toLowerCase().includes(query);

function list() {
  const shown = rows.filter(match), n = s => rows.filter(r => s === 'All' || r.stage === s).length;
  const going = rows.filter(r => r.stage !== 'Installed').length, fresh = n('Enquiry');
  $('#summary').textContent = `${count[going] ?? going} in progress. ${fresh ? `${count[fresh] ?? fresh} waiting for a first answer.` : 'Nothing is waiting for an answer.'}`;
  $('#stages').innerHTML = ['All', ...STAGES].map(s => `<button type="button" data-stage="${s}" aria-pressed="${s === stage}">${s} <span>${n(s)}</span></button>`).join('');
  $('#rows').innerHTML = shown.map(r => `<li><button type="button" data-ref="${r.ref}" aria-current="${r.ref === open}">
      <img src="assets/plates/thumb-${r.piece}.webp" width="200" height="200" alt="">
      <span class="who"><b>${esc(pieces[r.piece].name)}</b><span>${esc(r.name)}</span></span>
      <span class="where">${esc(r.place)}</span>
      <span class="state" data-step="${STAGES.indexOf(r.stage)}">${r.stage}</span>
      <span class="ref">${r.ref}<span>${date(r.created)}</span></span></button></li>`).join('')
    || `<li class="none">No commission matches. <button class="plain" type="button" data-clear>Show all commissions</button></li>`;
}
function sheet() {
  const r = rows.find(r => r.ref === open), el = $('#sheet');
  if (!r) { el.innerHTML = '<p class="empty">Choose a commission to see its details.</p>'; return; }
  const p = pieces[r.piece], i = STAGES.indexOf(r.stage), glass = /amber/i.test(r.material), next = STAGES[i + 1];
  const pic = r.piece === 'kelch' ? `kelch-${glass ? 'glass' : 'bronze'}-${{ Daylight: 0, Dusk: 2, Night: 3 }[r.hour]}` : r.hour === 'Daylight' ? p.day : p.lit;
  el.innerHTML = `<img src="assets/plates/${pic}.webp" width="1200" height="900" alt="${esc(p.name)} in ${esc(r.material.toLowerCase())}">
    <h2>${esc(p.name)} for ${esc(r.name)}</h2>
    <ol class="steps">${STAGES.map((s, k) => `<li${k === i ? ' aria-current="step"' : k < i ? ' class="past"' : ''}>${s}</li>`).join('')}</ol>
    <div class="moves">${next ? `<button class="main" type="button" data-move="${next}">Move to ${next}</button>` : '<p>Installed. Nothing left to do.</p>'}${i ? `<button class="plain" type="button" data-move="${STAGES[i - 1]}">Back to ${STAGES[i - 1]}</button>` : ''}</div>
    <dl><div><dt>Room</dt><dd>${esc(r.place)}, ${r.room.toFixed(1)} m high</dd></div><div><dt>Material</dt><dd>${esc(r.material)}</dd></div>
      <div><dt>Mostly seen</dt><dd>${esc(r.hour)}</dd></div><div><dt>Time to make</dt><dd>${p.weeks} weeks</dd></div>${r.note ? `<div><dt>Note</dt><dd>${esc(r.note)}</dd></div>` : ''}</dl>
    <h3>History</h3><ul class="log">${r.log.map(l => `<li><span>${esc(l.text)}</span><time datetime="${l.at}">${date(l.at)}</time></li>`).join('')}</ul>`;
}
const wide = matchMedia('(min-width: 1001px)');
function show(ref, move) {
  open = ref; history.replaceState(null, '', `#${ref}`); list(); sheet();
  if (move && !wide.matches) { $('#sheet').scrollIntoView(); $('#sheet').focus({ preventScroll: true }); }
  else if (move) $(`[data-ref="${ref}"]`)?.focus();
}
async function load() {
  const r = await request('GET', '/commissions'); rows = r.data;
  if (!rows.some(r => r.ref === open)) open = rows[0]?.ref; list(); sheet();
}

$('#stages').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; stage = b.dataset.stage; list(); $(`[data-stage="${stage}"]`).focus(); });
$('#find').addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); list(); });
$('#rows').addEventListener('click', e => {
  if (e.target.closest('[data-clear]')) { stage = 'All'; query = $('#find').value = ''; list(); $('#find').focus(); return; }
  const b = e.target.closest('[data-ref]'); if (b) show(b.dataset.ref, true);
});
$('#sheet').addEventListener('click', async e => {
  const b = e.target.closest('[data-move]'); if (!b || b.disabled) return;
  b.disabled = true; b.textContent = 'Moving';
  const r = await request('PATCH', `/commissions/${open}`, { stage: b.dataset.move });
  if (r.ok) rows = rows.map(x => x.ref === r.data.ref ? r.data : x);
  list(); sheet(); ($('#sheet .main') || $('#sheet')).focus({ preventScroll: true });
  if (r.ok) $('#summary').textContent = `${r.data.ref} is now in ${r.data.stage}.`;
});
$('#reset').addEventListener('click', async () => { const r = await request('DELETE', '/commissions'); rows = r.data; open = rows[0].ref; stage = 'All'; list(); sheet(); });
const log = () => { $('#traffic').innerHTML = traffic.map(t => `<tr><td>${t.method}</td><td>${esc(t.path)}</td><td>${t.status}</td><td>${t.ms} ms</td></tr>`).join(''); };
addEventListener('kron:traffic', log);

pieces = Object.fromEntries((await request('GET', '/pieces')).data.map(p => [p.id, p]));
await load(); document.documentElement.dataset.ready = '';
