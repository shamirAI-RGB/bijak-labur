// Ujian notifikasi azan tanpa rangkaian: node worker-azan/test.mjs
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import worker, { semakLanggan, sha256hex } from './src/app.js';
import { Langgan, KELOMPOK, BAJET_AMBIL, BARU_SEJAM } from './src/langgan.js';
import { b64u, unb64u, sulitMuatan, jwtVapid, janaKunciVapid, semakKunciAwam, hantarTolak } from './src/webpush.js';
import { endpointSah, masaMY, bersihBulan, tiapDalamMinit, muatanAzan, SOLAT, ZON_RE } from './src/waktu.js';

/* ---------- Penerima palsu: pelayar pengguna (kunci ECDH dan rahsia auth) dengan pembuka muatan berasingan (node:crypto) ---------- */
function penerima() {
  const ecdh = nodeCrypto.createECDH('prime256v1'); ecdh.generateKeys();
  const auth = nodeCrypto.randomBytes(16);
  const hkdf = (salt, ikm, info, n) => Buffer.from(nodeCrypto.hkdfSync('sha256', ikm, salt, info, n));
  return {
    p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth),
    buka(badan) {
      const b = Buffer.from(badan), salt = b.subarray(0, 16), rs = b.readUInt32BE(16), idlen = b[20];
      assert.equal(rs, 4096);
      const asPub = b.subarray(21, 21 + idlen), sifir = b.subarray(21 + idlen);
      const ikm = hkdf(auth, ecdh.computeSecret(asPub), Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPub]), 32);
      const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
      const d = nodeCrypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(sifir.subarray(sifir.length - 16));
      const teks = Buffer.concat([d.update(sifir.subarray(0, sifir.length - 16)), d.final()]);
      assert.equal(teks[teks.length - 1], 2, 'pembatas rekod terakhir');
      return teks.subarray(0, teks.length - 1).toString();
    }
  };
}

