// Ujian pelayan jadual tanpa rangkaian: node worker-jadual/test.mjs
import assert from 'node:assert/strict';
import worker, { BASE, STUDENT_URL, clock, dayTime, parseGroups, byGroup, parseCourses, sessionLabel, fromStudent } from './src/index.js';
import { UIAM_URL, hari, masa } from './src/uiam.js';

// Penghurai masa
assert.equal(clock('09:00 AM'), 540);
assert.equal(clock('14:00 PM'), 840);
assert.equal(clock('12:00 PM'), 720);
assert.equal(clock('12:30 AM'), 30);
assert.equal(clock('0800'), 480);
assert.deepEqual(dayTime('TUESDAY<BR>( <em>09:00 AM-13:00 PM</em> )'), { d: 2, s: 540, e: 780 });
assert.deepEqual(dayTime('Khamis 0800-1000'), { d: 4, s: 480, e: 600 });
assert.equal(dayTime('TBA'), null);
assert.equal(sessionLabel('20264'), 'Okt 2026 hingga Feb 2027');
assert.equal(sessionLabel('20262'), 'Mac hingga Ogos 2026');

// Contoh halaman sintetik yang meniru struktur iCress
const INDEX = `<form id="form_submit">
  <input type="hidden" name="token1" id="token1" value="awal">
  <input   type="hidden"
     name ="lIIl" id ="lIIl" value="x" >
</form>
<script>
function check_form_before_submit(){
  document.getElementById('token1').value = 'akhir';
  document.getElementById('lIIl').value = 'y';
  $.ajax({ url: 'index_20264_result.cfm?id1=1&id2=2', type: 'post' });
}
</script>
<script>$('.find_cam_icress_student').select2({ ajax: { url: 'cfc/select.cfc?method=CAM_x', dataType: 'json' } });</script>`;
const RESULT = `<table><thead><tr><th>NO</th><th>COURSE</th><th>NAME</th><th>VIEW</th></tr></thead><tbody>
<tr class="gradeU"><td>1</td><td> CSC584 </td><td>ENTERPRISE PROGRAMMING</td><td><a href="index_20264_group.cfm?id=CSC584&amp;c=B">View</a></td></tr>
<tr class="gradeU"><td>2</td><td>ITS662</td><td>DATA MINING</td><td><a href="index_20264_group.cfm?id=ITS662&amp;c=B">View</a></td></tr>
</tbody></table>`;
const row = (dt, g, room) => `<tr><td>1.</td><td><strong>${dt}</strong></td><td><strong> ${g} </strong></td><td>BOTH - Fulltime<br>and Part-time</td><td>First Timer</td><td>${room}</td></tr>`;
const HEADROW = '<thead><tr><th>NO</th><th>DAY TIME</th><th>GROUP</th><th>MODE</th><th>STATUS</th><th>ROOM</th></tr></thead>';
const GROUPS = {
  CSC584: `<table>${HEADROW}<tbody>${row('MONDAY<BR>( <em>08:00 AM-10:00 AM</em> )', 'CS2305A', 'BK1')}${row('MONDAY<BR>( <em>09:00 AM-10:00 AM</em> )', 'CS2305A', 'BK1')}${row('WEDNESDAY<BR>( <em>14:00 PM-16:00 PM</em> )', 'CS2305A', 'MK6')}${row('TUESDAY<BR>( <em>10:00 AM-12:00 PM</em> )', 'CS2305B', 'BK2')}</tbody></table>`,
  // Kampus lain tiada lajur MODE dan tajuk berada dalam tbody
  ITS662: `<table><tbody><tr><td>NO</td><td>DAY TIME</td><td>GROUP</td><td>ROOM</td></tr><tr><td>1</td><td>MONDAY( 09:00 AM-11:00 AM )</td><td>CS2305A</td><td>DK3</td></tr></tbody></table>`
};

