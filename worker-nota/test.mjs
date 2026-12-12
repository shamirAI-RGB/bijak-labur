// Ujian pelayan nota tanpa rangkaian: node worker-nota/test.mjs
import assert from 'node:assert/strict';
import worker, { sha256, samaMasa, hashKunci, MIN_KUNCI, waNumber, price, sanitizeSettings, adUrl, sanitizeAd, live, mergeText, stockSyms, parseChart, parseCarta, sanitizeTanya, mimeTanya, TANYA_HARIAN } from './src/index.js';

assert.equal(waNumber('010-254 6720'), '60102546720');
assert.equal(waNumber('0176040973'), '60176040973');
assert.equal(waNumber('+60 17-604 0973'), '60176040973');
assert.equal(waNumber('abc'), '');
assert.equal(price('15.50'), 15.5);
assert.equal(price('12,9'), 12.9);
assert.equal(price('-3'), 0);
assert.deepEqual(sanitizeSettings({ wa: [{ no: '0102546720' }, { no: 'x' }] }).wa, [{ no: '60102546720', label: 'WhatsApp 1' }]);

// KV palsu dalam memori
class KV {
  constructor() { this.m = new Map(); }
  async get(k, type) { const e = this.m.get(k); if (!e) return null; if (type === 'json') return JSON.parse(e.v); return e.v; }
  async getWithMetadata(k) { const e = this.m.get(k); return e ? { value: e.v, metadata: e.meta } : { value: null, metadata: null }; }
  async put(k, v, o = {}) { this.m.set(k, { v, meta: o.metadata, ttl: o.expirationTtl }); }
  async delete(k) { this.m.delete(k); }
}
const KEY = 'kunci-ujian-panjang-123';
const env = { NOTA: new KV(), OWNER_KEY_HASH: await sha256(KEY), ALLOWED_ORIGINS: 'https://bijaklabur.my' };
const B = 'https://nota.siswacap.my';
const call = (path, init = {}, key) => worker.fetch(new Request(B + path, { ...init, headers: { Origin: 'https://bijaklabur.my', ...(key ? { Authorization: 'Bearer ' + key } : {}), ...(init.headers || {}) } }), env);

// Awam: kosong dengan tetapan lalai
let r = await call('/notes');
assert.equal(r.status, 200);
assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://bijaklabur.my');
let j = await r.json();
assert.deepEqual(j.notes, []);
assert.equal(j.settings.wa[0].no, '60102546720');
assert.equal(j.settings.wa[1].no, '60176040973');
assert.equal(j.settings.msg, 'Hi saya berminat nak beli nota untuk belajar');

// Pemilik: kunci salah ditolak
assert.equal((await call('/admin/check')).status, 401);
assert.equal((await call('/admin/check', {}, 'kunci-salah-sekali-123')).status, 401);
assert.equal((await call('/admin/check', {}, KEY)).status, 200);
// Kunci masih skema lama (cincang tanpa garam dalam repo): /admin/check memberi amaran supaya pemilik menukarnya
assert.equal((await (await call('/admin/check', {}, KEY)).json()).lemah, true);
// Had cubaan: apabila had habis, kunci yang betul pun ditolak buat sementara
env.ADMIN_LIMIT = { limit: async () => ({ success: false }) };
assert.equal((await call('/admin/check', {}, KEY)).status, 429);
delete env.ADMIN_LIMIT;

// Muat naik
const pdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]);
const form = () => {
  const f = new FormData();
  f.set('title', 'Nota HIM101 Pengenalan Halal'); f.set('code', 'him101'); f.set('price', '15'); f.set('pages', '42'); f.set('desc', 'Bab 1 hingga 5');
  f.set('file', new File([pdf], 'him101.pdf', { type: 'application/pdf' }));
  f.set('preview', new File([new Uint8Array([255, 216, 255])], 'p.jpg', { type: 'image/jpeg' }));
  return f;
};
assert.equal((await call('/admin/notes', { method: 'POST', body: form() })).status, 401);
r = await call('/admin/notes', { method: 'POST', body: form() }, KEY);
assert.equal(r.status, 201);
const note = (await r.json()).note;
assert.equal(note.code, 'HIM101');
assert.equal(note.price, 15);
assert.ok(note.preview.startsWith(`/notes/${note.id}/preview`));

// Jenis fail ditolak
const bad = form(); bad.set('file', new File([pdf], 'virus.exe'));
assert.equal((await call('/admin/notes', { method: 'POST', body: bad }, KEY)).status, 400);

