// Ujian pelayan pembayaran tanpa rangkaian: node worker/test.mjs
import assert from 'node:assert/strict';
import worker, { Akaun } from './src/index.js';
import { verifyIdToken, bestEntitlement, resetKeyCache } from './src/akaun.js';

const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const env = {
  TOYYIBPAY_SECRET: 'sk', TOYYIBPAY_CATEGORY: 'cat', TOYYIBPAY_BASE: 'https://dev.toyyibpay.com',
  LICENSE_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)),
  LESEN_AWAM: await crypto.subtle.exportKey('jwk', publicKey),
  SITE_URL: 'https://shamirai-rgb.github.io/bijak-labur/', ALLOWED_ORIGINS: 'https://shamirai-rgb.github.io',
  FIREBASE_PROJECT_ID: 'bijak-labur-test', FIREBASE_API_KEY: 'web-key', MAX_DEVICE_SWITCHES: '2'
};
// Durable Object palsu dalam memori
const objects = {};
env.AKAUN = {
  idFromName: n => n,
  get: n => ({ fetch: (u, init) => (objects[n] = objects[n] || new Akaun({ storage: memStore() }, env)).fetch(new Request(u, init)) })
};
function memStore() { const m = new Map(); return { get: async k => m.has(k) ? structuredClone(m.get(k)) : undefined, put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; }

// Token ID Firebase palsu yang ditandatangani dengan kunci RSA ujian
const rsa = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const rsaPub = { ...(await crypto.subtle.exportKey('jwk', rsa.publicKey)), kid: 'k1' };
const enc = o => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function idToken(uid, over = {}, kid = 'k1') {
  const t = Math.floor(Date.now() / 1000);
  const body = `${enc({ alg: 'RS256', kid, typ: 'JWT' })}.${enc({ iss: 'https://securetoken.google.com/bijak-labur-test', aud: 'bijak-labur-test', sub: uid, iat: t - 10, auth_time: t - 10, exp: t + 3600, ...over })}`;
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', rsa.privateKey, new TextEncoder().encode(body));
  return `${body}.${btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
const pwUsers = new Set(['ali', 'abu']), verified = new Set();
const W = 'https://pay.example.workers.dev';
let created = null, tx = [], tpReply = null;
globalThis.fetch = async (u, init) => {
  if (u.startsWith('https://www.googleapis.com/service_accounts/')) return new Response(JSON.stringify({ keys: [rsaPub] }), { headers: { 'cache-control': 'max-age=600' } });
  if (u.startsWith('https://identitytoolkit.googleapis.com/v1/accounts:lookup')) {
    const uid = JSON.parse(atob(JSON.parse(init.body).idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub;
    return new Response(JSON.stringify({ users: [{ localId: uid, emailVerified: verified.has(uid), providerUserInfo: [{ providerId: 'google.com' }, ...(pwUsers.has(uid) ? [{ providerId: 'password' }] : [])] }] }));
  }
  const f = Object.fromEntries(init.body);
  if (u.endsWith('/createBill')) { created = f; if (tpReply) return new Response(tpReply); return new Response(JSON.stringify([{ BillCode: 'abc12345' }])); }
  if (u.endsWith('/getBillTransactions')) { 
    assert.equal(f.billCode, 'abc12345');
    // Seperti ToyyibPay sebenar: butiran pembayar kosong jika kunci pemilik bil tidak dihantar
    return new Response(JSON.stringify(f.userSecretKey === 'sk' ? tx : tx.map(t => ({ ...t, billEmail: '' }))));
  }
  throw new Error('unexpected ' + u);
};
const ALI = await idToken('ali');
const call = (path, body, origin = 'https://shamirai-rgb.github.io', tok = ALI) =>
  worker.fetch(new Request(W + path, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) }), env);
const unb = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const licBody = t => JSON.parse(new TextDecoder().decode(unb(t.split('.')[0])));
const DEV_A = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', DEV_B = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb', DEV_C = 'cccccccc-3333-4333-8333-cccccccccccc', DEV_D = 'dddddddd-4444-4444-8444-dddddddddddd';

/* ---------- Token ID ---------- */
assert.equal((await verifyIdToken(ALI, 'bijak-labur-test')).sub, 'ali');
assert.equal(await verifyIdToken(ALI, 'projek-lain'), null);
assert.equal(await verifyIdToken(await idToken('ali', { exp: Math.floor(Date.now() / 1000) - 5 }), 'bijak-labur-test'), null);
assert.equal(await verifyIdToken(await idToken('ali', {}, 'k-tiada'), 'bijak-labur-test'), null);
assert.equal(await verifyIdToken(ALI.slice(0, -4) + 'AAAA', 'bijak-labur-test'), null);
assert.equal(await verifyIdToken('bukan.token', 'bijak-labur-test'), null);
resetKeyCache();

/* ---------- Akaun dan satu peranti ---------- */
assert.equal((await call('/akaun/sesi', { device: DEV_A }, undefined, null)).status, 401);
assert.equal((await call('/akaun/sesi', { device: 'x' })).status, 400);
// Akaun tanpa kata laluan ditolak
{
  const r = await call('/akaun/sesi', { device: DEV_A }, undefined, await idToken('tanpa-pw'));
  assert.equal(r.status, 403); assert.equal((await r.json()).code, 'password');
}
let r = await call('/akaun/sesi', { device: DEV_A, label: 'Chrome, Android' });
let d = await r.json();
assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.bound, true); assert.equal(d.licence, null); assert.equal(d.trialUsed, false);
assert.equal(r.headers.get('access-control-allow-origin'), 'https://shamirai-rgb.github.io');
// Peranti yang sama: ok
assert.equal((await call('/akaun/sesi', { device: DEV_A })).status, 200);
// Peranti kedua ditolak tanpa pengesahan
r = await call('/akaun/sesi', { device: DEV_B, label: 'Safari, iPhone' }); d = await r.json();
assert.equal(r.status, 409); assert.equal(d.code, 'device'); assert.equal(d.other.label, 'Chrome, Android'); assert.equal(d.switchesLeft, 2);
// Percubaan perlukan e-mel disahkan (Ali belum; Firebase kata belum)
{
  const r = await call('/akaun/percubaan', { device: DEV_A }); assert.equal(r.status, 403); assert.equal((await r.json()).code, 'verify');
}
verified.add('ali');
// Percubaan hanya pada peranti aktif, dan sekali sahaja
assert.equal((await call('/akaun/percubaan', { device: DEV_B })).status, 409);
r = await call('/akaun/percubaan', { device: DEV_A }); d = await r.json();
assert.equal(r.status, 200); assert.equal(d.plan, 'lengkap');
let lb = licBody(d.licence);
assert.equal(lb.u, 'ali'); assert.equal(lb.d, DEV_A); assert.equal(lb.p, 'lengkap');
assert.ok(lb.x - Date.now() / 1000 > 0.9 * 86400 && lb.x - Date.now() / 1000 <= 86400 + 5);
assert.equal((await (await call('/akaun/percubaan', { device: DEV_A })).json()).code, 'used');
// Ambil alih: peranti B aktif, A dilog keluar
r = await call('/akaun/sesi', { device: DEV_B, takeover: true }); d = await r.json();
assert.equal(r.status, 200); assert.equal(licBody(d.licence).d, DEV_B); assert.equal(d.switchesLeft, 1);
assert.equal((await call('/akaun/sesi', { device: DEV_A })).status, 409);
// Log keluar melepaskan peranti; kembali ke peranti terakhir tidak dikira
assert.equal((await call('/akaun/keluar', { device: DEV_B })).status, 200);
d = await (await call('/akaun/sesi', { device: DEV_B })).json(); assert.equal(d.switchesLeft, 1);
// Had pertukaran
assert.equal((await call('/akaun/sesi', { device: DEV_C, takeover: true })).status, 200);
r = await call('/akaun/sesi', { device: DEV_D, takeover: true }); d = await r.json();
assert.equal(r.status, 429); assert.equal(d.code, 'limit'); assert.ok(d.next > Date.now() / 1000);
await call('/akaun/keluar', { device: DEV_C });

// Akaun pemilik: dua peranti serentak tanpa had tukar; e-mel mesti disahkan
{
  env.AKAUN_DUA_PERANTI = 'lain@x.co, Pemilik@X.co';
  pwUsers.add('pemilik'); pwUsers.add('penyamar');
  const P = await idToken('pemilik', { email: 'pemilik@x.co', email_verified: true });
  const sesi = (device, takeover, tok = P) => call('/akaun/sesi', { device, takeover }, undefined, tok);
  for (const dv of [DEV_A, DEV_B]) assert.equal((await sesi(dv)).status, 200);
  for (const dv of [DEV_A, DEV_B]) assert.equal((await sesi(dv)).status, 200);
  // Peranti ketiga dan seterusnya menggantikan yang paling lama, tanpa had
  for (const dv of [DEV_C, DEV_D, DEV_A, DEV_B, DEV_C]) assert.equal((await sesi(dv)).status, 200);
  assert.equal((await call('/akaun/keluar', { device: DEV_C }, undefined, P)).status, 200);
  assert.equal((await sesi(DEV_D)).status, 200);
  assert.equal((await sesi(DEV_B)).status, 200);
  // E-mel sama tetapi belum disahkan: kekal satu peranti
  const X = await idToken('penyamar', { email: 'pemilik@x.co' });
  assert.equal((await sesi(DEV_A, false, X)).status, 200);
  assert.equal((await sesi(DEV_B, false, X)).status, 409);
  delete env.AKAUN_DUA_PERANTI;
}

// Hak terbaik
const T = 1e9;
assert.equal(bestEntitlement([{ p: 'pelajar', x: T + 10, b: 'a' }, { p: 'pelabur', x: T + 5, b: 'b' }], T).p, 'lengkap');
assert.equal(bestEntitlement([{ p: 'pelajar', x: T - 1, b: 'a' }], T), null);

// Pembayaran perlukan log masuk; Ali kembali ke peranti A
assert.equal((await call('/checkout', { plan: 'lengkap', period: 'y1', name: 'Ali Abu', email: 'a@b.co', phone: '0123456789' }, undefined, null)).status, 401);

// Checkout
r = await call('/checkout', { plan: 'lengkap', period: 'm1', name: 'Ali Abu', email: 'Ali@Mail.com', phone: '012-345 6789' });
d = await r.json();
assert.equal(r.status, 200); assert.equal(d.url, 'https://dev.toyyibpay.com/abc12345');
assert.equal(r.headers.get('access-control-allow-origin'), 'https://shamirai-rgb.github.io');
assert.equal(created.billAmount, '1500'); assert.equal(created.billEmail, 'ali@mail.com'); assert.equal(created.billPhone, '0123456789');
assert.ok(created.billName.length <= 30, created.billName);
assert.ok(created.billDescription.length <= 100, created.billDescription);
assert.equal(created.billReturnUrl, W + '/return');
assert.match(created.billName, /^[A-Za-z0-9 _]+$/); assert.match(created.billDescription, /^[A-Za-z0-9 _]+$/);
// ToyyibPay menjawab dengan teks bukan JSON (cth. kunci salah): 502 dengan mesej yang jelas, bukan 500
tpReply = '[KEY-DID-NOT-EXIST]';
r = await call('/checkout', { plan: 'lengkap', period: 'm1', name: 'Ali Abu', email: 'a@b.co', phone: '0123456789' }); d = await r.json();
assert.equal(r.status, 502); assert.match(d.error, /KEY-DID-NOT-EXIST/);
tpReply = null;
assert.equal((await call('/checkout', { plan: 'emas', period: 'y1', name: 'A b', email: 'a@b.co', phone: '0123456789' })).status, 400);
// Kunci prototaip bukan pelan atau tempoh yang sah
for (const [plan, period] of [['constructor', 'y1'], ['__proto__', 'y1'], ['toString', 'm1'], ['lengkap', 'constructor'], ['lengkap', '__proto__'], ['hasOwnProperty', 'hasOwnProperty']])
  assert.equal((await call('/checkout', { plan, period, name: 'A b', email: 'a@b.co', phone: '0123456789' })).status, 400, `${plan}/${period}`);
assert.equal((await call('/checkout', { plan: 'lengkap', period: 'm1', name: 'A b', email: 'bukan-emel', phone: '0123456789' })).status, 400);
// Pelan lama dan tempoh tahunan tidak lagi dijual
assert.equal((await call('/checkout', { plan: 'lengkap', period: 'y1', name: 'A b', email: 'a@b.co', phone: '0123456789' })).status, 400);
assert.equal((await call('/checkout', { plan: 'pelajar', period: 'm1', name: 'A b', email: 'a@b.co', phone: '0123456789' })).status, 400);

// Origin lain tidak diberi CORS
r = await call('/checkout', { plan: 'pelajar', period: 'm1', name: 'A b', email: 'a@b.co', phone: '0123456789' }, 'https://jahat.example');
assert.equal(r.headers.get('access-control-allow-origin'), null);

// Return -> redirect ke laman
r = await worker.fetch(new Request(W + '/return?status_id=1&billcode=abc12345&order_id=BL-x'), env);
assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://shamirai-rgb.github.io/bijak-labur/?bill=abc12345&status=1#premium');

// Bil yang tidak dicipta oleh /checkout (cth. bil daripada akaun ToyyibPay lain) ditolak tanpa menghubungi ToyyibPay
r = await call('/claim', { billcode: 'zzz99999', email: 'ali@mail.com', device: DEV_C });
assert.equal(r.status, 404); assert.match((await r.json()).error, /bukan daripada Ar-Rushd/);
// Pelan dan harga diambil daripada rekod pelayan, bukan daripada teks bil
assert.deepEqual((({ plan, period, sen }) => ({ plan, period, sen }))(await (await env.AKAUN.get('b:abc12345').fetch('https://akaun/', { method: 'POST', body: JSON.stringify({ op: 'lihat' }) })).json()), { plan: 'lengkap', period: 'm1', sen: 1500 });

// Belum bayar
tx = [{ billpaymentStatus: '3', billEmail: 'ali@mail.com' }];
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_C })).status, 402);

// Bil yang belum diaktifkan pun tidak boleh dituntut oleh akaun lain
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_D }, undefined, await idToken('abu'))).status, 403);
// Bayaran masih diproses: 402 dengan pending, supaya laman mencuba semula
tx = [{ billpaymentStatus: '2', billEmail: 'ali@mail.com' }];
r = await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_C }); assert.equal(r.status, 402); assert.equal((await r.json()).pending, true);
// Sudah bayar
const now = new Date(Date.now() + 8 * 3600e3), p2 = n => String(n).padStart(2, '0');
const tpDate = `${p2(now.getUTCDate())}-${p2(now.getUTCMonth() + 1)}-${now.getUTCFullYear()} ${p2(now.getUTCHours())}:${p2(now.getUTCMinutes())}:00`;
tx = [{ billpaymentStatus: '1', billEmail: 'ali@mail.com', billpaymentAmount: '15.00', billExternalReferenceNo: 'BL-lengkap-m1-1234abcd', billPaymentDate: tpDate }];
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'lain@mail.com' })).status, 403);
assert.equal((await call('/claim', { billcode: 'abc12345' })).status, 400);
// Peranti tidak aktif (C sudah log keluar) ditolak
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_C })).status, 409);
assert.equal((await call('/akaun/sesi', { device: DEV_C })).status, 200);
r = await call('/claim', { billcode: 'https://toyyibpay.com/abc12345', email: ' ALI@mail.com ', device: DEV_C });
d = await r.json();
assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.plan, 'lengkap');
const days = (d.exp * 1000 - Date.now()) / 864e5; assert.ok(days > 29 && days <= 30.01, String(days));
const [body, sig] = d.licence.split('.');
assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, unb(sig), new TextEncoder().encode(body)));
lb = licBody(d.licence);
assert.equal(lb.v, 2); assert.equal(lb.p, 'lengkap'); assert.equal(lb.e, d.exp); assert.equal(lb.u, 'ali'); assert.equal(lb.d, DEV_C);
// Lesen peranti tamat dalam 7 hari dan diperbaharui oleh /akaun/sesi
assert.ok(lb.x <= Date.now() / 1000 + 7 * 86400 + 5);
assert.equal(licBody((await (await call('/akaun/sesi', { device: DEV_C })).json()).licence).e, d.exp);
// Bil yang sama tidak boleh dituntut oleh akaun lain
const ABU = await idToken('abu');
assert.equal((await call('/akaun/sesi', { device: DEV_D }, undefined, ABU)).status, 200);
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_D }, undefined, ABU)).status, 403);

// Menuntut bil yang sama sekali lagi tidak menambah hak kedua
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_C })).status, 200);
assert.equal((await objects['u:ali'].load()).ents.filter(e => e.b === 'abc12345').length, 1);
// Jumlah kurang daripada harga ditolak
tx[0].billpaymentAmount = '6.90';
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_C })).status, 400);
// Langganan tamat
Object.assign(tx[0], { billpaymentAmount: '15.00', billPaymentDate: '01-01-2024 10:00:00' });
assert.equal((await call('/claim', { billcode: 'abc12345', email: 'ali@mail.com', device: DEV_C })).status, 410);

// Tanpa kunci lesen: tiada bil dicipta, dan status pelayan menyatakannya
{
  const { keadaanLesen } = await import('./src/index.js');
  const asal = globalThis.fetch; let bil = 0; globalThis.fetch = async (u, i) => { if (String(u).includes('toyyibpay')) bil++; return asal(u, i); };
  const badan = { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await idToken('ali') }, body: JSON.stringify({ plan: 'lengkap', period: 'm1', name: 'Ali Abu', email: 'ali@mail.com', phone: '0123456789', device: DEV_C }) };
  for (const lain of [{ LICENSE_PRIVATE_JWK: '' }, { LESEN_AWAM: undefined }]) {
    const x = await worker.fetch(new Request(W + '/checkout', badan), { ...env, ...lain });
    assert.equal(x.status, 503); assert.match((await x.json()).error, /Tiada caj/); assert.equal(bil, 0);
  } globalThis.fetch = asal;
  assert.equal((await (await worker.fetch(new Request(W + '/'), { ...env, LICENSE_PRIVATE_JWK: '' })).json()).lesen, 'tiada');
  assert.equal(keadaanLesen(env), 'ok'); assert.equal(keadaanLesen({ ...env, LESEN_AWAM: undefined }), 'salah'); assert.equal(keadaanLesen({ LICENSE_PRIVATE_JWK: '{' }), 'salah');
  const awam = (await (await import('node:fs/promises')).readFile(new URL('../js/premium.js', import.meta.url), 'utf8')).match(/PUBLIC_JWK = \{[^}]*x: '([^']+)', y: '([^']+)'/);
  assert.equal(keadaanLesen({ LICENSE_PRIVATE_JWK: JSON.stringify({ d: 'z', x: awam[1], y: awam[2] }) }), 'ok', 'Kunci awam pelayan dan app mesti sama');
  const fiqh = await (await import('node:fs/promises')).readFile(new URL('../worker-fiqh/src/kuota.js', import.meta.url), 'utf8');
  assert.ok(fiqh.includes(awam[1]) && fiqh.includes(awam[2]), 'Kunci awam Tanya AI mesti sama');
}

/* ---------- Had tukar peranti pulih selepas 30 hari, dan Premium yang tamat ---------- */
{
  pwUsers.add('mei'); verified.add('mei');
  const jam = Date.now;
  const sesi = async (device, takeover) => { const x = await call('/akaun/sesi', { device, takeover }, undefined, await idToken('mei')); return [x.status, await x.json()]; };
  assert.equal((await sesi(DEV_A))[0], 200);
  assert.equal((await call('/akaun/percubaan', { device: DEV_A }, undefined, await idToken('mei'))).status, 200);
  assert.equal((await sesi(DEV_B, true))[0], 200);
  assert.equal((await sesi(DEV_C, true))[0], 200);
  assert.equal((await sesi(DEV_D, true))[0], 429);
  // Percubaan sah sehari sahaja: masih Premium selepas 23 jam, tamat selepas 25 jam
  Date.now = () => jam() + 23 * 3600e3;
  assert.equal((await sesi(DEV_C))[1].plan, 'lengkap');
  Date.now = () => jam() + 25 * 3600e3;
  { const [st, x] = await sesi(DEV_C); assert.deepEqual([st, x.plan, x.licence], [200, null, null]); }
  // Had tukar peranti kekal pada hari ke-29 dan pulih selepas 30 hari
  Date.now = () => jam() + 29 * 864e5;
  assert.equal((await sesi(DEV_D, true))[0], 429);
  Date.now = () => jam() + 31 * 864e5;
  const [st, x] = await sesi(DEV_D, true);
  assert.equal(st, 200); assert.equal(x.plan, null); assert.equal(x.licence, null); assert.equal(x.trialUsed, true);
  Date.now = jam;
}

/* ---------- Pulang daripada ToyyibPay: js/premium.js menuntut bil ---------- */
{
  const src = await (await import('node:fs/promises')).readFile(new URL('../js/premium.js', import.meta.url), 'utf8');
  const kembali = async search => {
    const panggil = [], mesej = [], els = {}, simpan = { pendingBill: { code: 'abc12345', email: 'ali@mail.com' } };
    const el = () => ({ addEventListener() {}, classList: { toggle() {}, add() {}, remove() {} }, dataset: {}, value: '', textContent: '', innerHTML: '' });
    const Akaun = { enabled: true, active: true, user: { uid: 'ali' }, device: 'd', info: {}, ready: Promise.resolve(), licence: null, open() {},
      call: async (p, b) => { panggil.push([p, b]); throw Object.assign(new Error('belum diterima'), { data: {} }); } };
    const palsu = { Akaun, Native: null, plugin: () => null, store: { get: (k, d) => simpan[k] ?? d, set: (k, v) => { simpan[k] = v; } },
      $: s => els[s] || (els[s] = el()), $$: () => [], toast: m => mesej.push(m), icon: () => '', esc: s => s,
      document: { addEventListener() {}, dispatchEvent() {} }, window: { addEventListener() {} }, location: { search, pathname: '/', hash: '#premium' },
      history: { replaceState() {} }, setInterval: () => 0 };
    const P = new Function(...Object.keys(palsu), src + '\nreturn Premium;')(...Object.values(palsu));
    await P.ready; await new Promise(r => setTimeout(r, 20));
    return { panggil, mesej, els };
  };
  let k = await kembali('?bill=abc12345&status=1');
  assert.deepEqual(k.panggil, [['/claim', { billcode: 'abc12345', email: 'ali@mail.com' }]]);
  // Tuntutan gagal: kod dan e-mel diisi dalam borang pulih supaya pembeli boleh cuba semula
  assert.equal(k.els['#restoreCode'].value, 'abc12345'); assert.equal(k.els['#restoreEmail'].value, 'ali@mail.com'); assert.equal(k.els['#restore'].open, true);
  k = await kembali('?bill=abc12345&status=3');
  assert.equal(k.panggil.length, 0); assert.match(k.mesej.join(), /Tiada caj/);
}

/* ---------- Langganan Google Play (Google palsu) ---------- */
{
  const { idKabur, tafsir, jedaSemak, resetOauth } = await import('./src/google-play.js');
  const asalFetch = globalThis.fetch, asalNow = Date.now, asalLog = console.log;
  const mula = asalNow(); let lari = 0; Date.now = () => mula + lari * 1000;
  const saat = () => Math.floor(Date.now() / 1000), iso = s => new Date(s * 1000).toISOString();
  const JAM = 3600, HARI = 86400;
  const log = []; console.log = (...a) => log.push(a.join(' '));

  // Akaun perkhidmatan palsu; tandatangan JWT disemak seperti yang dibuat oleh Google
  const saKey = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', saKey.privateKey)))).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`;
  const SA = JSON.stringify({ type: 'service_account', client_email: 'uji@contoh.iam.gserviceaccount.com', private_key_id: 'sa1', private_key: pem });
  const objek = {}, envP = { ...env, GOOGLE_PLAY_SA: SA };
  envP.AKAUN = { idFromName: n => n, get: n => ({ fetch: (u, i) => (objek[n] = objek[n] || new Akaun({ storage: memStore() }, envP)).fetch(new Request(u, i)) }) };

  const G = {};                     // token -> SubscriptionPurchaseV2
  let rosak = null, tukar = 0, tanya = 0, akuiGagal = false, tolak401 = 0; const diakui = [];
  globalThis.fetch = async (u, init) => {
    if (u.startsWith('https://www.googleapis.com/service_accounts/') || u.startsWith('https://identitytoolkit')) return asalFetchAkaun(u, init);
    if (u === 'https://oauth2.googleapis.com/token') {
      tukar++;
      assert.equal(init.body.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
      const [h, p, s] = init.body.get('assertion').split('.');
      assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', saKey.publicKey, unb(s), new TextEncoder().encode(`${h}.${p}`)), 'tandatangan JWT');
      const c = JSON.parse(new TextDecoder().decode(unb(p)));
      assert.equal(c.iss, 'uji@contoh.iam.gserviceaccount.com'); assert.equal(c.aud, u); assert.equal(c.scope, 'https://www.googleapis.com/auth/androidpublisher'); assert.ok(c.exp - c.iat <= 3600);
      return Response.json({ access_token: 'oauth-' + tukar, expires_in: 3599 });
    }
    const m = u.match(/^https:\/\/androidpublisher\.googleapis\.com\/androidpublisher\/v3\/applications\/com\.arrushd\.app\/purchases\/(subscriptionsv2|subscriptions\/bl_lengkap)\/tokens\/([^/:]+)(:acknowledge)?$/);
    assert.ok(m, 'URL Google tidak dijangka');
    assert.match(init.headers.authorization, /^Bearer oauth-\d+$/);
    if (m[3]) {
      assert.equal(init.method, 'POST'); assert.equal(m[1], 'subscriptions/bl_lengkap');
      if (akuiGagal) return new Response('', { status: 500 });
      diakui.push({ tok: m[2], badan: JSON.parse(init.body), adaHak: await adaHak(m[2]) });   // hak mesti sudah direkod
      G[m[2]].acknowledgementState = 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'; delete G[m[2]].outOfAppPurchaseContext;
      return new Response('');
    }
    tanya++;
    if (tolak401 > 0) { tolak401--; return new Response('{}', { status: 401 }); }
    if (rosak === 'putus') throw new TypeError('fetch failed ' + u);
    if (rosak) return new Response('{}', { status: rosak });
    // Token pakej lain atau token rekaan: Google menjawab 404/400
    return Object.hasOwn(G, m[2]) ? Response.json(G[m[2]]) : new Response('{"error":{"code":400}}', { status: 400 });
  };
  // Kunci Firebase dan carian akaun
  async function asalFetchAkaun(u, init) {
    if (u.startsWith('https://www.googleapis.com/')) return new Response(JSON.stringify({ keys: [rsaPub] }), { headers: { 'cache-control': 'max-age=600' } });
    return Response.json({ users: [{ providerUserInfo: [{ providerId: 'password' }] }] });
  }
  const cincang = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const adaHak = async tok => { const h = await cincang(tok); for (const [n, o] of Object.entries(objek)) if (n.startsWith('u:') && ((await o.load()).ents || []).some(e => e.g === h)) return true; return false; };

  const callOp = async (n, b) => (await envP.AKAUN.get(n).fetch('https://akaun/', { method: 'POST', body: JSON.stringify(b) })).status;
  const PER = { ali: DEV_A, abu: DEV_B, siti: DEV_C, dina: DEV_D };
  const minta = async (uid, path, body, e = envP) => {
    const r = await worker.fetch(new Request(W + path, { method: 'POST', headers: { origin: 'https://shamirai-rgb.github.io', 'content-type': 'application/json', authorization: 'Bearer ' + await idToken(uid) }, body: JSON.stringify({ device: PER[uid], ...body }) }), e);
    return { s: r.status, d: await r.json() };
  };
  const sah = (uid, token, e) => minta(uid, '/play/sahkan', { token }, e);
  const sesi = uid => minta(uid, '/akaun/sesi', {});
  const langgan = async (uid, x, lain = {}) => ({ subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
    ...(uid ? { externalAccountIdentifiers: { obfuscatedExternalAccountId: await idKabur(uid) } } : {}),
    lineItems: [{ productId: 'bl_lengkap', expiryTime: iso(x), autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: 'bulanan' }, offerPhase: { basePrice: {} } }], ...lain });
  const tok = n => `token-ujian-${n}.AO-J1${'x'.repeat(30)}`;
  for (const u of Object.keys(PER)) assert.equal((await sesi(u)).s, 200);

  // ID kabur: cincang 64 aksara, tiada uid mentah
  assert.match(await idKabur('ali'), /^[0-9a-f]{64}$/); assert.notEqual(await idKabur('ali'), await idKabur('abu'));

  // Tanpa rahsia: 503 yang jelas, Google tidak dihubungi, dan sesi terus berfungsi
  { const r = await sah('ali', tok('a'), { ...envP, GOOGLE_PLAY_SA: '' }); assert.equal(r.s, 503); assert.equal(r.d.code, 'belum'); assert.equal(tanya, 0);
    assert.equal((await minta('ali', '/akaun/sesi', {}, { ...envP, GOOGLE_PLAY_SA: undefined })).d.playSedia, false);
    assert.equal((await sesi('ali')).d.playSedia, true); }
  // Rahsia rosak: gagal sementara, bukan 500
  { const r = await sah('ali', tok('a'), { ...envP, GOOGLE_PLAY_SA: '{rosak' }); assert.equal(r.s, 503); assert.equal(r.d.code, 'sementara'); }

  // Tanpa log masuk, peranti salah, token rosak, token rekaan
  assert.equal((await worker.fetch(new Request(W + '/play/sahkan', { method: 'POST', body: '{}' }), envP)).status, 401);
  assert.equal((await minta('ali', '/play/sahkan', { token: tok('a'), device: DEV_D })).s, 409);
  for (const t of [undefined, 5, {}, '', 'pendek', '../../../../applications/com.lain/x', tok('a') + '/x', tok('a') + '?a=1', 'a'.repeat(2001)]) assert.equal((await sah('ali', t)).s, 400);
  assert.equal(tanya, 0);
  { const r = await sah('ali', tok('rekaan')); assert.equal(r.s, 400); assert.equal(r.d.code, 'token'); assert.equal((await sesi('ali')).d.plan, null); }
  assert.equal((await minta('ali', '/play/lain', {})).s, 404);
  // Had kadar
  assert.equal((await sah('ali', tok('a'), { ...envP, PLAY_LIMIT: { limit: async () => ({ success: false }) } })).s, 429);

  // Produk lain ditolak dan tidak diakui
  G[tok('lain')] = await langgan('ali', saat() + 30 * HARI); G[tok('lain')].lineItems[0].productId = 'constructor';
  { const r = await sah('ali', tok('lain')); assert.equal(r.s, 400); assert.equal(r.d.code, 'produk'); assert.equal(diakui.length, 0); }

  // Pembelian baharu: hak, lesen bertandatangan (1 hari), kemudian pengakuan
  const A = tok('a'); let tamat = saat() + 30 * HARI;
  G[A] = await langgan('ali', tamat);
  let r = await sah('ali', A);
  assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.plan, 'lengkap'); assert.equal(r.d.exp, tamat); assert.equal(r.d.play.status, 'aktif');
  let l = licBody(r.d.licence); assert.equal(l.u, 'ali'); assert.equal(l.d, DEV_A); assert.equal(l.e, tamat); assert.ok(l.x <= saat() + HARI + 5); assert.match(l.b, /^GP-[0-9a-f]{16}$/);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, unb(r.d.licence.split('.')[1]), new TextEncoder().encode(r.d.licence.split('.')[0])));
  assert.deepEqual(diakui, [{ tok: A, badan: {}, adaHak: true }]);
  assert.ok(!JSON.stringify(r.d).includes(A), 'Token tidak dipulangkan');
  // Cache: hantaran berulang dan sesi tidak memanggil Google
  let n = tanya; await sah('ali', A); r = await sesi('ali'); assert.equal(tanya, n); assert.equal(r.d.plan, 'lengkap'); assert.equal(licBody(r.d.licence).e, tamat);
  assert.ok(!('playSemak' in r.d) && !JSON.stringify(r.d).includes(A));

  // Akaun lain tidak boleh menggunakan token itu: tanpa panggilan Google selepas diikat, dan ID kabur menghalang tuntutan pertama
  r = await sah('abu', A); assert.equal(r.s, 403); assert.equal(r.d.code, 'akaun-lain'); assert.equal(tanya, n);
  G[tok('ali2')] = await langgan('ali', tamat);
  r = await sah('abu', tok('ali2')); assert.equal(r.d.code, 'akaun-lain'); assert.equal((await sesi('abu')).d.plan, null);
  // Token tanpa ID kabur: penuntut pertama sahaja
  G[tok('bebas')] = await langgan(null, tamat);
  assert.equal((await sah('dina', tok('bebas'))).s, 200); assert.equal((await sah('abu', tok('bebas'))).d.code, 'akaun-lain');

  // Dua akaun menuntut serentak: objek token sendiri (bukan semakan awal) memutuskan pemiliknya
  { const o = await callOp('g:serentak', { op: 'playMilik', uid: 'ali' }), p = await callOp('g:serentak', { op: 'playMilik', uid: 'abu' }); assert.equal(o, 200); assert.equal(p, 403); }

  // Pembaharuan: tarikh tamat dilanjutkan melalui /akaun/sesi tanpa token daripada app
  lari += 30 * HARI + 60; tamat = saat() + 30 * HARI; G[A].lineItems[0].expiryTime = iso(tamat);
  r = await sesi('ali'); assert.equal(r.d.plan, 'lengkap'); assert.equal(r.d.exp, tamat);
  assert.equal((await objek['u:ali'].load()).ents.filter(e => e.g).length, 1, 'Pembaharuan tidak menggandakan hak');
  assert.equal(diakui.filter(x => x.tok === A).length, 1, 'Pembaharuan tidak diakui semula');

  // Google gagal: hak yang sah kekal (5xx, had kadar, kebenaran, talian putus), dan Google tidak diserbu
  for (const k of [500, 429, 403, 'putus']) {
    lari += 13 * JAM; rosak = k; n = tanya;
    r = await sesi('ali'); assert.equal(r.d.plan, 'lengkap', String(k)); assert.ok(tanya > n);
    n = tanya; r = await sah('ali', A); assert.equal(r.s, 200); assert.ok(r.d.licence); assert.equal(tanya, n, 'Jeda selepas kegagalan');
  }
  // Tarikh pembaharuan tiba semasa Google rosak: ihsan sehari, kemudian tamat jika masih tidak dapat disahkan
  rosak = 503; lari += tamat - saat() + 60;
  r = await sesi('ali'); assert.equal(r.d.plan, 'lengkap'); assert.ok(r.d.exp <= tamat + HARI);
  lari += HARI; r = await sesi('ali'); assert.equal(r.d.plan, null); assert.equal(r.d.licence, null);
  r = await sah('ali', A); assert.equal(r.d.code, 'sementara');
  // Google pulih: hak kembali
  rosak = null; lari += 200; tamat = saat() + 20 * HARI; G[A].lineItems[0].expiryTime = iso(tamat);
  r = await sesi('ali'); assert.equal(r.d.exp, tamat);
  // Token yang sudah disahkan tidak dibuang kerana 404 (tetapan salah), dan token OAuth ditolak ditukar sekali
  rosak = 404; lari += 13 * JAM; assert.equal((await sesi('ali')).d.plan, 'lengkap'); rosak = null;
  lari += 200; tolak401 = 1; n = tukar; r = await sah('ali', A); assert.equal(r.s, 200); assert.equal(tukar, n + 1);

  // Tempoh ihsan: hak kekal; ditahan dan dijeda: tiada hak; pulih: hak kembali dengan token yang sama
  const ubah = async (state, x, jeda = 13 * JAM) => { lari += jeda; G[A].subscriptionState = 'SUBSCRIPTION_STATE_' + state; G[A].lineItems[0].expiryTime = iso(saat() + x); return sah('ali', A); };
  r = await ubah('IN_GRACE_PERIOD', 2 * HARI); assert.equal(r.d.play.status, 'ihsan'); assert.equal(r.d.plan, 'lengkap');
  r = await ubah('ON_HOLD', -60); assert.equal(r.s, 200); assert.equal(r.d.play.status, 'tahan'); assert.equal(r.d.plan, null); assert.equal(r.d.licence, null);
  r = await ubah('ACTIVE', 30 * HARI, 700); assert.equal(r.d.plan, 'lengkap');
  r = await ubah('PAUSED', -60); assert.equal(r.d.play.status, 'jeda'); assert.equal(r.d.plan, null);
  r = await ubah('ACTIVE', 30 * HARI, 700); assert.equal(r.d.plan, 'lengkap');
  // Dibatalkan tetapi belum tamat: hak sehingga tarikh tamat, kemudian tiada
  r = await ubah('CANCELED', 5 * HARI); assert.equal(r.d.play.status, 'batal'); assert.equal(r.d.plan, 'lengkap'); assert.equal(r.d.exp, saat() + 5 * HARI);
  r = await ubah('CANCELED', -60, 5 * HARI); assert.equal(r.d.plan, null); assert.equal(r.d.play.status, 'tamat');
  r = await ubah('ACTIVE', 30 * HARI, 25 * JAM); assert.equal(r.d.plan, 'lengkap');
  // Keadaan yang tidak dikenali tidak memberi atau menarik balik hak
  r = await ubah('BAHARU', 90 * HARI); assert.equal(r.s, 200); assert.notEqual(r.d.exp, saat() + 90 * HARI); assert.equal(r.d.plan, 'lengkap');
  // Bayaran balik dan penarikan balik: EXPIRED walaupun tempoh asal belum tamat; dikesan oleh sesi
  lari += 13 * JAM; G[A].subscriptionState = 'SUBSCRIPTION_STATE_EXPIRED';
  r = await sesi('ali'); assert.equal(r.d.plan, null); assert.equal(r.d.licence, null);
  r = await sah('ali', A); assert.equal(r.d.play.status, 'tamat'); assert.equal(r.d.licence, null);

  // Tertunda: tiada hak, tidak diikat dan tidak diakui; selesai: hak diberi
  const S = tok('siti');
  G[S] = await langgan('siti', saat() + 30 * HARI, { subscriptionState: 'SUBSCRIPTION_STATE_PENDING' }); n = diakui.length;
  r = await sah('siti', S); assert.equal(r.s, 200); assert.equal(r.d.play.status, 'tertunda'); assert.equal(r.d.licence, null); assert.equal(diakui.length, n);
  G[S].subscriptionState = 'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED'; assert.equal(tafsir(G[S]).hak, 0);
  G[S].subscriptionState = 'SUBSCRIPTION_STATE_ACTIVE'; G[S].lineItems[0].offerPhase = { freeTrial: {} };
  // Pengakuan gagal: hak tetap diberi dan pengakuan dicuba semula selepas 5 minit
  akuiGagal = true; r = await sah('siti', S); assert.equal(r.d.plan, 'lengkap'); assert.equal(r.d.play.percubaan, true); assert.equal(diakui.length, n);
  akuiGagal = false; await sesi('siti'); assert.equal(diakui.length, n);
  lari += 301; await sesi('siti'); assert.equal(diakui.length, n + 1);

  // Langgan semula / naik taraf: token lama diganti; akaun yang sama kekal dengan satu hak
  const S2 = tok('siti2'); G[S2] = await langgan('siti', saat() + 40 * HARI, { linkedPurchaseToken: S });
  r = await sah('siti', S2); assert.equal(r.d.exp, saat() + 40 * HARI); assert.deepEqual((await objek['u:siti'].load()).ents.filter(e => e.g).length, 1);
  n = tanya; r = await sah('siti', S); assert.equal(r.s, 200); assert.equal(r.d.play.status, 'tamat'); assert.equal(r.d.plan, 'lengkap'); assert.equal(tanya, n);
  // Abu melanggan semula dengan akaun Google yang sama: token baharu ada ID Abu, jadi hak Siti ditamatkan
  const B = tok('abu'); G[B] = await langgan('abu', saat() + 40 * HARI, { linkedPurchaseToken: S2 });
  r = await sah('abu', B); assert.equal(r.d.plan, 'lengkap'); assert.equal((await sesi('siti')).d.plan, null);
  assert.equal((await sah('siti', S2)).d.licence, null);
  // Token pengganti tanpa ID kabur mengikut pemilik token lama
  G[tok('abu2')] = await langgan(null, saat() + 40 * HARI, { linkedPurchaseToken: B });
  assert.equal((await sah('siti', tok('abu2'))).d.code, 'akaun-lain'); assert.equal((await sah('abu', tok('abu2'))).s, 200);
  // Token lama yang belum pernah dihantar tidak boleh dituntut selepas diganti
  G[tok('baru')] = await langgan('dina', saat() + 40 * HARI, { linkedPurchaseToken: tok('belum') }); G[tok('belum')] = await langgan(null, saat() + 40 * HARI);
  await sah('dina', tok('baru')); r = await sah('siti', tok('belum')); assert.equal(r.d.play.status, 'tamat'); assert.equal(r.d.licence, null);
  // Langgan semula dari Google Play Store selepas tamat: ID akaun daripada langganan lama, dan dihantar semasa pengakuan
  const luar = { outOfAppPurchaseContext: { expiredExternalAccountIdentifiers: { obfuscatedExternalAccountId: await idKabur('siti') }, expiredPurchaseToken: S2 } };
  G[tok('luar')] = await langgan(null, saat() + 40 * HARI, luar);
  assert.equal((await sah('abu', tok('luar'))).d.code, 'akaun-lain');
  r = await sah('siti', tok('luar')); assert.equal(r.d.plan, 'lengkap');
  assert.deepEqual(diakui.at(-1).badan, { externalAccountIds: { obfuscatedAccountId: await idKabur('siti') } });

  // 410: token lama hilang daripada Google, hak dibuang
  rosak = 410; lari += 13 * JAM; r = await sesi('siti'); assert.equal(r.d.plan, null); rosak = null;

  // Tafsiran: tempoh ihsan senyap Google (ACTIVE, tarikh baru berlalu) dan token yang diganti
  { const d = await langgan('ali', saat() - 100); assert.equal(tafsir(d).hak, saat() + JAM);
    assert.equal(tafsir(await langgan('ali', saat() - 3 * HARI)).hak, 0);
    assert.equal(tafsir({ ...d, lineItems: [{ ...d.lineItems[0], expiryTime: iso(saat() + HARI) }], subscriptionState: 'SUBSCRIPTION_STATE_CANCELED', canceledStateContext: { replacementCancellation: {} } }).hak, 0);
    assert.equal(tafsir({ subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE' }).ralat, 'produk');
    assert.ok(jedaSemak({ status: 'aktif', akui: true, tamat: saat() + 20 * HARI }) > jedaSemak({ status: 'aktif', akui: true, tamat: saat() + 60 })); }

  // Token OAuth dicache, dan tiada token pembelian, token OAuth atau kunci dalam log
  resetOauth(); n = tukar; lari += 13 * JAM; await sah('abu', tok('abu2')); await sah('dina', tok('baru')); assert.equal(tukar, n + 1);
  assert.ok(log.length > 5); assert.ok(!/token-ujian|oauth-\d|PRIVATE KEY/.test(log.join('\n')), log.join('\n'));
  globalThis.fetch = asalFetch; Date.now = asalNow; console.log = asalLog;
  resetKeyCache();
  console.log('Langganan Google Play lulus');
}

/* ---------- Langganan App Store (Apple palsu) dan pemadaman akaun ---------- */
{
  const { uuidAkaun, tafsirApple, resetJwt, BUNDLE } = await import('./src/app-store.js');
  const asalFetch = globalThis.fetch, asalNow = Date.now, asalLog = console.log;
  const mula = asalNow(); let lari = 0; Date.now = () => mula + lari * 1000;
  const saat = () => Math.floor(Date.now() / 1000), JAM = 3600, HARI = 86400;
  const log = []; console.log = (...a) => log.push(a.join(' '));
  const kunci = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const garis = x => `-----${x} ${'PRIVATE'} KEY-----`;
  const P8 = `${garis('BEGIN')}\n${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', kunci.privateKey))))}\n${garis('END')}\n`;
  const objek = {}, dipanggil = [];
  const envA = { ...env, APPLE_IAP_KEY: P8, APPLE_IAP_KEY_ID: 'KID1', APPLE_IAP_ISSUER_ID: 'isu-1', FIREBASE_API_KEY: 'k',
    KOMUNITI: { idFromName: n => n, get: () => ({ fetch: async (u, i) => { dipanggil.push(JSON.parse(i.body)); return Response.json({ ok: true }); } }) } };
  envA.AKAUN = { idFromName: n => n, get: n => ({ fetch: (u, i) => (objek[n] = objek[n] || new Akaun({ storage: memStore() }, envA)).fetch(new Request(u, i)) }) };

  const jws = o => `x.${Buffer.from(JSON.stringify(o)).toString('base64url')}.y`;
  const L = {}, sandbox = new Set();     // transactionId -> langganan
  let rosak = null, tanya = 0, padamFb = 200; const padam = [];
  globalThis.fetch = async (u, init) => {
    u = String(u);
    if (u.startsWith('https://www.googleapis.com/')) return new Response(JSON.stringify({ keys: [rsaPub] }), { headers: { 'cache-control': 'max-age=600' } });
    if (u.includes('accounts:delete')) { padam.push(1); return padamFb === 200 ? Response.json({}) : Response.json({ error: { message: padamFb } }, { status: 400 }); }
    if (u.startsWith('https://identitytoolkit')) return Response.json({ users: [{ providerUserInfo: [{ providerId: 'password' }] }] });
    const m = u.match(/^https:\/\/api\.storekit(-sandbox)?\.apple\.com\/inApps\/v1\/subscriptions\/(\d+)$/);
    assert.ok(m, 'URL Apple tidak dijangka ' + u); tanya++;
    const [h, p, s] = init.headers.authorization.replace('Bearer ', '').split('.');
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kunci.publicKey, unb(s), new TextEncoder().encode(`${h}.${p}`)), 'tandatangan JWT');
    const c = JSON.parse(new TextDecoder().decode(unb(p))), k = JSON.parse(new TextDecoder().decode(unb(h)));
    assert.equal(k.alg, 'ES256'); assert.equal(k.kid, 'KID1'); assert.equal(c.iss, 'isu-1'); assert.equal(c.aud, 'appstoreconnect-v1'); assert.equal(c.bid, BUNDLE); assert.ok(c.exp - c.iat <= 3600);
    if (rosak === 'putus') throw new TypeError('fetch failed');
    if (rosak) return new Response('{}', { status: rosak });
    const l = L[m[2]];
    if (!l || sandbox.has(m[2]) !== !!m[1]) return Response.json({ errorCode: 4040010 }, { status: 404 });
    return Response.json({ bundleId: l.bundle || BUNDLE, data: [{ lastTransactions: [{ status: l.status, signedTransactionInfo: jws(l.tx), signedRenewalInfo: jws(l.rn) }] }] });
  };
  const langgan = async (id, uid, x, lain = {}) => L[id] = { status: 1, rn: { autoRenewStatus: 1 }, ...lain,
    tx: { bundleId: BUNDLE, productId: 'bl.lengkap.bulanan', originalTransactionId: '1000', transactionId: id, expiresDate: x * 1000, ...(uid ? { appAccountToken: (await uuidAkaun(uid)).toUpperCase() } : {}), ...lain.tx } };
  const PER = { ali: DEV_A, abu: DEV_B, siti: DEV_C };
  const minta = async (uid, path, body = {}, e = envA) => {
    const r = await worker.fetch(new Request(W + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await idToken(uid) }, body: JSON.stringify({ device: PER[uid], label: 'Uji', ...body }) }), e);
    return { s: r.status, d: await r.json() };
  };
  const sah = (uid, token, e) => minta(uid, '/apple/sahkan', { token }, e), sesi = uid => minta(uid, '/akaun/sesi');
  for (const u of Object.keys(PER)) assert.equal((await sesi(u)).s, 200);
  assert.match(await uuidAkaun('ali'), /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

  // Tanpa mana-mana rahsia: 503, Apple tidak dihubungi
  for (const k of ['APPLE_IAP_KEY', 'APPLE_IAP_KEY_ID', 'APPLE_IAP_ISSUER_ID']) assert.equal((await sah('ali', '1', { ...envA, [k]: '' })).d.code, 'belum');
  assert.equal((await minta('ali', '/akaun/sesi', {}, { ...envA, APPLE_IAP_KEY: '' })).d.appleSedia, false); assert.equal((await sesi('ali')).d.appleSedia, true);
  assert.equal((await sah('ali', '1', { ...envA, APPLE_IAP_KEY: 'rosak!' })).d.code, 'sementara'); assert.equal(tanya, 0);
  // Input tidak sah tidak sampai kepada Apple
  assert.equal((await worker.fetch(new Request(W + '/apple/sahkan', { method: 'POST', body: '{}' }), envA)).status, 401);
  for (const t of [undefined, 5, '', '../x', '1/2', '1'.repeat(31), '1?a=1']) assert.equal((await sah('ali', t)).s, 400);
  assert.equal((await minta('ali', '/apple/sahkan', { token: '1', device: DEV_D })).s, 409); assert.equal((await minta('ali', '/apple/lain')).s, 404);
  assert.equal((await sah('ali', '1', { ...envA, PLAY_LIMIT: { limit: async () => ({ success: false }) } })).s, 429); assert.equal(tanya, 0);
  assert.equal((await sah('ali', '99')).d.code, 'token'); assert.equal(tanya, 2, 'Pengeluaran kemudian sandbox');

  // Produk atau app lain ditolak
  await langgan('5', 'ali', saat() + HARI, { tx: { productId: 'constructor' } }); assert.equal((await sah('ali', '5')).d.code, 'produk');
  (await langgan('6', 'ali', saat() + HARI)).bundle = 'com.lain'; assert.equal((await sah('ali', '6')).d.code, 'produk');

  // Nombor transaksi yang diteka oleh akaun lain, atau tanpa appAccountToken, tidak memberi hak
  let tamat = saat() + 30 * HARI; await langgan('11', 'ali', tamat);
  let r = await sah('abu', '11'); assert.equal(r.d.code, 'akaun-lain'); assert.equal((await sesi('abu')).d.plan, null);
  await langgan('12', null, tamat, { tx: { originalTransactionId: '2000' } }); assert.equal((await sah('abu', '12')).d.code, 'tiada-akaun');

  // Pembelian sah: lesen 1 hari dengan kod bil AP-
  r = await sah('ali', '11'); assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.plan, 'lengkap'); assert.equal(r.d.exp, tamat); assert.equal(r.d.play.status, 'aktif');
  let l = licBody(r.d.licence); assert.match(l.b, /^AP-[0-9a-f]{16}$/); assert.ok(l.x <= saat() + HARI + 5); assert.equal(l.u, 'ali');
  let n = tanya; await sah('ali', '11'); assert.equal((await sesi('ali')).d.plan, 'lengkap'); assert.equal(tanya, n, 'Disimpan');
  // Pembaharuan dikesan oleh sesi; hak tidak digandakan
  lari += 30 * HARI + 60; tamat = saat() + 30 * HARI; L['11'].tx.expiresDate = tamat * 1000; L['11'].tx.transactionId = '21'; L['21'] = L['11'];
  r = await sesi('ali'); assert.equal(r.d.exp, tamat); assert.equal((await objek['u:ali'].load()).ents.filter(e => e.g).length, 1);
  n = tanya; assert.equal((await sah('ali', '21')).s, 200); assert.equal(tanya, n);
  // Apple gagal: hak kekal
  for (const k of [500, 429, 401, 404, 'putus']) { lari += 13 * JAM; rosak = k; assert.equal((await sesi('ali')).d.plan, 'lengkap', String(k)); assert.equal((await sah('ali', '21')).s, 200); }
  rosak = null; lari += 300;
  // Dibatalkan, gagal caj, ihsan, dibayar balik
  const ubah = async (status, x, rn = {}, tx = {}) => { lari += 25 * JAM; Object.assign(L['21'], { status, rn: { autoRenewStatus: 1, ...rn } }); Object.assign(L['21'].tx, { expiresDate: (saat() + x) * 1000, ...tx }); return sah('ali', '21'); };
  r = await ubah(1, 5 * HARI, { autoRenewStatus: 0 }); assert.equal(r.d.play.status, 'batal'); assert.equal(r.d.plan, 'lengkap');
  r = await ubah(3, -60); assert.equal(r.d.play.status, 'tahan'); assert.equal(r.d.plan, null); assert.equal(r.d.licence, null);
  r = await ubah(4, -60, { gracePeriodExpiresDate: (saat() + 40 * HARI) * 1000 }); assert.equal(r.d.play.status, 'ihsan'); assert.equal(r.d.plan, 'lengkap');
  r = await ubah(1, 20 * HARI, {}, { offerType: 1, offerDiscountType: 'FREE_TRIAL' }); assert.equal(r.d.play.percubaan, true);
  r = await ubah(5, 20 * HARI, {}, { revocationDate: 1 }); assert.equal(r.d.play.status, 'tamat'); assert.equal(r.d.plan, null);
  delete L['21'].tx.revocationDate; r = await ubah(1, 20 * HARI); assert.equal(r.d.plan, 'lengkap');
  // Apple ID yang sama melanggan semula dengan akaun Abu: hak berpindah dan Ali kehilangannya
  await langgan('31', 'abu', saat() + 30 * HARI); r = await sah('abu', '31'); assert.equal(r.d.plan, 'lengkap'); assert.equal((await sesi('ali')).d.plan, null);
  // Sandbox (TestFlight, penyemak Apple)
  sandbox.add('41'); await langgan('41', 'siti', saat() + 300, { tx: { originalTransactionId: '4000' } }); assert.equal((await sah('siti', '41')).d.plan, 'lengkap');
  assert.equal(tafsirApple({ bundleId: BUNDLE, data: [] }).ralat, 'produk');

  // Padam akaun: perlu pengesahan, log masuk baru-baru ini menurut Firebase, kemudian semua rekod dibuang
  assert.equal((await minta('abu', '/akaun/padam')).s, 400); assert.equal(padam.length, 0);
  padamFb = 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN'; r = await minta('abu', '/akaun/padam', { sah: 'PADAM' }); assert.equal(r.s, 403); assert.equal(r.d.code, 'semula'); assert.equal((await sesi('abu')).d.plan, 'lengkap');
  padamFb = 'LAIN'; assert.equal((await minta('abu', '/akaun/padam', { sah: 'PADAM' })).s, 502); assert.equal(dipanggil.length, 0);
  padamFb = 200; r = await minta('abu', '/akaun/padam', { sah: 'PADAM' }); assert.equal(r.s, 200);
  assert.deepEqual(dipanggil.map(x => [x.op, x.uid]), [['padamSaya', 'abu']]);
  assert.equal(await objek['u:abu'].storage.get('a'), undefined);
  for (const [k, o] of Object.entries(objek)) if (k.startsWith('g:')) assert.notEqual(((await o.storage.get('play')) || {}).uid, 'abu');
  assert.ok(!/PRIVATE KEY|Bearer/.test(log.join('\n')));
  globalThis.fetch = asalFetch; Date.now = asalNow; console.log = asalLog; resetJwt(); resetKeyCache();
  console.log('Langganan App Store dan pemadaman akaun lulus');
}