assert.deepEqual(parseCourses(RESULT).map(c => c.code), ['CSC584', 'ITS662']);
assert.equal(parseCourses(RESULT)[0].name, 'ENTERPRISE PROGRAMMING');
const g = byGroup(parseGroups(GROUPS.CSC584));
assert.deepEqual(g.map(x => x.group), ['CS2305A', 'CS2305B']);
assert.deepEqual(g[0].slots.map(s => [s.d, s.s, s.e]), [[1, 480, 600], [3, 840, 960]], 'slot bertindih digabungkan');
assert.equal(parseGroups(GROUPS.ITS662)[0].room, 'DK3');

// Pelayan penuh dengan fetch tiruan
let posted = null, calls = 0;
const fake = async (u, init) => {
  calls++;
  const url = new URL(u);
  assert.equal(url.origin + '/', new URL(BASE).origin + '/');
  const p = url.pathname.replace('/estudent/class_timetable/', '');
  if (p === 'index.cfm') return new Response('', { status: 302, headers: { location: 'index_20264.cfm', 'set-cookie': 'CFID=42; path=/' } });
  assert.match(init.headers.cookie || '', /CFID=42/);
  if (p === 'index_20264.cfm') return new Response(INDEX);
  if (p === 'cfc/select.cfc') return new Response(JSON.stringify({ results: [{ id: 'B', text: 'SHAH ALAM' }, { id: 'X', text: 'X' }, { id: 'J', text: 'SEGAMAT' }] }));
  if (p === 'index_20264_result.cfm') { assert.equal(init.method, 'POST'); posted = new URLSearchParams(init.body); return new Response(RESULT); }
  if (p === 'index_20264_group.cfm') return new Response(GROUPS[url.searchParams.get('id')]);
  throw new Error('tidak dijangka ' + u);
};
const env = { ALLOWED_ORIGINS: 'https://bijaklabur.my' };
const call = async path => {
  const r = await worker.fetch(new Request('https://jadual.siswacap.my' + path, { headers: { origin: 'https://bijaklabur.my' } }), env, null, { fetch: fake, cache: null });
  return [r.status, await r.json(), r];
};

let [s, d, r] = await call('/campuses');
assert.equal(s, 200); assert.deepEqual(d.map(c => c.id), ['B', 'J']);
assert.equal(r.headers.get('access-control-allow-origin'), 'https://bijaklabur.my');

[s, d] = await call('/session');
assert.deepEqual(d, { code: '20264', label: 'Okt 2026 hingga Feb 2027' });

[s, d] = await call('/courses?campus=b&faculty=cd');
assert.equal(s, 200); assert.equal(d.length, 2);
assert.equal(posted.get('token1'), 'akhir'); assert.equal(posted.get('lIIl'), 'y');
assert.equal(posted.get('search_campus'), 'B'); assert.equal(posted.get('search_faculty'), 'CD');

[s, d] = await call('/groups?campus=B&course=CSC584');
assert.equal(s, 200); assert.equal(d[1].group, 'CS2305B');

[s, d] = await call('/timetable?campus=B&pick=ITS662.CS2305A,CSC584.CS2305A,CSC584.CS9999Z,ABC123.CS2305A');
assert.equal(s, 200);
assert.deepEqual(d.items.map(i => i.course), ['ITS662', 'CSC584'], 'susunan ikut pilihan');
assert.equal(d.items[1].name, 'ENTERPRISE PROGRAMMING');
assert.deepEqual(d.missing.map(m => m.why).sort(), ['kumpulan', 'kursus']);

// Input tidak sah ditolak tanpa menghubungi UiTM
calls = 0;
[s] = await call('/courses?campus=B%27--'); assert.equal(s, 400);
[s] = await call('/timetable?campus=B&pick=' + Array(16).fill('CSC584.A1').join(',')); assert.equal(s, 400);
assert.equal(calls, 0);