// Awam melihat nota tetapi tiada fail penuh
j = await (await call('/notes')).json();
assert.equal(j.notes.length, 1);
assert.equal(j.notes[0].name, undefined);
r = await call(note.preview);
assert.equal(r.headers.get('Content-Type'), 'image/jpeg');
assert.equal((await call(`/admin/notes/${note.id}/file`)).status, 401);
r = await call(`/admin/notes/${note.id}/file`, {}, KEY);
assert.deepEqual(new Uint8Array(await r.arrayBuffer()), pdf);
assert.match(r.headers.get('Content-Disposition'), /him101\.pdf/);

// Pautan pembeli
j = await (await call(`/admin/notes/${note.id}/link`, { method: 'POST' }, KEY)).json();
const path = new URL(j.url).pathname;
r = await call(path);
assert.equal(r.status, 200);
assert.deepEqual(new Uint8Array(await r.arrayBuffer()), pdf);
assert.equal((await call('/dl/abcdefghijkmnpqrstuvwxyz23')).status, 404);

// Sunting dan sembunyi
r = await call(`/admin/notes/${note.id}`, { method: 'PATCH', body: JSON.stringify({ price: '20', hidden: true }), headers: { 'Content-Type': 'application/json' } }, KEY);
assert.equal((await r.json()).note.price, 20);
assert.equal((await (await call('/notes')).json()).notes.length, 0);
assert.equal((await (await call('/admin/notes', {}, KEY)).json()).notes.length, 1);

// Tetapan dan QR
r = await call('/admin/settings', { method: 'PUT', body: JSON.stringify({ wa: [{ no: '0102546720', label: 'Shamir' }], msg: 'Hai', payNote: 'Bayar' }) }, KEY);
assert.equal((await r.json()).settings.wa[0].label, 'Shamir');
assert.equal((await call('/admin/qr', { method: 'PUT', body: 'x', headers: { 'Content-Type': 'text/html' } }, KEY)).status, 400);
r = await call('/admin/qr', { method: 'PUT', body: new Uint8Array([137, 80, 78, 71]), headers: { 'Content-Type': 'image/png' } }, KEY);
assert.equal(r.status, 200);
j = await (await call('/notes')).json();
assert.ok(j.settings.qr.startsWith('/qr?v='));
assert.equal((await call('/qr')).headers.get('Content-Type'), 'image/png');
// Fail yang dihidangkan tidak boleh menjalankan skrip walaupun dibuka terus
{ const q = await call('/qr'); assert.equal(q.headers.get('Content-Security-Policy'), "default-src 'none'; sandbox"); assert.equal(q.headers.get('X-Content-Type-Options'), 'nosniff'); }

// Padam
assert.equal((await call(`/admin/notes/${note.id}`, { method: 'DELETE' }, KEY)).status, 200);
assert.equal(env.NOTA.m.has('f:' + note.id), false);
assert.equal(env.NOTA.m.has('p:' + note.id), false);
assert.equal((await call(note.preview)).status, 404);

// Tukar kunci
assert.equal((await call('/admin/key', { method: 'POST', body: JSON.stringify({ key: 'pendek' }) }, KEY)).status, 400);
assert.equal((await call('/admin/key', { method: 'POST', body: JSON.stringify({ key: 'x'.repeat(MIN_KUNCI - 1) }) }, KEY)).status, 400);
assert.equal((await call('/admin/key', { method: 'POST', body: JSON.stringify({ key: 'kunci-baharu-yang-panjang' }) }, KEY)).status, 200);
// Selepas ditukar: kunci lama (dan cincang dalam repo) tidak lagi diterima, kunci baharu disimpan sebagai cincang bergaram dalam KV
assert.equal((await call('/admin/check', {}, KEY)).status, 401);
r = await call('/admin/check', {}, 'kunci-baharu-yang-panjang');
assert.equal(r.status, 200); assert.equal((await r.json()).lemah, false);
{
  const rec = JSON.parse(env.NOTA.m.get('owner2').v);
  assert.equal(rec.v, 2); assert.match(rec.salt, /^[0-9a-f]{32}$/); assert.equal(rec.hash, await sha256(`${rec.salt}:kunci-baharu-yang-panjang`));
  assert.ok(!JSON.stringify(rec).includes('kunci-baharu'), 'kunci tidak disimpan');
  assert.equal(env.NOTA.m.has('owner'), false);
  const a = await hashKunci('sama'), b = await hashKunci('sama');
  assert.notEqual(a.hash, b.hash, 'garam rawak');
  assert.ok(samaMasa('abc123', 'abc123') && !samaMasa('abc123', 'abc124') && !samaMasa('abc', 'abcd') && !samaMasa('', ''));
}