// Suara HD
let ssml = null;
globalThis.fetch = async (u, init) => { assert.match(u, /^https:\/\/southeastasia\.tts\.speech\.microsoft\.com\//); ssml = init.body; return new Response(new Uint8Array([1, 2, 3])); };
const tts = (q, origin = 'https://shamirai-rgb.github.io', e = env) => worker.fetch(new Request(W + '/tts?' + q, { headers: { origin } }), e);
assert.equal((await tts('t=Hai&v=ms-f')).status, 503);
const envT = { ...env, AZURE_SPEECH_KEY: 'k' };
r = await tts('t=' + encodeURIComponent('Selamat <pagi> & "salam"') + '&v=ms-f&r=1.2', undefined, envT);
assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/mpeg');
assert.equal(r.headers.get('access-control-allow-origin'), 'https://shamirai-rgb.github.io');
assert.ok(ssml.includes('ms-MY-YasminNeural') && ssml.includes('+20%') && ssml.includes('&lt;pagi&gt; &amp; &quot;salam&quot;'), ssml);
r = await tts('t=வணக்கம்&v=ta-m', undefined, envT); assert.equal(r.status, 200); assert.ok(ssml.includes('ta-MY-SuryaNeural'));
assert.equal((await tts('t=Hai&v=fr-f', undefined, envT)).status, 400);
assert.equal((await tts('t=Hai&v=constructor', undefined, envT)).status, 400);
assert.equal((await tts('t=Hai&v=ms-f&r=constructor', undefined, envT)).status, 400);
assert.equal((await tts('t=' + 'a'.repeat(301) + '&v=ms-f', undefined, envT)).status, 400);
assert.equal((await tts('t=Hai&v=ms-f', 'https://jahat.example', envT)).status, 403);

console.log('Semua ujian pelayan pembayaran dan akaun lulus');

// Had suara HD per IP (permintaan baharu sahaja)
assert.equal((await tts('t=Teks+baharu&v=ms-f', undefined, { ...envT, TTS_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
console.log('Had suara HD lulus');

/* ---------- Komuniti (SQLite palsu menggunakan node:sqlite) ---------- */
{
  const { Komuniti } = await import('./src/index.js');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const sql = { exec: (q, ...b) => { if (!b.length && /;\s*\S/.test(q)) { db.exec(q); return { toArray: () => [] }; } const rows = /^\s*(SELECT|WITH)/i.test(q) ? db.prepare(q).all(...b) : (db.prepare(q).run(...b), []); return { toArray: () => rows.map(r => ({ ...r })) }; } };
  let obj = null;
  const notaKey = 'kunci-pemilik-rahsia-123';
  const envK = { ...env, KOMUNITI: { idFromName: n => n, get: () => ({ fetch: (u, init) => (obj = obj || new Komuniti({ storage: { sql } }, envK)).fetch(new Request(u, init)) }) },
    NOTA_SVC: { fetch: async (u, init) => new Response('{}', { status: init.headers.Authorization === 'Bearer ' + notaKey ? 200 : 401 }) } };
  globalThis.fetch = async u => { if (String(u).startsWith('https://www.googleapis.com/service_accounts/')) return new Response(JSON.stringify({ keys: [rsaPub] })); throw new Error('unexpected ' + u); };
  const tok = { ali: await idToken('ali', { name: 'Ali Ahmad' }), abu: await idToken('abu', { name: 'Abu' }), siti: await idToken('siti', { name: 'Siti' }) };
  const k = async (who, op, data = {}, origin = 'https://shamirai-rgb.github.io', extra = {}) => {
    const r = await worker.fetch(new Request(W + '/komuniti/' + op, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...(who ? { authorization: 'Bearer ' + tok[who] } : {}), ...extra }, body: JSON.stringify(data) }), envK);
    return { status: r.status, d: await r.json() };
  };
  // Tanpa log masuk / asal lain / op tidak wujud
  assert.equal((await k(null, 'saya')).status, 401);
  assert.equal((await k('ali', 'saya', {}, 'https://jahat.example')).status, 403);
  assert.equal((await k('ali', 'tiada')).status, 404);

  let x = await k('ali', 'saya');
  assert.equal(x.status, 200, JSON.stringify(x.d)); assert.equal(x.d.profil.nama, 'Ali Ahmad'); assert.match(x.d.profil.kod, /^[A-Z2-9]{6}$/);
  assert.equal(x.d.profil.privasi, 'tutup'); assert.equal(x.d.profil.streak, 1);
  const kodAli = x.d.profil.kod;
  const kodAbu = (await k('abu', 'saya')).d.profil.kod;
  await k('siti', 'saya');

  // Lokasi tidak disimpan semasa privasi "tutup"
  assert.equal((await k('ali', 'lokasi', { lat: 3.1, lng: 101.6 })).d.dikongsi, false);
  // Tetapan: nilai tidak sah diabaikan, tiada mod awam
  x = await k('ali', 'tetapan', { privasi: 'awam', uni: 'UM', warna: 'red', nama: '  Ali  ', notif: { acara: false } });
  assert.equal(x.d.profil.privasi, 'tutup'); assert.equal(x.d.profil.uni, 'UM'); assert.equal(x.d.profil.nama, 'Ali'); assert.equal(x.d.profil.notif.acara, false); assert.equal(x.d.profil.notif.mesej, true);
  assert.equal((await k('ali', 'tetapan', { nama: 'A' })).status, 400);

  // Rakan melalui kod
  assert.equal((await k('ali', 'tambah', { kod: 'ZZZZZZ' })).status, 404);
  assert.equal((await k('ali', 'tambah', { kod: kodAli })).status, 400);
  assert.equal((await k('ali', 'tambah', { kod: kodAbu.toLowerCase() })).d.status, 'minta');
  x = await k('abu', 'peta'); assert.equal(x.d.masuk.length, 1); assert.equal(x.d.masuk[0].nama, 'Ali');
  assert.equal((await k('abu', 'notif')).d.senarai[0].jenis, 'rakan');
  // Sembang sebelum menjadi rakan ditolak
  assert.equal((await k('ali', 'hantar', { uid: 'abu', teks: 'Hai' })).status, 403);
  await k('abu', 'jawab', { uid: 'ali', terima: true });
  x = await k('ali', 'peta'); assert.equal(x.d.rakan.length, 1); assert.equal(x.d.rakan[0].lokasi, null);

  // Lokasi: rakan sahaja, dibundarkan
  await k('abu', 'tetapan', { privasi: 'rakan' });
  assert.equal((await k('abu', 'lokasi', { lat: 3.123456, lng: 101.654321 })).d.dikongsi, true);
  x = await k('ali', 'peta'); assert.deepEqual([x.d.rakan[0].lokasi.lat, x.d.rakan[0].lokasi.lng], [3.1235, 101.6543]);
  assert.equal((await k('abu', 'lokasi', { lat: 200, lng: 0 })).status, 400);
  // Siti bukan rakan: tidak nampak lokasi Abu
  assert.equal((await k('siti', 'peta')).d.rakan.length, 0);
  // Rakan pilihan: Ali tidak dipilih, jadi tidak nampak
  await k('abu', 'tetapan', { privasi: 'pilihan', pilihan: ['siti'] });
  assert.deepEqual((await k('abu', 'saya')).d.profil.pilihan, []);   // Siti bukan rakan, jadi diabaikan
  assert.equal((await k('ali', 'peta')).d.rakan[0].lokasi, null);
  await k('abu', 'tetapan', { pilihan: ['ali'] });
  assert.ok((await k('ali', 'peta')).d.rakan[0].lokasi);
  // Matikan: lokasi dipadam
  await k('abu', 'tetapan', { privasi: 'tutup' });
  assert.equal((await k('ali', 'peta')).d.rakan[0].lokasi, null);

  // Sembang
  assert.equal((await k('ali', 'hantar', { uid: 'abu', teks: '  Salam <b>Abu</b>  ' })).status, 200);
  await k('ali', 'hantar', { uid: 'abu', teks: 'Jom makan' });
  x = await k('abu', 'notif'); assert.equal(x.d.senarai.filter(n => n.jenis === 'mesej').length, 1);   // digabungkan
  assert.equal((await k('abu', 'ringkas')).d.belum, 0);
  x = await k('abu', 'sembang', { uid: 'ali' }); assert.equal(x.d.mesej.length, 2); assert.equal(x.d.mesej[0].teks, 'Salam <b>Abu</b>'); assert.equal(x.d.mesej[0].saya, false);
  assert.equal((await k('abu', 'sembang', { uid: 'ali', selepas: x.d.mesej[1].id })).d.mesej.length, 0);
  assert.equal((await k('abu', 'perbualan')).d.senarai[0].uid, 'ali');
  assert.equal((await k('ali', 'hantar', { uid: 'abu', teks: '   ' })).status, 400);
  assert.equal((await k('siti', 'sembang', { uid: 'ali' })).status, 403);

  // Acara dan memo
  const esok = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
  assert.equal((await k('siti', 'siar', { jenis: 'acara', tajuk: 'Karnival Sukan', uni: 'UM' })).status, 400);   // tiada tarikh
  assert.equal((await k('siti', 'siar', { jenis: 'acara', tajuk: 'Karnival Sukan', uni: 'UM', tarikh: '2020-01-01' })).status, 400);
  x = await k('siti', 'siar', { jenis: 'acara', tajuk: 'Karnival Sukan', teks: 'Dewan utama', uni: 'UM', tarikh: esok, tempat: 'Dewan' });
  assert.equal(x.status, 200);
  await k('abu', 'tetapan', { uni: 'UM' });
  await k('siti', 'siar', { jenis: 'acara', tajuk: 'Karnival Dua', uni: 'UM', tarikh: esok });
  assert.ok((await k('abu', 'notif')).d.senarai.some(n => n.jenis === 'acara'));
  assert.ok(!(await k('ali', 'notif')).d.senarai.some(n => n.jenis === 'acara'));   // Ali mematikan notifikasi acara
  await k('siti', 'siar', { jenis: 'memo', tajuk: 'Kelas dibatalkan', uni: 'UKM' });
  x = await k('ali', 'senarai', { bahagian: 'acara', uni: 'UM' }); assert.equal(x.d.senarai.length, 2);
  x = await k('ali', 'senarai', { bahagian: 'acara', jenis: 'memo' }); assert.equal(x.d.senarai.length, 1); assert.equal(x.d.senarai[0].uni, 'UKM');

  // Servis dengan gambar
  const jpg = 'data:image/jpeg;base64,' + btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3));
  assert.equal((await k('abu', 'siar', { jenis: 'tawar', tajuk: 'Tuisyen', gambar: 'data:image/jpeg;base64,' + btoa('<svg>') })).status, 400);
  assert.equal((await k('abu', 'siar', { jenis: 'tawar', tajuk: 'Tuisyen Matematik', harga: '-5' })).status, 400);
  x = await k('abu', 'siar', { jenis: 'tawar', tajuk: 'Tuisyen Matematik', teks: 'SPM dan asasi', kategori: 'tuisyen', harga: '25.50', kampus: 'Shah Alam', gambar: jpg });
  const sid = x.d.id;
  x = await k('ali', 'senarai', { bahagian: 'servis', jenis: 'tawar', kategori: 'tuisyen' });
  assert.equal(x.d.senarai.length, 1); assert.equal(x.d.senarai[0].harga, 2550); assert.equal(x.d.senarai[0].gambar, true); assert.equal(x.d.senarai[0].oleh.nama, 'Abu');
  assert.equal((await k('ali', 'senarai', { bahagian: 'servis', q: 'shah' })).d.senarai.length, 1);
  assert.equal((await k('ali', 'senarai', { bahagian: 'servis', q: 'fizik' })).d.senarai.length, 0);
  const gr = await worker.fetch(new Request(W + '/komuniti/gambar/' + sid), envK);
  assert.equal(gr.status, 200); assert.equal(gr.headers.get('content-type'), 'image/jpeg'); assert.equal((await gr.arrayBuffer()).byteLength, 7);
  // Berminat: Siti (bukan rakan Abu) kini boleh bersembang dengan Abu
  assert.equal((await k('abu', 'minat', { id: sid })).status, 400);
  assert.equal((await k('siti', 'minat', { id: sid })).d.uid, 'abu');
  assert.ok((await k('abu', 'notif')).d.senarai.some(n => n.jenis === 'minat'));
  assert.equal((await k('siti', 'hantar', { uid: 'abu', teks: 'Masih ada slot?' })).status, 200);
  assert.equal((await k('abu', 'peminat', { id: sid })).d.senarai[0].uid, 'siti');
  assert.equal((await k('siti', 'senarai', { bahagian: 'servis', tugasan: true })).d.senarai.length, 1);
  assert.equal((await k('abu', 'senarai', { bahagian: 'servis', saya: true })).d.senarai.length, 1);
  // Tutup: hilang daripada Layari
  await k('abu', 'tutup', { id: sid });
  assert.equal((await k('ali', 'senarai', { bahagian: 'servis' })).d.senarai.length, 0);
  assert.equal((await k('ali', 'tutup', { id: sid })).status, 404);   // bukan milik
  await k('abu', 'tutup', { id: sid });

  // Sekat: hantaran dan sembang disembunyikan
  await k('siti', 'sekat', { uid: 'abu' });
  assert.equal((await k('siti', 'senarai', { bahagian: 'servis' })).d.senarai.length, 0);
  assert.equal((await k('abu', 'hantar', { uid: 'siti', teks: 'Hai' })).status, 403);
  await k('siti', 'nyahsekat', { uid: 'abu' });

  // Lapor: disembunyikan selepas 3 laporan berbeza
  const dina = await idToken('dina'); tok.dina = dina;
  for (const w of ['ali', 'ali', 'siti']) await k(w, 'lapor', { id: sid, sebab: 'Spam' });
  assert.equal((await k('ali', 'senarai', { bahagian: 'servis' })).d.senarai.length, 1);
  await k('dina', 'lapor', { id: sid, sebab: 'Penipuan' });
  assert.equal((await k('ali', 'senarai', { bahagian: 'servis' })).d.senarai.length, 0);
  assert.equal((await worker.fetch(new Request(W + '/komuniti/gambar/' + sid), envK)).status, 404);

  // Moderasi pemilik
  assert.equal((await k(null, 'adminLapor', {}, undefined, { 'x-kunci-pemilik': 'salah-salah-salah' })).status, 401);
  assert.equal((await k('ali', 'adminLapor')).status, 401);
  x = await k(null, 'adminLapor', {}, undefined, { 'x-kunci-pemilik': notaKey });
  assert.equal(x.status, 200); assert.equal(x.d.hantaran[0].id, sid); assert.equal(x.d.hantaran[0].sembunyi, true); assert.equal(x.d.hantaran[0].lapor, 3);
  await k(null, 'adminPulih', { id: sid }, undefined, { 'x-kunci-pemilik': notaKey });
  assert.equal((await k('ali', 'senarai', { bahagian: 'servis' })).d.senarai.length, 1);
  await k(null, 'adminSekat', { uid: 'abu', sekat: true }, undefined, { 'x-kunci-pemilik': notaKey });
  assert.equal((await k('abu', 'saya')).status, 403);
  assert.equal((await k('ali', 'senarai', { bahagian: 'servis' })).d.senarai.length, 0);
  await k(null, 'adminSekat', { uid: 'abu', sekat: false }, undefined, { 'x-kunci-pemilik': notaKey });

  // Had hantaran harian
  for (let i = 0; i < 6; i++) await k('dina', 'siar', { jenis: 'memo', tajuk: 'Memo nombor ' + i });
  for (let i = 0; i < 4; i++) await k('dina', 'siar', { jenis: 'memo', tajuk: 'Memo lagi ' + i });
  assert.equal((await k('dina', 'siar', { jenis: 'memo', tajuk: 'Memo ke-11' })).status, 429);

  // Had kadar
  assert.equal((await worker.fetch(new Request(W + '/komuniti/saya', { method: 'POST', headers: { origin: 'https://shamirai-rgb.github.io', authorization: 'Bearer ' + tok.ali }, body: '{}' }), { ...envK, KOMUNITI_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);

  // Padam data sendiri
  assert.equal((await k('abu', 'padamSaya')).d.padam, true);
  assert.equal((await k('ali', 'peta')).d.rakan.length, 0);
  assert.equal((await k('ali', 'sembang', { uid: 'abu' })).status, 403);
  console.log('Komuniti lulus');
}