// Asal tidak dibenarkan tidak mendapat pengepala CORS
r = await worker.fetch(new Request('https://jadual.siswacap.my/', { headers: { origin: 'https://jahat.example' } }), env, null, { fetch: fake, cache: null });
assert.equal(r.headers.get('access-control-allow-origin'), null);

// iCress tidak menjawab -> 502 dengan mesej BM
r = await worker.fetch(new Request('https://jadual.siswacap.my/campuses'), env, null, { fetch: async () => new Response('', { status: 503 }), cache: null });
assert.equal(r.status, 502); assert.match((await r.json()).error, /iCress/);


// Jadual pelajar mengikut No. Pelajar (cdn.uitm.link)
const STU = {
  '2026-10-05': { hari: 'Monday', jadual: [{ course_desc: 'HALAL INDUSTRY', courseid: 'IHM521', groups: 'IC2205A', masa: '08:00 AM - 10:00 AM', bilik: 'BK 1' }, { course_desc: 'ENGLISH', courseid: 'ELC590', groups: 'IC2205B', masa: '14:00 PM - 16:00 PM', bilik: 'DK 2' }] },
  '2026-10-12': { hari: 'Monday', jadual: [{ course_desc: 'HALAL INDUSTRY', courseid: 'IHM521', groups: 'IC2205A', masa: '08:00 AM - 10:00 AM', bilik: 'BK 1' }] },
  '2026-10-07': { hari: 'Wednesday', jadual: [{ course_desc: 'HALAL INDUSTRY', courseid: 'IHM521', groups: 'IC2205A', masa: '10:00 AM - 12:00 PM', bilik: 'BK 3' }, { courseid: '', masa: 'x' }] },
  meta: 'abaikan'
};
let st = fromStudent(STU);
assert.equal(st.dates, 3);
assert.deepEqual(st.items.map(i => i.course + '.' + i.group), ['ELC590.IC2205B', 'IHM521.IC2205A']);
assert.deepEqual(st.items[1].slots, [{ d: 1, s: 480, e: 600, room: 'BK 1', mode: '' }, { d: 3, s: 600, e: 720, room: 'BK 3', mode: '' }]);
assert.deepEqual(st.items[0].slots[0], { d: 1, s: 840, e: 960, room: 'DK 2', mode: '' });
assert.deepEqual(fromStudent(null), { items: [], dates: 0 });
{
  const env2 = { ALLOWED_ORIGINS: 'https://bijaklabur.my' };
  let asked = '', status = 200;
  const f = async u => { asked = String(u); return new Response(status === 200 ? JSON.stringify(STU) : 'x', { status }); };
  const req = id => worker.fetch(new Request('https://j.example/pelajar?id=' + id, { headers: { origin: 'https://bijaklabur.my' } }), env2, null, { fetch: f, cache: null });
  let r = await req('2023123456'), d = await r.json();
  assert.equal(r.status, 200); assert.equal(asked, STUDENT_URL + '2023123456.json');
  assert.equal(d.items.length, 2); assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal((await req('12345')).status, 400);
  assert.equal((await req('abc1234567')).status, 400);
  status = 404; assert.equal((await req('2023999999')).status, 404);
  status = 500; assert.equal((await req('2023999999')).status, 502);
  // Tanpa asal yang dibenarkan: ditolak sebelum menghubungi UiTM
  asked = '';
  r = await worker.fetch(new Request('https://j.example/pelajar?id=2023123456'), env2, null, { fetch: f, cache: null });
  assert.equal(r.status, 403); assert.equal(asked, '');
  // Had kadar
  const tolak = { PELAJAR_LIMIT: { limit: async () => ({ success: false }) }, JADUAL_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await worker.fetch(new Request('https://j.example/pelajar?id=2023123456', { headers: { origin: 'https://bijaklabur.my' } }), { ...env2, ...tolak }, null, { fetch: f, cache: null })).status, 429);
  assert.equal((await worker.fetch(new Request('https://j.example/campuses'), { ...env2, ...tolak }, null, { fetch: f, cache: null })).status, 429);
}