const KEY2 = 'kunci-baharu-yang-panjang';   // kunci telah ditukar di atas
// Iklan
assert.equal(adUrl('http://kedai.my'), null, 'iklan mesti https'); assert.equal(adUrl('https://user:pw@kedai.my'), null, 'tiada bukti kelayakan dalam URL'); assert.equal(adUrl('javascript:alert(1)'), null); assert.equal(adUrl(''), ''); assert.equal(adUrl('https://kedai.my/a?b=1'), 'https://kedai.my/a?b=1');
assert.throws(() => sanitizeAd({ url: 'ftp://x' }), /https/); assert.throws(() => sanitizeAd({ aktif: '1' }), /Tajuk/);
const d = new Date('2026-10-04T20:00:00Z');   // 5 Okt, 4 pagi waktu Malaysia
assert.equal(live({ aktif: true, tajuk: 'A', mula: '2026-10-05' }, d), true);
assert.equal(live({ aktif: true, tajuk: 'A', tamat: '2026-10-04' }, d), false);
assert.equal(live({ aktif: false, tajuk: 'A' }, d), false);
r = await call('/iklan'); j = await r.json();
assert.equal(r.status, 200); assert.deepEqual(j.slots, [null, null, null, null]); assert.equal(j.wa, '60102546720');
assert.equal((await call('/admin/iklan')).status, 401);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
let fd = new FormData();
for (const [k, v] of Object.entries({ tajuk: 'Kedai Kopi Pak Ali', teks: 'Diskaun 10% untuk pelajar', nama: 'Pak Ali Sdn Bhd', url: 'https://kopi.my', aktif: 'on' })) fd.set(k, v);
fd.set('gambar', new Blob([PNG], { type: 'image/png' }), 'iklan.png');
r = await call('/admin/iklan/2', { method: 'PUT', body: fd }, KEY2); assert.equal(r.status, 200, await r.clone().text()); assert.equal((await r.json()).live, true);
j = await (await call('/iklan')).json();
assert.equal(j.slots[0], null); assert.equal(j.slots[1].tajuk, 'Kedai Kopi Pak Ali'); assert.equal(j.slots[1].url, '/iklan/2/klik'); assert.match(j.slots[1].gambar, /^\/iklan\/2\/gambar\?v=/);
assert.equal(j.slots[1].urlAsal, undefined);   // pautan sebenar tidak didedahkan, klik melalui pelayan
r = await call('/iklan/2/gambar'); assert.equal(r.status, 200); assert.equal(r.headers.get('Content-Type'), 'image/png');
r = await call('/iklan/2/klik', { redirect: 'manual' }); assert.equal(r.status, 302); assert.equal(r.headers.get('Location'), 'https://kopi.my/');
await call('/iklan/2/klik', { redirect: 'manual' });
j = await (await call('/admin/iklan', {}, KEY2)).json(); assert.equal(j.slots[1].klik.bulanIni, 2); assert.equal(j.slots[1].nama, 'Pak Ali Sdn Bhd');
assert.equal((await call('/iklan/3/klik', { redirect: 'manual' })).status, 404);
// Klik berulang dari IP yang sama dalam seminit: tetap dilencongkan, tetapi tidak dikira (kuota tulis KV terlindung)
{
  const seen = new Set();
  env.KLIK_LIMIT = { limit: async ({ key }) => ({ success: !seen.has(key) && !!seen.add(key) }) };
  for (let i = 0; i < 3; i++) { r = await call('/iklan/2/klik', { redirect: 'manual', headers: { 'cf-connecting-ip': '1.2.3.4' } }); assert.equal(r.status, 302); }
  j = await (await call('/admin/iklan', {}, KEY2)).json(); assert.equal(j.slots[1].klik.bulanIni, 3);
  delete env.KLIK_LIMIT;
}
// Nyahaktif (kotak tidak ditanda tidak dihantar oleh borang) dan buang gambar
fd = new FormData(); fd.set('tajuk', 'Kedai Kopi Pak Ali'); fd.set('buangGambar', '1');
r = await call('/admin/iklan/2', { method: 'PUT', body: fd }, KEY2); assert.equal((await r.json()).live, false);
assert.equal((await (await call('/iklan')).json()).slots[1], null);
assert.equal((await call('/iklan/2/gambar')).status, 404);
fd = new FormData(); fd.set('url', 'javascript:alert(1)');
assert.equal((await call('/admin/iklan/1', { method: 'PUT', body: fd }, KEY2)).status, 400);
assert.equal((await call('/admin/iklan/9', { method: 'PUT', body: new FormData() }, KEY2)).status, 404);
assert.equal((await call('/admin/iklan/2', { method: 'DELETE' }, KEY2)).status, 200);