/* ---------- 1. Web Push: vektor RFC 8291 lampiran A ---------- */
{
  const asPub = unb64u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const peribadi = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', x: b64u(asPub.slice(1, 33)), y: b64u(asPub.slice(33, 65)), ext: true }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const out = await sulitMuatan({ p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    'When I grow up, I want to be a watermelon', { salt: unb64u('DGv6ra1nlYgDCS1FRnbzlw'), kunciSementara: { peribadi, awam: asPub } });
  assert.equal(b64u(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
}
// Pusingan penuh dengan pembuka berasingan, termasuk aksara Melayu dan Arab
{
  const r = penerima(), teks = JSON.stringify({ t: 'Waktu Subuh', b: 'Telah masuk waktu Subuh (5:49 pg) · Kuala Lumpur ﷽' });
  assert.equal(r.buka(await sulitMuatan(r, teks)), teks);
  const a = await sulitMuatan(r, 'x'), b = await sulitMuatan(r, 'x');
  assert.notEqual(b64u(a), b64u(b), 'garam dan kunci sementara rawak');
  await assert.rejects(sulitMuatan(r, 'x'.repeat(3801)), /terlalu besar/);
  await assert.rejects(sulitMuatan({ ...r, auth: b64u(new Uint8Array(15)) }, 'x'), /auth/);
  // Kunci awam yang bukan titik P-256 yang sah ditolak
  await assert.rejects(semakKunciAwam(b64u(Uint8Array.from([4, ...new Uint8Array(64)]))));
  await assert.rejects(semakKunciAwam(b64u(new Uint8Array(65))));
  await assert.rejects(semakKunciAwam('bukan base64url!'));
  await semakKunciAwam(r.p256dh);
}
// VAPID: JWT ES256 yang sah dan boleh disahkan dengan kunci awam
{
  const k = await janaKunciVapid(), exp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = await jwtVapid(k.peribadi, 'https://fcm.googleapis.com', 'mailto:hello@siswacap.my', exp);
  const [h, c, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { typ: 'JWT', alg: 'ES256' });
  assert.deepEqual(JSON.parse(Buffer.from(c, 'base64url')), { aud: 'https://fcm.googleapis.com', exp, sub: 'mailto:hello@siswacap.my' });
  assert.equal(unb64u(s).length, 64);
  const awam = await crypto.subtle.importKey('raw', unb64u(k.awam), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, awam, unb64u(s), new TextEncoder().encode(`${h}.${c}`)));
  assert.equal(unb64u(k.awam).length, 65);
  // hantarTolak: pengepala dan muatan
  const r = penerima(); let dapat = null;
  const res = await hantarTolak({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: r.p256dh, auth: r.auth }, '{"t":"x"}', k, { ttl: 300, topik: 'azan-fajr', fetchFn: async (u, init) => { dapat = { u, init }; return new Response(null, { status: 201 }); } });
  assert.deepEqual(res, { status: 201, ok: true, tamat: false });
  assert.equal(dapat.init.method, 'POST'); assert.equal(dapat.init.redirect, 'manual');
  assert.equal(dapat.init.headers['Content-Encoding'], 'aes128gcm'); assert.equal(dapat.init.headers.TTL, '300'); assert.equal(dapat.init.headers.Topic, 'azan-fajr');
  assert.match(dapat.init.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  assert.equal(r.buka(dapat.init.body), '{"t":"x"}');
  assert.equal((await hantarTolak({ endpoint: 'https://fcm.googleapis.com/x', p256dh: r.p256dh, auth: r.auth }, 'x', k, { fetchFn: async () => new Response(null, { status: 410 }) })).tamat, true);
  assert.equal((await hantarTolak({ endpoint: 'https://fcm.googleapis.com/x', p256dh: r.p256dh, auth: r.auth }, 'x', k, { fetchFn: async () => new Response(null, { status: 503 }) })).tamat, false);
}
console.log('Web Push (RFC 8291, VAPID) OK');

/* ---------- 2. Waktu solat dan endpoint ---------- */
for (const u of ['https://fcm.googleapis.com/fcm/send/abcdefghij', 'https://updates.push.services.mozilla.com/wpush/v2/abcdefg', 'https://web.push.apple.com/QabcdefghIJ', 'https://wns2-par02p.notify.windows.com/w/?token=abc'])
  assert.equal(endpointSah(u), true, u);
// SSRF: hanya https ke perkhidmatan tolak yang dikenali
for (const u of ['http://fcm.googleapis.com/fcm/send/abcdefghij', 'https://fcm.googleapis.com.evil.example/fcm/send/abcdefghij', 'https://evilfcm.googleapis.com.example/x/abcdefghijk', 'https://evil.example/fcm.googleapis.com',
  'https://127.0.0.1/abcdefghijklmnop', 'https://localhost/abcdefghijklmnop', 'https://169.254.169.254/latest/meta-data/', 'https://[::1]/abcdefghijklmnop', 'https://fcm.googleapis.com:8443/fcm/send/abcdefghij',
  'https://user:pw@fcm.googleapis.com/fcm/send/abcdefghij', 'https://fcm.googleapis.com/fcm/send/abcdefghij#x', 'ftp://fcm.googleapis.com/abcdefghijklmnop', 'javascript:alert(1)//abcdefghijklmnop', '', null, undefined, 'https://nota.siswacap.my/abcdefghijklmnop', 'https://' + 'a'.repeat(600) + '.push.apple.com/x'])
  assert.equal(endpointSah(u), false, String(u));
assert.equal(masaMY(Date.UTC(2026, 11, 12, 21, 49) / 1000), '5:49 pg');           // 05:49 waktu Malaysia
assert.equal(masaMY(Date.UTC(2026, 11, 12, 5, 6) / 1000), '1:06 ptg');
assert.equal(masaMY(Date.UTC(2026, 11, 12, 11, 20) / 1000), '7:20 mlm');
assert.ok(ZON_RE.test('SGR01') && ZON_RE.test('WLY01') && !ZON_RE.test('XYZ01') && !ZON_RE.test('SGR1') && !ZON_RE.test('sgr01') && !ZON_RE.test('SGR01/../x'));
assert.deepEqual(muatanAzan({ k: 'fajr', nama: 'Subuh', t: Date.UTC(2026, 11, 12, 21, 49) / 1000 }, 'Kuala Lumpur, Putrajaya'), { t: 'Waktu Subuh', b: 'Telah masuk waktu Subuh (5:49 pg) · Kuala Lumpur', g: 'azan-fajr', u: './#solat' });
assert.equal(bersihBulan({ prayers: [] }), null); assert.equal(bersihBulan(null), null);

/* ---------- Data bulan Disember 2026 bagi ujian ---------- */
const HARI = 12, TAHUN = 2026, BULAN = 12;
const mt = (d, j, m) => Math.floor(Date.UTC(TAHUN, BULAN - 1, d, j - 8, m) / 1000);   // jam waktu Malaysia
const bulanData = (offset = 0) => ({ prayers: Array.from({ length: 31 }, (_, i) => ({ day: i + 1, fajr: mt(i + 1, 5, 50 + offset), dhuhr: mt(i + 1, 13, 10 + offset), asr: mt(i + 1, 16, 30 + offset), maghrib: mt(i + 1, 19, 15 + offset), isha: mt(i + 1, 20, 30 + offset) })) });
assert.equal(tiapDalamMinit(bulanData(), mt(HARI, 5, 50)).length, 1); assert.equal(tiapDalamMinit(bulanData(), mt(HARI, 5, 51)).length, 0);
assert.ok(bersihBulan(bulanData(), TAHUN, BULAN));
assert.equal(bersihBulan(bulanData(), TAHUN, 11), null, 'masa di luar bulan yang diminta ditolak');
assert.equal(bersihBulan(bulanData(), 2027, 12), null, 'tahun salah ditolak');

/* ---------- Persekitaran palsu ---------- */
const db = new DatabaseSync(':memory:');
const sql = { exec: (q, ...b) => { if (!b.length && /;\s*\S/.test(q)) { db.exec(q); return { toArray: () => [] }; } const rows = /^\s*(SELECT|WITH)/i.test(q) ? db.prepare(q).all(...b) : (db.prepare(q).run(...b), []); return { toArray: () => rows.map(r => ({ ...r })) }; } };
let alarmAt = null;
const storage = { sql, getAlarm: async () => alarmAt, setAlarm: async t => { alarmAt = t; }, deleteAlarm: async () => { alarmAt = null; } };
const env = { ALLOWED_ORIGINS: 'https://siswacap.my,capacitor://localhost', SITE_URL: 'https://siswacap.my' };
// Pantau semua permintaan luar: hanya data solat siswacap.my dan perkhidmatan tolak yang dibenarkan
const luar = [], tolak = [], statusTolak = new Map();
let tapakRosak = new Set(), jamPalsu = Date.UTC(2026, 11, 1) / 1000;
const mockFetch = async (u, init = {}) => {
  u = String(u); const host = new URL(u).hostname; luar.push(u);
  if (host === 'siswacap.my') {
    const m = u.match(/\/data\/solat\/(?:(zones)|([A-Z]{3}\d{2})-(\d{4})-(\d{2}))\.json$/);
    if (!m) return new Response('x', { status: 404 });
    if (m[1]) return new Response(JSON.stringify([{ jakimCode: 'SGR01', negeri: 'Selangor', daerah: 'Gombak, Petaling, Sepang, Hulu Langat' }, { jakimCode: 'WLY01', negeri: 'WP', daerah: 'Kuala Lumpur, Putrajaya' }, ...Array.from({ length: 30 }, (_, i) => ({ jakimCode: `JHR${String(i + 1).padStart(2, '0')}`, daerah: 'Johor' }))]));
    if (tapakRosak.has(m[2]) || m[3] !== String(TAHUN) || m[4] !== '12') return new Response('tiada', { status: 404 });
    return new Response(JSON.stringify(bulanData(m[2] === 'WLY01' ? 2 : 0)));   // WLY01 dua minit selepas SGR01
  }
  if (host === 'fcm.googleapis.com') {
    tolak.push({ u, init });
    return new Response(null, { status: statusTolak.get(u) || 201 });
  }
  throw new Error('Permintaan luar yang tidak dibenarkan: ' + u);
};
let obj = null;
const buatObj = () => new Langgan({ storage }, env, { fetch: mockFetch });
env.LANGGAN = { idFromName: n => n, get: () => ({ fetch: (u, init) => (obj = obj || buatObj()).fetch(new Request(u, init)) }) };
const B = 'https://azan.siswacap.my';
const ctx = { waitUntil: p => { tunggu.push(p); } };
let tunggu = [];
const call = (path, init = {}, origin = 'https://siswacap.my', e = env) => worker.fetch(new Request(B + path, { ...init, headers: { ...(origin ? { origin } : {}), 'content-type': 'application/json', ...(init.headers || {}) } }), e, ctx);
const post = (path, body, origin, e) => call(path, { method: 'POST', body: JSON.stringify(body) }, origin, e);
let nombor = 0;
const langgan = async (r, zon = 'SGR01', solat = 31) => { const endpoint = `https://fcm.googleapis.com/fcm/send/pelanggan-${String(++nombor).padStart(5, '0')}-abcdefgh`; const res = await post('/langgan', { endpoint, keys: { p256dh: r.p256dh, auth: r.auth }, zon, solat }); return { res, endpoint, id: await sha256hex(endpoint) }; };
const jumlah = () => db.prepare('SELECT COUNT(*) AS n FROM langgan').get().n;

/* ---------- 3. HTTP: asal, had kadar, pengesahan ---------- */
let r = await call('/');
assert.equal(r.status, 200); assert.equal((await r.json()).service, 'bijak-labur-azan');
r = await call('/kunci');
assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'public, max-age=3600'); assert.equal(r.headers.get('access-control-allow-origin'), 'https://siswacap.my');
const kunciAwam = (await r.json()).awam; assert.equal(unb64u(kunciAwam).length, 65);
assert.equal((await (await call('/kunci')).json()).awam, kunciAwam, 'kunci VAPID tetap');
{ const lain = buatObj(); assert.equal((await (await lain.fetch(new Request('https://l/kunci'))).json()).awam, kunciAwam, 'kunci disimpan dalam storan dan dibaca semula'); }
{
  const rr = penerima();
  const sah = { endpoint: 'https://fcm.googleapis.com/fcm/send/abcdefghijklmnop', keys: { p256dh: rr.p256dh, auth: rr.auth }, zon: 'SGR01', solat: 31 };
  assert.equal((await post('/langgan', sah, 'https://jahat.example')).status, 403);
  assert.equal((await post('/langgan', sah, 'https://bijaklabur.my')).status, 403, 'domain lama tidak dipercayai');
  assert.equal((await post('/langgan', sah, null)).status, 403, 'tanpa Origin ditolak');
  assert.equal((await call('/langgan', { method: 'GET' })).status, 404);
  assert.equal((await call('/langgan', { method: 'POST', body: '{tidak json' })).status, 400);
  assert.equal((await call('/langgan', { method: 'POST', body: '[]' })).status, 400);
  assert.equal((await call('/langgan', { method: 'POST', body: JSON.stringify({ ...sah, x: 'x'.repeat(3000) }) })).status, 400, 'badan terlalu besar');
  for (const [nama, ubah] of Object.entries({
    'endpoint luar': { endpoint: 'https://evil.example/x' }, 'endpoint http': { endpoint: 'http://fcm.googleapis.com/fcm/send/abcdefghijklmnop' },
    'zon tidak sah': { zon: '../etc' }, 'zon negeri tiada': { zon: 'ZZZ01' }, 'solat 0': { solat: 0 }, 'solat 32': { solat: 32 }, 'solat bukan integer': { solat: 1.5 },
    'p256dh rosak': { keys: { p256dh: 'abc', auth: rr.auth } }, 'auth pendek': { keys: { p256dh: rr.p256dh, auth: 'AAAA' } }, 'tiada keys': { keys: undefined }
  })) { const x = await post('/langgan', { ...sah, ...ubah }); assert.equal(x.status, 400, nama); assert.ok((await x.json()).error); }
  assert.equal(jumlah(), 0, 'permintaan tidak sah tidak menyimpan apa-apa');
  assert.equal((await semakLanggan({ ...sah, solat: undefined })).solat, 31, 'solat lalai: semua lima waktu');
  // Had kadar
  const had = { ...env, LANGGAN_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await post('/langgan', sah, undefined, had)).status, 429);
  assert.equal((await post('/uji', { endpoint: sah.endpoint }, undefined, had)).status, 429);
  assert.equal((await call('/kunci', {}, undefined, had)).status, 200, 'kunci awam tidak dihadkan');
}
// Daftar, kemas kini (idempoten) dan batal
{
  const rr = penerima(), a = await langgan(rr, 'SGR01', 31);
  assert.equal(a.res.status, 200); assert.equal(jumlah(), 1);
  const stored = db.prepare('SELECT * FROM langgan WHERE id = ?').get(a.id);
  assert.equal(stored.zon, 'SGR01'); assert.equal(stored.solat, 31); assert.equal(stored.endpoint, a.endpoint);
  assert.equal((await post('/langgan', { endpoint: a.endpoint, keys: { p256dh: rr.p256dh, auth: rr.auth }, zon: 'WLY01', solat: 17 })).status, 200);
  assert.equal(jumlah(), 1, 'endpoint sama = satu baris'); assert.equal(db.prepare('SELECT zon, solat FROM langgan WHERE id = ?').get(a.id).zon, 'WLY01');
  assert.equal((await post('/batal', { endpoint: 'https://evil.example/x' })).status, 400);
  assert.equal((await post('/batal', { endpoint: a.endpoint })).status, 200); assert.equal(jumlah(), 0);
  assert.equal((await post('/batal', { endpoint: a.endpoint })).status, 200, 'batal berulang tidak mengapa');
}
// Ujian notifikasi: sampai kepada pelanggan, dengan muatan yang boleh dibuka
{
  const rr = penerima(), a = await langgan(rr); tolak.length = 0;
  const x = await post('/uji', { endpoint: a.endpoint }); assert.equal(x.status, 200);
  assert.equal(tolak.length, 1); assert.equal(tolak[0].u, a.endpoint);
  assert.equal(JSON.parse(rr.buka(tolak[0].init.body)).t, 'Notifikasi azan aktif');
  assert.equal((await post('/uji', { endpoint: 'https://fcm.googleapis.com/fcm/send/tiada-langganan-ini' })).status, 404);
  statusTolak.set(a.endpoint, 410); assert.equal((await post('/uji', { endpoint: a.endpoint })).status, 502); assert.equal(jumlah(), 0, '410 memadam langganan'); statusTolak.clear();
}
// Had pendaftaran baharu sejam: pendaftaran baharu ditolak, tetapi pelanggan sedia ada boleh dikemas kini
{
  const dulu = jumlah(), kj = `baru${Math.floor(Date.now() / 3600e3)}`;
  const ada = await langgan(penerima());
  db.prepare('INSERT INTO tetapan (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(kj, String(BARU_SEJAM));
  const lain = await langgan(penerima()); assert.equal(lain.res.status, 503, 'pendaftaran baharu ditolak apabila had sejam dicapai');
  assert.equal(jumlah(), dulu + 1);
  const rr = penerima(); // pelanggan sedia ada: kemas kini masih dibenarkan
  assert.equal((await post('/langgan', { endpoint: ada.endpoint, keys: { p256dh: rr.p256dh, auth: rr.auth }, zon: 'SGR01', solat: 3 })).status, 200);
  db.prepare('DELETE FROM tetapan WHERE k = ?').run(kj);
}
console.log('HTTP azan OK');

/* ---------- 4. Tik: waktu solat masuk ---------- */
db.exec('DELETE FROM langgan; DELETE FROM kerja; DELETE FROM dihantar; DELETE FROM waktu; DELETE FROM tetapan;');
obj = null; luar.length = 0; tolak.length = 0; alarmAt = null;
const baru = async (zon, solat) => { const r = penerima(), l = await langgan(r, zon, solat); return { r, ...l }; };
const sgr = [await baru('SGR01', 31), await baru('SGR01', 31), await baru('SGR01', 31)];
const hanyaIsyak = await baru('SGR01', 16), wly = await baru('WLY01', 31), tanpaData = await baru('JHR05', 31);
tapakRosak.add('JHR05');
const stub = env.LANGGAN.get(), sesi = () => obj;
const tik = t => sesi().tik(t * 1000);   // sesi() ialah DO yang dicipta oleh stub pertama
await stub.fetch(new Request('https://langgan/kunci'));   // cipta DO
const baca = x => JSON.parse(x.r.buka(tolak.find(t => t.u === x.endpoint).init.body));

// Sebelum waktu solat: tiada tolakan
await tik(mt(HARI, 5, 49) + 5);
assert.equal(tolak.length, 0);
// Subuh 05:50 SGR01: tiga pelanggan Subuh, bukan yang hanya Isyak, bukan WLY01 (05:52), bukan zon tanpa data
let h = await tik(mt(HARI, 5, 50) + 3);
assert.deepEqual(tolak.map(t => t.u).sort(), sgr.map(x => x.endpoint).sort());
assert.deepEqual(baca(sgr[0]), { t: 'Waktu Subuh', b: 'Telah masuk waktu Subuh (5:50 pg) · Gombak', g: 'azan-fajr', u: './#solat' });
assert.ok(tolak.every(t => t.init.headers.Topic === 'azan-fajr' && Number(t.init.headers.TTL) >= 60 && t.init.headers.Urgency === 'high'));
assert.equal(h.kerja, 0);
// Minit yang sama sekali lagi, atau tik terlewat: tiada penghantaran berganda
tolak.length = 0;
await tik(mt(HARI, 5, 50) + 40); await tik(mt(HARI, 5, 50) + 55);
assert.equal(tolak.length, 0, 'dihantar sekali sahaja');
// 05:52: WLY01
await tik(mt(HARI, 5, 51) + 10); assert.equal(tolak.length, 0);
await tik(mt(HARI, 5, 52) + 10);
assert.deepEqual(tolak.map(t => t.u), [wly.endpoint]); assert.equal(baca(wly).b, 'Telah masuk waktu Subuh (5:52 pg) · Kuala Lumpur');
// Zon tanpa data (404): tiada ralat, dan tidak diambil berulang kali dalam 6 jam
{
  const a = luar.filter(u => u.includes('JHR05')).length; assert.ok(a >= 1);
  await tik(mt(HARI, 5, 53) + 10); await tik(mt(HARI, 5, 54) + 10);
  assert.equal(luar.filter(u => u.includes('JHR05')).length, a, 'tiada ambilan berulang bagi data yang tiada');
}
// Zohor 13:10: pelanggan yang hanya mahu Isyak tidak menerimanya (tik sentiasa bergerak ke hadapan dalam masa)
tolak.length = 0;
await tik(mt(HARI, 13, 10) + 5);
assert.deepEqual(tolak.map(t => t.u).sort(), sgr.map(x => x.endpoint).sort()); assert.equal(baca(sgr[0]).t, 'Waktu Zohor');
// Zon tanpa data bulan ini: pelanggan dimaklumkan sekali sahaja (siang hari, selepas azan dihantar), bukan senyap dan bukan waktu anggaran
{
  const jamAsal = Date.now, beku = async t => { Date.now = () => t * 1000; try { await sesi().alarm(); } finally { Date.now = jamAsal; } };
  const tiada = () => db.prepare("SELECT COUNT(*) AS n FROM kerja WHERE k = 'tiada'").get().n;
  assert.equal(tiada(), 1, 'makluman beratur di belakang azan'); tolak.length = 0;
  await beku(mt(HARI, 13, 10) + 8);
  assert.deepEqual(tolak.map(t => t.u), [tanpaData.endpoint]);
  const n = baca(tanpaData);
  assert.equal(n.t, 'Notifikasi azan terhenti seketika'); assert.equal(n.g, 'azan-tiada');
  assert.match(n.b, new RegExp(`JAKIM Disember ${TAHUN} bagi Johor belum kami terima.*e-solat\\.gov\\.my`)); assert.ok(n.b.length <= 200);
  tolak.length = 0;
  await tik(mt(HARI, 13, 20) + 5); await tik(mt(HARI, 13, 21) + 5); assert.equal(tiada(), 0, 'sekali sahaja sebulan'); assert.equal(tolak.length, 0);
  // Fail bulan ini dicuba semula selepas 30 minit; apabila data tiba, azan bersambung sendiri
  const kali = () => luar.filter(u => u.includes(`JHR05-${TAHUN}-12`)).length, a = kali();
  db.prepare("UPDATE waktu SET t = t - 1700 WHERE kunci LIKE 'JHR05%'").run(); await tik(mt(HARI, 13, 22) + 5); assert.equal(kali(), a);
  db.prepare("UPDATE waktu SET t = t - 200 WHERE kunci LIKE 'JHR05%'").run(); await tik(mt(HARI, 13, 23) + 5); assert.equal(kali(), a + 1);
  tapakRosak.delete('JHR05'); db.prepare("UPDATE waktu SET t = t - 1900 WHERE kunci LIKE 'JHR05%'").run();
  await tik(mt(HARI, 13, 24) + 5); assert.equal(sesi().one("SELECT json != '' AS ada FROM waktu WHERE kunci LIKE 'JHR05%'").ada, 1);
  db.prepare('DELETE FROM langgan WHERE id = ?').run(tanpaData.id);
}
// Tik yang terlewat beberapa minit masih mengejar waktu solat yang terlepas, tetapi tidak lebih daripada 5 minit
tolak.length = 0;
await tik(mt(HARI, 16, 33) + 5);        // tik sebelumnya 13:10; Asar 16:30 baru 3 minit lalu
assert.equal(tolak.length, 3, 'Asar 16:30 dikejar dalam tetingkap 5 minit');
tolak.length = 0;
await tik(mt(HARI, 19, 40) + 5);        // Maghrib 19:15 sudah lebih 5 minit lalu: terlepas, tidak dihantar lewat
assert.equal(tolak.length, 0, 'waktu solat yang sudah terlalu lama berlalu tidak dihantar');
// Pilihan waktu: pelanggan yang hanya mahu Isyak menerima pada 20:30
tolak.length = 0;
await tik(mt(HARI, 20, 30) + 5);
assert.deepEqual(tolak.map(t => t.u).sort(), [...sgr.map(x => x.endpoint), hanyaIsyak.endpoint].sort());
assert.equal(baca(hanyaIsyak).t, 'Waktu Isyak');

/* ---------- 5. Kelompok dan had subpermintaan ---------- */
db.exec('DELETE FROM langgan; DELETE FROM kerja; DELETE FROM dihantar; DELETE FROM tetapan;');
alarmAt = null; tolak.length = 0;
const ramai = []; for (let i = 0; i < 75; i++) ramai.push(await baru('SGR01', 31));
{
  const pasti = (n, apa) => assert.ok(n <= 45, `${apa}: ${n} subpermintaan (had pelan percuma 50)`);
  let a = luar.length;
  await tik(mt(HARI + 1, 5, 50) + 2);          // Subuh hari berikutnya
  pasti(luar.length - a, 'tik'); assert.equal(tolak.length, KELOMPOK); assert.ok(alarmAt, 'alarm dijadualkan untuk kelompok seterusnya');
  // alarm() membaca jam sebenar; bekukan jam pada waktu ujian supaya ujian tidak bergantung pada tarikh hari ini
  const jamAsal = Date.now; Date.now = () => (mt(HARI + 1, 5, 50) + 3) * 1000;
  alarmAt = null; a = luar.length;
  await sesi().alarm(); pasti(luar.length - a, 'alarm 1'); assert.equal(tolak.length, KELOMPOK * 2); assert.ok(alarmAt);
  alarmAt = null; a = luar.length;
  await sesi().alarm(); pasti(luar.length - a, 'alarm 2'); assert.equal(tolak.length, 75); assert.equal(alarmAt, null, 'tiada alarm apabila siap');
  Date.now = jamAsal;
  assert.equal(new Set(tolak.map(t => t.u)).size, 75, 'setiap pelanggan menerima tepat sekali');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM kerja').get().n, 0);
  assert.ok(BAJET_AMBIL + KELOMPOK <= 45);
}

/* ---------- 6. Kegagalan penghantaran ---------- */
db.exec('DELETE FROM langgan; DELETE FROM kerja; DELETE FROM dihantar; DELETE FROM tetapan;');
tolak.length = 0;
const mati = await baru('SGR01', 31), sibuk = await baru('SGR01', 31), sihat = await baru('SGR01', 31);
statusTolak.set(mati.endpoint, 410); statusTolak.set(sibuk.endpoint, 503);
await tik(mt(HARI + 2, 5, 50) + 2);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM langgan WHERE id = ?').get(mati.id).n, 0, '410: langganan dipadam');
assert.equal(db.prepare('SELECT gagal FROM langgan WHERE id = ?').get(sibuk.id).gagal, 1, '503: dikira gagal tetapi dikekalkan');
assert.equal(db.prepare('SELECT gagal FROM langgan WHERE id = ?').get(sihat.id).gagal, 0);
for (const j of [13, 16, 19]) await tik(mt(HARI + 2, j, j === 13 ? 10 : j === 16 ? 30 : 15) + 2);
assert.equal(db.prepare('SELECT gagal FROM langgan WHERE id = ?').get(sibuk.id).gagal, 4);
await tik(mt(HARI + 2, 20, 30) + 2);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM langgan WHERE id = ?').get(sibuk.id).n, 0, 'dipadam selepas 5 kegagalan berturut-turut');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM langgan WHERE id = ?').get(sihat.id).n, 1);
statusTolak.clear();
// Keselamatan: tiada permintaan luar kecuali data siswacap.my dan perkhidmatan tolak (mockFetch melontar untuk hos lain)
assert.ok(luar.every(u => /^https:\/\/(siswacap\.my\/data\/solat\/|fcm\.googleapis\.com\/)/.test(u)));