// Parameter rawak tidak mengubah kunci cache
{
  const keys = [];
  const cache = { match: async k => { keys.push(k.url); return new Response('{}', { headers: { 'content-type': 'application/json' } }); }, put: async () => {} };
  await worker.fetch(new Request('https://j.example/courses?campus=b&x=1'), env, null, { fetch: fake, cache });
  await worker.fetch(new Request('https://j.example/courses?zz=9&campus=B'), env, null, { fetch: fake, cache });
  assert.deepEqual(keys, ['https://j.example/courses?campus=B', 'https://j.example/courses?campus=B']);
}

// Pautan iCress ke hos luar tidak diikuti (kuki sesi tidak bocor)
{
  const urls = [];
  const f = async u => { urls.push(String(u)); return new Response('', { status: 302, headers: { location: 'https://jahat.example/curi' } }); };
  const r = await worker.fetch(new Request('https://j.example/campuses'), env, null, { fetch: f, cache: null });
  assert.equal(r.status, 502); assert.ok(urls.every(u => u.startsWith(BASE)));
}
// UIAM: hari dan masa dalam bentuk sebenar halaman Course Schedule
assert.deepEqual(hari('T-TH'), [2, 4]); assert.deepEqual(hari('M-W'), [1, 3]); assert.deepEqual(hari('MTWTHF'), [1, 2, 3, 4, 5]);
assert.deepEqual(hari('THUR'), [4]); assert.deepEqual(hari('SUN'), [7]); assert.deepEqual(hari('XYZ'), []); assert.deepEqual(hari(''), []);
assert.deepEqual(masa('2 - 3.20 PM'), [840, 920]); assert.deepEqual(masa('8.30 - 9.50 AM'), [510, 590]);
assert.deepEqual(masa('11.30 - 12.50 PM'), [690, 770]); assert.deepEqual(masa('11.30 - 12.50 AM'), [690, 770]);
assert.deepEqual(masa('10 - 1 PM'), [600, 780]); assert.equal(masa(' PM'), null); assert.equal(masa('25 - 3 PM'), null);
{
  const slot = (h, m, b) => `<tr valign="top"><td width="10%" align="left">${h}</td><td width="20%" align="left">${m}</td><td width="25%" align="left">${b}</td><td width="45%" align="left">PENSYARAH CONTOH</td></tr>`;
  const baris = (k, s, isi) => `<tr bgcolor=ddddf5 valign="top"><td width="9%" align="left"  >${k}</td><td width="3%" align="left" >${s}</td><td width="25%" align="left" >Programming &amp; Logic</td><td width="3%">3</td><td width="60%"><table width="100%">${isi}</table></td></tr>`;
  const HTML = `<table><tr><td width="9%"><b>Code</b></td><td width="3%"><b>Sect</b></td></tr>${baris('BICS 1301', 1, slot('T-TH', '2 - 3.20 PM', 'LAB 5') + slot('T-TH', '2 - 3.20 PM', 'LAB 5'))}${baris('BICS 1301', 2, slot('', ' PM', ''))}${baris('BICS 1304', 1, slot('MON', '10 - 11.20 AM', 'LR 1'))}</table>`;
  let diminta = '', status = 200;
  const f = async u => { diminta = String(u); return new Response(HTML, { status }); };
  const minta = q => worker.fetch(new Request('https://j.example/uiam/' + q), env, null, { fetch: f, cache: null });
  let r = await minta('kumpulan?kuly=kict&course=bics1301&sem=1&ses=2026/2027'), d = await r.json();
  assert.equal(r.status, 200);
  assert.ok(diminta.startsWith(UIAM_URL + '?') && new URL(diminta).searchParams.get('course') === 'BICS 1301' && new URL(diminta).searchParams.get('ctype') === '<');
  assert.deepEqual(d, [
    { group: 'Seksyen 1', name: 'Programming & Logic', slots: [{ d: 2, s: 840, e: 920, room: 'LAB 5', mode: '' }, { d: 4, s: 840, e: 920, room: 'LAB 5', mode: '' }] },
    { group: 'Seksyen 2', name: 'Programming & Logic', slots: [] }]);
  assert.ok(!JSON.stringify(d).includes('PENSYARAH'));
  assert.equal((await minta('kumpulan?kuly=KICT&course=BICS9999&sem=1&ses=2026/2027')).status, 404);
  diminta = '';
  for (const q of ['kumpulan?kuly=JAHAT&course=BICS1301&sem=1&ses=2026/2027', 'kumpulan?kuly=KICT&course=%3Cx%3E&sem=1&ses=2026/2027', 'kumpulan?kuly=KICT&course=BICS1301&sem=9&ses=2026/2027', 'kumpulan?kuly=KICT&course=BICS1301&sem=1&ses=26']) assert.equal((await minta(q)).status, 400, q);
  assert.equal(diminta, '');
  status = 302; r = await minta('kumpulan?kuly=KICT&course=BICS1301&sem=1&ses=2026/2027');
  assert.equal(r.status, 502); assert.match((await r.json()).error, /UIAM/);
  assert.ok((await (await minta('kuliyyah')).json()).some(k => k.id === 'KICT'));
}
// iCress lambat atau rosak: salinan terakhir dihidangkan dengan tarikhnya, dan disegarkan semula apabila pulih
{
  const peti = new Map(), cache = { match: async k => peti.get(k.url)?.clone(), put: async (k, r) => { peti.set(k.url, r.clone()); } };
  const kunci = 'https://jadual.siswacap.my/campuses', H = { origin: 'https://bijaklabur.my' };
  let mod = 'rosak', kerja = [];
  const f = async (u, i) => {
    if (mod === 'ok') return fake(u, i);
    if (mod === 'kosong') return new Response('<html>Penyelenggaraan</html>');
    calls++; if (mod === 'lambat') { await new Promise(z => setTimeout(z, 80)); return fake(u, i); }
    return new Response('', { status: 503 });
  };
  const minta = (p = '/campuses') => worker.fetch(new Request('https://jadual.siswacap.my' + p, { headers: H }), env, { waitUntil: p => kerja.push(p) }, { fetch: f, cache, tunggu: 20 });
  assert.equal((await minta()).status, 502, 'tiada salinan: ralat seperti biasa');
  mod = 'ok'; let r = await minta(); const asal = await r.json(); await Promise.all(kerja);
  assert.equal(r.headers.get('x-jadual-lama'), null);
  // Cache biasa tamat, iCress rosak
  peti.delete(kunci); mod = 'rosak'; r = await minta();
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), asal);
  assert.ok(Date.now() - Date.parse(r.headers.get('x-jadual-lama')) < 60000);
  assert.equal(r.headers.get('access-control-allow-origin'), H.origin); assert.match(r.headers.get('access-control-expose-headers'), /x-jadual-lama/);
  assert.match(r.headers.get('cache-control'), /max-age=120$/);
  // Permintaan berikutnya terus daripada cache dan masih bertanda
  calls = 0; r = await minta(); assert.equal(calls, 0); assert.ok(r.headers.get('x-jadual-lama'));
  // Lambat: salinan dahulu, kemudian cache disegarkan di belakang tabir
  peti.delete(kunci); mod = 'lambat'; kerja = []; r = await minta(); assert.ok(r.headers.get('x-jadual-lama'));
  await Promise.all(kerja); r = await minta(); assert.equal(r.headers.get('x-jadual-lama'), null);
  // Input tidak sah tetap 400, dan jadual pelajar tidak pernah disimpan
  assert.equal((await minta('/courses?campus=B%27--')).status, 400);
  assert.equal((await minta('/_lama/campuses')).status, 404);
  // Halaman penyelenggaraan (200 tanpa data) tidak menimpa salinan yang baik
  mod = 'ok'; kerja = []; await minta('/session'); await Promise.all(kerja);
  peti.delete('https://jadual.siswacap.my/session'); mod = 'kosong'; r = await minta('/session');
  assert.equal(r.status, 200); assert.equal((await r.json()).code, '20264'); assert.ok(r.headers.get('x-jadual-lama'));
  // Begitu juga /groups: senarai kursus kosong bukan 404 "kursus tiada"
  const g = '/groups?campus=B&course=CSC584';
  mod = 'ok'; kerja = []; r = await minta(g); assert.equal(r.status, 200); const kump = await r.json(); await Promise.all(kerja);
  for (const k of [...peti.keys()]) if (!k.includes('_lama')) peti.delete(k);
  mod = 'kosong'; r = await minta(g);
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), kump); assert.ok(r.headers.get('x-jadual-lama'));
  // Cache yang gagal menulis tidak merosakkan jawapan
  mod = 'ok'; r = await worker.fetch(new Request(kunci), env, null, { fetch: f, cache: { match: async () => undefined, put: async () => { throw new Error('penuh'); } } });
  assert.equal(r.status, 200);
  const sebelum = peti.size;
  await worker.fetch(new Request('https://jadual.siswacap.my/pelajar?id=2023123456', { headers: H }), env, null, { fetch: async () => new Response(JSON.stringify(STU)), cache });
  assert.equal(peti.size, sebelum);
}
// Tamat masa diingati seketika: permintaan seterusnya gagal tanpa menunggu UiTM, salinan lama tetap dihidangkan
{
  const peti = new Map(), cache = { match: async k => peti.get(k.url)?.clone(), put: async (k, r) => { peti.set(k.url, r.clone()); } };
  let panggil = 0, mod = 'mati';
  const f = async (u, i) => { if (mod === 'ok') return fake(u, i); panggil++; throw new DOMException('tamat', 'TimeoutError'); };
  const H = { origin: 'https://bijaklabur.my' };
  const minta = (p, e = env) => worker.fetch(new Request('https://j.example' + p, { headers: H }), e, null, { fetch: f, cache, tunggu: 20 });
  let r = await minta('/campuses');
  assert.equal(r.status, 504); assert.match((await r.json()).error, /iCress.*bukan salah anda/);
  assert.match(peti.get('https://j.example/_gagal/icress').headers.get('cache-control'), /max-age=60$/);
  panggil = 0;
  for (const p of ['/campuses', '/session', '/courses?campus=B', '/timetable?campus=B&pick=CSC584.CS2305A']) assert.equal((await minta(p)).status, 504, p);
  assert.equal(panggil, 0, 'iCress tidak dihubungi semula');
  assert.equal((await minta('/courses?campus=B%27--')).status, 400, 'input tidak sah tetap 400');
  assert.equal((await minta('/_gagal/icress')).status, 404);
  assert.equal((await minta('/campuses', { ...env, JADUAL_LIMIT: { limit: async () => ({ success: false }) } })).status, 429, 'had kadar kekal');
  assert.equal((await minta('/uiam/kuliyyah')).status, 200);
  // Sumber jadual pelajar berasingan daripada iCress
  r = await minta('/pelajar?id=2023123456'); assert.equal(r.status, 504); assert.equal(panggil, 1);
  r = await minta('/pelajar?id=2023123456'); assert.match((await r.json()).error, /pelajar/); assert.equal(panggil, 1);
  // Salinan lama masih dihidangkan semasa penanda aktif
  peti.clear(); mod = 'ok'; await minta('/campuses'); peti.delete('https://j.example/campuses');
  mod = 'mati'; await minta('/session'); panggil = 0; r = await minta('/campuses');
  assert.equal(r.status, 200); assert.ok(r.headers.get('x-jadual-lama')); assert.equal(panggil, 0);
  // Selepas penanda tamat, UiTM dicuba semula
  peti.clear(); mod = 'ok'; assert.equal((await minta('/campuses')).status, 200);
}
console.log('Semua ujian pelayan jadual lulus');
