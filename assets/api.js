/* Mock backend. Same shape as a small REST API, but it runs in the browser:
   data lives in localStorage, answers take a moment, and bad input gets a 422 with field errors.
   Swap `request` for fetch() and the pages keep working. */
const KEY = 'kron.v1';

export const STAGES = ['Enquiry', 'Drawing', 'Workshop', 'Installed'];

// height or span in metres, weeks in the workshop, headroom the piece needs
const PIECES = [
  { id: 'kelch', name: 'Kelch', materials: ['Bronze', 'Amber glass'], height: 2.1, weeks: 14, lit: 'kelch-bronze-3', day: 'kelch-bronze-0', glassLit: 'kelch-glass-3', glassDay: 'kelch-glass-0' },
  { id: 'tor', name: 'Tor', materials: ['Bronze'], height: 2.9, weeks: 26, lit: 'tor-lit', day: 'tor-day' },
  { id: 'saeule', name: 'Säule', materials: ['Alabaster'], height: 2.5, weeks: 18, lit: 'saeule-lit', day: 'saeule-day' },
  { id: 'halm', name: 'Halm', materials: ['Bronze and opal glass'], height: 3.1, weeks: 12, lit: 'halm-lit', day: 'halm-day' },
  { id: 'mond', name: 'Mond', materials: ['Patinated bronze'], height: 2.0, weeks: 10, lit: 'mond-lit', day: 'mond-day' },
  { id: 'lot', name: 'Lot', materials: ['Opal and smoked glass'], height: 2.4, weeks: 16, lit: 'lot-lit', day: 'lot-day' },
  { id: 'falte', name: 'Falte', materials: ['Folded bronze'], height: 2.55, weeks: 20, lit: 'falte-lit', day: 'falte-day' }
];

const day = 864e5;
const seed = () => {
  const at = n => new Date(Date.now() - n * day).toISOString();
  const row = (ref, piece, material, room, hour, name, place, stage, age, note, log) =>
    ({ ref, piece, material, room, hour, name, place, stage, created: at(age), note, log: log.map(([t, n]) => ({ text: t, at: at(n) })) });
  return { next: 1047, rows: [
    row('K-1046', 'mond', 'Patinated bronze', 2.8, 'Night', 'Ines Falk', 'Reading room, Leipzig', 'Enquiry', 1, 'The wall is lime plaster, slightly pink.', [['Request received', 1]]),
    row('K-1045', 'kelch', 'Amber glass', 3.4, 'Dusk', 'Paul Brandt', 'Stairwell, Bremen', 'Enquiry', 3, '', [['Request received', 3]]),
    row('K-1043', 'halm', 'Bronze and opal glass', 4.2, 'Dusk', 'Mara Ossa', 'Hotel lobby, Graz', 'Drawing', 16, 'Has to stand clear of a revolving door.', [['Moved to Drawing', 9], ['Request received', 16]]),
    row('K-1041', 'saeule', 'Alabaster', 3.1, 'Night', 'Ruth Lindner', 'Waiting room, Ulm', 'Drawing', 31, '', [['Moved to Drawing', 20], ['Request received', 31]]),
    row('K-1038', 'falte', 'Folded bronze', 3.6, 'Daylight', 'Nele Thoma', 'Theatre foyer, Kiel', 'Workshop', 74, 'Dimmable from the lighting desk.', [['Moved to Workshop', 41], ['Moved to Drawing', 62], ['Request received', 74]]),
    row('K-1035', 'lot', 'Opal and smoked glass', 5.5, 'Dusk', 'Jonas Reuter', 'Private house, Basel', 'Workshop', 96, '', [['Moved to Workshop', 58], ['Moved to Drawing', 83], ['Request received', 96]]),
    row('K-1029', 'tor', 'Bronze', 4.8, 'Night', 'Clara Venn', 'Courtyard passage, Halle', 'Installed', 240, 'Open to visitors until 22:00.', [['Moved to Installed', 22], ['Moved to Workshop', 190], ['Moved to Drawing', 221], ['Request received', 240]])
  ] };
};

let memory;                                                       // used when storage is blocked
const read = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.rows) return s; } catch { /* blocked or damaged */ } return memory ??= seed(); };
const write = s => { memory = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* keep in memory */ } };

function check(b) {
  const e = {}, p = PIECES.find(p => p.id === b.piece);
  if (!p) e.piece = 'Choose a piece.';
  else if (!p.materials.includes(b.material)) e.material = `Choose a material for ${p.name}.`;
  if (!(b.room >= 2.2 && b.room <= 6)) e.room = 'Give a room height between 2.2 and 6 metres.';
  else if (p && b.room < p.height + .1) e.room = `${p.name} needs at least ${(p.height + .1).toFixed(1)} metres. Choose a lower piece or a higher room.`;
  if (!b.name?.trim()) e.name = 'Enter a name so we know who is asking.';
  if (!b.place?.trim()) e.place = 'Tell us which room and town it is for.';
  return e;
}

const routes = [
  ['GET', /^\/pieces$/, () => [200, PIECES]],
  ['GET', /^\/commissions$/, () => [200, read().rows]],
  ['POST', /^\/commissions$/, (_, b) => {
    const errors = check(b); if (Object.keys(errors).length) return [422, { errors }];
    const s = read(), now = new Date().toISOString();
    const r = { ref: `K-${s.next}`, piece: b.piece, material: b.material, room: +b.room, hour: b.hour, name: b.name.trim().slice(0, 60), place: b.place.trim().slice(0, 80),
      note: (b.note || '').trim().slice(0, 400), stage: STAGES[0], created: now, log: [{ text: 'Request received', at: now }] };
    write({ next: s.next + 1, rows: [r, ...s.rows] }); return [201, r];
  }],
  ['PATCH', /^\/commissions\/(K-\d+)$/, ([ref], b) => {
    const s = structuredClone(read()), r = s.rows.find(r => r.ref === ref);
    if (!r) return [404, { error: `There is no commission ${ref}.` }];
    if (!STAGES.includes(b.stage)) return [422, { error: 'Unknown stage.' }];
    if (r.stage !== b.stage) { r.stage = b.stage; r.log.unshift({ text: `Moved to ${b.stage}`, at: new Date().toISOString() }); }
    write(s); return [200, r];
  }],
  ['DELETE', /^\/commissions$/, () => { write(seed()); return [200, read().rows]; }]
];

export const traffic = [];                                        // the last requests, newest first

/** request('POST', '/commissions', body) resolves to { ok, status, data }. It never throws for 4xx. */
export async function request(method, path, body) {
  const t0 = performance.now();
  await new Promise(r => setTimeout(r, 140 + Math.random() * 260));
  let status = 404, data = { error: 'Not found' };
  for (const [m, re, run] of routes) { const hit = m === method && path.match(re); if (hit) { [status, data] = run(hit.slice(1), body || {}); break; } }
  traffic.unshift({ method, path, status, ms: Math.round(performance.now() - t0) }); traffic.length = Math.min(traffic.length, 12);
  dispatchEvent(new CustomEvent('kron:traffic'));
  return { ok: status < 400, status, data: structuredClone(data) };
}