/* ---------- 7. Penyelenggaraan ---------- */
{
  const t = mt(HARI + 3, 3, 0);
  db.prepare('INSERT INTO dihantar (kunci, t) VALUES (?, ?)').run('lama', t - 5 * 86400);
  db.prepare('UPDATE langgan SET disegarkan = ?').run(t - 130 * 86400);
  await tik(t);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM dihantar WHERE kunci = 'lama'").get().n, 0, 'rekod penghantaran lama dibuang');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM langgan').get().n, 0, 'langganan yang tidak disegarkan 120 hari dibuang');
}
// Cron memanggil tik melalui Durable Object
{ let dipanggil = 0; const e = { ...env, LANGGAN: { idFromName: n => n, get: () => ({ fetch: async u => { dipanggil++; assert.equal(new URL(u).pathname, '/tik'); return new Response('{}'); } }) } };
  const jana = []; await worker.scheduled({}, e, { waitUntil: p => jana.push(p) }); await Promise.all(jana); assert.equal(dipanggil, 1); }
assert.equal((await call('/', {}, undefined, { ...env, LANGGAN: undefined })).status, 503);

/* ---------- 8. Service worker laman (sw.js): pengendali push, klik dan pertukaran langganan ---------- */
{
  const vm = await import('node:vm'), fs = await import('node:fs');
  const kod = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const pengendali = {}, tunjuk = [], ambil = [], klien = { dibuka: [], fokus: 0, navigasi: [], pesan: [] };
  const cacheIsi = new Map();
  const self_ = {
    addEventListener: (n, f) => { pengendali[n] = f; }, skipWaiting() {}, clients: {
      claim() {}, matchAll: async () => klien.ada ? [{ focus: async () => { klien.fokus++; return { postMessage: m => { klien.pesan.push(m); }, navigate: async u => { klien.navigasi.push(u); } }; } }] : [],
      openWindow: async u => { klien.dibuka.push(u); } },
    registration: { showNotification: async (t, o) => { tunjuk.push([t, o]); }, pushManager: { subscribe: async o => { ambil.push(['subscribe', o.userVisibleOnly]); return { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/baru', keys: { p256dh: 'p', auth: 'a' } }) }; } } },
    location: { origin: 'https://siswacap.my' }
  };
  const ctx2 = { self: self_, caches: { open: async () => ({ match: async () => cacheIsi.has('pref') ? new Response(cacheIsi.get('pref')) : undefined, put: async () => {} }), keys: async () => [], match: async () => undefined, delete: async () => true },
    fetch: async (u, init) => { ambil.push(['fetch', u, init && init.body]); return new Response('{}'); }, URL, Request, Response, console, Promise, JSON, RegExp, Math };
  vm.createContext(ctx2); vm.runInContext(kod, ctx2);
  const hantar = async (jenis, e) => { const p = []; await pengendali[jenis]({ ...e, waitUntil: x => p.push(x) }); await Promise.all(p); };
  const data = o => ({ data: { json: () => { if (o === 'ROSAK') throw new Error('x'); return o; } } });
  await hantar('push', data({ t: 'Waktu Subuh', b: 'Telah masuk waktu Subuh (5:50 pg) · Gombak', g: 'azan-fajr', u: 'https://evil.example' }));
  assert.equal(tunjuk[0][0], 'Waktu Subuh'); assert.equal(tunjuk[0][1].body, 'Telah masuk waktu Subuh (5:50 pg) · Gombak'); assert.equal(tunjuk[0][1].tag, 'azan-fajr');
  assert.equal(tunjuk[0][1].data.u, './#solat', 'laluan klik ditetapkan oleh SW, bukan muatan');
  // Muatan rosak, kosong atau berniat jahat: tetap memaparkan notifikasi (userVisibleOnly), dengan nilai selamat
  await hantar('push', data('ROSAK')); await hantar('push', {}); await hantar('push', data({ t: 'x'.repeat(500), b: 'y'.repeat(900), g: '../../etc' }));
  assert.equal(tunjuk.length, 4);
  assert.deepEqual([tunjuk[1][0], tunjuk[1][1].tag], ['Waktu solat', 'azan']); assert.equal(tunjuk[2][0], 'Waktu solat');
  assert.equal(tunjuk[3][0].length, 80); assert.equal(tunjuk[3][1].body.length, 200); assert.equal(tunjuk[3][1].tag, 'azan');
  // Klik: buka #solat; laluan luar tidak diikut
  const klik = (u, tag) => hantar('notificationclick', { notification: { close() {}, tag, data: u === undefined ? undefined : { u } } });
  await klik('./#solat'); assert.deepEqual(klien.dibuka, ['./#solat']);
  await klik('https://evil.example/'); await klik('javascript:alert(1)'); await klik('//evil.example'); await klik(undefined);
  assert.deepEqual(klien.dibuka, ['./#solat', './', './', './', './']);
  klien.ada = true; await klik('./#solat'); assert.equal(klien.fokus, 1); assert.deepEqual(klien.navigasi, ['./#solat']);
  // Klik notifikasi azan: laman memainkan suara azan (mesej kepada tetingkap sedia ada, atau ?azan= untuk tetingkap baharu)
  klien.ada = true; klien.pesan.length = 0; await klik('./#solat', 'azan-maghrib'); assert.equal(JSON.stringify(klien.pesan), '[{"azan":"maghrib"}]');
  await klik('./#solat', 'azan'); assert.equal(JSON.stringify(klien.pesan[1]), '{"azan":"uji"}');
  await klik('./#solat', 'azan-../x'); assert.equal(klien.pesan.length, 2, 'tag luar senarai tidak mencetus azan');
  klien.ada = false; klien.dibuka.length = 0; await klik('./#solat', 'azan-fajr'); assert.deepEqual(klien.dibuka, ['./?azan=fajr#solat']);
  // Pertukaran langganan: hanya mendaftar ke azan.siswacap.my dengan pilihan terakhir
  cacheIsi.set('pref', JSON.stringify({ api: 'https://evil.example', zon: 'SGR01', solat: 31 }));
  await hantar('pushsubscriptionchange', { oldSubscription: { options: { applicationServerKey: new Uint8Array(65) } } });
  assert.ok(!ambil.some(x => x[0] === 'fetch'), 'tiada panggilan ke hos selain azan.siswacap.my');
  cacheIsi.set('pref', JSON.stringify({ api: 'https://azan.siswacap.my', zon: 'SGR01', solat: 31 }));
  await hantar('pushsubscriptionchange', { oldSubscription: { options: { applicationServerKey: new Uint8Array(65) } } });
  const f = ambil.find(x => x[0] === 'fetch'); assert.equal(f[1], 'https://azan.siswacap.my/langgan');
  assert.deepEqual(JSON.parse(f[2]), { endpoint: 'https://fcm.googleapis.com/fcm/send/baru', keys: { p256dh: 'p', auth: 'a' }, zon: 'SGR01', solat: 31 });
}
console.log('Service worker (push, klik, tukar langganan) OK');

/* ---------- 9. Service worker laman (sw.js): rangkaian dahulu, salinan tersimpan jika sambungan tersekat ---------- */
{
  const vm = await import('node:vm'), fs = await import('node:fs');
  const kod = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), asal = 'https://siswacap.my/';
  // Jam palsu: maju(ms) menjalankan pemasa mengikut turutan
  const persekitaran = () => {
    const isi = new Map(), pengendali = {}, pemasa = []; let kini = 1e12, jawab;
    const kunci = r => (typeof r === 'string' ? new URL(r, asal).href : r.url), ambil = async (r, o) => { let k = kunci(r); if (o && o.ignoreSearch) k = k.split('?')[0]; const v = isi.get(k); return v === undefined ? undefined : new Response(v); };
    class Req { constructor(u, o = {}) { this.url = typeof u === 'string' ? u : u.url; this.method = 'GET'; this.cache = o.cache; } }
    vm.runInContext(kod, vm.createContext({ self: { addEventListener: (n, f) => { pengendali[n] = f; } }, location: new URL(asal + 'sw.js'), URL, Response, Request: Req, Promise, RegExp, console,
      Date: { now: () => kini }, setTimeout: (f, ms) => { pemasa.push({ t: kini + ms, f }); },
      caches: { match: ambil, open: async () => ({ put: async (k, r) => { isi.set(kunci(k), await r.text()); }, match: ambil }), keys: async () => [] },
      fetch: r => jawab(r) }));
    const reda = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
    return {
      isi, rangkaian: f => { jawab = f; },
      async minta(u, mode = 'no-cors') { const s = { selesai: false }; let p; pengendali.fetch({ request: { url: new URL(u, asal).href, method: 'GET', mode }, respondWith: x => { p = x; }, waitUntil: x => { s.latar = x; } }); p.then(async r => { s.selesai = true; s.jenis = r.type; s.teks = await r.text(); }); await reda(); return s; },
      async maju(ms) { const had = kini + ms; for (;;) { pemasa.sort((a, b) => a.t - b.t); if (!pemasa.length || pemasa[0].t > had) break; const x = pemasa.shift(); kini = x.t; x.f(); await reda(); } kini = had; await reda(); }
    };
  };
  const tergantung = () => new Promise(() => {});
  // Rangkaian baik: jawapan rangkaian digunakan dan disimpan tanpa pertanyaan
  let p = persekitaran(); p.isi.set(asal + 'css/a.css', 'lama'); p.rangkaian(async () => new Response('baharu'));
  let s = await p.minta('css/a.css?x=1'); assert.equal(s.teks, 'baharu'); await s.latar; assert.equal(p.isi.get(asal + 'css/a.css'), 'baharu'); assert.ok(!p.isi.has(asal + 'css/a.css?x=1'));
  // Tersekat: menunggu 4 saat, kemudian salinan tersimpan; fail seterusnya 0.8 saat sahaja
  p = persekitaran(); p.isi.set(asal, 'laman'); p.isi.set(asal + 'js/a.js', 'skrip'); p.rangkaian(tergantung);
  s = await p.minta('./', 'navigate'); await p.maju(3900); assert.equal(s.selesai, false, 'belum 4 saat: tunggu rangkaian'); await p.maju(200); assert.equal(s.teks, 'laman');
  s = await p.minta('js/a.js'); await p.maju(700); assert.equal(s.selesai, false); await p.maju(200); assert.equal(s.teks, 'skrip');
  // Tersekat dan tiada salinan: terus menunggu rangkaian (bukan ralat atau laman lain)
  let lepas; p.rangkaian(() => new Promise(r => { lepas = r; }));
  s = await p.minta('js/tiada.js'); await p.maju(20000); assert.equal(s.selesai, false); lepas(new Response('akhirnya')); await p.maju(1); assert.equal(s.teks, 'akhirnya');
  // Jawapan yang lewat masih mengemas kini simpanan untuk kali seterusnya, dan had kembali 4 saat selepas 30 saat
  await p.maju(31000); s = await p.minta('js/a.js'); await p.maju(3900); assert.equal(s.selesai, false); await p.maju(200); assert.equal(s.teks, 'skrip');
  lepas(new Response('skrip baharu')); await s.latar; assert.equal(p.isi.get(asal + 'js/a.js'), 'skrip baharu');
  // Rangkaian lambat tetapi di bawah had: versi baharu menang
  p = persekitaran(); p.isi.set(asal + 'js/a.js', 'lama'); p.rangkaian(() => new Promise(r => { lepas = r; }));
  s = await p.minta('js/a.js'); await p.maju(3000); lepas(new Response('baharu')); await p.maju(1); assert.equal(s.teks, 'baharu'); await p.maju(5000); assert.equal(s.teks, 'baharu');
  // Luar talian: serta-merta daripada simpanan; laman utama kepada index.html; fail yang tiada = ralat rangkaian, bukan index.html
  p = persekitaran(); p.isi.set(asal + 'js/a.js', 'skrip'); p.isi.set(asal + 'index.html', 'utama'); p.rangkaian(async () => { throw new TypeError('luar talian'); });
  assert.equal((await p.minta('js/a.js')).teks, 'skrip'); assert.equal((await p.minta('./', 'navigate')).teks, 'utama');
  assert.equal((await p.minta('js/tiada.js')).jenis, 'error'); assert.equal((await p.minta('waktu-solat/x.html', 'navigate')).jenis, 'error');
  // 404 dihantar terus dan tidak disimpan
  p = persekitaran(); p.rangkaian(async () => new Response('tiada', { status: 404 })); assert.equal((await p.minta('x.json')).teks, 'tiada'); assert.equal(p.isi.size, 0);
}
console.log('Service worker (had masa rangkaian) OK');
console.log('worker-azan: semua ujian lulus');