// Teks laman (Mod Pemilik)
assert.deepEqual(mergeText({ a1: 'x' }, { a1: null, 'utama.h1': '  Hai\u0007 dunia ' }), { 'utama.h1': 'Hai  dunia' });
assert.throws(() => mergeText({}, { 'Bad Key!': 'x' }), /tidak sah/);
assert.equal((await call('/admin/kandungan', { method: 'PUT', body: JSON.stringify({ teks: { 'utama.lead': 'Teks baharu' } }) })).status, 401);
r = await call('/admin/kandungan', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teks: { 'utama.lead': 'Teks baharu', 'nota.h1': 'Nota' } }) }, KEY2);
assert.equal(r.status, 200);
j = await (await call('/kandungan')).json(); assert.deepEqual(j.teks, { 'utama.lead': 'Teks baharu', 'nota.h1': 'Nota' });
await call('/admin/kandungan', { method: 'PUT', body: JSON.stringify({ teks: { 'nota.h1': '' } }) }, KEY2);
assert.deepEqual((await (await call('/kandungan')).json()).teks, { 'utama.lead': 'Teks baharu' });

// Ruang Soalan: hantar ke e-mel
assert.throws(() => sanitizeTanya({ teks: 'hai' }), /soalan/);
assert.throws(() => sanitizeTanya({ teks: 'Soalan panjang', emel: 'bukan emel' }), /e-mel/);
assert.throws(() => sanitizeTanya({ teks: 'Soalan panjang', emel: 'a@b.com\r\nBcc: x@y.com' }), /e-mel/);
const sq = sanitizeTanya({ nama: 'Ali\r\nBcc: x@y.com', emel: 'ali@contoh.my', topik: 'Umum', teks: 'Baris satu\r\n\r\n\r\n\r\nBaris dua\u0007' });
assert.equal(sq.nama, 'Ali  Bcc: x@y.com');
assert.equal(sq.teks, 'Baris satu\n\nBaris dua');
const raw = mimeTanya({ ...sq, nama: 'Siti "Aisyah" <x>', teks: 'Apa itu saham patuh syariah?' }, 'tanya@siswacap.my', 'pemilik@gmail.com', new Date('2026-10-09T05:00:00Z'));
const [head, body] = raw.split('\r\n\r\n');
assert.ok(!/^Bcc:/mi.test(head));
assert.match(head, /^Reply-To: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?= <ali@contoh\.my>$/m);
assert.match(head, /^Subject: \[SiswaCap\] Umum: Apa itu saham patuh syariah\?$/m);
const teksBadan = new TextDecoder().decode(Uint8Array.from(atob(body.replace(/\s/g, '')), c => c.charCodeAt(0)));
assert.match(teksBadan, /Masa   : 2026-10-09 13:00 \(waktu Malaysia\)/);
assert.match(teksBadan, /Apa itu saham patuh syariah\?/);
assert.ok(body.split('\r\n').every(l => l.length <= 76));
assert.match(mimeTanya({ ...sq, topik: 'Solat – ibadah' }, 'tanya@siswacap.my', 'p@gmail.com'), /^Subject: =\?UTF-8\?B\?/m);

const tanyaBody = b => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const soalan = { nama: 'Ali', emel: 'ali@contoh.my', topik: 'Umum', teks: 'Bagaimana mula melabur?' };
assert.equal((await call('/tanya', tanyaBody(soalan))).status, 503);   // belum disediakan
const dihantar = [];
env.EMEL = { send: async m => { if (m.to === 'gagal@gmail.com') throw new Error('x'); dihantar.push(m); } };
env.TANYA_KE = 'pemilik@gmail.com';
env.EmailMessage = class { constructor(from, to, raw) { Object.assign(this, { from, to, raw }); } };
r = await call('/tanya', tanyaBody(soalan));
assert.equal(r.status, 200);
assert.equal(dihantar.length, 1);
assert.equal(dihantar[0].from, 'tanya@siswacap.my');
assert.equal(dihantar[0].to, 'pemilik@gmail.com');
assert.match(dihantar[0].raw, /Reply-To: .*<ali@contoh\.my>/);
// Asal asing ditolak
r = await worker.fetch(new Request(B + '/tanya', { ...tanyaBody(soalan), headers: { Origin: 'https://jahat.example', 'Content-Type': 'application/json' } }), env);
assert.equal(r.status, 403);
// Medan perangkap: dibalas ok tetapi tidak dihantar
assert.equal((await call('/tanya', tanyaBody({ ...soalan, laman: 'http://spam' }))).status, 200);
assert.equal(dihantar.length, 1);
assert.equal((await call('/tanya', tanyaBody({ teks: 'x' }))).status, 400);
// Had kadar dan had harian
env.TANYA_LIMIT = { limit: async () => ({ success: false }) };
assert.equal((await call('/tanya', tanyaBody(soalan))).status, 429);
delete env.TANYA_LIMIT;
const hariIni = 'tanya:' + new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
assert.equal(await env.NOTA.get(hariIni), '1');
await env.NOTA.put(hariIni, String(TANYA_HARIAN));
assert.equal((await call('/tanya', tanyaBody(soalan))).status, 429);
await env.NOTA.delete(hariIni);
// Gagal hantar
env.TANYA_KE = 'gagal@gmail.com';
assert.equal((await call('/tanya', tanyaBody(soalan))).status, 502);
delete env.EMEL; delete env.TANYA_KE; delete env.EmailMessage;

// Tanpa KV
assert.equal((await worker.fetch(new Request(B + '/notes'), {})).status, 503);

// Harga saham
assert.deepEqual(stockSyms('aapl, nvda,AAPL,bad sym,1155.KL,BRK-B,<x>'), ['AAPL', 'NVDA', '1155.KL', 'BRK-B']);
assert.equal(stockSyms('A,B,C,D,E,F,G,H,I,J').length, 8);
assert.deepEqual(stockSyms('eurusd=x,JPY=X,A=B,EUR=XX'), ['EURUSD=X', 'JPY=X']);
// Carta Akaun Demo
const ct = parseCarta('AAPL', { chart: { result: [{ timestamp: [1, 2, 3], indicators: { quote: [{ open: [1, null, 3], high: [2, 2, 4], low: [0.5, 1, 2], close: [1.5, 2, 3.5] }] } }] } });
assert.deepEqual(ct.lilin, [[1, 1, 2, 0.5, 1.5], [3, 3, 4, 2, 3.5]]);
assert.equal(parseCarta('X', { chart: { result: [{ meta: {} }] } }), null);
const ch = parseChart('AAPL', { chart: { result: [{ meta: { regularMarketPrice: 110, chartPreviousClose: 100, regularMarketTime: 5 }, indicators: { quote: [{ close: [100, null, 105, 110] }] } }] } });
assert.equal(ch.price, 110); assert.equal(Math.round(ch.chg), 10); assert.deepEqual(ch.spark, [100, 105, 110]);
assert.equal(parseChart('X', { chart: { result: null } }), null);
assert.equal((await call('/saham')).status, 400);
const realFetch = globalThis.fetch;
globalThis.fetch = async u => new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 50, chartPreviousClose: 40 }, indicators: { quote: [{ close: [40, 50] }] } }] } }), { status: String(u).includes('BAD') ? 404 : 200 });
r = await call('/saham?s=AAPL,BAD');
assert.equal(r.status, 200);
assert.deepEqual((await r.json()).quotes.map(q => q.s), ['AAPL']);
assert.equal((await call('/saham?s=BAD')).status, 502);
assert.equal((await call('/carta?s=AAPL&r=10y')).status, 400);
assert.equal((await call('/carta?r=5d')).status, 400);
globalThis.fetch = async u => new Response(JSON.stringify({ chart: { result: [{ timestamp: [10, 20], indicators: { quote: [{ open: [1, 2], high: [2, 3], low: [1, 1], close: [2, 2.5] }] } }] } }), { status: String(u).includes('BAD') ? 404 : 200 });
r = await call('/carta?s=5347.KL&r=5d');
assert.equal(r.status, 200);
assert.deepEqual((await r.json()).lilin, [[10, 1, 2, 1, 2], [20, 2, 3, 1, 2.5]]);
assert.equal((await call('/carta?s=BAD&r=1d')).status, 502);
globalThis.fetch = realFetch;

console.log('Semua ujian pelayan nota lulus.');
