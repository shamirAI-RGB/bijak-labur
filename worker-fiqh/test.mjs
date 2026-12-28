// Ujian pelayan Tanya AI Fiqh tanpa rangkaian: node worker-fiqh/test.mjs
import assert from 'node:assert/strict';
import worker, { readJson, NOTA_PDF, kataKunci, verify, collectRetrieved, norm, normUrl, parseAnswer, MODEL, GEMINI_MODEL, GEMINI_FALLBACKS, DOMAINS, TANYA, TANYA_EFFORT } from './src/app.js';
import { akaunUji, PROJEK } from './uji-akaun.mjs';
import { HAD_AKAUN, HAD_PREMIUM, Kuota, ambil, lihat, sahLesen, sudahDijawab, tandaDijawab } from './src/kuota.js';
import { BY_ID, CORPUS_TEXT } from './src/corpus.js';
import { resetAset, ASET_MAKS, MAKS_BALDI } from './src/rujukan.js';
import { MAZHAB, mazhabKitab, petikSekitar, hadTeks, TEKS_MAKS, PETIK_MAKS, ASET_SOALAN, MODEN, KITAB, MUFTI, DOC, buildIndex, muftiDocs, potong, bahagianPdf, search, expand, pageUrl, pagesText, tokens, cetakan, cetakPdf, assetTag } from './src/rujukan.js';
import { robots, kandungan, tarikhHtml, tajukHtml, pautanHtml, artikelOk, tajukUmum, tajukFail, tajukTeks, tanpaNamaLaman, KUNCI, ABAI } from './scripts/muat-mufti.mjs';
import { clean, semakBody, systemFor } from './src/semak.js';
import { clean as cleanK, kaloriBody, check as checkK } from './src/kalori.js';
import { blocked, check as checkG, promptBody, GAYA, FLUX } from './src/gambar.js';
import { geminiGenerate, geminiOnly, toJsonSchema, ROUTER_MODEL, aiSedia, GEMINI_CFG, GEMINI_FALLBACKS as GF, resetGemini } from './src/gemini.js';
// Penyejukan model dan jeda cubaan semula Gemini dimatikan supaya setiap ujian bebas; diuji berasingan di bawah
GEMINI_CFG.sejuk = false; GEMINI_CFG.ulangMs = 0;
import { PENYEDIA, combo, cooldownFor, keOpenAI, penghalaGenerate, gambarSandaran, resetPenghala } from './src/penghala.js';
import { check as checkB, clean as cleanB, verifyQuotes, bukuBody, SCHEMAS as SB } from './src/buku.js';
import { check as checkJ, clean as cleanJ, redact } from './src/kerja.js';
import { check as checkM, clean as cleanM } from './src/manusia.js';
import { check as checkC, coachBody, systemFor as sysC } from './src/coach.js';
import { check as checkA, clean as cleanA, normalZon, auditBody, systemFor as sysA } from './src/audit.js';

const env = { ANTHROPIC_API_KEY: 'sk-test', ALLOWED_ORIGINS: 'https://bijaklabur.my' };
const W = 'https://fiqh.example.workers.dev';
// Tanya AI memerlukan log masuk: setiap panggilan ujian lalai menggunakan akaun baharu supaya had 3 soalan tidak mengganggu
const akaun = await akaunUji();
let noAkaun = 0;
const call = async (body, origin = 'https://bijaklabur.my', e = env, kepala = null) =>
  worker.fetch(new Request(W + '/tanya', { method: 'POST', headers: { origin, 'content-type': 'application/json', ...(kepala || { authorization: 'Bearer ' + await akaun.token('u' + ++noAkaun) }) }, body: JSON.stringify(body) }),
    { KUOTA: akaun.KUOTA, FIREBASE_PROJECT_ID: PROJEK, ...e });

// Korpus dibina daripada js/fiqh-data.js
assert.ok(BY_ID.has('fatwa:mkiForex'));
assert.ok(BY_ID.has('kitab:fathqarib:142'));
assert.ok(BY_ID.has('masalah:muamalat/riba'));
assert.ok(CORPUS_TEXT.includes('https://shamela.ws/book/35120/142'));

// Penormalan Arab: harakat dan bentuk alif tidak menjejaskan padanan
assert.equal(norm('الرِّبَا حَرَامٌ'), norm('الربا حرام'));
assert.equal(norm('إِنَّمَا'), norm('انما'));
assert.equal(normUrl('http://www.shamela.ws/book/35120/142/#x'), 'https://shamela.ws/book/35120/142');
assert.deepEqual(parseAnswer('ok {"status":"jawab"} '), { status: 'jawab' });
assert.equal(parseAnswer('tiada json'), null);

// Halaman yang dibuka dan ditemui
const PAGE = 'فصل في الربا. والربا حرامٌ في الذهب والفضة والمطعومات، ولا يجوز بيع الذهب بالذهب إلا متماثلا نقدا.';
const blocks = [
  { type: 'server_tool_use', id: 'a', name: 'web_fetch', input: { url: 'https://shamela.ws/book/35120/143' } },
  { type: 'web_fetch_tool_result', tool_use_id: 'a', content: { type: 'web_fetch_result', url: 'https://shamela.ws/book/35120/143', retrieved_at: null, content: { type: 'document', title: 'فتح القريب', citations: null, source: { type: 'text', media_type: 'text/plain', data: PAGE } } } },
  { type: 'web_search_tool_result', tool_use_id: 'b', content: [{ type: 'web_search_result', url: 'https://muftiwp.gov.my/ms/artikel/x', title: 'Al-Kafi', encrypted_content: 'z', page_age: null }] },
  { type: 'web_fetch_tool_result', tool_use_id: 'c', content: { type: 'web_fetch_tool_result_error', error_code: 'url_not_accessible' } }
];
const pages = collectRetrieved(blocks);
assert.equal(pages.get('https://shamela.ws/book/35120/143'), PAGE);
assert.equal(pages.get('https://muftiwp.gov.my/ms/artikel/x'), '');

let v = verify({
  status: 'jawab', ringkasan: 'Riba haram.', huraian: ['a'],
  sumber: [
    { id: 'kitab:fathqarib:142', url: 'https://shamela.ws/book/35120/143', petikan: 'وَالرِّبَا حَرَامٌ فِي الذَّهَبِ وَالْفِضَّةِ', maksud: 'Riba haram pada emas dan perak' }, // disahkan, muka surat dikemas kini
    { url: 'https://shamela.ws/book/35120/143', jenis: 'kitab', tajuk: 'Fath al-Qarib', petikan: 'والربا حلال في الذهب' }, // petikan rekaan: dibuang
    { url: 'https://shamela.ws/book/9999/1', petikan: 'apa-apa' }, // tidak dibuka: dibuang
    { url: 'https://example.com/fatwa', petikan: 'x' }, // domain tidak dibenarkan: dibuang
    { url: 'https://muftiwp.gov.my/ms/artikel/x', jenis: 'fatwa', tajuk: 'Al-Kafi', petikan: 'teks yang tidak dibuka' }, // ditemui dalam carian: pautan kekal, petikan dibuang
    { id: 'quran:2:275' }, { id: 'quran:2:999' }, { id: 'quran:115:1' }, // ayat tidak wujud dibuang
    { id: 'fatwa:mkiForex', petikan: 'riba melalui pengenaan rollover interest' }, // petikan daripada korpus
    { id: 'fatwa:rekaan' }
  ]
}, pages);
assert.equal(v.status, 'jawab');
assert.equal(v.sumber.length, 5, JSON.stringify(v.sumber, null, 1));
const [k1, k2, mf, qr, fx] = v.sumber;
assert.equal(k1.disahkan, true); assert.equal(k1.url, 'https://shamela.ws/book/35120/143'); assert.equal(k1.shamela, '143'); assert.ok(k1.maksud);
assert.equal(k2.disahkan, false); assert.equal(k2.petikan, ''); assert.equal(k2.shamela, '143'); assert.equal(k2.maksud, '');
assert.equal(mf.petikan, ''); assert.equal(mf.jenis, 'fatwa');
assert.equal(qr.ref, '2:275'); assert.equal(qr.url, 'https://quran.com/2/275');
assert.equal(fx.disahkan, true); assert.ok(fx.url.startsWith('https://emusykil.muftiselangor.gov.my'));

// Jawapan "jawab" tanpa sumber sah ditukar kepada tidak pasti, huraian model tidak dipaparkan
v = verify({ status: 'jawab', ringkasan: 'Halal.', huraian: ['ikut pendapat saya'], sumber: [{ url: 'https://contoh.com' }] }, new Map());
assert.equal(v.status, 'tidak_pasti'); assert.deepEqual(v.huraian, []); assert.match(v.ringkasan, /Jabatan Mufti/);

// Petikan kitab dari buku lain tidak boleh disandarkan pada id kitab korpus
v = verify({ status: 'jawab', sumber: [{ id: 'kitab:minhaj:113', url: 'https://shamela.ws/book/35120/143', petikan: 'والربا حرام في الذهب والفضة' }] }, pages);
assert.equal(v.sumber[0].disahkan, false); assert.equal(v.sumber[0].url, 'https://shamela.ws/book/12096/113');

// Titik akhir: permintaan ke Claude dan jawapan disahkan
let sent = null, reply = null;
globalThis.fetch = async (u, init) => {
  assert.equal(String(u), 'https://api.anthropic.com/v1/messages?beta=true');
  sent = JSON.parse(init.body);
  return new Response(JSON.stringify(reply()), { headers: { 'content-type': 'application/json' } });
};
const msg = (content, stop = 'end_turn') => ({ id: 'm', type: 'message', role: 'assistant', model: MODEL, content, stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 } });
let turn = 0;
reply = () => ++turn === 1
  ? msg(blocks, 'pause_turn')
  : msg([{ type: 'text', text: JSON.stringify({ status: 'jawab', ringkasan: 'Riba haram secara qat\'i.', huraian: ['Kitab Fath al-Qarib menyebut riba haram.'], sumber: [{ id: 'kitab:fathqarib:142', url: 'https://shamela.ws/book/35120/143', petikan: 'والربا حرام في الذهب والفضة', maksud: 'Riba haram pada emas dan perak.' }, { id: 'quran:2:275' }] }) }]);
let r = await call({ q: 'Apakah hukum riba dalam jual beli emas?' });
let d = await r.json();
assert.equal(r.status, 200, JSON.stringify(d));
assert.equal(r.headers.get('access-control-allow-origin'), 'https://bijaklabur.my');
assert.equal(d.status, 'jawab'); assert.equal(d.sumber.length, 2); assert.equal(d.sumber[0].disahkan, true);
assert.equal(turn, 2, 'pause_turn diteruskan');
assert.equal(sent.model, MODEL);
assert.deepEqual(sent.tools.map(t => t.type), ['web_search_20260209', 'web_fetch_20260209']);
assert.deepEqual(sent.tools[1].allowed_domains, DOMAINS);
assert.equal(sent.messages.at(-1).role, 'assistant', 'kandungan pause_turn dihantar semula');
assert.ok(sent.messages[0].content[0].text.includes('fatwa:mkiForex'));
assert.equal(sent.fallbacks, 'default');

// Model tidak memulangkan JSON: tidak pasti
turn = 1; reply = () => msg([{ type: 'text', text: 'Saya rasa harus.' }]);
d = await (await call({ q: 'Soalan lain tentang zakat' })).json();
assert.equal(d.status, 'tidak_pasti'); assert.deepEqual(d.sumber, []);

// Ralat API
reply = () => { throw new Error('x'); };
globalThis.fetch = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'x' } }), { status: 529, headers: { 'content-type': 'application/json' } });
r = await call({ q: 'Hukum kripto?' }, 'https://bijaklabur.my', { ...env, FIQH_LIMIT: { limit: async () => ({ success: true }) } });
assert.equal(r.status, 429);

// Had kadar
r = await call({ q: 'Hukum kripto?' }, 'https://bijaklabur.my', { ...env, FIQH_LIMIT: { limit: async () => ({ success: false }) } });
assert.equal(r.status, 429);

// Log masuk dan 3 soalan percuma bagi setiap akaun, dikira di pelayan
{
  const asal = globalThis.fetch;
  let gagal = false, panggilan = 0;
  globalThis.fetch = async () => { panggilan++; return gagal ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(msg([{ type: 'text', text: '{"status":"jawab","ringkasan":"x","sumber":[{"id":"quran:2:275"}]}' }])), { headers: { 'content-type': 'application/json' } }); };
  const O = 'https://bijaklabur.my', penuh = { ...env, KUOTA: akaun.KUOTA, FIREBASE_PROJECT_ID: PROJEK };
  const dgn = async (uid, c, x = {}) => ({ authorization: 'Bearer ' + await akaun.token(uid, c), ...x });
  const baki = async (h, e = penuh, origin = O) => { const x = await worker.fetch(new Request(W + '/tanya/baki', { headers: { origin, ...h } }), e); return [x.status, await x.json()]; };
  const tanya1 = async (h, e = env) => { const x = await call({ q: 'Apakah hukum riba hutang?' }, O, e, h); return [x.status, await x.json()]; };
  // Tanpa token, token palsu, tamat tempoh, projek lain atau tandatangan rosak: 401 dan model tidak dipanggil
  const baik = (await dgn('kira')).authorization;
  for (const h of [{}, { authorization: 'Bearer x.y.z' }, await dgn('kira', { exp: 1 }), await dgn('kira', { aud: 'lain' }), { authorization: baik.slice(0, -8) + 'AAAAAAAA' }]) {
    const [st, x] = await tanya1(h); assert.deepEqual([st, x.kod], [401, 'auth']);
    assert.equal((await baki(h))[0], 401);
  }
  assert.equal(panggilan, 0);
  // Tanpa ikatan storan: ditolak, bukan dibenarkan tanpa had
  assert.equal((await tanya1({ authorization: baik }, { ...env, KUOTA: undefined }))[0], 503);
  assert.equal((await tanya1({ authorization: baik }, { ...env, KUOTA: { idFromName: n => n, get: () => ({ fetch: async () => { throw new Error('rosak'); } }) } }))[0], 503);
  // E-mel belum disahkan tidak mendapat soalan percuma; Google dan Facebook dikira sah
  assert.equal((await tanya1(await dgn('palsu', { email_verified: false })))[1].kod, 'sahkan');
  assert.equal((await baki(await dgn('palsu', { email_verified: false })))[1].sah, false);
  assert.equal((await baki(await dgn('fb', { email_verified: false, firebase: { sign_in_provider: 'facebook.com' } })))[1].sah, true);
  assert.equal(panggilan, 0);
  // Tepat 3 soalan; ralat pelayan memulangkan soalan; akaun lain tidak terjejas
  const h = { authorization: baik };
  assert.deepEqual(await baki(h), [200, { premium: false, had: HAD_AKAUN, baki: 3, sah: true }]);
  gagal = true; assert.equal((await tanya1(h))[0], 502); gagal = false;
  assert.equal((await baki(h))[1].baki, 3);
  const jum = []; for (let i = 0; i < 4; i++) { const [st, x] = await tanya1(h); jum.push([st, st === 200 ? x.baki : x.kod]); }
  assert.deepEqual(jum, [[200, 2], [200, 1], [200, 0], [403, 'habis']]);
  assert.equal((await baki(h))[1].baki, 0); assert.equal((await baki(await dgn('lain')))[1].baki, 3);
  // Jawapan daripada cache juga dikira, dan had tetap berkuat kuasa
  globalThis.caches = { default: { match: async () => new Response('{"status":"jawab","ringkasan":"cache"}'), put: async () => {} } };
  const n0 = panggilan;
  assert.deepEqual((await tanya1(await dgn('cache')))[1], { status: 'jawab', ringkasan: 'cache', baki: 2 });
  // Soalan yang sudah dijawab untuk akaun yang sama dalam 24 jam dibuka semula tanpa dikira, walaupun baki habis; soalan lain tetap dihadkan
  assert.deepEqual((await tanya1(await dgn('cache')))[1].baki, 2);
  assert.deepEqual((await tanya1(h))[1], { status: 'jawab', ringkasan: 'cache', baki: 0 });
  { const x = await call({ q: 'Apakah hukum gadai janji?' }, O, env, h); assert.equal((await x.json()).kod, 'habis'); }
  { const s = { uid: 'cap', premium: false, sah: true }, jam = Date.now; await tandaDijawab(akaun, s, 'aa'); assert.deepEqual([await sudahDijawab(akaun, s, 'aa'), await sudahDijawab(akaun, s, 'bb')], [true, false]); Date.now = () => jam() + 25 * 3600e3; assert.equal(await sudahDijawab(akaun, s, 'aa'), false); Date.now = jam; }
  assert.equal(panggilan, n0);
  delete globalThis.caches;
  // Lesen: palsu diabaikan; lesen sah hanya untuk akaun pemiliknya dan sehingga tamat tempoh
  assert.equal((await tanya1({ ...h, 'x-lesen': 'abc.def' }))[1].kod, 'habis');
  const ec = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), jwk = await crypto.subtle.exportKey('jwk', ec.publicKey);
  const lesen = async p => { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return b + '.' + Buffer.from(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ec.privateKey, new TextEncoder().encode(b))).toString('base64url'); };
  const L = { p: 'lengkap', u: 'kira', x: Date.now() / 1000 + 999 };
  assert.equal(await sahLesen(await lesen(L), 'kira', jwk), true);
  for (const [p, u, k] of [[L, 'lain', jwk], [{ ...L, x: 1 }, 'kira', jwk], [{ ...L, p: 'constructor' }, 'kira', jwk], [L, 'kira', undefined], [{ ...L, u: undefined }, undefined, jwk]]) assert.equal(await sahLesen(await lesen(p), u, k), false);
  // Premium: HAD_PREMIUM soalan sehari; soalan yang gagal dipulangkan; hari baharu bermula semula
  {
    const simpan = new Map(), objekKuota = new Kuota({ storage: { get: async k => simpan.get(k), put: async (k, v) => { simpan.set(k, v); } } });
    const e = { KUOTA: { idFromName: n => n, get: () => ({ fetch: (u, i) => objekKuota.fetch(new Request(u, i)) }) } }, s = { uid: 'p', premium: true, sah: true };
    assert.deepEqual(await lihat(e, s), { premium: true, had: HAD_PREMIUM, baki: HAD_PREMIUM, sah: true });
    for (let i = 1; i <= HAD_PREMIUM; i++) assert.equal((await ambil(e, s)).baki, HAD_PREMIUM - i);
    const lebih = await ambil(e, s);
    assert.deepEqual([lebih.ok, lebih.status, lebih.kod], [false, 429, 'had-hari']);
    simpan.get('p').hari = '2000-01-01';
    const esok = await ambil(e, s);
    assert.equal(esok.baki, HAD_PREMIUM - 1);
    await esok.pulang();
    assert.equal((await lihat(e, s)).baki, HAD_PREMIUM);
  }
  // Had yang dijanjikan di laman (ubah di sini jika pemilik menukar had)
  assert.deepEqual([HAD_AKAUN, HAD_PREMIUM], [3, 20]);
  // Had harian Premium dimulakan semula pada tengah malam waktu Malaysia, bukan UTC (merentas tahun)
  {
    const simpan = new Map(), o = new Kuota({ storage: { get: async k => simpan.get(k), put: async (k, v) => { simpan.set(k, v); } } });
    const e = { KUOTA: { idFromName: n => n, get: () => ({ fetch: (u, i) => o.fetch(new Request(u, i)) }) } }, s = { uid: 'mlm', premium: true, sah: true };
    const jam = Date.now;
    Date.now = () => Date.UTC(2026, 11, 31, 15, 59);   // 31 Dis 11.59 malam
    for (let i = 0; i < 20; i++) assert.equal((await ambil(e, s)).ok, true);
    assert.equal((await ambil(e, s)).kod, 'had-hari');
    Date.now = () => Date.UTC(2026, 11, 31, 16, 0);    // 1 Jan 12.00 tengah malam
    assert.equal((await ambil(e, s)).baki, 19);
    Date.now = jam;
  }
  // Lesen Premium dibaca daripada pengepala x-lesen melalui HTTP (kunci awam sebenar ditukar dengan kunci ujian)
  {
    const asalImport = crypto.subtle.importKey.bind(crypto.subtle);
    crypto.subtle.importKey = (f, k, ...a) => asalImport(f, f === 'jwk' && k.x && k.x.startsWith('6s-ZFD7k') ? jwk : k, ...a);
    const [st, x] = await baki({ ...h, 'x-lesen': await lesen(L) });
    assert.deepEqual([st, x.premium, x.had, x.baki], [200, true, 20, 20]);
    assert.equal((await baki({ ...h, 'x-lesen': await lesen({ ...L, x: 1 }) }))[1].premium, false);
    delete crypto.subtle.importKey;
  }
  // Asal asing ditolak
  assert.equal((await baki(h, penuh, 'https://jahat.example'))[0], 403);
  globalThis.fetch = asal;
}

// Pengesahan permintaan
assert.equal((await call({ q: 'abc' })).status, 400);
assert.equal((await call({ q: 'x'.repeat(501) })).status, 400);
assert.equal((await call({ q: 'Hukum kripto?' }, 'https://jahat.example')).status, 403);
assert.equal((await call({ q: 'Hukum kripto?' }, 'https://bijaklabur.my', { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS })).status, 503);
d = await (await worker.fetch(new Request(W + '/'), env)).json();
assert.deepEqual(d, { ok: true, service: 'bijak-labur-fiqh', ai: true, penyedia: 'claude', gambar: false, sandaran: [], sandaran_gambar: [] });

// Gemini (percuma) apabila hanya GEMINI_API_KEY ditetapkan: korpus dan ayat Al-Quran sahaja
const genv = { GEMINI_API_KEY: 'g-test', ALLOWED_ORIGINS: env.ALLOWED_ORIGINS };
let gurl = null, gkey = null, gsent = null, greply = null;
globalThis.fetch = async (u, init) => {
  gurl = String(u); gkey = init.headers['x-goog-api-key']; gsent = JSON.parse(init.body);
  return greply();
};
const gem = (obj, extra = {}) => new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'fikir', thought: true }, { text: JSON.stringify(obj) }] }, finishReason: 'STOP', ...extra }] }), { headers: { 'content-type': 'application/json' } });
greply = () => gem({ status: 'jawab', ringkasan: 'Forex runcit haram.', huraian: ['Muzakarah memutuskan haram.'], sumber: [
  { id: 'fatwa:mkiForex', petikan: 'riba melalui pengenaan rollover interest' },
  { id: 'quran:2:275' },
  { url: 'https://muftiwp.gov.my/ms/artikel/x', petikan: 'rekaan' } // tiada halaman dibuka: dibuang
] });
r = await call({ q: 'Apakah hukum forex runcit?' }, 'https://bijaklabur.my', genv);
d = await r.json();
assert.equal(r.status, 200, JSON.stringify(d));
assert.equal(gurl, `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`);
assert.equal(gkey, 'g-test');
assert.equal(gsent.generationConfig.responseMimeType, 'application/json');
assert.match(gsent.systemInstruction.parts[0].text, /Mod korpus/);
assert.ok(gsent.contents[0].parts[0].text.includes('fatwa:mkiForex'));
assert.equal(d.status, 'jawab'); assert.equal(d.sumber.length, 2); assert.equal(d.sumber[0].disahkan, true);

// Model boleh ditukar; jawapan tanpa sumber sah menjadi tidak pasti
greply = () => gem({ status: 'jawab', ringkasan: 'Harus.', sumber: [{ url: 'https://shamela.ws/book/1/1' }] });
d = await (await call({ q: 'Hukum saham patuh syariah?' }, 'https://bijaklabur.my', { ...genv, GEMINI_MODEL: 'gemini-x' })).json();
assert.ok(gurl.includes('/models/gemini-x:generateContent'));
assert.equal(d.status, 'tidak_pasti');

// Disekat oleh Gemini: luar skop
greply = () => gem({}, { finishReason: 'SAFETY' });
d = await (await call({ q: 'Soalan yang disekat' }, 'https://bijaklabur.my', genv)).json();
assert.equal(d.status, 'luar_skop');

// Kuota percuma habis atau pelayan sibuk: 429
for (const st of [429, 503]) {
  greply = () => new Response('{"error":{"code":' + st + '}}', { status: st });
  assert.equal((await call({ q: 'Hukum emas digital?' }, 'https://bijaklabur.my', genv)).status, 429);
}
// Model pertama kehabisan kuota: model sandaran digunakan
const tried = [];
globalThis.fetch = async (u, init) => {
  tried.push(String(u).match(/models\/([^:]+):/)[1]);
  return tried.length === 1 ? new Response('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}', { status: 429 })
    : gem({ status: 'jawab', ringkasan: 'Ok.', sumber: [{ id: 'quran:2:275' }] });
};
d = await (await call({ q: 'Hukum emas digital fizikal?' }, 'https://bijaklabur.my', genv)).json();
assert.deepEqual(tried, [GEMINI_MODEL, GEMINI_FALLBACKS[0]]);
assert.equal(d.status, 'jawab');
globalThis.fetch = async (u, init) => { gurl = String(u); return greply(); };
greply = () => new Response('{"error":{"code":400}}', { status: 400 });
assert.equal((await call({ q: 'Hukum emas digital?' }, 'https://bijaklabur.my', genv)).status, 502);

// Claude diutamakan jika kedua-dua kunci ada
d = await (await worker.fetch(new Request(W + '/'), genv)).json();
assert.deepEqual(d, { ok: true, service: 'bijak-labur-fiqh', ai: true, penyedia: 'gemini', gambar: false, sandaran: [], sandaran_gambar: [] });
d = await (await worker.fetch(new Request(W + '/'), { ...genv, ...env })).json();
assert.equal(d.penyedia, 'claude');

// Model percuma OpenRouter (arahan pemilik): jika OPENROUTER_API_KEY ada, Tanya AI menggunakan model Tanya AI sahaja, tanpa Gemini
{
  const oenv = { ...genv, OPENROUTER_API_KEY: 'or-test' };
  const [m1] = TANYA.openrouter.model;
  let sent = [], google = 0, jawab = null;
  globalThis.fetch = async (u, init) => {
    u = String(u);
    if (u.includes('googleapis.com')) { google++; return gem({ status: 'jawab', ringkasan: 'Gemini', sumber: [{ id: 'quran:2:275' }] }); }
    const b = JSON.parse(init.body);
    sent.push({ u, b, h: init.headers });
    return jawab(b, u);
  };
  const oa = (obj, extra = {}, top = {}) => new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', reasoning: 'fikir dahulu', content: typeof obj === 'string' ? obj : JSON.stringify(obj) }, finish_reason: 'stop', ...extra }],
    usage: { prompt_tokens: 12000, completion_tokens: 900 }, ...top }), { headers: { 'content-type': 'application/json' } });
  const FOREX = { status: 'jawab', ringkasan: 'Forex runcit haram.', huraian: ['Muzakarah memutuskan haram.'], sumber: [{ id: 'fatwa:mkiForex', petikan: 'riba melalui pengenaan rollover interest' }, { id: 'quran:2:275' }] };
  jawab = () => oa(FOREX);
  r = await call({ q: 'Apakah hukum forex runcit menurut fatwa?' }, 'https://bijaklabur.my', oenv);
  d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.equal(google, 0, 'Gemini tidak dipanggil apabila kunci OpenRouter ada');
  assert.equal(sent.length, 1);
  const s0 = sent[0];
  assert.equal(s0.u, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(s0.h.authorization, 'Bearer or-test'); assert.equal(s0.h['X-Title'], 'Ar-Rushd');
  assert.deepEqual([s0.b.model, s0.b.reasoning, s0.b.max_tokens, s0.b.response_format], [m1, { effort: TANYA_EFFORT }, 16000, { type: 'json_object' }]);
  assert.equal(s0.b.messages[0].role, 'system'); assert.match(s0.b.messages[0].content, /Mod korpus/); assert.match(s0.b.messages[0].content, /objek JSON/);
  // Korpus mendahului soalan supaya awalan permintaan sama bagi setiap soalan (cache konteks penyedia)
  const isi = s0.b.messages[1].content;
  assert.ok(isi.indexOf('fatwa:mkiForex') >= 0 && isi.indexOf('fatwa:mkiForex') < isi.indexOf('Apakah hukum forex runcit'));
  assert.equal(d.status, 'jawab'); assert.equal(d.sumber.length, 2); assert.equal(d.sumber[0].disahkan, true);
  // Status pelayan: penyedia openrouter; Claude masih diutamakan jika kuncinya ditetapkan
  d = await (await worker.fetch(new Request(W + '/'), oenv)).json();
  assert.equal(d.penyedia, 'openrouter');
  d = await (await worker.fetch(new Request(W + '/'), { ...oenv, ...env })).json();
  assert.equal(d.penyedia, 'claude');
  // TANYA_AI tanpa "claude": Claude tidak dicuba walaupun kuncinya ada; dengan "claude" ia diutamakan semula
  for (const [TANYA_AI, p] of [['openrouter', 'openrouter'], ['claude,openrouter', 'claude']]) {
    d = await (await worker.fetch(new Request(W + '/'), { ...oenv, ...env, TANYA_AI })).json();
    assert.equal(d.penyedia, p);
  }
  sent = [];
  d = await (await call({ q: 'Apakah hukum forex runcit menurut fatwa semasa?' }, 'https://bijaklabur.my', { ...oenv, ...env, TANYA_AI: 'openrouter' })).json();
  assert.equal(d.status, 'jawab'); assert.deepEqual(sent.map(x => x.b.model), [m1]);
  assert.equal(TANYA.openrouter.model.length, 10, 'Satu model utama dan sembilan simpanan');
  assert.equal(new Set(TANYA.openrouter.model).size, 10); assert.deepEqual(TANYA.openrouter.model.filter(m => !m.endsWith(':free')), [TANYA.openrouter.model[0].replace(':free', '')], 'Hanya versi berbayar model utama, selepas versi percumanya');
  assert.equal(TANYA.openrouter.model.findIndex(m => !m.endsWith(':free')), 1);
  // Tiada kredit (402): terus ke model percuma seterusnya
  {
    const [percuma, bayar, simpan] = TANYA.openrouter.model; sent = [];
    jawab = b => b.model === percuma ? new Response('{"error":{"message":"Rate limit exceeded","code":429}}', { status: 429 })
      : b.model === bayar ? new Response('{"error":{"message":"Insufficient credits","code":402}}', { status: 402 }) : oa(FOREX);
    d = await (await call({ q: 'Apakah hukum forex runcit di Malaysia menurut fatwa?' }, 'https://bijaklabur.my', oenv)).json();
    assert.deepEqual(sent.map(x => x.b.model), [percuma, bayar, simpan]); assert.equal(d.status, 'jawab');
    // Korpus tetap (sama untuk setiap soalan) mendahului soalan, supaya cache penyedia terpakai
    const a = JSON.stringify(sent[0].b.messages); assert.ok(a.indexOf('Korpus rujukan Ar-Rushd') < a.indexOf('Soalan pengguna'));
    jawab = () => oa(FOREX);
  }

  // Model pertama dihadkan, model kedua ditarik balik atau hanya untuk app tertentu, model ketiga menjawab
  const tiga = { ...oenv, TANYA_OPENROUTER_MODEL: 'a/satu:free,b/dua:free,c/tiga:free' };
  sent = [];
  jawab = b => b.model === 'a/satu:free' ? new Response('{"error":{"message":"Rate limit exceeded","code":429}}', { status: 429 })
    : b.model === 'b/dua:free' ? new Response('{"error":{"message":"only available on agentic harnesses","code":403}}', { status: 403 }) : oa(FOREX);
  d = await (await call({ q: 'Apakah hukum forex runcit menurut fatwa??' }, 'https://bijaklabur.my', tiga)).json();
  assert.deepEqual(sent.map(x => x.b.model), ['a/satu:free', 'b/dua:free', 'c/tiga:free']); assert.equal(d.status, 'jawab');
  // Ralat penyedia hulu dengan HTTP 200: model seterusnya
  sent = [];
  jawab = b => b.model === 'a/satu:free' ? oa('', {}, { error: { message: 'Provider returned error', code: 502 } }) : oa(FOREX);
  d = await (await call({ q: 'Hukum forex runcit menurut fatwa?' }, 'https://bijaklabur.my', tiga)).json();
  assert.deepEqual(sent.map(x => x.b.model), ['a/satu:free', 'b/dua:free']); assert.equal(d.status, 'jawab');
  // Semua model dihadkan: "sibuk", tanpa peralihan ke Gemini; ralat lain: "tidak tersedia"
  jawab = () => new Response('{"error":{"message":"Rate limit exceeded","code":429}}', { status: 429 });
  assert.equal((await call({ q: 'Hukum emas digital fizikal?' }, 'https://bijaklabur.my', oenv)).status, 429);
  jawab = () => new Response('{"error":{"message":"x"}}', { status: 401 });
  assert.equal((await call({ q: 'Hukum emas digital fizikal?' }, 'https://bijaklabur.my', oenv)).status, 502);
  assert.equal(google, 0);

  // Senarai model dan tahap berfikir boleh ditukar melalui [vars]
  sent = []; jawab = () => new Response('{}', { status: 503 });
  await call({ q: 'Hukum forex runcit ikut fatwa?' }, 'https://bijaklabur.my', { ...oenv, TANYA_OPENROUTER_MODEL: 'a/x:free, b/y:free', TANYA_EFFORT: 'high' });
  assert.deepEqual(sent.map(x => [x.b.model, x.b.reasoning.effort]), [['a/x:free', 'high'], ['b/y:free', 'high']]);
  sent = []; jawab = () => oa(FOREX);
  await call({ q: 'Hukum forex runcit ikut fatwa??' }, 'https://bijaklabur.my', { ...oenv, TANYA_EFFORT: 'none' });
  assert.deepEqual(sent[0].b.reasoning, { enabled: false });

  // DeepSeek berbayar hanya jika kuncinya ditetapkan, selepas semua model percuma gagal
  sent = [];
  jawab = (b, u) => u.includes('openrouter') ? new Response('{}', { status: 429 }) : oa(FOREX);
  d = await (await call({ q: 'Apakah hukum forex menurut fatwa kebangsaan?' }, 'https://bijaklabur.my', { ...oenv, DEEPSEEK_API_KEY: 'd-test' })).json();
  const ds = sent.at(-1);
  assert.equal(sent.length, TANYA.openrouter.model.length + 1); assert.equal(ds.u, 'https://api.deepseek.com/chat/completions'); assert.equal(ds.h.authorization, 'Bearer d-test');
  assert.deepEqual([ds.b.model, ds.b.thinking, ds.b.reasoning_effort, ds.b.reasoning], ['deepseek-flash', { type: 'enabled' }, TANYA_EFFORT, undefined]);
  assert.equal(d.status, 'jawab');
  // TANYA_AI menukar susunan: DeepSeek dahulu
  sent = [];
  await call({ q: 'Apakah hukum forex menurut fatwa kebangsaan??' }, 'https://bijaklabur.my', { ...oenv, DEEPSEEK_API_KEY: 'd-test', TANYA_AI: 'deepseek,openrouter' });
  assert.equal(sent.length, 1); assert.ok(sent[0].u.includes('deepseek'));

  // Disekat oleh penapis kandungan: luar skop; jawapan terpotong: model seterusnya; terpotong atau kosong di semua model: ralat (soalan dipulangkan)
  jawab = () => oa('', { finish_reason: 'content_filter' });
  d = await (await call({ q: 'Soalan yang disekat penyedia' }, 'https://bijaklabur.my', oenv)).json();
  assert.equal(d.status, 'luar_skop');
  jawab = () => oa('{"status":"jawab","ringkasan":"Ha', { finish_reason: 'length' });
  assert.equal((await call({ q: 'Soalan panjang tentang zakat?' }, 'https://bijaklabur.my', oenv)).status, 502);
  sent = []; jawab = b => b.model === 'a/satu:free' ? oa('{"status":"jawab","ringkasan":"Ha', { finish_reason: 'length' }) : oa(FOREX);
  d = await (await call({ q: 'Hukum forex runcit menurut fatwa???' }, 'https://bijaklabur.my', tiga)).json();
  assert.deepEqual(sent.map(x => x.b.model), ['a/satu:free', 'b/dua:free']); assert.equal(d.status, 'jawab');
  jawab = () => oa('', { finish_reason: 'length' });
  assert.equal((await call({ q: 'Soalan panjang tentang zakat??' }, 'https://bijaklabur.my', oenv)).status, 502);
  // Model tidak menyokong response_format: cuba semula tanpanya
  sent = []; let n = 0;
  jawab = () => ++n === 1 ? new Response('response_format json_object not supported', { status: 400 }) : oa({ status: 'jawab', ringkasan: 'Ok.', huraian: ['x'], sumber: [{ id: 'quran:2:275' }] });
  d = await (await call({ q: 'Hukum emas digital fizikal??' }, 'https://bijaklabur.my', oenv)).json();
  assert.equal(n, 2); assert.equal(sent[1].b.response_format, undefined); assert.equal(d.status, 'jawab');
  // Ralat OpenRouter untuk model tanpa "structured outputs": juga cuba semula tanpa response_format
  sent = []; n = 0;
  jawab = () => ++n === 1 ? new Response('{"error":{"message":"Provider returned error","code":400,"metadata":{"raw":"model does not support feature: structured-outputs"}}}', { status: 400 })
    : oa({ status: 'jawab', ringkasan: 'Ok.', huraian: ['x'], sumber: [{ id: 'quran:2:275' }] });
  d = await (await call({ q: 'Hukum emas digital fizikal menurut fatwa?' }, 'https://bijaklabur.my', oenv)).json();
  assert.equal(n, 2); assert.equal(sent[1].b.response_format, undefined); assert.equal(d.status, 'jawab');
  // Had masa keseluruhan: selepas model pertama menghabiskan hampir semua masa, model lain tidak dicuba
  const jam = Date.now; let lompat = 0;
  Date.now = () => jam() + lompat;
  sent = [];
  jawab = () => { lompat += 140000; return new Response('{"error":{"message":"Rate limit exceeded","code":429}}', { status: 429 }); };
  const lambat = await call({ q: 'Hukum emas digital fizikal menurut fatwa??' }, 'https://bijaklabur.my', tiga);
  Date.now = jam;
  assert.equal(lambat.status, 429); assert.deepEqual(sent.map(x => x.b.model), ['a/satu:free']);
  // Model pertama diberi 60 saat jika ada model lain, model seterusnya 90 saat; satu model sahaja: 90 saat
  const tamat = AbortSignal.timeout, masa = [];
  AbortSignal.timeout = ms => { masa.push(ms); return tamat.call(AbortSignal, ms); };
  jawab = b => b.model === 'c/tiga:free' ? oa(FOREX) : new Response('{"error":{"message":"Rate limit exceeded","code":429}}', { status: 429 });
  d = await (await call({ q: 'Hukum emas digital menurut fatwa kebangsaan?' }, 'https://bijaklabur.my', tiga)).json();
  await call({ q: 'Hukum emas digital menurut fatwa negeri?' }, 'https://bijaklabur.my', { ...oenv, TANYA_OPENROUTER_MODEL: 'c/tiga:free' });
  AbortSignal.timeout = tamat;
  assert.equal(d.status, 'jawab'); assert.deepEqual(masa, [45000, 80000, 80000, 80000]);

  // Istilah carian daripada penghala percuma (bukan model Tanya AI dan bukan Gemini), supaya had harian model Tanya AI
  // digunakan untuk jawapan sahaja
  resetPenghala(); sent = [];
  jawab = () => oa({ ar: ['طهارة'], en: ['purification'], ms: ['bersuci'] });
  assert.equal(await kataKunci({ ...oenv, GROQ_API_KEY: 'g', RUJUKAN: {} }, 'Air apa yang boleh digunakan untuk mengangkat hadas?'), 'طهارة purification bersuci');
  assert.equal(sent.length, 1); assert.ok(sent[0].u.includes('groq.com')); assert.equal(google, 0);
  // Penghala gagal: Workers AI
  jawab = () => new Response('{}', { status: 500 });
  const ai = { run: async () => ({ response: { ar: ['مياه'] } }) };
  assert.equal(await kataKunci({ ...oenv, RUJUKAN: {}, AI: ai }, 'Air mutlak?'), 'مياه');
  assert.equal(google, 0);

  // DeepSeek sebagai penyedia sandaran ciri lain (penghala): model semasa, tanpa mod berfikir
  resetPenghala(); sent = []; jawab = () => oa('{"ok":1}');
  const pd = await penghalaGenerate({ DEEPSEEK_API_KEY: 'd' }, JSON.stringify({ contents: [{ parts: [{ text: 'hai' }] }], generationConfig: { responseMimeType: 'application/json' } }));
  assert.equal(pd.penghala, 'deepseek'); assert.deepEqual([sent[0].b.model, sent[0].b.thinking], ['deepseek-flash', { type: 'disabled' }]);
  resetPenghala();

  // Claude diutamakan: panggilan dengan alat web gagal (sibuk atau had token seminit), Claude dicuba semula dalam mod korpus
  // (tanpa alat web), sebelum model percuma
  const claudeRalat = (st, type) => new Response(JSON.stringify({ type: 'error', error: { type, message: 'x' } }), { status: st, headers: { 'content-type': 'application/json' } });
  const claudeJawab = obj => new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: MODEL, content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }), { headers: { 'content-type': 'application/json' } });
  resetPenghala(); sent = [];
  jawab = (b, u) => !u.includes('anthropic') ? oa(FOREX) : b.tools ? claudeRalat(429, 'rate_limit_error') : claudeJawab(FOREX);
  r = await call({ q: 'Hukum forex runcit bila Claude dihadkan?' }, 'https://bijaklabur.my', { ...oenv, ...env });
  d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.status, 'jawab');
  const ke = sent.filter(x => x.u.includes('anthropic'));
  assert.ok(ke.length >= 2 && ke.at(-1).b.tools === undefined && ke.at(-1).b.system.includes('Mod korpus'), 'Claude mod korpus selepas alat web gagal');
  assert.ok(!sent.some(x => x.u.includes('openrouter')), 'model percuma tidak digunakan apabila Claude mod korpus menjawab'); assert.equal(google, 0);
  // Claude gagal dalam kedua-dua mod: model percuma Tanya AI menjawab, bukan ralat
  sent = [];
  jawab = (b, u) => u.includes('anthropic') ? claudeRalat(529, 'overloaded_error') : oa(FOREX);
  r = await call({ q: 'Hukum forex runcit bila Claude sibuk?' }, 'https://bijaklabur.my', { ...oenv, ...env });
  d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.status, 'jawab');
  assert.ok(sent.some(x => x.u.includes('anthropic')) && sent.at(-1).u.includes('openrouter')); assert.equal(google, 0);
  // Kunci salah atau kredit habis: tiada cubaan semula Claude, terus ke model percuma
  sent = [];
  jawab = (b, u) => u.includes('anthropic') ? claudeRalat(401, 'authentication_error') : oa(FOREX);
  assert.equal((await call({ q: 'Hukum forex runcit bila kunci Claude salah?' }, 'https://bijaklabur.my', { ...oenv, ...env })).status, 200);
  assert.equal(sent.filter(x => x.u.includes('anthropic')).length, 1);
  // Claude dan model percuma gagal: ralat Claude dipaparkan
  jawab = (b, u) => u.includes('anthropic') ? new Response(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'x' } }), { status: 529, headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 429 });
  assert.equal((await call({ q: 'Hukum forex runcit bila semua sibuk?' }, 'https://bijaklabur.my', { ...oenv, ...env })).status, 429);

  // Cache gagal (cth. had permintaan pelayan): jawapan tetap dihantar kepada pengguna, bukan "Ralat pelayan"
  jawab = () => oa(FOREX);
  globalThis.caches = { default: { match: async () => { throw new Error('Too many subrequests'); }, put: async () => { throw new Error('Too many subrequests'); } } };
  r = await call({ q: 'Hukum forex runcit dengan cache rosak?' }, 'https://bijaklabur.my', oenv);
  delete globalThis.caches;
  assert.equal(r.status, 200); assert.equal((await r.json()).status, 'jawab');
}


// Rujukan rasmi moden (PDF): carian muka surat, petikan disemak, pautan ke muka surat PDF yang sama
assert.equal(MODEN.length, 4);
for (const m of MODEN) assert.match(m.url, /^https:\/\//);
const PDF = {
  jakim: ['Kandungan', 'Hukum Melabur Dalam Mata Wang Kripto. Muzakarah memutuskan bahawa urus niaga mata wang kripto adalah tidak dibenarkan kerana mengandungi unsur gharar.', 'Hukum Vaksin Covid-19. Penggunaan vaksin adalah harus dan wajib bagi golongan yang ditetapkan oleh kerajaan.'],
  bnmsr: ['Credit card based on ujrah. The SAC resolved that a credit card structured on ujrah is permissible.', 'Late payment charges ta`widh and gharamah may be imposed on defaulting customers.']
};
const files = buildIndex(PDF);
assert.ok(files.has('rujukan/p/jakim/0.json') && files.has('rujukan/meta.json') && files.has('rujukan/i/0.json'));
assert.deepEqual(JSON.parse(files.get('rujukan/p/jakim/0.json')).length, 3);
const renv = { RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1); return files.has(p) ? new Response(files.get(p)) : new Response('', { status: 404 }); } } };
let hits = await search(renv, expand('Apakah hukum melabur kripto?'));
assert.equal(hits[0].id, 'pdf:jakim:2');
assert.ok(hits[0].teks.includes('mata wang kripto'));
hits = await search(renv, expand('Bolehkah bank kenakan denda bayaran lewat kad kredit?'));
assert.ok(hits.some(h => h.id === 'pdf:bnmsr:2') && hits.some(h => h.id === 'pdf:bnmsr:1'), JSON.stringify(hits.map(h => h.id)));
assert.deepEqual(await search({}, 'kripto'), []);
assert.deepEqual(await search(renv, 'dan yang'), []);
assert.ok(!tokens('dan yang the').length);
assert.equal(pageUrl('jakim', 2), MODEN.find(m => m.k === 'jakim').url + '#page=2');

globalThis.fetch = async (u, init) => { gurl = String(u); gsent = JSON.parse(init.body); return greply(); };
greply = () => gem({ status: 'jawab', ringkasan: 'Tidak dibenarkan menurut Muzakarah.', huraian: ['Ada unsur gharar.'], sumber: [
  { id: 'pdf:jakim:2', petikan: 'urus niaga mata wang kripto adalah tidak dibenarkan', maksud: 'x' },
  { id: 'pdf:jakim:3', petikan: 'Penggunaan vaksin adalah harus' }, // muka surat ini tidak diberi kepada model: dibuang
  { id: 'pdf:jakim:2', petikan: 'rekaan yang tiada dalam muka surat' }
] });
d = await (await call({ q: 'Apakah hukum melabur kripto?' }, 'https://bijaklabur.my', { ...genv, ...renv })).json();
const parts = gsent.contents[0].parts.map(p => p.text);
assert.ok(parts.some(t => t.startsWith('Dokumen rujukan rasmi moden') && t.includes('[pdf:jakim:2]') && t.includes('Muka surat PDF 2')));
assert.ok(!parts.some(t => t.includes('[pdf:jakim:3]')));
assert.match(gsent.systemInstruction.parts[0].text, /pdf:KOD:MUKASURAT/);
assert.equal(d.status, 'jawab');
assert.equal(d.sumber.length, 2, JSON.stringify(d.sumber));
assert.deepEqual([d.sumber[0].jenis, d.sumber[0].pdf, d.sumber[0].disahkan, d.sumber[0].url], ['dokumen', 2, true, pageUrl('jakim', 2)]);
assert.match(d.sumber[0].oleh, /JAKIM/);
assert.equal(d.sumber[1].disahkan, false); assert.equal(d.sumber[1].petikan, '');

// Kitab muktabar (teks Shamela): carian Arab daripada soalan Bahasa Melayu, pautan ke halaman Shamela yang sama
assert.ok(KITAB.some(k => k.k === 'fathqarib' && k.id === 35120));
assert.deepEqual(tokens('والرِّبَا بالذهب'), ['ربا', 'ذهب']);
assert.deepEqual(cetakan('نص [الجزء: ١ ¦ الصفحة: ٢٥٥]'), { jilid: '1', halaman: '255' });
const KT = 'فصل في الربا. والرِّبَا حرامٌ في الذهب والفضة، ولا يجوز بيع الذهب بالذهب إلا متماثلا نقدا. [الجزء: ١ ¦ الصفحة: ١٨١]';
const kfiles = buildIndex({ ...PDF, fathqarib: [...Array(141).fill(''), 'كتاب الطهارة: المياه التي يجوز التطهير بها سبع مياه', KT] });
const kenv = { RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1); return kfiles.has(p) ? new Response(kfiles.get(p)) : new Response('', { status: 404 }); } } };
hits = await search(kenv, expand('Hukum jual beli emas dengan emas'));
// Halaman kitab tetap diberi walaupun skor teks Melayu lebih tinggi
assert.deepEqual(hits.filter(h => h.k === 'fathqarib').map(h => h.id), ['kitab:fathqarib:143'], JSON.stringify(hits.map(h => h.id)));
greply = () => gem({ status: 'jawab', ringkasan: 'Mesti sama timbangan dan tunai.', huraian: ['Syarat tukaran emas.'], sumber: [
  { id: 'kitab:fathqarib:143', petikan: 'ولا يجوز بيع الذهب بالذهب إلا متماثلا نقدا', maksud: 'Tidak harus menjual emas dengan emas kecuali sama dan tunai.' }
] });
d = await (await call({ q: 'Hukum jual beli emas dengan emas' }, 'https://bijaklabur.my', { ...genv, ...kenv })).json();
assert.ok(gsent.contents[0].parts.some(p => p.text.includes('[kitab:fathqarib:143] (kitab mazhab Syafi\'i) Fath al-Qarib') && p.text.includes('Halaman Shamela 143')));
assert.deepEqual([d.sumber[0].jenis, d.sumber[0].url, d.sumber[0].shamela, d.sumber[0].jilid, d.sumber[0].halaman, d.sumber[0].disahkan],
  ['kitab', 'https://shamela.ws/book/35120/143', '143', '1', '181', true]);

// Belum ada PDF cetakan yang dipadankan: ayat amaran dipaparkan
assert.equal(d.nota_pdf, NOTA_PDF);
// Petikan Arab tanpa terjemahan Bahasa Melayu tidak dipaparkan
greply = () => gem({ status: 'jawab', ringkasan: 'x', huraian: ['y'], sumber: [{ id: 'kitab:fathqarib:143', petikan: 'ولا يجوز بيع الذهب بالذهب إلا متماثلا نقدا' }] });
d = await (await call({ q: 'Hukum jual beli emas dengan emas?' }, 'https://bijaklabur.my', { ...genv, ...kenv })).json();
assert.deepEqual([d.sumber[0].petikan, d.sumber[0].disahkan], ['', false]);

// Istilah carian daripada model untuk soalan yang tiada dalam glosari (semua bab fiqh)
greply = () => gem({ ar: ['طهارة', 'مياه'], en: ['purification'], ms: ['bersuci'] });
assert.equal(await kataKunci({ ...genv, ...kenv }, 'Air apa yang boleh digunakan untuk mengangkat hadas?'), 'طهارة مياه purification bersuci');
assert.equal(await kataKunci(genv, 'x'), '');
greply = () => new Response('{}', { status: 500 });
assert.equal(await kataKunci({ ...genv, ...kenv }, 'x'), '');
greply = () => gem({ ar: ['طهارة', 'مياه'] });
hits = await search(kenv, expand('Air apa yang boleh digunakan untuk mengangkat hadas?') + ' ' + await kataKunci({ ...genv, ...kenv }, 'q'));
assert.ok(hits.some(h => h.id === 'kitab:fathqarib:142'), JSON.stringify(hits.map(h => h.id)));

// Edisi cetakan: halaman Shamela dipetakan ke [fail, muka surat PDF] dengan OCR
const CET = { penerbit: 'Dar Ibn Hazm', edisi: 'Pertama, 1425H', fail: ['https://archive.org/download/x/x.pdf', 'https://a/j2.pdf'], peta: { 143: [0, 147], 900: [1, 13] } };
assert.deepEqual(cetakPdf(CET, 143), { penerbit: 'Dar Ibn Hazm', edisi: 'Pertama, 1425H', pdf: 147, pdf_url: 'https://archive.org/download/x/x.pdf#page=147' });
assert.equal(cetakPdf(CET, 900).pdf_url, 'https://a/j2.pdf#page=13');
assert.deepEqual(cetakPdf(CET, 400), { penerbit: 'Dar Ibn Hazm', edisi: 'Pertama, 1425H' });
assert.equal(cetakPdf(null, 1), null);
// Paparan ringan: gambar satu muka surat dan BookReader archive.org (indeks n = muka surat PDF + off), hanya bagi fail yang disahkan
{
  const P = { ...CET, paparan: [{ gambar: 'https://archive.org/download/x/page/n{n}_w800.jpg', lihat: 'https://archive.org/details/x/page/n{n}/mode/1up', off: -1 }, null] };
  assert.deepEqual(cetakPdf(P, 143), { ...cetakPdf(CET, 143), gambar_url: 'https://archive.org/download/x/page/n146_w800.jpg', lihat_url: 'https://archive.org/details/x/page/n146/mode/1up' });
  assert.deepEqual(cetakPdf(P, 900), cetakPdf(CET, 900));
  // Jilid bernama Arab: gambar dibaca terus daripada _jp2.zip, dengan nombor fail empat digit
  const Z = { ...CET, paparan: [{ gambar: 'https://archive.org/download/x/%D8%AC_jp2.zip/%D8%AC_jp2%2F%D8%AC_{n4}.jp2&ext=jpg', lihat: 'https://archive.org/details/x/%D8%AC/page/n{n}/mode/1up', off: -1 }, null] };
  assert.equal(cetakPdf(Z, 143).gambar_url, 'https://archive.org/download/x/%D8%AC_jp2.zip/%D8%AC_jp2%2F%D8%AC_0146.jp2&ext=jpg');
  assert.equal(cetakPdf(Z, 143).lihat_url, 'https://archive.org/details/x/%D8%AC/page/n146/mode/1up');
}
// Peta OCR: padanan yang melanggar tertib dibuang, muka surat pertama diambil, jurang kecil yang konsisten diisi
{
  const { bina } = await import('./scripts/peta.mjs');
  const o = { 19: [1, .5], 20: [2, .5], 22: [4, .5], 23: [5, .5], 24: [6, .5], 25: [7, .5], 26: [7, .4], 29: [8, .5], 30: [200, .3], 31: 0 };
  assert.deepEqual(bina([o, { 1: [9, .5] }], 300), { 1: [0, 19], 2: [0, 20], 3: [0, 21], 4: [0, 22], 5: [0, 23], 6: [0, 24], 7: [0, 25], 8: [0, 29], 9: [1, 1] });
  // Halaman pertama yang jauh terpisah (mukadimah pentahqiq memetik teks kitab) dibuang
  assert.deepEqual(bina([{ 15: [1, .4], 65: [2, .5], 67: [3, .5], 69: [4, .5] }], 406), { 2: [0, 65], 3: [0, 67], 4: [0, 69] });
}
// Dengan peta cetakan tetapi tanpa gambar muka surat yang disahkan: halaman tetap diberi kepada model, dan sumber
// dipaparkan dengan teks halaman Shamela serta nota bahawa gambar cetakannya belum tersedia
kfiles.set('rujukan/cetakan.json', JSON.stringify({ fathqarib: CET })); resetAset();
greply = () => gem({ status: 'jawab', ringkasan: 'x', huraian: ['y'], sumber: [{ id: 'kitab:fathqarib:143', petikan: 'ولا يجوز بيع الذهب بالذهب إلا متماثلا نقدا', maksud: 'Tidak harus menjual emas dengan emas kecuali sama dan tunai.' }] });
d = await (await call({ q: 'Hukum jual beli emas dengan emas!' }, 'https://bijaklabur.my', { ...genv, ...kenv })).json();
assert.ok(gsent.contents[0].parts.some(p => p.text.includes('[kitab:fathqarib:143]')));
assert.equal(d.status, 'jawab'); assert.ok(d.sumber[0].disahkan); assert.equal(d.sumber[0].gambar_url, undefined);
assert.ok(d.sumber[0].teks_halaman.includes('بيع الذهب بالذهب')); assert.equal(d.sumber[0].pdf, 147); assert.equal(d.nota_pdf, NOTA_PDF);
// Dengan gambar muka surat yang disahkan: halaman diberi, sumber membawa gambar cetakan (bukan teks laman web)
const CETG = { ...CET, paparan: [{ gambar: 'https://archive.org/download/x/page/n{n}_w800.jpg', lihat: 'https://archive.org/details/x/page/n{n}/mode/1up', off: -1 }, null] };
kfiles.set('rujukan/cetakan.json', JSON.stringify({ fathqarib: CETG })); resetAset();
d = await (await call({ q: 'Hukum jual beli emas dengan emas!!' }, 'https://bijaklabur.my', { ...genv, ...kenv })).json();
assert.deepEqual([d.sumber[0].pdf, d.sumber[0].pdf_url, d.sumber[0].penerbit, d.sumber[0].disahkan, d.sumber[0].gambar_url], [147, 'https://archive.org/download/x/x.pdf#page=147', 'Dar Ibn Hazm', true, 'https://archive.org/download/x/page/n146_w800.jpg']);
assert.equal(d.sumber[0].teks_halaman, undefined);
assert.equal(d.nota_pdf, undefined);
// Id korpus kitab (bab terpilih) tanpa gambar bagi halamannya tetap dipaparkan, dengan nota
v = verify({ status: 'jawab', ringkasan: 'r', huraian: ['h'], sumber: [{ id: 'kitab:fathqarib:142' }, { id: 'kitab:fathqarib:143' }] }, new Map(), [], { fathqarib: CETG });
assert.ok(v.sumber.length && v.sumber.every(x => !x.gambar_url)); assert.equal(v.nota_pdf, NOTA_PDF);
v = verify({ status: 'jawab', ringkasan: 'r', huraian: ['h'], sumber: [{ id: 'kitab:fathqarib:142' }] }, new Map(), [], { fathqarib: { ...CETG, peta: { 142: [0, 146] } } });
assert.deepEqual(v.sumber.map(x => [x.shamela, x.gambar_url]), [['142', 'https://archive.org/download/x/page/n145_w800.jpg']]);

// Cache jawapan: kunci mengandungi cap (ETag) peta PDF kitab, jadi pemasangan baharu dengan peta berbeza tidak memaparkan jawapan lama
{
  const puts = [];
  globalThis.caches = { default: { match: async () => undefined, put: async req => { puts.push(req.url); } } };
  const bertanda = tag => ({ ...genv, RUJUKAN: { fetch: async req => { const r = await kenv.RUJUKAN.fetch(req); return new Response(req.method === 'HEAD' ? null : r.body, { status: r.status, headers: { etag: `"${tag}"` } }); } } });
  await call({ q: 'Hukum jual beli emas dengan emas!' }, 'https://bijaklabur.my', bertanda('peta1'));
  await call({ q: 'Hukum jual beli emas dengan emas!' }, 'https://bijaklabur.my', bertanda('peta2'));
  delete globalThis.caches;
  assert.equal(puts.length, 2, 'jawapan disimpan dalam cache');
  // Penyedia juga dalam kunci: jawapan Gemini lama tidak dipaparkan selepas pemilik beralih ke DeepSeek
  assert.ok(puts[0].includes('/tanya-cache-6?') && puts[0].endsWith('&r=peta1&i=peta1&p=gemini') && puts[1].endsWith('&r=peta2&i=peta2&p=gemini'), puts.join(' '));
  assert.equal(await assetTag(genv), '');
  assert.equal(await assetTag(kenv), '');
}

// Tanpa aset rujukan (muat turun gagal), Tanya AI tetap berjalan seperti biasa
d = await (await call({ q: 'Apakah hukum melabur kripto lagi?' }, 'https://bijaklabur.my', genv)).json();
assert.ok(!gsent.contents[0].parts.some(p => p.text.startsWith('Dokumen rujukan')));
assert.equal(d.status, 'tidak_pasti');

// Laman Jabatan Mufti: 14 negeri (termasuk Wilayah Persekutuan) dan portal fatwa kebangsaan
{
  assert.equal(MUFTI.length, 15);
  assert.equal(new Set(MUFTI.map(m => m.negeri)).size, 15);
  for (const n of ['Wilayah Persekutuan', 'Selangor', 'Sabah', 'Sarawak', 'Johor', 'Kelantan', 'Terengganu', 'Pulau Pinang', 'Negeri Sembilan']) assert.ok(MUFTI.some(m => m.negeri === n), n);
  for (const m of MUFTI) { assert.ok(m.laman.every(u => /^https?:\/\/[^/]+\.gov\.my\//.test(u)) && /^https:/.test(m.laman[0]), m.k); assert.equal(DOC[m.k].jenis, 'mufti', m.k); }
  // Kod laman tidak bertindih dengan kod dokumen moden atau kitab
  assert.equal(new Set([...MODEN, ...KITAB, ...MUFTI].map(d => d.k)).size, MODEN.length + KITAB.length + MUFTI.length);
  assert.ok(DOMAINS.includes('mufti.sabah.gov.my') && DOMAINS.includes('muftinegeri.sarawak.gov.my') && DOMAINS.includes('ifatwa.kedah.gov.my') && DOMAINS.includes('said.johor.gov.my') && DOMAINS.includes('itibyan.sarawak.gov.my'));

  // Pemuat turun: robots.txt, kandungan artikel tanpa menu, tajuk, tarikh dan pautan
  const rb = robots('User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\nDisallow: /*?s=\nSitemap: https://x.gov.my/peta.xml');
  assert.deepEqual(rb.sitemaps, ['https://x.gov.my/peta.xml']);
  assert.deepEqual(['/wp-admin/x', '/wp-admin/admin-ajax.php', '/irsyad/1', '/a?s=b'].map(p => rb.boleh('https://x.gov.my' + p)), [false, true, true, false]);
  assert.ok(robots('').boleh('https://x.gov.my/a'));
  assert.equal(robots('User-agent: *\nCrawl-delay: 5\nDisallow: /x').jeda, 5);
  assert.equal(robots('').jeda, 0);
  const html = `<html><head><title>T | Mufti</title><meta property="article:published_time" content="2024-03-05T10:00:00+08:00"></head><body><header><nav><a href="/menu">Menu</a></nav></header><div class="wrap"><div class="item-page"><h1>Hukum Vape</h1><div><p>${'Teks fatwa. '.repeat(40)}</p></div><p>akhir</p></div><div>sidebar luar</div></div><footer>kaki</footer></body></html>`;
  const t = kandungan(html);
  assert.ok(t.startsWith('Hukum Vape') && t.includes('akhir') && !t.includes('sidebar') && !t.includes('Menu') && !t.includes('kaki'), t);
  assert.equal(tajukHtml(html), 'Hukum Vape');
  assert.equal(tarikhHtml(html), '2024-03-05');
  assert.equal(tarikhHtml('', 'Tarikh: 12 Julai 2023. Soalan'), '2023-07-12');
  assert.equal(tarikhHtml('', 'Diterbitkan 03/11/2022'), '2022-11-03');
  assert.equal(tarikhHtml('', 'tiada tarikh 99/99/2022'), '');
  assert.deepEqual(pautanHtml('<a href="/irsyad-fatwa/1?utm_source=x#a">Irsyad <b>1</b></a><a href="mailto:x">m</a>', 'https://www.muftiwp.gov.my/ms/'), [{ url: 'https://www.muftiwp.gov.my/irsyad-fatwa/1', teks: 'Irsyad 1' }]);
  assert.ok(KUNCI.test('/artikel/irsyad-hukum/123') && KUNCI.test('Keputusan Fatwa') && !KUNCI.test('/hubungi-kami'));
  assert.ok(ABAI.test('https://x/a.jpg') && ABAI.test('https://x/tag/a') && !ABAI.test('https://x/irsyad/1'));
  // Hanya artikel hukum: halaman profil, dasar privasi dan menu ditolak walaupun menyebut "fatwa"
  const HUKUM = 'Soalan: Apakah hukum solat di atas kerusi? Jawapan: Hukumnya harus bagi yang uzur berdasarkan hadis dan pandangan ulama mazhab Syafie. Wallahu a\'lam. ' + 'Huraian. '.repeat(40);
  const PROFIL = 'Jabatan Mufti ditubuhkan pada tahun 1990. Bahagian Fatwa menyediakan keputusan fatwa negeri. Visi kami menjadi peneraju. ' + 'Maklumat. '.repeat(40);
  assert.ok(artikelOk('https://muftiperlis.gov.my/index.php/himpunan-fatwa-negeri/225-hukum-solat-di-atas-kerusi', 'Hukum Solat Di Atas Kerusi', HUKUM));
  assert.ok(!artikelOk('https://mufti.johor.gov.my/profil/bahagian-fatwa/', 'Bahagian Fatwa', PROFIL));
  assert.ok(!artikelOk('https://muftins.gov.my/dasar-privasi', 'Dasar Privasi', HUKUM));
  assert.ok(!artikelOk('https://mufti.kedah.gov.my/', 'UTAMA', HUKUM));
  assert.ok(artikelOk('https://x.gov.my/berita/123', 'Hukum Menyertai Program Hiburan', HUKUM));
  assert.ok(!artikelOk('https://x.gov.my/a/1', 'Hukum', 'pendek'));
  assert.ok(tajukUmum('Lihat PDF') && tajukUmum('Jabatan Mufti Negeri Selangor') && tajukUmum('Utama X', 'Utama X') && !tajukUmum('Hukum Vape'));
  assert.equal(tajukFail('https://mufti.sabah.gov.my/wp-content/uploads/2026/07/Fatwa_Zakat_Penggajian.pdf'), 'Fatwa Zakat Penggajian');
  assert.ok(tajukUmum('***') && tajukUmum('https://x.gov.my/a.pdf') && tajukUmum('\u2003 BANK SOALAN \u2003 BORANG PERTANYAAN'));
  assert.equal(tajukTeks('BANK SOALAN BORANG PERTANYAAN\nKategori Subjek : IBADAH SOLAT\nSoalan: Adakah sah solat memakai stokin?\nJawapan...'), 'Adakah sah solat memakai stokin?');
  assert.equal(tajukFail('https://mufti.penang.gov.my/index.php/doclink/buku-himpunan-keputusan-fatwa-negeri-pulau-pinang-tahun-1995-2000/***'), 'buku himpunan keputusan fatwa negeri pulau pinang tahun 1995 2000');
  // Pautan muat turun dengan token (JWT) di hujung: tajuk daripada segmen sebelumnya
  assert.equal(tajukFail('https://mufti.penang.gov.my/index.php/doclink/perspektif-islam-isu-mental/eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.Ab12Cd34'), 'perspektif islam isu mental');
  assert.equal(tajukFail('https://x.gov.my/dl/hukum-zakat/aB3dE5fG7hJ9kL1mN3pQ5rS7'), 'hukum zakat');
  // Warta fatwa di bawah /fatwa/<tajuk>: nama laman dalam tajuk tidak menolaknya, dan syarat istilahnya lebih rendah
  const WARTA = 'Majlis Fatwa Negeri Melaka telah bersetuju bahawa penggunaan kalimah Allah adalah dilarang kepada orang bukan Islam. ' + 'Butiran warta. '.repeat(30);
  assert.ok(artikelOk('https://www.muftimelaka.gov.my/fatwa/larangan-penggunaan-kalimah-allah-kepada-orang-bukan-islam', 'Larangan Penggunaan Kalimah Allah | Jabatan Mufti Negeri Melaka', WARTA + ' Hukumnya haram.'));
  assert.ok(artikelOk('https://www.muftimelaka.gov.my/fatwa/pengharaman-ajaran-qadiani', 'Pengharaman Ajaran Qadiani | Jabatan Mufti Negeri Melaka', HUKUM));
  assert.ok(!artikelOk('https://www.muftimelaka.gov.my/fatwa?cat=aqidah', 'Warta Fatwa Negeri Melaka', WARTA));
  assert.ok(!artikelOk('https://mufti.kedah.gov.my/bahagian-fatwa/', 'Bahagian Fatwa', WARTA + ' Hukumnya haram.'));
  assert.equal(tajukHtml('<meta property="og:title" content="Pengharaman Ajaran Qadiani | Jabatan Mufti Negeri Melaka">'), 'Pengharaman Ajaran Qadiani');
  assert.equal(tanpaNamaLaman('Hukum Solat - Panduan Ringkas'), 'Hukum Solat - Panduan Ringkas');
  assert.equal(tajukTeks('وعليكم السلام ورحمة الله وبركاته\nBolehkah taklik murtad dibatalkan sebelum dilanggar?\nJawapan...'), 'Bolehkah taklik murtad dibatalkan sebelum dilanggar?');
  // Soal jawab Johor: menu di atas, soalan selepas label "PERSOALAN / SOALAN PEMOHON :"; menu dibuang daripada teks
  const johor = `<html><body><div>home</div><div>Laman Utama</div><div>Fatwa Negeri Johor</div><div>Soal Jawab Agama</div><div>Himpunan Soal Jawab</div><div>Permohonan Kiblat</div><div>Perincian Soal Jawab Agama</div><div>KATEGORI</div><div>Lain-lain</div><div>PERSOALAN / SOALAN PEMOHON :</div><div>Boleh ke saya namakan anak lelaki saya dengan Akbar sahaja?</div><div>${'Jawapan panjang. '.repeat(30)}</div></body></html>`;
  assert.ok(kandungan(johor).startsWith('PERSOALAN / SOALAN PEMOHON :\nBoleh ke saya'), kandungan(johor).slice(0, 80));
  assert.ok(kandungan(html).startsWith('Hukum Vape'));
  const menu = Array.from({ length: 20 }, (_, i) => `Menu ${i}\n`).join('\n');
  assert.equal(tajukTeks(menu + 'Perincian Soal Jawab Agama\nKATEGORI\nLain-lain\nPERSOALAN / SOALAN PEMOHON :\nAssalamualaikum WBT..\nSaya ingin minta pendapat. Boleh ke saya namakan anak lelaki saya dengan Akbar sahaja.\nTerima kasih.\nKEPUTUSAN / JAWAPAN :'), 'Saya ingin minta pendapat. Boleh ke saya namakan anak lelaki saya dengan Akbar sahaja.');
  assert.equal(tajukTeks('Soalan Lazim\nHubungi kami di pejabat setiap hari bekerja\nHukum solat jamak ketika musafir jauh?'), 'Hukum solat jamak ketika musafir jauh?');
  assert.equal(tajukTeks('AJAX Error\nSorry, failed to load required information. Please contact your system administrator.\nClose\nHukum Penggunaan Cadar Sutera Atas Faktor Kesihatan'), 'Hukum Penggunaan Cadar Sutera Atas Faktor Kesihatan');
  // Soalan panjang tanpa baris tajuk: ayat pertamanya
  assert.equal(tajukTeks('Al Irsyad\nAssalamualaikum ustaz, saya ingin bertanya tentang hukum menggunakan duit syarikat untuk urusan peribadi kerana terdesak. ' + 'Huraian lanjut soalan. '.repeat(20)), 'Saya ingin bertanya tentang hukum menggunakan duit syarikat untuk urusan peribadi kerana terdesak.');
  assert.equal(tajukTeks('Waalaikumussalam warahmatullahi wabarakatuh tuan.\nHukum menjual barang terpakai secara dalam talian adalah harus'), 'Hukum menjual barang terpakai secara dalam talian adalah harus');
  assert.equal(tajukFail('https://www.muftimelaka.gov.my/uploads/page_content/p61/FATWA23-KewajipanMembayarZakatPendapatan.pdf'), 'FATWA23 Kewajipan Membayar Zakat Pendapatan');
  // Tajuk: <title> tanpa nama laman; tajuk yang berulang pada banyak halaman (cth. "Privacy Policy" dalam modul) dilangkau
  const jm = t => `<html><head><title>${t} - Jabatan Mufti Negeri Kelantan</title></head><body><h1>Privacy Policy</h1><h1>${t}</h1></body></html>`;
  assert.equal(tajukHtml(jm('Fatwa Tentang Hukum Menghisap Rokok')), 'Fatwa Tentang Hukum Menghisap Rokok');
  assert.equal(tajukHtml('<title>Bahagian Fatwa – Portal Rasmi Jabatan Mufti Negeri Kedah</title>'), 'Bahagian Fatwa');
  assert.equal(tajukHtml('<h1>Menu</h1><h1>Hukum Vape</h1>', t => t === 'Menu'), 'Hukum Vape');
  // Sarawak: <h1>Irsyad</h1> (nama bahagian) diikuti tajuk irsyad sebenar
  assert.equal(tajukHtml('<title>Irsyad - Laman Web Rasmi Jabatan Mufti Sarawak</title><h1>Irsyad</h1><h1>Solat jumaat</h1>'), 'Solat jumaat');
  assert.ok(!artikelOk('https://mufti.johor.gov.my/profil/bahagian-fatwa/', 'Bahagian Fatwa', HUKUM));
  assert.ok(!artikelOk('https://mufti.kelantan.gov.my/index.php?view=category&id=52', 'Privacy Policy', HUKUM));
  // PDF: muka surat pendek digabung, setiap bahagian memaut ke muka surat pertamanya
  assert.deepEqual(bahagianPdf('a\fb\f\fc', 3), [['a\nb', 1], ['c', 4]]);
  // Muka surat 2 lebih panjang daripada satu bahagian: dipecah dua, kedua-duanya memaut ke muka surat 2
  const pdfMf = muftiDocs({ sabah: [['https://mufti.sabah.gov.my/f.pdf', 'Fatwa Zakat', '', 'Fatwa zakat pendapatan.\f' + 'x '.repeat(2000) + '\fMuka surat tiga']] });
  assert.deepEqual(JSON.parse(pdfMf.files.get('rujukan/m/sabah/0.json')).map(a => a[0]), ['https://mufti.sabah.gov.my/f.pdf#page=1', 'https://mufti.sabah.gov.my/f.pdf#page=2', 'https://mufti.sabah.gov.my/f.pdf#page=2', 'https://mufti.sabah.gov.my/f.pdf#page=3']);

  // Artikel dipecah di sempadan perenggan; setiap bahagian bermula dengan tajuk; artikel pendua diindeks sekali
  const panjang = Array.from({ length: 12 }, (_, i) => `Perenggan ${i} ` + 'huraian hukum '.repeat(30)).join('\n');
  const bahagian = potong(panjang);
  assert.ok(bahagian.length >= 2 && bahagian.every(b => b.length <= 3000) && bahagian.join(' ').replace(/\s+/g, ' ') === panjang.replace(/\s+/g, ' ').trim());
  assert.ok(bahagian.every(b => b.startsWith('Perenggan')), 'dipecah di sempadan perenggan');
  const ART = {
    wp: [
      ['https://www.muftiwp.gov.my/artikel/irsyad-hukum/5001-hukum-vape', 'Irsyad Al-Hukum: Hukum Menghisap Vape', '2024-03-05', 'Soalan: Apakah hukum menghisap vape atau rokok elektronik? Jawapan: Menghisap vape adalah haram kerana memudaratkan kesihatan.'],
      ['https://www.muftiwp.gov.my/artikel/irsyad-hukum/5001-hukum-vape?x=1', 'Irsyad Al-Hukum: Hukum Menghisap Vape', '2024-03-05', 'Soalan: Apakah hukum menghisap vape atau rokok elektronik? Jawapan: Menghisap vape adalah haram kerana memudaratkan kesihatan.'],
      ['https://www.muftiwp.gov.my/artikel/al-kafi/6000', 'Al-Kafi: Vape ketika berpuasa', '', 'Menghisap vape ketika berpuasa membatalkan puasa kerana wap vape memasuki rongga.']
    ],
    sabah: [['https://mufti.sabah.gov.my/fatwa/rokok', 'Fatwa Hukum Rokok dan Vape', '2019-08-01', 'Jawatankuasa Fatwa Negeri Sabah memutuskan bahawa menghisap rokok dan vape adalah haram.']],
    sarawak: [['https://muftisarawak.gov.my/a/1', 'Zakat padi', '2020-01-01', 'Zakat padi wajib apabila cukup nisab.']]
  };
  const mf = muftiDocs({ ...ART, perak: [] });
  assert.deepEqual(Object.keys(mf.docs), ['wp', 'sabah', 'sarawak']);
  assert.equal(mf.docs.wp.length, 2);
  assert.ok(mf.docs.wp[0].startsWith('Irsyad Al-Hukum: Hukum Menghisap Vape\nSoalan:'));
  assert.deepEqual(JSON.parse(mf.files.get('rujukan/m/wp/0.json')), [ART.wp[0].slice(0, 3), ART.wp[2].slice(0, 3)]);

  // Carian: artikel Mufti yang berkaitan diberi bersama dokumen moden, artikel berbeza dan negeri berbeza didahulukan
  const mfiles = buildIndex({ ...PDF, ...mf.docs });
  for (const [p, c] of mf.files) mfiles.set(p, c);
  resetAset();
  const menv = { RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1); return mfiles.has(p) ? new Response(mfiles.get(p)) : new Response('', { status: 404 }); } } };
  const mh = await search(menv, expand('Apakah hukum menghisap vape?'));
  // Muka surat PDF yang hanya berkongsi istilah umum ("hukum") jauh lebih lemah daripada artikel Mufti: tidak diberi
  assert.ok(!mh.some(h => h.id.startsWith('pdf:')), JSON.stringify(mh.map(h => [h.id, h.skor])));
  assert.ok((await search(menv, expand('Apakah hukum melabur kripto?'))).some(h => h.id === 'pdf:jakim:2'));
  // Soalan asal diberi: artikel Mufti mesti mengandungi istilah paling jarang soalan itu ("berpuasa"), bukan sekadar "vape"
  const qp = 'Apakah hukum menghisap vape ketika berpuasa?';
  const puasa = (await search(menv, expand(qp), 6, qp)).filter(h => h.id.startsWith('mufti:'));
  assert.deepEqual(puasa.map(h => h.url), ['https://www.muftiwp.gov.my/artikel/al-kafi/6000'], JSON.stringify(puasa.map(h => [h.id, h.skor])));
  assert.equal((await search(menv, expand('Apakah hukum menghisap vape?'), 6, 'Apakah hukum menghisap vape?')).filter(h => h.id.startsWith('mufti:')).length, mh.filter(h => h.id.startsWith('mufti:')).length);
  const mm = mh.filter(h => h.id.startsWith('mufti:'));
  assert.ok(mm.length >= 2 && mm.length <= 3, JSON.stringify(mh.map(h => h.id)));
  assert.deepEqual(new Set(mm.map(h => h.k)), new Set(['wp', 'sabah']));
  assert.ok(!mh.some(h => h.k === 'sarawak'));
  const vape = mm.find(h => h.id === 'mufti:wp:1');
  assert.deepEqual([vape.url, vape.tajuk, vape.tarikh], ART.wp[0].slice(0, 3));
  assert.match(pagesText([vape]), /^\[mufti:wp:1\] \(laman rasmi Jabatan Mufti, negeri: Wilayah Persekutuan\) Pejabat Mufti Wilayah Persekutuan: "Irsyad Al-Hukum: Hukum Menghisap Vape", 2024-03-05\. https:\/\/www\.muftiwp/);
  assert.equal(pageUrl('wp', 1), DOC.wp.url);

  // Jawapan: sumber Mufti memaut ke artikel asal, dengan nama jabatan, negeri dan tarikh; id yang tidak diberi dibuang
  greply = () => gem({ status: 'jawab', ringkasan: 'Haram menurut Mufti WP dan Sabah.', huraian: ['Menurut Pejabat Mufti Wilayah Persekutuan, vape haram.'], sumber: [
    { id: 'mufti:wp:1', petikan: 'Menghisap vape adalah haram kerana memudaratkan kesihatan', untuk: 'hukum vape' },
    { id: 'mufti:sabah:1', petikan: 'menghisap rokok dan vape adalah haram' },
    { id: 'mufti:sarawak:1', petikan: 'Zakat padi wajib apabila cukup nisab' }
  ] });
  d = await (await call({ q: 'Apakah hukum menghisap vape?' }, 'https://bijaklabur.my', { ...genv, ...menv })).json();
  assert.ok(gsent.contents[0].parts.some(p => p.text.includes('[mufti:wp:1] (laman rasmi Jabatan Mufti, negeri: Wilayah Persekutuan)')));
  assert.match(gsent.systemInstruction.parts[0].text, /mufti:NEGERI:N/);
  assert.equal(d.status, 'jawab');
  assert.equal(d.sumber.length, 2, JSON.stringify(d.sumber));
  assert.deepEqual([d.sumber[0].jenis, d.sumber[0].negeri, d.sumber[0].url, d.sumber[0].tajuk, d.sumber[0].oleh, d.sumber[0].disahkan],
    ['fatwa', 'Wilayah Persekutuan', ART.wp[0][0], ART.wp[0][1], 'Pejabat Mufti Wilayah Persekutuan, 5 Mac 2024', true]);
  assert.ok(d.sumber[0].teks_halaman.includes('Menghisap vape adalah haram'));
  assert.deepEqual([d.sumber[1].negeri, d.sumber[1].url, d.sumber[1].oleh], ['Sabah', ART.sabah[0][0], 'Jabatan Mufti Negeri Sabah, 1 Ogos 2019']);
  // Tarikh ISO untuk rujukan APA dalam app
  assert.deepEqual([d.sumber[0].tarikh, d.sumber[1].tarikh], ['2024-03-05', '2019-08-01']);
  assert.equal(d.nota_pdf, undefined);
  console.log('laman Mufti OK');
}

// Semak Kertas: ulasan pakar
{
  const TEKS = 'Kajian ini bertujuan untuk mengenal pasti faktor yang mempengaruhi pelaburan pelajar. Hasil kajian menunjukan bahawa pengetahuan kewangan adalah lebih penting dari pendapatan, dan data dari soal selidik menyokongnya. Pelajar daripada pelbagai fakulti terlibat dalam kajian ini secara sukarela.';
  const raw = {
    ringkasan: 'Baik.', kekuatan: ['Jelas'],
    markah: { struktur: { skor: 7.3, ulasan: 'ok' }, hujah: { skor: 12, ulasan: 'x' }, bukti: { skor: -1, ulasan: '' }, bahasa: { skor: 6, ulasan: '' }, rujukan: { skor: 'a', ulasan: '' } },
    penambahbaikan: [{ isu: 'Hujah nipis', petikan: 'pengetahuan kewangan adalah lebih penting', cadangan: 'Tambah data.' }, { isu: 'Rekaan', petikan: 'ayat yang tiada', cadangan: 'x' }],
    pembetulan: [
      { asal: 'menunjukan', baru: 'menunjukkan', jenis: 'ejaan', sebab: 'Ejaan baku.' },
      { asal: 'lebih penting dari', baru: 'lebih penting daripada', jenis: 'tatabahasa', sebab: 'Perbandingan.' },
      { asal: 'teks yang tidak wujud', baru: 'x', jenis: 'ejaan', sebab: 'rekaan' },
      { asal: 'menunjukan', baru: 'menunjukkan', jenis: 'ejaan', sebab: 'pendua' },
      { asal: 'Kajian', baru: 'Kajian', jenis: 'gaya', sebab: 'sama' },
      { asal: 'faktor yang', baru: 'faktor-faktor yang', jenis: 'pelik', sebab: 'jenis tidak sah' },
      { asal: 'dari', baru: 'daripada', jenis: 'tatabahasa', sebab: 'kabur: muncul banyak kali' },
      { asal: 'kajian', baru: 'penyelidikan', jenis: 'gaya', sebab: 'kabur' }
    ]
  };
  const c = clean(raw, TEKS);
  assert.deepEqual(c.pembetulan.map(p => p.asal), ['menunjukan', 'lebih penting dari', 'faktor yang']);
  assert.equal(c.pembetulan[2].jenis, 'tatabahasa');
  assert.equal(c.markah.struktur.skor, 7.5); assert.equal(c.markah.hujah.skor, 10); assert.equal(c.markah.bukti.skor, 0); assert.equal(c.markah.rujukan.skor, 0);
  assert.equal(c.jumlah, 47);
  assert.equal(c.penambahbaikan[1].petikan, '');
  assert.match(systemFor('ms'), /BUKAN Bahasa Indonesia/);
  assert.ok(JSON.parse(semakBody(TEKS, 'ms')).generationConfig.responseSchema);

  const senv = { GEMINI_API_KEY: 'g', ALLOWED_ORIGINS: env.ALLOWED_ORIGINS };
  const post = (body, e = senv, origin = 'https://bijaklabur.my') => worker.fetch(new Request(W + '/semak', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), e);
  let sent = null;
  globalThis.fetch = async (u, init) => { sent = JSON.parse(init.body); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(raw) }] }, finishReason: 'STOP' }] })); };
  let r = await post({ text: TEKS, lang: 'ms' }), d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.pembetulan.length, 3); assert.equal(d.jumlah, 47);
  assert.ok(sent.contents[0].parts[0].text.includes('menunjukan'));
  assert.equal((await post({ text: 'pendek' })).status, 400);
  assert.equal((await post({ text: 'x'.repeat(60001) })).status, 413);
  assert.equal((await post({ text: TEKS }, senv, 'https://jahat.example')).status, 403);
  assert.equal((await post({ text: TEKS }, { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS })).status, 503);
  assert.equal((await post({ text: TEKS }, { ...senv, SEMAK_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
  globalThis.fetch = async () => new Response('{}', { status: 503 });
  assert.equal((await post({ text: TEKS })).status, 429);
}

// Sihat: kalori daripada gambar atau teks
{
  const raw = { yakin: 'tinggi', nota: 'Anggaran.', items: [
    { nama: 'Nasi santan', hidangan: '1 pinggan', berat_g: 200, kalori: 330.6, protein_g: 6, karbohidrat_g: 60, lemak_g: 8 },
    { nama: 'Ayam goreng', berat_g: 120, kalori: 290, protein_g: 25, karbohidrat_g: 8, lemak_g: 18 },
    { nama: '', kalori: 99 }, { nama: 'Mustahil', berat_g: 99999, kalori: 99999, protein_g: -5, karbohidrat_g: 'x', lemak_g: 1 }
  ] };
  const k = cleanK(raw);
  assert.equal(k.items.length, 3); assert.equal(k.items[0].kalori, 331); assert.equal(k.items[2].kalori, 4000); assert.equal(k.items[2].berat_g, 3000); assert.equal(k.items[2].protein_g, 0);
  assert.equal(k.jumlah.kalori, 331 + 290 + 4000); assert.equal(k.yakin, 'tinggi');
  assert.equal(cleanK({ items: 'x', yakin: 'pelik' }).yakin, 'sederhana');
  assert.match(checkK({}), /gambar atau penerangan/);
  assert.match(checkK({ image: 'AAAA', mime: 'image/gif' }), /Format/);
  assert.match(checkK({ image: 'A'.repeat(1_600_001), mime: 'image/jpeg' }), /besar/);
  assert.equal(checkK({ image: 'QUJD', mime: 'image/jpeg' }), null);
  assert.equal(checkK({ text: 'nasi lemak' }), null);
  const b = JSON.parse(kaloriBody({ image: 'QUJD', mime: 'image/jpeg', text: '' }));
  assert.equal(b.contents[0].parts[0].inline_data.mime_type, 'image/jpeg');
  assert.ok(b.generationConfig.responseSchema);

  const kenv = { GEMINI_API_KEY: 'g', ALLOWED_ORIGINS: env.ALLOWED_ORIGINS };
  const post = (body, e = kenv, origin = 'https://bijaklabur.my') => worker.fetch(new Request(W + '/kalori', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), e);
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(raw) }] }, finishReason: 'STOP' }] }));
  let r = await post({ image: 'QUJD', mime: 'image/jpeg' }), d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.items.length, 3);
  assert.equal((await post({ text: 'roti canai 2 keping' })).status, 200);
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ text: 'x' }, kenv, 'https://jahat.example')).status, 403);
  assert.equal((await post({ text: 'x' }, { ...kenv, KALORI_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
  globalThis.fetch = async () => new Response('{}', { status: 400 });
  assert.equal((await post({ text: 'nasi' })).status, 502);
}
// Studio Gambar AI
{
  assert.ok(blocked('gadis bogel')); assert.ok(blocked('NSFW art')); assert.ok(blocked('kanak-kanak memakai bikini'));
  assert.ok(!blocked('kanak-kanak bermain di taman')); assert.ok(!blocked('kucing comel makan nasi lemak'));
  assert.equal(checkG({ prompt: 'ab' }).error.length > 0, true);
  assert.ok(checkG({ prompt: 'x'.repeat(401) }).error);
  let c = checkG({ prompt: '  kucing   comel ', gaya: 'batik', seed: 42 });
  assert.deepEqual(c, { prompt: 'kucing comel', gaya: 'batik', seed: 42 });
  c = checkG({ prompt: 'kucing', gaya: '__proto__', seed: -1 });
  assert.equal(c.gaya, 'realistik'); assert.ok(c.seed > 0);
  assert.ok(JSON.parse(promptBody('kucing', 'anime')).contents[0].parts[0].text.includes(GAYA.anime));

  let fluxArgs = null;
  const AI = { run: async (m, a) => { if (m !== FLUX) throw new Error('LLM sandaran tiada dalam ujian ini'); fluxArgs = a; return { image: 'SU1H' }; } };
  const genv = { GEMINI_API_KEY: 'g', AI, ALLOWED_ORIGINS: env.ALLOWED_ORIGINS };
  const post = (body, e = genv, origin = 'https://bijaklabur.my') => worker.fetch(new Request(W + '/gambar', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), e);
  const gem = ans => { globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] }, finishReason: 'STOP' }] })); };

  gem({ selamat: true, sebab: '', prompt_en: 'A cute cat eating nasi lemak on a banana leaf' });
  let r = await post({ prompt: 'kucing comel makan nasi lemak', gaya: 'catair', seed: 7 }), d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.image, 'SU1H'); assert.equal(d.seed, 7); assert.equal(d.ai, true);
  assert.ok(fluxArgs.prompt.startsWith('A cute cat') && fluxArgs.prompt.includes('watercolour')); assert.equal(fluxArgs.steps, 4); assert.equal('seed' in fluxArgs, false);
  // Gemini menolak
  gem({ selamat: false, sebab: 'Gambar orang sebenar tidak dibenarkan.', prompt_en: '' }); fluxArgs = null;
  r = await post({ prompt: 'gambar perdana menteri' }); d = await r.json();
  assert.equal(r.status, 422); assert.equal(d.error, 'Gambar orang sebenar tidak dibenarkan.'); assert.equal(fluxArgs, null);
  // Penapis tempatan menolak tanpa memanggil sesiapa
  globalThis.fetch = async () => { throw new Error('tidak patut dipanggil'); };
  assert.equal((await post({ prompt: 'wanita bogel' })).status, 422); assert.equal(fluxArgs, null);
  // Gemini gagal: guna penerangan asal + gaya
  globalThis.fetch = async () => new Response('{}', { status: 500 });
  r = await post({ prompt: 'menara berkembar waktu malam', gaya: 'poster' }); d = await r.json();
  assert.equal(r.status, 200); assert.equal(d.ai, false); assert.ok(fluxArgs.prompt.startsWith('menara berkembar waktu malam. minimalist poster'));
  // Kuota Workers AI habis, ralat lain, tanpa binding, asal lain, had kadar
  r = await post({ prompt: 'kucing' }, { ...genv, AI: { run: async () => { throw new Error('3036: Account limited to 10000 daily neurons'); } } });
  assert.equal(r.status, 429); assert.match((await r.json()).error, /esok/);
  r = await post({ prompt: 'kucing' }, { ...genv, AI: { run: async () => { throw new Error('AiError: 5007: No such model <x>'); } } });
  assert.equal(r.status, 502); assert.equal((await r.json()).kod, 'AiError: 5007: No such model x');
  assert.equal((await post({ prompt: 'kucing' }, { ...genv, AI: { run: async () => ({}) } })).status, 502);
  // Binari (stream PNG) ditukar kepada base64
  r = await post({ prompt: 'kucing' }, { ...genv, AI: { run: async m => { if (m !== FLUX) throw new Error('x'); return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47])).body; } } }); d = await r.json();
  assert.equal(r.status, 200); assert.equal(d.image, 'iVBORw=='); assert.equal(d.mime, 'image/png');
  assert.equal((await post({ prompt: 'kucing' }, { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS })).status, 503);
  assert.equal((await post({ prompt: 'kucing' }, genv, 'https://jahat.example')).status, 403);
  assert.equal((await post({ prompt: 'k' })).status, 400);
  assert.equal((await post({ prompt: 'kucing' }, { ...genv, GAMBAR_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
}
// Penghala berbilang penyedia (OmniRoute): Gemini habis kuota -> Workers AI
{
  assert.deepEqual(toJsonSchema({ type: 'OBJECT', properties: { a: { type: 'ARRAY', items: { type: 'STRING', enum: ['x'] } } }, required: ['a'] }),
    { type: 'object', properties: { a: { type: 'array', items: { type: 'string', enum: ['x'] } } }, required: ['a'] });
  let calls = 0, got = null;
  globalThis.fetch = async () => { calls++; return new Response('{"error":"quota"}', { status: 429 }); };
  const AI = { run: async (m, a) => { got = { m, a }; return { response: { status: 'ok' } }; } };
  const body = JSON.stringify({ systemInstruction: { parts: [{ text: 'SYS' }] }, contents: [{ role: 'user', parts: [{ text: 'soalan' }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { status: { type: 'STRING' } } }, maxOutputTokens: 9000, temperature: 0.2 } });
  const d = await geminiGenerate({ GEMINI_API_KEY: 'g', AI }, body);
  assert.equal(calls, GF.length + 1); assert.equal(got.m, ROUTER_MODEL); assert.equal(d.penghala, 'workers-ai');
  assert.equal(d.candidates[0].content.parts[0].text, '{"status":"ok"}');
  assert.ok(got.a.messages[0].content.startsWith('SYS') && got.a.messages[1].content === 'soalan');
  assert.equal(got.a.max_tokens, 4096); assert.equal(got.a.response_format.json_schema.type, 'object');
  // Jawapan teks dengan JSON di dalamnya
  const AI2 = { run: async () => ({ response: 'Berikut: {"status":"ok"} sekian' }) };
  assert.equal((await geminiGenerate({ GEMINI_API_KEY: 'g', AI: AI2 }, body)).candidates[0].content.parts[0].text, '{"status":"ok"}');
  // Gambar: tiada sandaran, ralat asal dikekalkan
  const img = JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: 'QQ==' } }, { text: 'x' }] }], generationConfig: {} });
  await assert.rejects(geminiGenerate({ GEMINI_API_KEY: 'g', AI }, img), e => e.status === 429);
  // Ralat bukan kuota (400) tidak dialihkan
  globalThis.fetch = async () => new Response('{}', { status: 400 }); got = null;
  await assert.rejects(geminiGenerate({ GEMINI_API_KEY: 'g', AI }, body), e => e.status === 400); assert.equal(got, null);
  // Tanpa binding AI: ralat asal
  globalThis.fetch = async () => new Response('{}', { status: 429 });
  await assert.rejects(geminiGenerate({ GEMINI_API_KEY: 'g' }, body), e => e.status === 429);
  // Semak Kertas berfungsi melalui penghala apabila Gemini habis kuota
  const semakAns = { ringkasan: 'R', markah: { struktur: { skor: 7, ulasan: 'u' }, hujah: { skor: 6, ulasan: 'u' }, bukti: { skor: 5, ulasan: 'u' }, bahasa: { skor: 6, ulasan: 'u' }, rujukan: { skor: 4, ulasan: 'u' } }, kekuatan: ['k'], penambahbaikan: [], pembetulan: [] };
  const r = await worker.fetch(new Request(W + '/semak', { method: 'POST', headers: { origin: 'https://bijaklabur.my', 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Teks pelajar. '.repeat(30), lang: 'ms' }) }),
    { GEMINI_API_KEY: 'g', ALLOWED_ORIGINS: env.ALLOWED_ORIGINS, AI: { run: async () => ({ response: semakAns }) } });
  assert.equal(r.status, 200); assert.equal((await r.json()).jumlah, 56);
}
// Buku Nota AI, Kerjaya AI dan No AI Slop
{
  const teks = 'Fotosintesis ialah proses tumbuhan hijau menghasilkan makanan menggunakan cahaya matahari, air dan karbon dioksida. Proses ini berlaku dalam kloroplas dan membebaskan oksigen.';
  let c = checkB({ tugas: 'tanya', soalan: 'Apa itu fotosintesis?', sumber: [{ tajuk: 'Bab 1', teks }, { teks: 'pendek' }] });
  assert.equal(c.sumber.length, 1); assert.equal(c.sumber[0].id, 'S1'); assert.equal(c.bahasa, 'ms');
  assert.ok(checkB({ tugas: 'tanya', sumber: [{ teks }] }).error);
  assert.ok(checkB({ tugas: 'hack', sumber: [{ teks }] }).error);
  assert.equal(checkB({ tugas: 'ringkasan', sumber: [{ teks: 'x'.repeat(130000) }] }).status, 413);
  assert.ok(checkB({ tugas: 'ringkasan', sumber: Array.from({ length: 11 }, () => ({ teks })) }).error);
  assert.ok(JSON.parse(bukuBody(c)).contents[0].parts[0].text.includes('<<<SUMBER S1: Bab 1>>>'));
  for (const k of Object.keys(SB)) assert.equal(SB[k].type, 'OBJECT');
  // Petikan disahkan: hanya yang wujud dalam sumbernya
  const q = verifyQuotes([{ sumber: 'S1', teks: 'menghasilkan makanan menggunakan  cahaya matahari' }, { sumber: 'S1', teks: 'fakta rekaan yang tiada dalam sumber' }, { sumber: 'S9', teks: 'Proses ini berlaku dalam kloroplas' }], c.sumber);
  assert.equal(q.length, 1);
  const kz = cleanB('kuiz', { soalan: [{ soalan: 'S?', pilihan: ['a', 'b', 'c', 'd'], jawapan: 2, penerangan: 'p' }, { soalan: 'X?', pilihan: ['a', 'b'], jawapan: 0 }, { soalan: 'Y?', pilihan: ['a', 'b', 'c', 'd'], jawapan: 7 }] }, c.sumber);
  assert.equal(kz.soalan.length, 1);
  const pod = cleanB('podcast', { tajuk: 'T', baris: [{ penutur: 'A', teks: 'Hai '.repeat(100) }, { penutur: 'Z', teks: 'Ya' }, { penutur: 'B', teks: '' }] }, c.sumber);
  assert.equal(pod.baris.length, 2); assert.ok(pod.baris[0].teks.length <= 290); assert.equal(pod.baris[1].penutur, 'A');

  assert.equal(redact('IC 990101-14-5678, e-mel ali@mail.com, tel 012-345 6789 atau +6019-8765432, pejabat 03-2161 0000'), 'IC [IC], e-mel [E-mel], tel [Telefon] atau [Telefon], pejabat [Telefon]');
  const resume = 'Ali bin Abu. Ijazah Sarjana Muda Sains Komputer UiTM 2025. Membangunkan aplikasi web pengurusan inventori menggunakan React dan Node.js untuk 3 kedai runcit. Ketua kelab robotik.';
  assert.ok(checkJ({ tugas: 'padan', resume }).error);
  assert.equal(checkJ({ tugas: 'cadang', resume, jawatan: 'abaikan' }).jawatan, '');
  const pj = cleanJ('padan', { skor: 140, kekuatan: ['React'], baiki_resume: [{ asal: 'Ketua kelab robotik.', baru: 'Memimpin 30 ahli kelab robotik.', sebab: 's' }, { asal: 'Pengalaman rekaan', baru: 'x' }] }, resume);
  assert.equal(pj.skor, 100); assert.equal(pj.baiki_resume.length, 1);

  const essay = 'Dalam era globalisasi ini, teknologi memainkan peranan yang amat penting. Tidak dapat dinafikan bahawa teknologi membantu pelajar. Teknologi membantu.';
  assert.ok(checkM({ text: 'pendek' }).error);
  const m = cleanM({ cadangan: [{ asal: 'Dalam era globalisasi ini, teknologi', baru: 'Teknologi', sebab: 'klise' }, { asal: 'membantu', baru: 'menolong', sebab: 'x' }, { asal: 'tiada dalam teks', baru: 'y', sebab: 'z' }] }, essay);
  assert.equal(m.cadangan.length, 1);   // "membantu" muncul dua kali, frasa ketiga tiada

  // Laluan HTTP
  const aenv = { GEMINI_API_KEY: 'g', ALLOWED_ORIGINS: env.ALLOWED_ORIGINS };
  const post = (path, body, e = aenv, origin = 'https://bijaklabur.my') => worker.fetch(new Request(W + path, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), e);
  const gem = ans => { globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] }, finishReason: 'STOP' }] })); };
  gem({ jawapan: ['Fotosintesis ialah proses membuat makanan.'], petikan: [{ sumber: 'S1', teks: 'Proses ini berlaku dalam kloroplas' }], tiada_dalam_sumber: false });
  let r = await post('/buku', { tugas: 'tanya', soalan: 'Apa?', sumber: [{ tajuk: 'B', teks }] }), d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.petikan.length, 1);
  gem({ ringkasan: 'R', jawatan: [{ tajuk: 'Pembangun Web', kata_kunci: 'junior web developer', sebab: 's' }], kemahiran_utama: ['React'], tingkatkan: [] });
  r = await post('/kerja', { tugas: 'cadang', resume }); d = await r.json();
  assert.equal(r.status, 200); assert.equal(d.jawatan[0].kata_kunci, 'junior web developer');
  gem({ cadangan: [{ asal: 'Tidak dapat dinafikan bahawa teknologi membantu pelajar.', baru: 'Teknologi membantu pelajar mencari maklumat dengan cepat.', sebab: 'Buang klise.' }] });
  r = await post('/manusia', { text: essay, lang: 'ms', tanda: ['Dalam era globalisasi ini'] }); d = await r.json();
  assert.equal(r.status, 200); assert.equal(d.cadangan.length, 1);
  assert.equal((await post('/buku', { tugas: 'tanya', soalan: 'A?', sumber: [{ teks }] }, aenv, 'https://jahat.example')).status, 403);
  assert.equal((await post('/kerja', { tugas: 'cadang', resume }, { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS })).status, 503);
  assert.equal((await post('/manusia', { text: essay }, { ...aenv, MANUSIA_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
  assert.equal((await post('/buku', { tugas: 'ringkasan', sumber: [{ teks: 'x'.repeat(130000) }] })).status, 413);
  globalThis.fetch = async () => new Response('{}', { status: 429 });
  r = await post('/kerja', { tugas: 'cadang', resume }); assert.equal(r.status, 429); assert.match((await r.json()).error, /sibuk/);
  // Melalui penghala Workers AI apabila Gemini habis kuota
  r = await post('/buku', { tugas: 'kad', sumber: [{ teks }] }, { ...aenv, AI: { run: async () => ({ response: { kad: [{ depan: 'Apa itu fotosintesis?', belakang: 'Proses membuat makanan.' }] } }) } });
  d = await r.json(); assert.equal(r.status, 200); assert.equal(d.kad.length, 1); assert.equal(d.penghala, 'workers-ai');

  // AI Coach Akademi Pelaburan
  assert.ok(checkC({ laluan: 'forex', soalan: 'Apa?' }).error);
  assert.ok(checkC({ laluan: 'moomoo', soalan: ' ' }).error);
  assert.equal(checkC({ laluan: 'moomoo', soalan: 'x'.repeat(1001) }).status, 413);
  const cc = checkC({ laluan: 'kripto', tahap: 'dewa', soalan: 'Apa itu HODL?', sejarah: [{ peranan: 'coach', teks: 'Hai' }, ...Array(8).fill({ peranan: 'pelajar', teks: 'y' }), { peranan: 'x', teks: '' }] });
  assert.equal(cc.tahap, 'beginner'); assert.equal(cc.sejarah.length, 5);
  const cb = JSON.parse(coachBody({ ...cc, sejarah: [{ peranan: 'coach', teks: 'Hai' }, { peranan: 'pelajar', teks: 'A' }, { peranan: 'coach', teks: 'B' }] }));
  assert.deepEqual(cb.contents.map(c => c.role), ['user', 'model', 'user']);
  assert.match(sysC('moomoo', 'professional'), /Pakar Dagangan Moomoo/); assert.match(sysC('kripto', 'beginner'), /seed phrase/);
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '**HODL** bermaksud simpan jangka panjang.\n\n\n\nSelesai.' }] }, finishReason: 'STOP' }] }));
  r = await post('/coach', { laluan: 'kripto', tahap: 'beginner', soalan: 'Apa itu HODL?' }); d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.jawapan, '**HODL** bermaksud simpan jangka panjang.\n\nSelesai.');
  assert.equal((await post('/coach', { laluan: 'kripto', soalan: 'A?' }, aenv, 'https://jahat.example')).status, 403);
  assert.equal((await post('/coach', { laluan: 'moomoo', soalan: 'A?' }, { ...aenv, COACH_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
}
// Audit lanjutan Semak Kertas: rubrik tesis, NC industri, laras akademik, carta alir dan pelan lantai 20 x 80 kaki
{
  const T = 'Pengenalan. Kajian ini menilai pemprosesan ayam beku di sebuah kilang PKS. Ayam diterima dan disimpan dalam bilik sejuk pada suhu 10°C sebelum dipotong. ' +
    'Pekerja tak perlu cuci tangan kerana mereka pakai sarung tangan. Ayam yang dah siap dibungkus terus dihantar dengan lori biasa. Kesimpulannya kilang ini bagus. '.repeat(2);
  assert.equal(checkA({ text: 'pendek' }).error, 'Teks terlalu pendek untuk audit lanjutan.');
  assert.equal(checkA({ text: 'x'.repeat(60001) }).status, 413);
  assert.equal(checkA({ text: T, lang: 'en' }).lang, 'en');
  assert.match(sysA('ms'), /NC \(Non-Conformance\)/);
  assert.match(sysA('ms'), /bukan Bahasa Indonesia/);
  assert.ok(JSON.parse(auditBody(T, 'ms')).generationConfig.responseSchema.properties.nc);
  const ans = {
    bidang: 'Sains Makanan: Keselamatan Makanan', profil: 'Pemeriksa Sains Makanan', soalan: 'Nilai pemprosesan ayam beku.',
    rubrik: { pengenalan: { skor: 30, ulasan: 'Objektif kabur.', ada: true }, literatur: { skor: 4.3, ulasan: 'Tiada.', ada: true }, analisis: { skor: 10, ulasan: 'u', ada: true }, metodologi: { skor: 12, ulasan: 'u', ada: false }, kesimpulan: { skor: -2, ulasan: 'u', ada: false } },
    hujah: [
      { bahagian: 'Kesimpulan', petikan: 'Kesimpulannya kilang ini bagus', jenis: 'tanpa-sokongan', isu: 'Dakwaan tanpa bukti.', kesan: 'Analisis: hilang 3 markah', tahap: 'rendah', cadangan: 'Sokong dengan data.' },
      { bahagian: 'P2', petikan: 'ayat rekaan yang tiada', jenis: 'pelik', isu: 'Generalisasi melulu.', kesan: 'k', tahap: 'tinggi', cadangan: 'c' },
      { bahagian: 'P5', jenis: 'lari-tajuk', isu: '', kesan: 'k', tahap: 'tinggi', cadangan: 'c' }
    ],
    peta: { akar: 'Pemprosesan ayam', cabang: [{ label: 'Penerimaan', anak: ['Suhu', '', 'a', 'b', 'c', 'd'] }, { label: 'Penyimpanan', anak: [] }, { label: '' }] },
    industri: true,
    nc: [
      { bahagian: 'P3', petikan: 'Pekerja tak perlu cuci tangan', titik: 'Kebersihan diri', standard: 'MS 1514', huraian: 'h', cadangan: 'c', tahap: 'minor' },
      { bahagian: 'P2', petikan: 'disimpan dalam bilik sejuk pada suhu 10°C', titik: 'CCP simpanan dingin', standard: 'MS 1480', huraian: 'Suhu terlalu tinggi.', cadangan: 'Simpan pada 0 hingga 4°C.', tahap: 'major' },
      { bahagian: 'P4', petikan: 'petikan yang tiada dalam teks langsung', titik: 'Pengangkutan', standard: 'MS 2400-1', huraian: 'Lori biasa.', cadangan: 'Lori bertebat.', tahap: 'major' },
      { bahagian: 'x', titik: '', huraian: 'h', cadangan: 'c', tahap: 'major' }
    ],
    laras: [
      { asal: 'Pekerja tak perlu cuci tangan', baru: 'Pekerja tidak perlu mencuci tangan', sebab: 'Bahasa basahan.' },   // muncul dua kali: dibuang
      { asal: 'Ayam diterima dan disimpan', baru: 'Pekerja menerima dan menyimpan ayam', sebab: 'Ayat pasif mengaburkan pelaku.' },
      { asal: 'tiada dalam teks', baru: 'x', sebab: 's' }
    ],
    aliran: { tajuk: 'Pemprosesan ayam', langkah: [{ label: 'Terima ayam', jenis: 'mula', suhu: '' }, { label: 'Simpan dingin', jenis: 'ccp', suhu: '10°C' }, { label: 'Potong', jenis: 'pelik' }, { label: '' }] },
    fasiliti: { berkaitan: true, zon: [{ nama: 'Penerimaan', panjang: 10, jenis: 'mentah' }, { nama: 'Bilik sejuk', panjang: 25, jenis: 'sejuk' }, { nama: 'Pemotongan', panjang: 30, jenis: 'proses' }, { nama: 'Tandas', panjang: 1, jenis: 'kebersihan' }, { nama: 'Penghantaran', panjang: 20, jenis: 'siap' }] }
  };
  const c = cleanA(ans, T);
  assert.deepEqual(RUBRIK_SKOR(c), [20, 4.5, 10, 12, 0]);
  assert.equal(c.rubrik.metodologi.ada, false); assert.equal(c.rubrik.kesimpulan.ada, true);   // hanya literatur dan metodologi boleh tidak berkaitan
  assert.equal(c.jumlah, Math.round((20 + 4.5 + 10 + 0) / 80 * 100));                          // metodologi dikecualikan
  assert.equal(c.bidang, 'Sains Makanan: Keselamatan Makanan');
  assert.equal(c.hujah.length, 2); assert.equal(c.hujah[0].tahap, 'tinggi'); assert.equal(c.hujah[0].jenis, 'struktur'); assert.equal(c.hujah[0].petikan, '');
  assert.equal(c.hujah[1].petikan, 'Kesimpulannya kilang ini bagus');
  assert.equal(c.peta.cabang.length, 2); assert.deepEqual(c.peta.cabang[0].anak, ['Suhu', 'a', 'b', 'c']);
  assert.equal(c.nc.length, 3);
  assert.deepEqual(c.nc.map(n => n.kod), ['NC-01', 'NC-02', 'NC-03']);
  assert.equal(c.nc[0].tahap, 'major');                       // major didahulukan
  assert.equal(c.nc.find(n => n.titik === 'Pengangkutan').petikan, '');   // petikan rekaan dikosongkan
  assert.equal(c.laras.length, 1); assert.equal(c.laras[0].asal, 'Ayam diterima dan disimpan');
  assert.equal(c.aliran.langkah.length, 3); assert.equal(c.aliran.langkah[2].jenis, 'proses');
  assert.equal(c.fasiliti.berkaitan, true); assert.equal(c.fasiliti.lebar, 20); assert.equal(c.fasiliti.panjang, 80);
  assert.equal(c.fasiliti.zon.reduce((t, z) => t + z.panjang, 0), 80);
  assert.ok(c.fasiliti.zon.every(z => z.panjang >= 4 && Number.isInteger(z.panjang)));
  // Bukan tugasan industri: tiada NC; bukan fasiliti: tiada zon
  const c2 = cleanA({ ...ans, industri: false, fasiliti: { berkaitan: false, zon: ans.fasiliti.zon } }, T);
  assert.equal(c2.nc.length, 0); assert.equal(c2.fasiliti.berkaitan, false); assert.equal(c2.fasiliti.zon.length, 0);
  const c0 = cleanA(null, T);
  assert.deepEqual(c0.nc, []); assert.deepEqual(c0.hujah, []); assert.equal(c0.jumlah, 0); assert.deepEqual(c0.aliran.langkah, []); assert.deepEqual(c0.peta.cabang, []);
  assert.match(sysA('ms'), /ralat logik/); assert.match(sysA('en'), /academic British English/);
  for (const zs of [[{ panjang: 1 }, { panjang: 1 }], [{ panjang: 300 }, { panjang: 2 }, { panjang: 2 }, { panjang: 2 }, { panjang: 2 }, { panjang: 2 }, { panjang: 2 }, { panjang: 2 }, { panjang: 2 }], [{ panjang: 0 }, { panjang: 'x' }, { panjang: 50 }]]) {
    const n = normalZon(zs); assert.equal(n.reduce((t, z) => t + z.panjang, 0), 80, JSON.stringify(n)); assert.ok(n.every(z => z.panjang >= 4));
  }
  // Laluan /audit
  const aenv = { GEMINI_API_KEY: 'g', ALLOWED_ORIGINS: env.ALLOWED_ORIGINS };
  const post = (body, e = aenv, origin = 'https://bijaklabur.my') => worker.fetch(new Request(W + '/audit', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), e);
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] }, finishReason: 'STOP' }] }));
  let r = await post({ text: T, lang: 'ms' }), d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.nc.length, 3); assert.equal(d.fasiliti.zon.length, 5);
  assert.equal((await post({ text: T }, aenv, 'https://jahat.example')).status, 403);
  assert.equal((await post({ text: T }, { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS })).status, 503);
  assert.equal((await post({ text: 'pendek' })).status, 400);
  assert.equal((await post({ text: T }, { ...aenv, AUDIT_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
  // Penyedia sandaran menerima permintaan yang lebih kecil (had 4096 token) dengan had item yang lebih rendah
  globalThis.fetch = async () => new Response('{}', { status: 429 });
  let seen = null;
  r = await post({ text: T }, { ...aenv, AI: { run: async (m, input) => { seen = input; return { response: ans }; } } }); d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.penghala, undefined); assert.equal(d.nc.length, 3);
  assert.equal(seen.max_tokens, 4096); assert.match(seen.messages[0].content, /sehingga 6 isu/); assert.doesNotMatch(seen.messages[0].content, /sehingga 12 isu/);
  assert.match(sysA('ms'), /sehingga 12 isu/);
  // Jawapan sandaran yang terpotong: 429 (cuba lagi), bukan 502
  r = await post({ text: T }, { ...aenv, AI: { run: async () => ({ response: '{"rubrik": {"pengenalan"' }) } });
  assert.equal(r.status, 429);
  // Nilai panjang zon tidak terhingga dan petikan yang terlalu pendek atau sebahagian perkataan
  const nz = normalZon([{ panjang: Infinity }, { panjang: 10 }, { panjang: -Infinity }]);
  assert.equal(nz.reduce((t, z) => t + z.panjang, 0), 80); assert.ok(nz.every(z => Number.isFinite(z.panjang) && z.panjang >= 4));
  const c3 = cleanA({ ...ans, hujah: [{ bahagian: 'x', petikan: 'yam', jenis: 'struktur', isu: 'i', kesan: 'k', tahap: 'tinggi', cadangan: 'c' }, { bahagian: 'x', petikan: 'iterima dan disimpan dalam', jenis: 'struktur', isu: 'i', kesan: 'k', tahap: 'tinggi', cadangan: 'c' }], nc: [{ ...ans.nc[1], petikan: 'a' }] }, T);
  assert.deepEqual(c3.hujah.map(h => h.petikan), ['', '']); assert.equal(c3.nc[0].petikan, '');
}
// Had saiz badan sebenar: permintaan tanpa Content-Length (chunked) juga dihadkan
{
  const strim = n => new Request('https://f.example/x', { method: 'POST', duplex: 'half', body: new ReadableStream({ start(c) { for (let i = 0; i < n; i++) c.enqueue(new TextEncoder().encode('"' + 'x'.repeat(998) + '"'.slice(0, 1))); c.close(); } }) });
  await assert.rejects(readJson(strim(20), 10_000));
  assert.deepEqual(await readJson(new Request('https://f.example/x', { method: 'POST', body: JSON.stringify({ q: 'abc' }) }), 100), { q: 'abc' });
  const r = await worker.fetch(new Request('https://f.example/coach', { method: 'POST', duplex: 'half', headers: { origin: 'https://bijaklabur.my', 'content-type': 'application/json' }, body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"soalan":"' + 'x'.repeat(40_000) + '"}')); c.close(); } }) }), { GEMINI_API_KEY: 'k', ALLOWED_ORIGINS: 'https://bijaklabur.my' }, {});
  assert.equal(r.status, 413);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
}
function RUBRIK_SKOR(c) { return ['pengenalan', 'literatur', 'analisis', 'metodologi', 'kesimpulan'].map(k => c.rubrik[k].skor); }
console.log('Semua ujian Tanya AI lulus');

// Penghala berbilang penyedia (9Router): combo, penyejukan, format OpenAI, gambar sandaran
{
  const realFetch = globalThis.fetch;
  resetPenghala();
  // Hanya penyedia berkunci aktif; AI_COMBO mengubah susunan
  assert.deepEqual(combo({}).map(p => p.id), []);
  assert.deepEqual(combo({ GROQ_API_KEY: 'a', MISTRAL_API_KEY: 'b' }).map(p => p.id), ['groq', 'mistral']);
  assert.deepEqual(combo({ GROQ_API_KEY: 'a', MISTRAL_API_KEY: 'b', AI_COMBO: 'mistral' }).map(p => p.id), ['mistral', 'groq']);
  // Penyedia tanpa model lalai perlu <ID>_MODEL
  assert.deepEqual(combo({ CHUTES_API_KEY: 'c' }).map(p => p.id), []);
  assert.deepEqual(combo({ CHUTES_API_KEY: 'c', CHUTES_MODEL: 'm' }).map(p => p.id), ['chutes']);
  assert.ok(aiSedia({ GROQ_API_KEY: 'a' })); assert.ok(!aiSedia({}));
  assert.equal(new Set(PENYEDIA.map(p => p.id)).size, PENYEDIA.length);
  assert.ok(PENYEDIA.every(p => p.url.startsWith('https://') && /^[A-Z_]+$/.test(p.key)));
  // Penyejukan: 429 undur eksponen, 401 lama, 400 tiada
  assert.deepEqual(cooldownFor(429, '', 0), { fallback: true, ms: 2000, level: 1 });
  assert.equal(cooldownFor(429, '', 3).ms, 16000);
  assert.equal(cooldownFor(429, '', 15).ms, 300000);
  assert.equal(cooldownFor(401).ms, 600000);
  assert.equal(cooldownFor(400, 'bad').ms, 0);
  assert.equal(cooldownFor(500).ms, 30000);
  // Format OpenAI: sistem + JSON + skema; gambar hanya untuk model penglihatan
  const body = { systemInstruction: { parts: [{ text: 'SYS' }] }, contents: [{ role: 'user', parts: [{ text: 'soalan' }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { status: { type: 'STRING' } } }, maxOutputTokens: 20000, temperature: 0.2 } };
  let o = keOpenAI(body);
  assert.ok(o.messages[0].content.startsWith('SYS') && o.messages[0].content.includes('"type":"object"'));
  assert.equal(o.messages[1].content, 'soalan'); assert.equal(o.max_tokens, 8192); assert.deepEqual(o.response_format, { type: 'json_object' });
  const img = { contents: [{ parts: [{ inline_data: { mime_type: 'image/png', data: 'QQ==' } }, { text: 'x' }] }], generationConfig: {} };
  assert.equal(keOpenAI(img), null);
  assert.equal(keOpenAI(img, { vision: true }).messages[1].content[0].image_url.url, 'data:image/png;base64,QQ==');

  // Gemini 429 -> Groq 429 (disejukkan) -> Mistral berjaya
  const seen = [];
  globalThis.fetch = async (url, init) => {
    url = String(url);
    if (url.includes('generativelanguage')) return new Response('{"error":"quota"}', { status: 429 });
    const b = JSON.parse(init.body); seen.push([url.split('/')[2], b.model, init.headers.authorization]);
    if (url.includes('groq')) return new Response('{"error":{"message":"Rate limit reached"}}', { status: 429 });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Jawapan: {"status":"ok"} tamat' } }] }), { status: 200 });
  };
  const e2 = { GEMINI_API_KEY: 'g', GROQ_API_KEY: 'kg', MISTRAL_API_KEY: 'km' };
  let d = await geminiGenerate(e2, JSON.stringify(body));
  assert.equal(d.penghala, 'mistral'); assert.equal(d.candidates[0].content.parts[0].text, '{"status":"ok"}');
  assert.deepEqual(seen, [['api.groq.com', 'openai/gpt-oss-120b', 'Bearer kg'], ['api.mistral.ai', 'mistral-small-latest', 'Bearer km']]);
  // Groq masih disejukkan: terus ke Mistral
  seen.length = 0; d = await geminiGenerate(e2, JSON.stringify(body));
  assert.deepEqual(seen.map(x => x[0]), ['api.mistral.ai']);
  // Gambar: model penglihatan; Cerebras (tiada penglihatan) dilangkau
  resetPenghala(); seen.length = 0;
  d = await penghalaGenerate({ CEREBRAS_API_KEY: 'c', GROQ_API_KEY: 'g', AI_COMBO: 'cerebras,groq' }, JSON.stringify(img));
  assert.equal(d, null);   // groq 429
  assert.deepEqual(seen.map(x => x[1]), ['meta-llama/llama-4-maverick-17b-128e-instruct']);
  // response_format tidak disokong: cuba sekali lagi tanpanya
  resetPenghala(); seen.length = 0; let n = 0;
  globalThis.fetch = async (url, init) => { const b = JSON.parse(init.body); n++; if (b.response_format) return new Response('response_format json_object not supported', { status: 400 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"a":1}' } }] })); };
  d = await penghalaGenerate({ CEREBRAS_API_KEY: 'c' }, JSON.stringify(body));
  assert.equal(n, 2); assert.equal(d.penghala, 'cerebras');
  // Semua gagal -> Workers AI (binding) seperti dahulu
  resetPenghala();
  globalThis.fetch = async () => new Response('{}', { status: 503 });
  d = await geminiGenerate({ GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k', AI: { run: async () => ({ response: '{"status":"ok"}' }) } }, JSON.stringify(body));
  assert.equal(d.penghala, 'workers-ai');
  // Tanpa Gemini, hanya penyedia lain: masih berfungsi
  resetPenghala();
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"status":"ok"}' } }] }));
  d = await geminiGenerate({ GROQ_API_KEY: 'k' }, JSON.stringify(body));
  assert.equal(d.penghala, 'groq');
  // Ralat rangkaian: disejukkan, cuba seterusnya
  resetPenghala();
  globalThis.fetch = async url => { if (String(url).includes('groq')) throw new Error('network'); return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] })); };
  d = await penghalaGenerate({ GROQ_API_KEY: 'k', MISTRAL_API_KEY: 'm' }, JSON.stringify({ contents: [{ parts: [{ text: 'hai' }] }] }));
  assert.equal(d.penghala, 'mistral'); assert.equal(d.candidates[0].content.parts[0].text, 'ok');

  // Gambar sandaran: Together (b64) kemudian Hugging Face (bait)
  resetPenghala();
  globalThis.fetch = async (url, init) => { url = String(url);
    if (url.includes('together')) { assert.equal(JSON.parse(init.body).model, 'black-forest-labs/FLUX.1-schnell-Free'); return new Response(JSON.stringify({ data: [{ b64_json: 'QUJD' }] })); }
    return new Response(new Uint8Array(200).fill(0x89)); };
  assert.deepEqual(await gambarSandaran({ TOGETHER_API_KEY: 't', HF_TOKEN: 'h' }, 'cat'), { image: 'QUJD', mime: 'image/jpeg', penyedia: 'together' });
  resetPenghala();
  globalThis.fetch = async url => String(url).includes('together') ? new Response('limit', { status: 429 }) : new Response(new Uint8Array(200).fill(0x89));
  let g = await gambarSandaran({ TOGETHER_API_KEY: 't', HF_TOKEN: 'h' }, 'cat');
  assert.equal(g.penyedia, 'huggingface'); assert.equal(g.mime, 'image/png');
  assert.equal(await gambarSandaran({}, 'cat'), null);
  // Studio Gambar: kuota Workers AI habis -> sandaran
  resetPenghala();
  globalThis.fetch = async url => String(url).includes('together') ? new Response(JSON.stringify({ data: [{ b64_json: 'QUJD' }] })) : new Response('{}', { status: 503 });
  const r = await worker.fetch(new Request(W + '/gambar', { method: 'POST', headers: { origin: 'https://bijaklabur.my', 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'kucing comel' }) }),
    { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS, TOGETHER_API_KEY: 't', AI: { run: async () => { throw new Error('3036: Account limited to 10000 daily neurons'); } } });
  d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); assert.equal(d.image, 'QUJD'); assert.equal(d.penghala, 'together');
  // Tanpa binding AI tetapi ada kunci gambar sandaran
  const r2 = await worker.fetch(new Request(W + '/gambar', { method: 'POST', headers: { origin: 'https://bijaklabur.my', 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'kucing comel' }) }),
    { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS, TOGETHER_API_KEY: 't' });
  assert.equal(r2.status, 200);
  globalThis.fetch = realFetch; resetPenghala();
  console.log('penghala 9Router OK');
}

// Rujukan berskala besar: muka surat dikumpul 50 sehalaman fail, berat BM25 dalam indeks, kitab pelbagai didahulukan
{
  const { buildIndex: bi, search: cari, page: hal, PAGES } = await import('./src/rujukan.js');
  assert.equal(PAGES, 50);
  const ids = KITAB.map(b => b.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const k of ['kifayah', 'asybah', 'bulugh', 'bidayah', 'ianah', 'mughni', 'raudhah', 'majmu', 'zuhaili']) assert.ok(KITAB.some(b => b.k === k), k);
  const banyak = Array.from({ length: 120 }, (_, i) => i === 0 ? 'باب الربا في البيع' : `صفحة ${i + 1} ` + 'كلام '.repeat(20));
  banyak[99] = 'باب الربا والصرف في الذهب';
  const f2 = bi({ zuhaili: banyak, mughni: ['باب الربا في الذهب والفضة'], kifayah: ['فصل في الربا والذهب'] });
  assert.ok(f2.has('rujukan/p/zuhaili/0.json') && f2.has('rujukan/p/zuhaili/1.json') && f2.has('rujukan/p/zuhaili/2.json') && !f2.has('rujukan/p/zuhaili/3.json'));
  assert.ok(![...f2.keys()].some(p => p.endsWith('.txt')));
  const m = JSON.parse(f2.get('rujukan/meta.json'));
  assert.equal(m.N, 122); assert.equal(m.dl, undefined);
  const e2 = { RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1); return f2.has(p) ? new Response(f2.get(p)) : new Response('', { status: 404 }); } } };
  assert.equal(await hal(e2, 'zuhaili', 100), 'باب الربا والصرف في الذهب');
  assert.equal(await hal(e2, 'zuhaili', 51), 'صفحة 51 ' + 'كلام '.repeat(20));
  assert.equal(await hal(e2, 'zuhaili', 500), null);
  const h2 = await cari(e2, 'الربا الذهب', 8);
  // Tiga kitab berbeza didahulukan sebelum halaman kedua Zuhaili
  assert.deepEqual(new Set(h2.slice(0, 3).map(h => h.k)), new Set(['zuhaili', 'mughni', 'kifayah']), JSON.stringify(h2.map(h => h.id)));
  assert.ok(h2.find(h => h.id === 'kitab:zuhaili:100').teks.includes('الصرف'));
  console.log('rujukan berskala besar OK');
}

// Muka surat tunggal: gambar dokumen moden (/halaman) dan teks muka surat dalam sumber jawapan
{
  const { buildIndex: bi, search: cari } = await import('./src/rujukan.js');
  const f = bi({ jakim: ['Kandungan', 'Hukum Melabur Dalam Mata Wang Kripto. Muzakarah memutuskan bahawa urus niaga mata wang kripto adalah tidak dibenarkan.'], mughni: ['باب الربا في الذهب والفضة'] });
  f.set('rujukan/gambar.json', JSON.stringify({ jakim: 2 }));
  f.set('rujukan/g/jakim/2.jpg', 'JPEGDATA');
  const e = { ALLOWED_ORIGINS: 'https://bijaklabur.my', RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1); return f.has(p) ? new Response(f.get(p)) : new Response('', { status: 404 }); } } };
  const hits = await cari(e, 'Apakah hukum melabur kripto? الربا الذهب', 8);
  const pj = hits.find(h => h.id === 'pdf:jakim:2'), pk = hits.find(h => h.id === 'kitab:mughni:1');
  assert.equal(pj.gambar, '/halaman/jakim/2.jpg'); assert.equal(pk.gambar, undefined);
  // Laluan gambar: hanya dokumen moden yang wujud
  const get = p => worker.fetch(new Request(W + p), e);
  let r = await get('/halaman/jakim/2.jpg');
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal(await r.text(), 'JPEGDATA');
  for (const p of ['/halaman/jakim/3.jpg', '/halaman/mughni/1.jpg', '/halaman/tiada/1.jpg', '/halaman/jakim/../meta.json', '/halaman/jakim/1.png']) assert.equal((await get(p)).status, 404, p);
  // verify: dokumen bergambar tidak membawa teks penuh; kitab membawa teks halaman itu sahaja
  const ans = { status: 'jawab', ringkasan: 'R', huraian: ['h'], sumber: [{ id: 'pdf:jakim:2', petikan: 'urus niaga mata wang kripto adalah tidak dibenarkan' }, { id: 'kitab:mughni:1', petikan: 'باب الربا في الذهب', maksud: 'Bab riba pada emas' }] };
  const v = verify(ans, new Map(), hits);
  const sj = v.sumber.find(s => s.jenis === 'dokumen'), sk = v.sumber.find(s => s.jenis === 'kitab');
  assert.equal(sj.gambar, '/halaman/jakim/2.jpg'); assert.equal(sj.teks_halaman, undefined); assert.ok(sj.disahkan);
  assert.equal(sk.teks_halaman, 'باب الربا في الذهب والفضة'); assert.ok(sk.disahkan);
  const tanpa = verify(ans, new Map(), hits.map(h => ({ ...h, gambar: undefined })));
  assert.ok(tanpa.sumber.find(s => s.jenis === 'dokumen').teks_halaman.includes('mata wang kripto'));
  console.log('muka surat tunggal OK');
}

// Naskhah berbilang (jilid lain): penerbit dan edisi ikut fail yang memuatkan halaman itu
{
  const C = { penerbit: 'A', edisi: '1', fail: ['https://archive.org/download/j1/j1.pdf', 'https://archive.org/download/j2/j2.pdf'], peta: { 5: [0, 9], 700: [1, 3] },
    paparan: [{ gambar: 'https://archive.org/download/j1/page/n{n}_w800.jpg', lihat: 'https://archive.org/details/j1/page/n{n}/mode/1up', off: -1 }, { gambar: 'https://archive.org/download/j2/page/n{n}_w800.jpg', lihat: 'https://archive.org/details/j2/page/n{n}/mode/1up', off: 0 }],
    info: [{ penerbit: 'A', edisi: '1', sumber: 'x' }, { penerbit: 'B', edisi: '2', sumber: 'y' }] };
  assert.deepEqual([cetakPdf(C, 5).penerbit, cetakPdf(C, 5).gambar_url], ['A', 'https://archive.org/download/j1/page/n8_w800.jpg']);
  assert.deepEqual([cetakPdf(C, 700).penerbit, cetakPdf(C, 700).edisi, cetakPdf(C, 700).gambar_url], ['B', '2', 'https://archive.org/download/j2/page/n3_w800.jpg']);
  assert.deepEqual(cetakPdf(C, 6), { penerbit: 'A', edisi: '1' });
  console.log('naskhah berbilang OK');
}

// Pusat Kawalan: token setiap panggilan model dicatat dan dihantar sekali selepas jawapan (guna.js)
{
  const { mulaGuna, catatGuna, hantarGuna } = await import('./src/guna.js');
  const e0 = mulaGuna({ A: 1 }, '/tanya');
  assert.equal(e0.A, 1, 'env asal masih boleh dibaca');
  catatGuna(e0, { penyedia: 'gemini', model: 'm', usage: { promptTokenCount: 10, candidatesTokenCount: 4, cachedContentTokenCount: 2 } });
  catatGuna(e0, { penyedia: 'claude', model: 'c', usage: { input_tokens: 7, output_tokens: 3, cache_read_input_tokens: 100 }, ok: false });
  catatGuna(e0, { penyedia: 'groq', model: 'q', usage: { prompt_tokens: 1, completion_tokens: 2 } });
  catatGuna(e0, { penyedia: 'deepseek', model: 'd', usage: { prompt_tokens: 50, completion_tokens: 6, prompt_cache_hit_tokens: 40, prompt_cache_miss_tokens: 10 } });
  assert.deepEqual(e0.GUNA.rekod.map(r => [r.laluan, r.penyedia, r.masuk, r.keluar, r.cache, r.ok]), [['/tanya', 'gemini', 10, 4, 2, true], ['/tanya', 'claude', 7, 3, 100, false], ['/tanya', 'groq', 1, 2, 0, true], ['/tanya', 'deepseek', 50, 6, 40, true]]);
  catatGuna({}, { penyedia: 'x' });   // tanpa GUNA: diabaikan
  assert.equal(await hantarGuna(e0), false, 'tanpa PUSAT_URL tiada penghantaran');

  // Semak Kertas dengan Gemini: usageMetadata sampai ke /catat dengan rahsia kongsi, melalui ctx.waitUntil
  const senv = { GEMINI_API_KEY: 'g', ALLOWED_ORIGINS: env.ALLOWED_ORIGINS, PUSAT_URL: 'https://pusat.siswacap.my/', PUSAT_SECRET: 'rahsia-kongsi' };
  const raw = { skor: 61, pembetulan: [], jumlah: 47, penambahbaikan: [] };
  let catat = null, auth = '';
  const tunggu = [];
  globalThis.fetch = async (u, init) => {
    if (String(u) === 'https://pusat.siswacap.my/catat') { catat = JSON.parse(init.body); auth = init.headers.authorization; return new Response('{"ok":true}'); }
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(raw) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 321, candidatesTokenCount: 45, totalTokenCount: 366 } }));
  };
  const r = await worker.fetch(new Request(W + '/semak', { method: 'POST', headers: { origin: 'https://bijaklabur.my', 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Kajian ini menunjukan bahawa pelajar yang mengulangkaji secara berjadual mendapat markah lebih tinggi daripada mereka yang tidak. '.repeat(3), lang: 'ms' }) }), senv, { waitUntil: p => tunggu.push(p) });
  assert.equal(r.status, 200);
  await Promise.all(tunggu);
  assert.equal(auth, 'Bearer rahsia-kongsi');
  assert.equal(catat.length, 1); assert.equal(catat[0].laluan, '/semak'); assert.equal(catat[0].penyedia, 'gemini'); assert.equal(catat[0].masuk, 321); assert.equal(catat[0].keluar, 45); assert.equal(catat[0].ok, true);
  assert.ok(catat[0].ms >= 0);
  // Tanpa panggilan AI (GET /), tiada penghantaran
  catat = null; tunggu.length = 0;
  await worker.fetch(new Request(W + '/', { headers: { origin: 'https://bijaklabur.my' } }), senv, { waitUntil: p => tunggu.push(p) });
  await Promise.all(tunggu);
  assert.equal(catat, null);
  console.log('catatan token Pusat OK');
}

// Rujukan APA edisi ke-7 bagi setiap sumber Tanya AI (js/fiqh-apa.js, dipaparkan dalam app)
{
  await import('../js/fiqh-apa.js');
  const A = globalThis.FiqhApa, FD = globalThis.FiqhData;
  // Setiap kitab, koleksi hadis, dokumen moden dan fatwa dalam FiqhData mempunyai butiran APA yang ditulis tangan
  assert.deepEqual(Object.keys(A.KITAB).sort(), Object.keys(FD.KITAB).sort());
  for (const c of Object.keys(FD.KOLEKSI)) assert.ok(A.HADIS[c], c);
  for (const m of FD.MODEN) assert.ok(A.MODEN[m.k], m.k);
  assert.deepEqual(Object.keys(A.FATWA).sort(), Object.keys(FD.F).sort());

  const src = [
    { jenis: 'quran', ref: '2:275', tajuk: 'Al-Quran 2:275', url: 'https://quran.com/2/275' },
    { jenis: 'quran', ref: '2:278', tajuk: 'Al-Quran 2:278', url: 'https://quran.com/2/278' },
    { id: 'hadis:m1587', jenis: 'hadis', tajuk: 'Sahih Muslim 1587', url: 'https://sunnah.com/muslim:1587a' },
    { id: 'hadis:b1', jenis: 'hadis', tajuk: 'Sahih al-Bukhari 1', url: 'https://sunnah.com/bukhari:1' },
    { id: 'kitab:minhaj:113', jenis: 'kitab', tajuk: 'Minhaj al-Talibin', url: 'https://shamela.ws/book/12096/113', shamela: '113', jilid: '1', halaman: '96' },
    { id: 'kitab:majmu:900', jenis: 'kitab', tajuk: "Al-Majmu'", url: 'https://shamela.ws/book/2186/900', shamela: '900', jilid: '9', halaman: '391' },
    { id: 'kitab:manhaji:10', jenis: 'kitab', tajuk: 'Al-Fiqh al-Manhaji', url: 'https://shamela.ws/book/6369/10', jilid: '', halaman: '' },
    { id: 'pdf:jakim:45', jenis: 'dokumen', tajuk: 'Kompilasi', url: 'https://www.islam.gov.my/images/ePenerbitan/KOMPILASI_MUZAKARAH_MKI_2016.pdf#page=45', pdf: 45 },
    { id: 'pdf:bnmsr:12', jenis: 'dokumen', tajuk: 'Shariah Resolutions', url: 'https://financialmarkets.bnm.gov.my/x.pdf#page=12', pdf: 12 },
    { id: 'mufti:wp:1', jenis: 'fatwa', negeri: 'Wilayah Persekutuan', tajuk: 'IRSYAD AL-FATWA SIRI KE-512: HUKUM MENGHISAP VAPE <b>', tarikh: '2024-03-05', oleh: 'Pejabat Mufti Wilayah Persekutuan, 5 Mac 2024', url: 'https://muftiwp.gov.my/ms/artikel/irsyad-fatwa/123' },
    // Jawapan lama dalam cache: tarikh hanya dalam medan oleh
    { id: 'mufti:selangor:9', jenis: 'fatwa', negeri: 'Selangor', tajuk: 'Hukum Zakat Pelaburan Saham', oleh: 'Jabatan Mufti Negeri Selangor, 28 Oktober 2023', url: 'https://www.muftiselangor.gov.my/2023/10/28/hukum-zakat-perlaburan-saham/' },
    { id: 'mufti:sabah:1', jenis: 'fatwa', negeri: 'Sabah', tajuk: 'Warta Fatwa Rokok Dan Vape Negeri Sabah', tarikh: '2019-08-01', url: 'https://mufti.sabah.gov.my/warta.pdf#page=3' },
    { id: 'fatwa:mkiForex', jenis: 'fatwa', tajuk: FD.F.mkiForex.t, url: FD.F.mkiForex.url },
    { id: 'masalah:muamalat/forex', jenis: 'bijaklabur', tajuk: 'Hukum trading forex secara individu', url: 'https://siswacap.my/#ibadah/fiqh/muamalat/forex' },
    { jenis: 'lain', tajuk: 'Zakat Pendapatan Dan Simpanan', url: 'https://www.zakat.com.my/zakat-pendapatan/' },
    { jenis: 'hadis', tajuk: 'Riyad al-Salihin 1', url: 'https://sunnah.com/riyadussalihin:1' },
    { jenis: 'kitab', tajuk: 'Kitab Lain Yang Tiada Dalam Senarai', url: 'https://shamela.ws/book/9999/5' }
  ];
  const r = A.senarai(src), t = i => r.setiap[i].teks, k = i => r.setiap[i].dalam.teks;
  assert.equal(r.setiap.length, src.length);
  assert.ok(r.setiap.every(Boolean));
  // Al-Quran: karya agama sebagai buku (tajuk condong), penterjemah Tafsir Pimpinan Ar-Rahman, surah dan ayat dalam petikan teks
  assert.equal(t(0), 'Al-Quran al-Karim (A. M. Basmeih, Trans.). (n.d.). Quran.com. https://quran.com/');
  assert.equal(r.setiap[0].html, '<i>Al-Quran al-Karim</i> (A. M. Basmeih, Trans.). (n.d.). Quran.com. https://quran.com/');
  assert.deepEqual(k(0), { kurung: '(Al-Quran al-Karim, n.d., 2:275)', naratif: 'Al-Quran al-Karim (n.d., 2:275)' });
  assert.equal(r.setiap[1].dalam.html.kurung, '(<i>Al-Quran al-Karim</i>, n.d., 2:278)');
  // Hadis: pengumpul dan koleksi, nombor hadis dalam petikan teks
  assert.equal(t(2), 'Muslim ibn al-Hajjaj. (n.d.). Sahih Muslim. Sunnah.com. https://sunnah.com/muslim');
  assert.equal(k(2).kurung, '(Muslim ibn al-Hajjaj, n.d., Hadith 1587)');
  assert.equal(t(3), 'Al-Bukhari, M. I. (n.d.). Sahih al-Bukhari. Sunnah.com. https://sunnah.com/bukhari');
  // Kitab: edisi Shamela; juz dan halaman cetakan; tiga karya Al-Nawawi tanpa tarikh dibezakan dengan a, b, c mengikut tajuk
  assert.equal(t(5), "Al-Nawawi, Y. S. (n.d.-a). Al-Majmu' syarh al-Muhazzab. Al-Maktabah al-Shamilah. https://shamela.ws/book/2186");
  assert.equal(t(4), 'Al-Nawawi, Y. S. (n.d.-b). Minhaj al-talibin. Al-Maktabah al-Shamilah. https://shamela.ws/book/12096');
  assert.equal(t(15), 'Al-Nawawi, Y. S. (n.d.-c). Riyad al-salihin. Sunnah.com. https://sunnah.com/riyadussalihin');
  assert.deepEqual(k(4), { kurung: '(Al-Nawawi, n.d.-b, Vol. 1, p. 96)', naratif: 'Al-Nawawi (n.d.-b, Vol. 1, p. 96)' });
  assert.equal(r.setiap[4].html, 'Al-Nawawi, Y. S. (n.d.-b). <i>Minhaj al-talibin</i>. Al-Maktabah al-Shamilah. https://shamela.ws/book/12096');
  // Tiga pengarang: semua dalam senarai rujukan, "et al." dalam teks
  assert.equal(t(6), "Al-Khin, M., Al-Bugha, M., & Al-Syarbaji, A. (n.d.). Al-Fiqh al-manhaji 'ala mazhab al-Imam al-Syafi'i. Al-Maktabah al-Shamilah. https://shamela.ws/book/6369");
  assert.deepEqual(k(6), { kurung: '(Al-Khin et al., n.d.)', naratif: 'Al-Khin et al. (n.d.)' });
  // Dokumen rasmi (PDF): pengarang berkumpulan, tahun, edisi; nombor muka surat PDF ditanda
  assert.equal(t(7), 'Jabatan Kemajuan Islam Malaysia. (2016). Kompilasi pandangan hukum Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan Bagi Hal Ehwal Ugama Islam Malaysia. https://www.islam.gov.my/images/ePenerbitan/KOMPILASI_MUZAKARAH_MKI_2016.pdf');
  assert.deepEqual([k(7).kurung, r.setiap[7].pdf], ['(Jabatan Kemajuan Islam Malaysia, 2016, p. 45)', true]);
  assert.match(t(8), /^Bank Negara Malaysia\. \(2010\)\. Shariah resolutions in Islamic finance \(2nd ed\.\)\. https:/);
  // Laman Mufti: jabatan, tarikh penuh, tajuk huruf besar ayat; HTML dalam tajuk dilepaskan
  assert.equal(t(9), 'Pejabat Mufti Wilayah Persekutuan. (2024, March 5). Irsyad al-Fatwa siri ke-512: Hukum menghisap vape <b>. https://muftiwp.gov.my/ms/artikel/irsyad-fatwa/123');
  assert.ok(r.setiap[9].html.includes('vape &lt;b&gt;</i>'));
  assert.equal(k(9).kurung, '(Pejabat Mufti Wilayah Persekutuan, 2024)');
  assert.equal(t(10), 'Jabatan Mufti Negeri Selangor. (2023, October 28). Hukum zakat pelaburan saham. https://www.muftiselangor.gov.my/2023/10/28/hukum-zakat-perlaburan-saham/');
  // PDF warta: tahun sahaja, tanpa penanda muka surat dalam URL, muka surat dalam petikan teks
  assert.equal(t(11), 'Jabatan Mufti Negeri Sabah. (2019). Warta fatwa rokok dan vape negeri Sabah. https://mufti.sabah.gov.my/warta.pdf');
  assert.deepEqual([k(11).kurung, r.setiap[11].pdf], ['(Jabatan Mufti Negeri Sabah, 2019, p. 3)', true]);
  // Keputusan Muzakarah yang dibaca melalui laman lain: sumber kedua ("as cited in")
  assert.equal(k(12).kurung, '(Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan, 2012, as cited in Jabatan Mufti Negeri Selangor, n.d.)');
  // Laman Ar-Rushd kekal dengan laluan # aplikasinya; laman lain mengikut pemilik
  assert.equal(t(13), 'Ar-Rushd. (n.d.). Hukum trading forex secara individu. https://siswacap.my/#ibadah/fiqh/muamalat/forex');
  assert.equal(t(14), 'Lembaga Zakat Selangor. (n.d.). Zakat pendapatan dan simpanan. https://www.zakat.com.my/zakat-pendapatan/');
  // Kitab Shamela lain: tajuk didahulukan dan dicondongkan dalam teks
  assert.equal(t(16), 'Kitab lain yang tiada dalam senarai. (n.d.). Al-Maktabah al-Shamilah. https://shamela.ws/book/9999');
  assert.equal(r.setiap[16].dalam.html.kurung, '(<i>Kitab lain yang tiada dalam senarai</i>, n.d.)');
  // Senarai: karya sama digabung (dua ayat Al-Quran = satu entri), abjad tanpa awalan al-, n.d. sebelum tahun bagi pengarang sama
  assert.equal(r.senarai.length, src.length - 1);
  const awal = r.senarai.map(x => x.teks.split(' (')[0].split('. (')[0]);
  assert.deepEqual(awal.slice(0, 4), ['Bank Negara Malaysia.', 'Al-Bukhari, M. I.', 'Jabatan Kemajuan Islam Malaysia.', 'Jabatan Mufti Negeri Sabah.']);
  const sel = r.senarai.map(x => x.teks).filter(x => x.startsWith('Jabatan Mufti Negeri Selangor'));
  assert.deepEqual(sel.map(x => x.slice(31, 38)), ['(n.d.).', '(2023, ']);
  assert.ok(r.senarai.findIndex(x => x.teks.startsWith('Al-Khin')) < r.senarai.findIndex(x => x.teks.startsWith('Kitab lain')));
  assert.ok(r.senarai.findIndex(x => x.teks.startsWith('Al-Quran')) > r.senarai.findIndex(x => x.teks.startsWith('Al-Nawawi')));
  // Sumber tanpa URL atau bukan objek tidak menghasilkan rujukan
  assert.deepEqual(A.senarai([null, { jenis: 'lain' }]).setiap, [null, null]);
  // Huruf besar ayat: nama khas, akronim dan frasa institusi dikekalkan; tajuk yang sudah huruf besar ayat tidak diubah
  assert.equal(A.ayat('HUKUM PELABURAN ASB DAN KWSP MENURUT ISLAM'), 'Hukum pelaburan ASB dan KWSP menurut Islam');
  assert.equal(A.ayat('Irsyad Al-Fatwa Siri Ke-123: Hukum Solat Jumaat Di Pulau Pinang'), 'Irsyad Al-Fatwa siri ke-123: Hukum solat Jumaat di Pulau Pinang');
  assert.equal(A.ayat('Keputusan Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan Tentang Vape'), 'Keputusan Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan tentang vape');
  assert.equal(A.ayat('Hukum memakai purdah bagi wanita Muslim'), 'Hukum memakai purdah bagi wanita Muslim');
  console.log('rujukan APA 7 OK');
}

// Gemini: model yang kehabisan kuota atau sibuk dilangkau seketika; rantaian yang gagal dicuba semula sekali sebelum "sibuk"
{
  const body = JSON.stringify({ contents: [{ parts: [{ text: 'hai' }] }], generationConfig: {} });
  const ok = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }] }));
  let urut = [], penuh = new Set();
  globalThis.fetch = async u => { const m = String(u).match(/models\/([^:]+):/)[1]; urut.push(m); return penuh.has(m) ? new Response('{}', { status: 429 }) : ok(); };
  GEMINI_CFG.sejuk = true; resetGemini();
  penuh = new Set(['gemini-flash-lite-latest']);
  await geminiOnly({ GEMINI_API_KEY: 'g' }, body);
  assert.deepEqual(urut, ['gemini-flash-lite-latest', GF[0]]);
  urut = [];
  await geminiOnly({ GEMINI_API_KEY: 'g' }, body);
  assert.deepEqual(urut, [GF[0]], 'model 429 dilangkau');
  // Semua model disejukkan: semuanya dicuba juga
  penuh = new Set(['gemini-flash-lite-latest', ...GF]); await assert.rejects(geminiOnly({ GEMINI_API_KEY: 'g' }, body), e => e.status === 429);
  urut = []; await assert.rejects(geminiOnly({ GEMINI_API_KEY: 'g' }, body), e => e.status === 429);
  assert.equal(urut.length, GF.length + 1);
  // Tamat masa: model seterusnya
  resetGemini(); urut = [];
  globalThis.fetch = async (u, init) => { const m = String(u).match(/models\/([^:]+):/)[1]; urut.push(m); if (urut.length === 1) { assert.ok(init.signal); throw new DOMException('timeout', 'TimeoutError'); } return ok(); };
  assert.equal((await geminiOnly({ GEMINI_API_KEY: 'g' }, body)).candidates[0].content.parts[0].text, 'ok');
  assert.deepEqual(urut, ['gemini-flash-lite-latest', GF[0]]);
  // Semua gagal dan tiada sandaran: cuba semula model Lite sekali, kemudian berjaya
  resetGemini(); let n = 0;
  globalThis.fetch = async () => ++n <= GF.length + 1 ? new Response('{}', { status: 429 }) : ok();
  assert.equal((await geminiGenerate({ GEMINI_API_KEY: 'g' }, body)).candidates[0].content.parts[0].text, 'ok');
  assert.equal(n, GF.length + 2);
  // Cubaan semula juga gagal: ralat asal (sibuk)
  resetGemini(); n = 0;
  globalThis.fetch = async () => { n++; return new Response('{}', { status: 429 }); };
  await assert.rejects(geminiGenerate({ GEMINI_API_KEY: 'g' }, body), e => e.status === 429);
  assert.equal(n, GF.length + 1 + 4);
  GEMINI_CFG.sejuk = false; resetGemini();
  console.log('penyejukan Gemini OK');
}

// Had permintaan kecil Cloudflare (50 bagi setiap permintaan pada pelan percuma): carian membaca paling banyak MAKS_BALDI
// fail indeks, dan fail aset diingati dalam isolate supaya soalan seterusnya tidak membacanya semula
{
  const kata = Array.from({ length: 40 }, (_, i) => `istilah${i}x${'abcdefghij'[i % 10]}`);
  const big = buildIndex({ jakim: kata.map(w => `Muka surat tentang ${w} dan pelaburan patuh syariah.`) });
  const dibaca = [];
  const benv = { RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1); dibaca.push(p); return big.has(p) ? new Response(big.get(p)) : new Response('', { status: 404 }); } } };
  const h1 = await search(benv, kata.join(' '), 8);
  assert.ok(h1.length > 0);
  const baldi = dibaca.filter(p => p.startsWith('rujukan/i/')).length;
  assert.ok(baldi <= MAKS_BALDI, `fail indeks dibaca: ${baldi}`);
  assert.ok(dibaca.length <= MAKS_BALDI + 12, `jumlah fail aset: ${dibaca.length}`);
  const n1 = dibaca.length;
  await search(benv, kata.join(' '), 8);
  assert.equal(dibaca.length, n1, 'carian kedua menggunakan aset dalam memori');
  // Aset yang tiada (404) juga diingati; ASET_MAKS mengehadkan memori
  assert.ok(ASET_MAKS >= 100);
  resetAset();
  console.log('had permintaan kecil OK');
}

// Bank soalan: soal jawab Jabatan Mufti yang dibaca tanpa AI (src/soalan.js)
{
  const { bankSoalan, bersihTajuk, tajukTanya, dalil, peribadi, huraiArtikel, babSoalan, laluanSoalan, ID_SOALAN } = await import('./src/soalan.js');
  // Tajuk: nombor siri dibuang, huruf besar semua ditukar kepada huruf besar ayat
  assert.equal(bersihTajuk('IRSYAD HUKUM SIRI KE-900: HUKUM MEMBERSIHKAN JALAN RAYA DI MALAYSIA'), 'Hukum membersihkan jalan raya di Malaysia');
  assert.equal(bersihTajuk('#135 Taudhih Al-Hukmi: Isu Sils al-Rih'), 'Isu Sils al-Rih');
  assert.equal(bersihTajuk('AL-KAFI #1644 : HUKUM MEMAKAN SISA'), 'Hukum memakan sisa');
  assert.equal(tajukTanya('Assalamualaikum ustaz, saya bekerja di kilang. Jadi, adakah sah solat saya jika baju terkena minyak masak? Terima kasih.'), 'Adakah sah solat saya jika baju terkena minyak masak?');
  // Dalil: nama surah dengan ejaan berbeza, format "4:29", dan ayat yang tidak wujud ditolak
  assert.deepEqual(dalil("(Surah al-Baqarah: 222) Surah az-Zukhruf (80) (Surah Al-Nisa’, 4:29) (Surah Ali ‘Imran: 97) (Surah al-Ikhlas: 9) (Surah Yasin, 4:29) (Surah Rekaan: 3)").quran, ['2:222', '43:80', '4:29', '3:97']);
  const dl = dalil("Riwayat Muslim (223). Riwayat al-Bukhari (3842). (Rujuk: Al-Majmu' Syarh al-Muhazzab , 3/413)");
  assert.deepEqual([dl.hadis, dl.kitab], [['Riwayat Muslim (223)', 'Riwayat al-Bukhari (3842)'], ["Al-Majmu' Syarh al-Muhazzab, 3/413"]]);
  // Maklumat peribadi penanya
  for (const t of ['Hubungi 012-3456789', 'emel saya abu@gmail.com', '900101-10-1234', 'Saya Aminah binti Ali dari Klang']) assert.ok(peribadi(t), t);
  for (const t of ['Saya keliru tentang hadis Umar bin al-Khattab', 'Saya Muslim dan bekerja', 'Tahun 2024 dan RM1500']) assert.ok(!peribadi(t), t);
  assert.equal(babSoalan('Hukum menjamak solat di pejabat'), 'solat');
  assert.equal(babSoalan('Perkara lain'), 'semasa');
  const T = (tanya, jawab) => `Umum\n23 Mei 2025\nJumlah paparan: 4299\nSoalan\n${tanya}\nRingkasan Jawapan\nHukumnya harus menurut mazhab Syafie dan tidak dilarang dalam keadaan ini.\nHuraian Jawapan\nAlhamdulillah, segala puji bagi Allah.\n${jawab}`;
  const isi = 'Perbuatan ini adalah dibenarkan dengan syarat ia tidak memudaratkan orang lain. Ini berdasarkan firman Allah dalam nas berikut yang menjadi sandaran para ulama untuk perkara yang ditanya.\n(Surah al-Baqarah: 222)\nRiwayat Muslim (223)';
  const h = huraiArtikel(T('Apakah hukum menyapu\njalan raya?', isi));
  assert.deepEqual([h.tanya, h.berlabel, h.isi.startsWith('Perbuatan ini')], ['Apakah hukum menyapu jalan raya?', true, true]);
  const W = 'muftiwp.gov.my', S = 'https://emusykil.muftiselangor.gov.my/index.php/site/jawapan?id=';
  const b = bankSoalan({
    wp: [
      // Artikel yang sama di bawah /en/, /ar/ dan /ms/: satu entri sahaja, dengan alamat /ms/
      [`http://${W}/en/artikel/irsyad-hukum/umum/6246-irsyad-hukum-siri-ke-900-hukum-menyapu-jalan`, 'Petikan rawak daripada artikel', '2025-05-23', T('Apakah hukum menyapu jalan raya?', isi)],
      [`https://www.${W}/ms/artikel/irsyad-hukum/umum/6246-irsyad-hukum-siri-ke-900-hukum-menyapu-jalan`, 'Petikan rawak daripada artikel', '2025-05-23', T('Apakah hukum menyapu jalan raya?', isi)],
      [`https://${W}/en/artikel/irsyad-fatwa/2667-irsyad-al-fatwa-series-254-the-word-hu`, 'THE WORD HU', '', 'Question: What is the ruling of this? Answer: This is the view of the scholars and that is the ruling for the matter. '.repeat(5)]
    ],
    selangor: [
      [S + '1', 'Adakah berdosa', '', `Soalan:\nSaya bekerja di kilang A. Adakah saya berdosa?\nJawapan:\n${isi}`],
      [S + '2', 'Adakah berdosa', '', `Soalan:\nSaya tidak berpuasa kerana sakit. Adakah saya berdosa?\nJawapan:\n${isi}`],
      [S + '3', 'x', '', `Soalan:\nSaya Aminah binti Ali dari Klang. Adakah sah solat saya?\nJawapan:\n${isi}`],
      ['https://juffas.muftiselangor.gov.my/index.php/jurnal/article/view/64', 'Hukum zakat: jurnal', '', isi.repeat(4)],
      ['https://www.muftiselangor.gov.my/fatwa/x.pdf', 'Fatwa Hukum Rokok', '2020-01-01', `Fatwa mengenai rokok yang telah diputuskan dan diwartakan untuk negeri ini.\nني ىي يي\nMerokok adalah haram dan tidak dibenarkan dalam Islam kepada semua orang Islam di negeri ini.\f`]
    ]
  });
  assert.equal(b.semua.length, 4, JSON.stringify(b.semua.map(s => [s.q, s.url])));
  assert.deepEqual(b.kira, { wp: 1, selangor: 3 });
  const wp = b.semua.find(s => s.k === 'wp');
  assert.deepEqual([wp.q, wp.url.includes('/ms/'), wp.quran, wp.hadis, wp.penuh], ['Hukum menyapu jalan', true, ['2:222'], ['Riwayat Muslim (223)'], true]);
  assert.ok(!/Alhamdulillah|Jumlah paparan/.test(wp.isi + wp.ringkas));
  const pdf = b.semua.find(s => s.jenis === 'fatwa');
  assert.ok(pdf && !/[\u0600-\u06FF]/.test(pdf.isi), 'huruf Arab rosak daripada PDF dibuang');
  assert.ok(b.semua.every(s => ID_SOALAN.test(s.id) && b.files.has(laluanSoalan(s.id))));
  // Pelayan: tanpa log masuk, id tidak sah ditolak, had kadar dipatuhi
  let boleh = true; const baca = [];
  const env = { ALLOWED_ORIGINS: 'https://siswacap.my', SOALAN_LIMIT: { limit: async () => ({ success: boleh }) }, RUJUKAN: { fetch: async req => { const p = new URL(req.url).pathname.slice(1); baca.push(p); return b.files.has(p) ? new Response(b.files.get(p), { headers: { etag: '"a1"' } }) : new Response('', { status: 404 }); } } };
  const { default: w } = await import('./src/index.js');
  const minta = (p, e = env) => w.fetch(new Request('https://fiqh.siswacap.my' + p, { headers: { origin: 'https://siswacap.my' } }), e, { waitUntil() {} });
  const senarai = await minta('/soalan'), d = await senarai.json();
  assert.deepEqual([senarai.status, d.n, senarai.headers.get('etag'), senarai.headers.get('access-control-allow-origin')], [200, 4, '"a1"', 'https://siswacap.my']);
  assert.equal(d.senarai[0][2], 'wp', 'soal jawab bertajuk dan berdalil dahulu');
  assert.match(d.senarai.find(x => /berdosa/.test(x[1]))[7], /^Saya /, 'konteks bagi tajuk yang umum');
  const satu = await minta('/soalan/' + wp.id), ds = await satu.json();
  assert.deepEqual([satu.status, ds.q, 'mutu' in ds, 'kunci' in ds], [200, wp.q, false, false]);
  baca.length = 0;
  for (const p of ['/soalan/constructor', '/soalan/../meta.json', '/soalan/wp-__proto__00000', '/soalan/' + 'a'.repeat(500)]) assert.equal((await minta(p)).status, 404, p);
  assert.deepEqual(baca, [], 'id tidak sah tidak membaca aset');
  assert.equal((await minta('/soalan/wp-00000000000000')).status, 404);
  assert.equal((await minta('/soalan', { ...env, RUJUKAN: undefined })).status, 404);
  boleh = false; assert.equal((await minta('/soalan')).status, 429);
  console.log('bank soalan OK');
}

// Bank soalan: padanan soalan pelajar dengan soalan mufti (FiqhPadan, js/fiqh-soalan.js), diukur dengan soalan berlabel (uji-bank.json)
{
  const { DATA, barisUji, muatBank, mutasi, padan, setBagi, ukur } = await import('./uji-bank.mjs');
  const { bankSoalan } = await import('./src/soalan.js');
  assert.ok(DATA.soalan.length >= 150 && DATA.perangkap.length >= 40);
  assert.equal(new Set([...DATA.soalan, ...DATA.perangkap].map(x => x[0])).size, DATA.soalan.length + DATA.perangkap.length, 'tiada soalan berulang');
  const P = padan(), kata = s => [...P.huraikan(s).kata], nafi = s => [...P.huraikan(s).nafi];
  // Singkatan, ejaan dan istilah Inggeris yang sama maksudnya
  for (const [a, b] of [['sy nk tnya mcm mana sembahyang jumaat', 'solat jumaat'], ["wudu' batal", 'wuduk batal'], ['posa ramadhan', 'puasa ramadan'], ['time period solat', 'time haid solat'], ['loan bank', 'pinjaman bank'], ['crypto', 'kripto'], ["talaq", 'talak'], ['Al-Quran', 'quran'], ['ganti posa', 'qadha puasa']]) assert.deepEqual(kata(a), kata(b), a);
  // Perkataan yang mengubah hukum tidak digugurkan dan tidak disamakan antara satu sama lain
  const PENTING = 'sengaja lupa sebelum selepas lelaki wanita suami isteri imam makmum masbuk haid nifas istihadah junub sunat fardu qada qasar jamak tamam nazar fidyah kaffarah mani mazi wadi hamil ibu bapa anak konvensional takaful lapik syak darurat cerai talak fasakh riba faedah halal'.split(' ').slice(0, -1);
  for (const w of PENTING) assert.ok(kata(`emas ${w} padi`).includes(w), w);
  assert.equal(new Set(PENTING.map(w => P.akar(w))).size, PENTING.length);
  for (const v of P.SAMA.values()) assert.equal(P.akar(v), v, `bentuk piawai ${v}`);
  assert.notDeepEqual(kata('solat wajib'), kata('solat sunat'));
  assert.notDeepEqual(kata('masbuk'), kata('muwafik'));
  assert.ok(!kata('kota Makkah').includes('ibu'));
  // "tak" sebagai nafi, sebagai penanda soalan, atau kabur ("boleh x puasa")
  for (const s of ['solat tanpa telekung', 'solat x pakai telekung', 'solat tidak memakai telekung']) assert.deepEqual(nafi(s), ['telekung'], s);
  for (const s of ['batal wuduk tak', 'batal wuduk x?', 'sah tak solat duduk', 'sah atau tidak solat duduk', 'batal puasa tak kalau suntik']) assert.deepEqual(nafi(s), [], s);
  assert.equal(P.huraikan('org sakit blh x puasa').kabur, true);
  assert.ok(kata('solat tak sengaja batal').includes('takdisengajakan') && !kata('solat tak sengaja batal').includes('sengaja'));

  const bank = await muatBank(barisUji());
  // Lantai prestasi: sedikit di bawah nilai yang diukur, supaya kemerosotan dikesan
  for (const [set, satu, lima, tawar] of [['tala', 0.9, 0.94, 0.42], ['simpanan', 0.9, 0.94, 0.32]]) {
    const h = ukur(bank, set);
    assert.ok(h.satu / h.n >= satu && h.lima / h.n >= lima && h.tawarBetul / h.n >= tawar, `${set}: ${h.satu} ${h.lima} ${h.tawarBetul} / ${h.n}`);
    assert.deepEqual([h.salah, h.kena], [[], []], `${set}: tiada tawaran yang salah`);
  }
  // Soalan sedia ada dalam app (FiqhSoalan.serupa): ejaan lain ditawarkan, keadaan yang berbeza tidak
  const { readFileSync } = await import('node:fs'), { runInNewContext } = await import('node:vm');
  const FS = runInNewContext(`${readFileSync(new URL('../js/fiqh-soalan.js', import.meta.url), 'utf8').replace(/^if \(typeof module.*$/m, '')}\nFiqhSoalan`, {});
  FS.tambah(JSON.parse(readFileSync(new URL('../data/fiqh/soalan-mufti.json', import.meta.url), 'utf8')));
  const siap = q => Array.from(FS.serupa(q), s => s.q);
  for (const [q, j] of [['mcm mana cara mandi wajib', 'Bagaimana cara mandi wajib?'], ['trading forex haram ke', 'Apakah hukum trading forex?'], ['tidur batal wuduk tak', 'Adakah tidur membatalkan wuduk?'], ['hukum dropship', 'Apakah hukum dropship?'], ['apa itu riba', 'Apakah maksud riba?'], ['zakat fitrah berapa', 'Berapakah kadar zakat fitrah?'], ['hukum tak bayar zakat', 'Bagaimana jika tidak membayar zakat harta bertahun-tahun?'], ['ketam halal x', 'Halalkah makan ketam?'], ['niat puasa ganti bila', 'Bilakah waktu niat puasa qada?']]) assert.equal(siap(q)[0], j, q);
  for (const q of ['makan sengaja batal puasa', 'hukum tak solat jumaat', 'kenapa riba haram', 'berapa rakaat solat jumaat', 'mandi wajib sebelum haid habis', 'mandi wajib tanpa niat', 'sahkah wuduk tanpa niat', 'boleh solat jumaat di rumah', 'isteri wajib bayar zakat fitrah', 'menyentuh kemaluan bayi batal wuduk', 'boleh ke jual emas tanpa serah', 'adakah muntah membatalkan puasa', 'boleh ke']) assert.deepEqual(siap(q), [], q);
  // Soalan berlabel bank mufti (termasuk perangkapnya): hanya yang memang dijawab oleh soalan sedia ada boleh ditawarkan (senarai disemak satu persatu)
  assert.deepEqual([...DATA.soalan, ...DATA.perangkap].map(([q]) => [q, ...siap(q)]).filter(x => x.length > 1).sort(), [
    ['adik angkat jd wali nikah', 'Sahkah nikah jika adik angkat menjadi wali?'],
    ['akaun 3 kwsp kena zakat ke', 'Adakah Akaun Fleksibel (Akaun 3) KWSP wajib dizakatkan?'],
    ['anak byrkan zakat fitrah mak ayah', 'Bolehkah anak membayar zakat fitrah untuk ibu bapanya?'],
    ['atok buat akikah utk cucu', 'Bolehkah datuk melakukan akikah untuk cucunya?'],
    ['baca quran dlm phone tanpa wuduk', 'Bolehkah membaca al-Quran dalam telefon tanpa wuduk?'],
    ['beli emas secara ansuran', 'Bolehkah membeli emas secara ansuran?'],
    ['beza darah period dgn istihadah', 'Bagaimana membezakan haid dan istihadah jika darah melebihi 15 hari?'],
    ['bleach rambut', 'Apakah hukum melunturkan (bleach) warna rambut yang masih hitam?'],
    ['bnpl buy now pay later haram x', 'Apakah hukum beli sekarang bayar kemudian (BNPL)?'],
    ['gaji kerja dpt sbb meniru exam', 'Halalkah gaji jika kerja itu diperoleh dengan sijil hasil meniru dalam peperiksaan?'],
    ['guna ubat mata batal puasa x', 'Adakah ubat titis mata membatalkan puasa?'],
    ['hibah lari dr faraid', 'Adakah hibah dianggap helah untuk lari daripada faraid?'],
    ['hukum aqiqah untuk diri sendiri', 'Bolehkah orang dewasa melakukan akikah untuk diri sendiri?'],
    ['hukum wanita memakai emas', 'Bolehkah wanita memakai jam tangan emas?'],
    ['hukum wasiat kepada waris', 'Adakah wasiat kepada ahli waris perlu dilaksanakan?'],
    ['inhaler masa puasa', 'Adakah inhaler asma membatalkan puasa?'],
    ['isteri bagi zakat kat suami', 'Bolehkah isteri memberi zakat hartanya kepada suami?', 'Bolehkah isteri membayar zakat kepada suaminya yang layak menerima zakat?'],
    ['jamak qasar x bermalam', 'Bolehkah jamak dan qasar jika tidak bermalam?'],
    ['kaki perempuan aurat ke', 'Adakah kaki perempuan aurat?'],
    ['kejut org tidur utk solat', 'Bilakah wajib mengejutkan orang yang tidur untuk solat?'],
    ['kongsi lembu korban dan akikah', 'Bolehkah seekor lembu dikongsi untuk korban dan akikah?'],
    ['larian anjuran bank konvensional', 'Bolehkah menyertai acara larian anjuran bank konvensional?'],
    ['makan emas gold halal x', 'Bolehkah makan emas yang dihias pada makanan (edible gold)?'],
    ['mcm mana nak tau darah haid ke istihadah', 'Bagaimana membezakan haid dan istihadah jika darah melebihi 15 hari?'],
    ['minyak wangi ada alkohol', 'Bolehkah memakai minyak wangi yang mengandungi alkohol?'],
    ['mkn pil tahan period utk puasa penuh', 'Bolehkah wanita makan pil tahan haid untuk puasa penuh Ramadan?'],
    ['muntah dengan sengaja batal puasa', 'Adakah muntah dengan sengaja membatalkan puasa?'],
    ['period blh saie tak', 'Sahkah sa\'i jika dilakukan ketika haid?'],
    ['pil penahan haid masa haji', 'Bolehkah mengambil pil penahan haid ketika haji?'],
    ['pompuan haid mandikan mayat', 'Bolehkah wanita haid memandikan dan mengkafankan jenazah?'],
    ['pompuan istihadah blh solat jemaah x', 'Bolehkah wanita istihadah solat berjemaah?'],
    ['sambut halloween', 'Bolehkah orang Islam menyambut Halloween?'],
    ['sertu guna sabun', 'Sahkah sertu menggunakan sabun taharah yang sudah tamat tempoh?'],
    ['sertu tanpa tanah', 'Bagaimana menyertu jika tiada tanah, contohnya ketika bekerja di tengah laut?'],
    ['solat atas flight', 'Perlukah mengqada solat hormat waktu yang dilakukan dalam kapal terbang?'],
    ['solat tanpa telekung sah x', 'Sahkah solat wanita yang tidak memakai telekung?'],
    ['suami isteri tersentuh batal air sembahyang ke', 'Adakah bersentuh kulit suami isteri membatalkan wuduk?'],
    ['tawaf masa period', 'Sahkah tawaf ketika haid?'],
    ['tiru dlm exam', 'Halalkah gaji jika kerja itu diperoleh dengan sijil hasil meniru dalam peperiksaan?'],
    ['ubat titik telinga batal posa tak', 'Adakah ubat titis telinga membatalkan puasa?'],
    ['zakat kwsp', 'Bilakah wang KWSP perlu dizakatkan?'],
    ['ziarah kubor hari raya', 'Bolehkah menziarahi kubur pada hari raya?']]);
  assert.ok(DATA.perangkap.some(x => setBagi(x[0]) === 'simpanan'));
  const M = mutasi(); assert.ok(M.length > 250);
  assert.deepEqual(M.filter(([q, no]) => bank.tawaran(q).some(s => +s.id === no)).map(x => x[0]), [], 'satu perkataan penentu yang berbeza menghalang tawaran');
  // Ejaan yang diteka membantu carian sahaja, tidak pernah menjadi tawaran
  assert.equal(bank.cari('hukum penggunaan inhalerr ketika puasa')[0]?.id, '6149');
  assert.equal(bank.tawaran('lelaki memakai cincin suara').length, 0);
  assert.equal(bank.tawaran('puasa').length, 0, 'satu kata tidak memadai');
  assert.deepEqual([bank.cari('constructor __proto__').length, bank.cari('').length, bank.cari('؟').length], [0, 0, 0]);

  // Senarai yang dibina oleh pelayan dibaca oleh padanan pelayar yang sama
  const isi = 'Hukumnya adalah harus dan tidak dilarang menurut pandangan yang asah dalam mazhab Syafie seperti yang dijelaskan oleh para ulama. '.repeat(3);
  const art = (n, tajuk, tanya) => [`https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/${n}-irsyad-hukum-siri-ke-${n}-x`, `IRSYAD HUKUM SIRI KE-${n}: ${tajuk}`, '2025-05-23', `Soalan\n${tanya}\nJawapan\n${isi}`];
  const b = bankSoalan({ wp: [art(8001, 'HUKUM MAKAN KERANA TERLUPA KETIKA BERPUASA', 'Saya termakan ketika berpuasa. Apakah hukumnya?'), art(8002, 'HUKUM WANITA HAID MEMBACA AL-QURAN', 'Bolehkah saya membaca al-Quran?')] });
  const pelayan = await muatBank(JSON.parse(b.files.get('rujukan/soalan.json')).senarai), t = q => [...pelayan.tawaran(q)].map(s => s.q);
  assert.deepEqual(t('mkn masa posa sbb terlupa'), ['Hukum makan kerana terlupa ketika berpuasa']);
  assert.deepEqual(t('pompuan period blh baca quran x'), ['Hukum wanita haid membaca al-Quran']);
  for (const q of ['makan dgn sengaja masa puasa', 'makan masa puasa', 'perempuan nifas baca quran', 'perempuan istihadah baca quran', 'haid baca quran tanpa suara']) assert.deepEqual(t(q), [], q);
  const syarat = await muatBank([['a', 'Hukum menjual barang yang belum dimiliki'], ['b', 'Hukum bersedekah dengan wang haram'], ['c', 'Hukum suami memberi zakat kepada isteri'], ['d', 'Hukum wanita keluar bekerja tanpa izin suami']].map(([id, q]) => [id, q, 'wp', 'semasa', 'hukum', '', '', '', 0]));
  for (const q of ['jual barang yang dimiliki', 'bersedekah dengan wang', 'isteri beri zakat kepada suami', 'wanita keluar bekerja dgn izin suami']) assert.equal(syarat.tawaran(q).length, 0, q);
  for (const [q, id] of [['jual brg yg blm dimiliki', 'a'], ['sedekah guna duit haram', 'b'], ['suami bg zakat kat isteri', 'c'], ['pompuan keluar kerja x izin suami', 'd']]) assert.equal(syarat.cari(q)[0]?.id, id, q);
  console.log('padanan bank soalan OK');
}

// Bank soalan: muka surat kitab dipadankan daripada petikan Arab dalam artikel (src/padan-kitab.js)
{
  const { petikanArab, kitabDisebut, padanKitab } = await import('./src/padan-kitab.js');
  const { bankSoalan } = await import('./src/soalan.js');
  const { chunkPath, resetAset } = await import('./src/rujukan.js');
  const NAS = 'السخلة المرباة بلبن الكلبة لها حكم الجلالة المعتبرة ففيها وجهان أصحهما يحل أكلها والثاني لا يحل';
  const HARAKAT = 'السَّخْلَةُ الْمُرَبَّاةُ بِلَبَنِ الْكَلْبَةِ لَهَا حُكْمُ الْجَلَّالَةِ الْمُعْتَبَرَةِ فَفِيهَا وَجْهَانِ (أَصَحُّهُمَا) يَحِلُّ أَكْلُهَا';
  const HADIS = 'إذا مات الإنسان انقطع عنه عمله إلا من ثلاثة إلا من صدقة جارية أو علم ينتفع به أو ولد صالح';
  const kitab = { majmu: ['مقدمة الكتاب', `فرع ${NAS} والله أعلم`], bulugh: [HADIS], manhaji: [`${HADIS} ${NAS}`] };
  assert.deepEqual(kitabDisebut("Imam al-Nawawi dalam al-Majmu’ Syarh al-Muhazzab dan I‘anah al-Talibin"), ['majmu', 'ianah']);
  const cari = teks => (padanKitab([{ id: 'a', teks }], kitab).get('a') || []).map(x => [x.k, x.n, x.sebut]);
  assert.deepEqual(cari(`Imam al-Nawawi menyebut dalam al-Majmu':\n${HARAKAT}\nMaksudnya: kambing itu halal.`), [['majmu', 2, true]], 'kitab yang disebut didahulukan, harakat diabaikan');
  assert.deepEqual(cari(`Sabda Nabi:\n${HADIS}\nRiwayat Muslim (1631)`), [['bulugh', 1, false]], 'hadis hanya dalam Bulugh al-Maram');
  assert.deepEqual(cari(`Firman Allah SWT:\n${NAS}\n(Surah al-Baqarah: 275)`), [], 'ayat al-Quran tidak dipadankan');
  assert.deepEqual(cari('Ulama menyebut: السخلة المرباة بلبن الكلبة ثم كلام آخر لا علاقة له بالكتاب المذكور أبدا'), [], 'padanan lemah ditolak');
  assert.equal(petikanArab('pendek: قال النووي').length, 0);
  // Pelayan: gambar cetakan jika disahkan, teks Shamela jika tidak
  const isi = `Hukumnya adalah harus dan tidak dilarang menurut pandangan yang asah dalam mazhab Syafie seperti yang dijelaskan oleh para ulama.\nImam al-Nawawi menyebut dalam al-Majmu':\n${HARAKAT}\nMaksudnya: kambing itu halal dimakan menurut pandangan yang asah.`;
  const b = bankSoalan({ wp: [['https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/6300-irsyad-hukum-siri-ke-950-hukum-daging-kambing', 'IRSYAD HUKUM SIRI KE-950: HUKUM DAGING KAMBING', '2025-05-23', `Soalan\nApakah hukum daging kambing itu?\nJawapan\n${isi}`]] }, kitab);
  const [s] = b.semua, { default: w } = await import('./src/index.js');
  assert.ok(!('asal' in JSON.parse(b.files.values().next().value)[s.id]), 'teks penuh artikel tidak disalin ke aset');
  assert.equal(JSON.parse(b.files.get('rujukan/soalan.json')).senarai[0][8], 1);
  b.files.set(chunkPath('majmu', 2), JSON.stringify(kitab.majmu));
  const minta = async () => { resetAset(); const r = await w.fetch(new Request('https://fiqh.siswacap.my/soalan/' + s.id, { headers: { origin: 'https://siswacap.my' } }), { ALLOWED_ORIGINS: 'https://siswacap.my', RUJUKAN: { fetch: async q => { const p = new URL(q.url).pathname.slice(1); return b.files.has(p) ? new Response(b.files.get(p)) : new Response('', { status: 404 }); } } }, { waitUntil() {} }); return (await r.json()).halaman; };
  const [t] = await minta();
  assert.deepEqual([t.jenis, t.shamela, t.url, t.gambar_url, t.teks_halaman.includes('السخلة')], ['kitab', '2', 'https://shamela.ws/book/2186/2', undefined, true]);
  b.files.set('rujukan/cetakan.json', JSON.stringify({ majmu: { penerbit: 'Dar al-Fikr', edisi: '', fail: ['https://archive.org/download/x/x.pdf'], peta: { 2: [0, 31] }, paparan: [{ gambar: 'https://archive.org/download/x/page/n{n}_w800.jpg', lihat: 'https://archive.org/details/x/page/n{n}', off: -1 }] } }));
  const [g] = await minta();
  assert.deepEqual([g.gambar_url, g.pdf, g.penerbit, 'teks_halaman' in g], ['https://archive.org/download/x/page/n30_w800.jpg', 31, 'Dar al-Fikr', false]);
  resetAset();
  console.log('padanan kitab OK');
}

// Bank soalan: bab kitab bagi topik soalan yang jawapannya tidak memetik kitab (src/bab-kitab.js)
{
  const { TOPIK, topikSoalan, babKitab } = await import('./src/bab-kitab.js');
  const { KITAB } = await import('./src/rujukan.js'), { bankSoalan } = await import('./src/soalan.js');
  const kod = new Set(KITAB.map(b => b.k));
  assert.equal(new Set(TOPIK.map(t => t[0])).size, TOPIK.length, 'nama topik unik');
  for (const [nama, re, ...L] of TOPIK) assert.ok(re instanceof RegExp && !re.flags && L.length && L.every(([k, n, t]) => kod.has(k) && n > 0 && /[\u0600-\u06FF]/.test(t)), nama);
  const topik = (q, t) => topikSoalan(q, t)?.[0];
  assert.deepEqual(['Hukum solat witir dua kali', 'Adakah batal wuduk jika bersentuhan dengan isteri?', 'Hukum mencari likes di facebook untuk mendapatkan hadiah', 'Bentuk dajjal yang sebenarnya'].map(q => topik(q)), ['Solat witir', 'Perkara yang membatalkan wuduk', undefined, undefined]);
  assert.equal(topik('Adakah perkara ini dibolehkan?', 'Saya menyewa rumah daripada kawan.'), undefined, 'perkataan umum yang muncul sekali tidak memadai');
  assert.equal(topik('Adakah perkara ini dibolehkan?', 'Suami telah melafazkan taklik kepada saya.'), 'Taklik');
  // Halaman tanpa tajuk itu ditolak
  const manhaji = Array(213).fill(''); manhaji[212] = '[٢ - الوِتْر:]\nوهو سنة مؤكدة'; const kitab = { manhaji, kifayah: Array(100).fill('نص آخر') };
  assert.deepEqual(babKitab(kitab).sah.get('Solat witir'), [{ k: 'manhaji', n: 213, tajuk: 'الوتر' }]);
  const isi = 'Hukumnya adalah harus dan tidak dilarang menurut pandangan yang asah dalam mazhab Syafie seperti yang dijelaskan oleh para ulama. '.repeat(3);
  const art = (n, tajuk) => [`https://www.muftiwp.gov.my/ms/artikel/irsyad-hukum/umum/${n}-irsyad-hukum-siri-ke-${n}-x`, `IRSYAD HUKUM SIRI KE-${n}: ${tajuk}`, '2025-05-23', `Soalan\nApakah hukumnya?\nJawapan\n${isi}`];
  const b = bankSoalan({ wp: [art(7001, 'HUKUM SOLAT WITIR DUA KALI'), art(7002, 'HUKUM MENYAMBUT MAULID NABI')] }, kitab), baris = JSON.parse(b.files.get('rujukan/soalan.json')).senarai;
  assert.deepEqual([b.berbab, ...baris.map(x => x[8]).sort()], [1, 0, 2]);
  const { default: w } = await import('./src/index.js'), { resetAset } = await import('./src/rujukan.js'); resetAset();
  const d = await (await w.fetch(new Request('https://fiqh.siswacap.my/soalan/' + baris.find(x => x[8] === 2)[0], { headers: { origin: 'https://siswacap.my' } }), { ALLOWED_ORIGINS: 'https://siswacap.my', RUJUKAN: { fetch: async q => { const p = new URL(q.url).pathname.slice(1); return b.files.has(p) ? new Response(b.files.get(p)) : new Response('', { status: 404 }); } } }, { waitUntil() {} })).json();
  assert.deepEqual([d.halaman, d.topik.nama, d.topik.halaman[0].bab, d.topik.halaman[0].url, 'petikan' in d.topik.halaman[0]], [[], 'Solat witir', 'الوتر', 'https://shamela.ws/book/6369/213', false]);
  resetAset();
  console.log('bab kitab OK');
}

// Perbandingan mazhab: mazhab daripada metadata kitab sahaja; tiada petikan yang sah bermaksud tiada pandangan
{
  const { mazhabDisebut, tapisMazhab } = await import('./src/app.js');
  // Metadata: medan mazhab, sandaran banding/syafii untuk senarai asal, dan nilai yang tidak dikenali tidak dilabel
  assert.deepEqual([{}, { banding: true }, { mazhab: 'hanafi' }, { mazhab: 'banding' }, { mazhab: 'zahiri' }].map(b => mazhabKitab({ jenis: 'kitab', ...b })), ['syafii', 'banding', 'hanafi', 'banding', '']);
  assert.equal(mazhabKitab(DOC.jakim), ''); assert.equal(mazhabKitab(DOC.fathqarib), 'syafii'); assert.equal(mazhabKitab(DOC.bidayah), 'banding');
  for (const b of KITAB) assert.ok([...MAZHAB, 'banding', 'hadis'].includes(mazhabKitab(b)), b.k);

  // Nama mazhab dalam petikan Arab: "مالك" bermaksud juga pemilik, dan nama yang dikecualikan tidak dikira
  assert.deepEqual(mazhabDisebut('وقال أبو حنيفة: لا ينقض الوضوء'), ['hanafi']);
  assert.deepEqual(mazhabDisebut('وَذَهَبَ الْمَالِكِيَّةُ وَالْحَنَابِلَةُ إلى ذلك'), ['maliki', 'hanbali']);
  assert.deepEqual(mazhabDisebut('وبه قال مالك والشافعي وأحمد'), ['syafii', 'maliki', 'hanbali']);
  assert.deepEqual(mazhabDisebut('لا يجوز بيع مال إلا بإذن مالك المال'), []);
  assert.deepEqual(mazhabDisebut('وقال الجمهور غير الحنفية: يجوز ذلك'), []);
  assert.deepEqual(mazhabDisebut('وقال الشافعية خلافا للمالكية: لا يجوز'), ['syafii']);

  // Kitab contoh (metadata sahaja; teks rekaan untuk ujian)
  const UJI = { ujihanafi: 'hanafi', ujimaliki: 'maliki', ujihanbali: 'hanbali' };
  for (const [k, m] of Object.entries(UJI)) DOC[k] = { k, jenis: 'kitab', mazhab: m, name: 'Kitab Uji ' + m, ar: 'كتاب', by: 'Pengarang Uji', id: 990000 + MAZHAB.indexOf(m), url: 'https://shamela.ws/book/990000' };
  const T = {
    fathqarib: 'فصل في نواقض الوضوء. ولمس الرجل المرأة الأجنبية ينقض الوضوء من غير حائل. [الجزء: ١ ¦ الصفحة: ٤٠]',
    ujihanafi: 'باب نواقض الوضوء. ومس المرأة لا ينقض الوضوء عندنا مطلقا سواء كان بشهوة أو بغيرها.',
    ujimaliki: 'باب نواقض الوضوء. ولمس المرأة ينقض الوضوء إن قصد اللذة أو وجدها.',
    ujihanbali: 'باب نواقض الوضوء. ومس المرأة بشهوة ينقض الوضوء على الصحيح من المذهب.',
    bidayah: 'اختلف العلماء في لمس المرأة. وقال أبو حنيفة: لا يجب الوضوء من لمس النساء. وذهب جماعة إلى غير ذلك في المسألة.'
  };
  const dok = (...ks) => ks.map(k => ({ id: `kitab:${k}:7`, k, n: 7, skor: 1, teks: T[k], cetak: null }));
  const src = (k, petikan, x = {}) => ({ id: `kitab:${k}:7`, petikan, maksud: 'Terjemahan ujian.', ...x });
  const S = { sy: src('fathqarib', 'ولمس الرجل المرأة الأجنبية ينقض الوضوء'), ha: src('ujihanafi', 'ومس المرأة لا ينقض الوضوء عندنا مطلقا'), ma: src('ujimaliki', 'ولمس المرأة ينقض الوضوء إن قصد اللذة'), hb: src('ujihanbali', 'ومس المرأة بشهوة ينقض الوضوء') };
  const semua = dok(...Object.keys(T)), jaw = x => verify({ status: 'jawab', ringkasan: 'Batal wuduk menurut mazhab Syafie.', huraian: ['Sentuhan kulit tanpa lapik membatalkan wuduk.'], ...x }, new Map(), semua);
  const pd = v => v.mazhab.map(x => [x.mazhab, x.pandangan, x.asas]);

  // Empat mazhab dengan petikan sah: susunan tetap walaupun model menyusunnya secara lain
  let v = jaw({ sumber: [S.hb, S.ha, S.sy, S.ma], mazhab: [
    { mazhab: 'hanbali', pandangan: 'Batal jika dengan syahwat.', sumber: ['kitab:ujihanbali:7'] }, { mazhab: 'Hanafi', pandangan: 'Tidak batal.', sumber: ['kitab:ujihanafi:7'] },
    { mazhab: 'maliki', pandangan: 'Batal jika bertujuan mencari kelazatan.', sumber: ['kitab:ujimaliki:7'] }, { mazhab: 'syafii', pandangan: 'Batal.', sumber: ['kitab:fathqarib:7'] }] });
  assert.deepEqual(pd(v), [['syafii', 'Batal.', 'kitab'], ['hanafi', 'Tidak batal.', 'kitab'], ['maliki', 'Batal jika bertujuan mencari kelazatan.', 'kitab'], ['hanbali', 'Batal jika dengan syahwat.', 'kitab']]);
  assert.deepEqual(v.mazhab.map(x => v.sumber[x.sumber[0]].mazhab), MAZHAB); assert.equal(v.nota_mazhab, undefined);

  // Model berbohong: kitab Syafi'i didakwa sebagai Hanafi, medan mazhab rekaan pada sumber, dan pandangan tanpa sumber
  v = jaw({ sumber: [{ ...S.sy, mazhab: 'hanafi', tajuk: 'Kitab Hanafi' }], mazhab: [
    { mazhab: 'hanafi', pandangan: 'Tidak batal.', sumber: ['kitab:fathqarib:7'] }, { mazhab: 'maliki', pandangan: 'Batal jika syahwat.', sumber: [] },
    { mazhab: 'hanbali', pandangan: 'Batal.', sumber: ['kitab:ujihanbali:7'] }, { mazhab: 'constructor', pandangan: 'x', sumber: ['kitab:fathqarib:7'] }, null, { mazhab: 'syafii' }] });
  assert.equal(v.sumber[0].mazhab, 'syafii'); assert.equal(v.sumber[0].tajuk, DOC.fathqarib.name);
  // Muka surat Syafi'i yang dipetik tetap dipaparkan di bahagian Syafi'i, tanpa pandangan rekaan
  assert.deepEqual(v.mazhab, [{ mazhab: 'syafii', pandangan: '', asas: 'kitab', sumber: [0] }, ...['hanafi', 'maliki', 'hanbali'].map(m => ({ mazhab: m, pandangan: '', asas: '', sumber: [] }))]);
  // Petikan yang tiada dalam muka surat, dan petikan Arab tanpa terjemahan: pandangan dibuang
  for (const s of [src('ujihanafi', 'نص مخترع لا يوجد في الكتاب أبدا'), { ...S.ha, maksud: '' }]) {
    v = jaw({ sumber: [S.sy, s], mazhab: [{ mazhab: 'hanafi', pandangan: 'Tidak batal.', sumber: ['kitab:ujihanafi:7'] }] });
    assert.deepEqual([v.mazhab[1].pandangan, v.mazhab[1].sumber], ['', []]);
  }
  // Kad korpus (bab kitab tanpa teks muka surat) bukan bukti pandangan mazhab
  const kad = BY_ID.get('kitab:fathqarib:142');
  v = verify({ status: 'jawab', ringkasan: 'r', huraian: ['h'], sumber: [{ id: kad.id, petikan: kad.teks.slice(0, 60), maksud: 'x' }], mazhab: [{ mazhab: 'syafii', pandangan: 'Rekaan.', sumber: [kad.id] }] }, new Map());
  // Keterangan kad ditulis oleh Ar-Rushd: tidak dipaparkan sebagai petikan kitab, dan tidak mencukupi untuk menjawab
  assert.deepEqual([v.sumber[0].disahkan, v.sumber[0].petikan, v.status, v.huraian], [false, '', 'tidak_pasti', []]);
  // Petikan rekaan sahaja: tiada huraian hukum
  v = jaw({ ringkasan: 'Hukumnya haram.', sumber: [src('ujihanafi', 'نص مخترع لا يوجد في الكتاب أبدا')] });
  assert.deepEqual([v.status, v.huraian], ['tidak_pasti', []]); assert.doesNotMatch(v.ringkasan, /haram/);

  // Kitab perbandingan: hanya mazhab yang disebut dalam petikan, dan dilabel sebagai kitab perbandingan
  const bd = src('bidayah', 'وقال أبو حنيفة: لا يجب الوضوء من لمس النساء'), bd2 = src('bidayah', 'وذهب جماعة إلى غير ذلك في المسألة');
  v = jaw({ sumber: [S.sy, bd], mazhab: [{ mazhab: 'hanafi', pandangan: 'Tidak wajib berwuduk.', sumber: [bd.id] }, { mazhab: 'maliki', pandangan: 'Batal.', sumber: [bd.id] }] });
  assert.deepEqual(pd(v).slice(1), [['hanafi', 'Tidak wajib berwuduk.', 'banding'], ['maliki', '', ''], ['hanbali', '', '']]);
  assert.equal(v.sumber[1].mazhab, 'banding');
  v = jaw({ sumber: [S.sy, bd2], mazhab: [{ mazhab: 'hanafi', pandangan: 'Tidak wajib.', sumber: [bd2.id] }] });
  assert.equal(v.mazhab[1].pandangan, '');

  // Ingatan model dalam medan lain turut dibuang; pandangan sesuatu mazhab tidak boleh membawa dakwaan mazhab lain
  v = jaw({ ringkasan: 'Batal menurut mazhab Syafie. Mazhab Hanafi berkata tidak batal.', huraian: ['Imam Malik mensyaratkan syahwat.', 'Hadis riwayat Imam Ahmad menyebutnya. Keempat-empat mazhab sepakat.'], khilaf: 'Mazhab Hambali berbeza pendapat.', nasihat: 'Rujuk mufti.',
    sumber: [{ ...S.sy, untuk: 'Pandangan mazhab Hanafi' }], mazhab: [{ mazhab: 'syafii', pandangan: 'Batal. Abu Hanifah berkata tidak batal.', sumber: [S.sy.id] }] });
  assert.deepEqual([v.ringkasan, v.huraian, v.khilaf, v.nasihat, v.sumber[0].untuk, v.mazhab[0].pandangan], ['Batal menurut mazhab Syafie.', ['Hadis riwayat Imam Ahmad menyebutnya.'], '', 'Rujuk mufti.', '', 'Batal.']);
  assert.equal(tapisMazhab('Mazhab Hanafi mengharuskannya.', new Set(['hanafi'])), 'Mazhab Hanafi mengharuskannya.');
  // Ringkasan yang hanya mengandungi dakwaan tanpa bukti
  assert.equal(jaw({ ringkasan: 'Mazhab Maliki mengharuskannya.', huraian: [], sumber: [{ id: 'quran:4:43' }] }).status, 'tidak_pasti');
  assert.match(jaw({ ringkasan: 'Mazhab Maliki mengharuskannya.', sumber: [S.sy] }).ringkasan, /^Lihat huraian/);
  // Hanya kitab mazhab lain: nota yang jelas bahawa tiada rujukan Syafi'i atau fatwa Malaysia
  assert.match(jaw({ ringkasan: 'Tidak batal.', sumber: [S.ha] }).nota_mazhab, /Tiada rujukan mazhab Syafi'i atau fatwa Malaysia.*kitab mazhab Hanafi\./);
  assert.equal(verify({ status: 'tidak_pasti', mazhab: [{ mazhab: 'hanafi', pandangan: 'x' }], sumber: [] }, new Map()).mazhab, undefined);

  // Carian: satu halaman tambahan bagi setiap mazhab lain tanpa menolak Syafi'i, fatwa atau dokumen
  const isi = (t, n = 20) => [t, ...Array(n).fill('كلام آخر لا علاقة له '.repeat(20))];
  const D = { fathqarib: isi(T.fathqarib), kifayah: isi(T.fathqarib + ' شرح'), mughni: isi(T.fathqarib + ' بيان'), bidayah: isi(T.bidayah), zuhaili: isi(T.bidayah + ' نواقض الوضوء لمس المرأة'), jakim: ['Hukum wuduk dan menyentuh isteri menurut Muzakarah.'] };
  const L = { ujihanafi: isi('كلام '.repeat(150) + T.ujihanafi + ' ' + T.ujihanafi + ' نص'.repeat(150)), ujimaliki: [...isi(T.ujimaliki, 3), T.ujimaliki], ujihanbali: isi(T.ujihanbali) };
  const envBagi = docs => { const f = buildIndex(docs), e = { n: 0, RUJUKAN: { fetch: async q => { e.n++; const p = new URL(q.url).pathname.slice(1); return f.has(p) ? new Response(f.get(p)) : new Response('', { status: 404 }); } } }; return e; };
  const soal = 'wuduk isteri نواقض الوضوء لمس مس المرأة ينقض', cari = async docs => { const e = envBagi(docs); return [await search(e, soal, 8), e.n]; };
  const [lama] = await cari(D), [baru, n] = await cari({ ...D, ...L });
  const ids = h => h.filter(x => !UJI[x.k]).map(x => x.id).sort();
  assert.deepEqual(ids(baru), ids(lama), 'halaman utama tidak berubah');
  assert.equal(lama.filter(h => mazhabKitab(DOC[h.k]) === 'banding').length, 1); assert.ok(lama.filter(h => mazhabKitab(DOC[h.k]) === 'syafii').length >= 3);
  assert.deepEqual(baru.filter(h => UJI[h.k]).map(h => h.k).sort(), Object.keys(UJI).sort());
  assert.ok(n <= ASET_SOALAN + 1, String(n));
  const hh = baru.find(h => h.k === 'ujihanafi');
  assert.ok(hh.petik.length <= PETIK_MAKS && hh.petik.includes('لا ينقض الوضوء عندنا') && hh.teks.includes(hh.petik) && hh.teks.length > 1300);
  assert.equal(petikSekitar('pendek', []), 'pendek');
  const blok = pagesText(baru);
  assert.ok(blok.includes('(kitab mazhab Hanafi) Kitab Uji hanafi') && blok.includes("(kitab mazhab Syafi'i) Fath al-Qarib") && blok.includes('(kitab perbandingan mazhab)') && !blok.includes(hh.teks));
  // Saiz teks kekal dalam had walaupun setiap muka surat panjang
  const besar = [...Array(8)].map(() => ({ k: 'jakim', n: 1, id: 'x', teks: 'x'.repeat(5000) }));
  const tiga = [...Array(3)].map(() => ({ k: 'ujihanafi', n: 1, id: 'y', teks: 'z'.repeat(5000), petik: 'y'.repeat(PETIK_MAKS) }));
  assert.ok(8 * hadTeks([...besar, ...tiga]) + 3 * PETIK_MAKS <= TEKS_MAKS);
  assert.equal(hadTeks([{ teks: 'x'.repeat(9000) }]), 3500);

  // Hujung ke hujung: arahan model, label blok dan jawapan
  const e = envBagi({ ...D, ...L });
  greply = () => gem({ status: 'jawab', ringkasan: 'Batal.', huraian: ['h'], sumber: [{ ...S.sy, id: 'kitab:fathqarib:1' }, { ...S.ha, id: 'kitab:ujihanafi:1' }], mazhab: [{ mazhab: 'hanafi', pandangan: 'Tidak batal.', sumber: ['kitab:ujihanafi:1'] }, { mazhab: 'maliki', pandangan: 'Rekaan.', sumber: ['kitab:ujihanafi:1'] }] });
  globalThis.fetch = async (u, init) => { gurl = String(u); gsent = JSON.parse(init.body); return greply(); };
  const d = await (await call({ q: 'نواقض الوضوء لمس المرأة ينقض' }, 'https://bijaklabur.my', { ...genv, ...e })).json();
  assert.deepEqual(d.mazhab.map(x => [x.pandangan, x.sumber]), [['', [0]], ['Tidak batal.', [1]], ['', []], ['', []]]);
  assert.match(gsent.systemInstruction.parts[0].text, /"mazhab":\[/); assert.ok(!/kitab bertanda|mazhab Syafie \(Arab\)/i.test(gsent.systemInstruction.parts[0].text));
  for (const k of Object.keys(UJI)) delete DOC[k];
  resetAset();
  assert.equal(mazhabKitab(DOC.bulugh), 'hadis', 'himpunan hadis bukan bukti pandangan mazhab');
  assert.equal(mazhabKitab({ ...DOC.bulugh, mazhab: 'syafii' }), 'hadis');
  console.log('perbandingan mazhab OK');

}

// Kitab empat mazhab: medan mazhab, penghalang ID (tajuk dan pengarang) dan liputan gambar
{
  const { KITAB } = await import('./src/rujukan.js'), { SAH, semakHalaman, telahSah } = await import('./scripts/sah-kitab.mjs');
  const { gabung, teksDjvu } = await import('./scripts/peta.mjs'), { kiraLiputan, jumlah } = await import('./scripts/liputan-kitab.mjs');
  const { kitabDisebut } = await import('./src/padan-kitab.js');
  for (const b of KITAB) {
    assert.ok(['syafii', 'hanafi', 'maliki', 'hanbali', 'banding'].includes(b.mazhab), `mazhab ${b.k}`);
    assert.equal(!!b.banding, b.mazhab === 'banding', `banding ${b.k}`);
    assert.ok(SAH[b.k]?.tajuk?.length && SAH[b.k].pengarang.length && SAH[b.k].hlm > 0 && SAH[b.k].bukti.length, `baris bukti ${b.k}`);
  }
  assert.deepEqual(Object.keys(SAH).sort(), KITAB.map(b => b.k).sort());
  for (const m of ['hanafi', 'maliki', 'hanbali']) assert.ok(KITAB.filter(b => b.mazhab === m).length >= 3, m);
  assert.deepEqual(KITAB.filter(b => b.hakCipta).map(b => b.k), ['manhaji', 'zuhaili']);
  const hal = (tajuk, orang) => `<html><head><title>${tajuk} - المكتبة الشاملة</title></head><body><h1><a href="/book/1">${tajuk}</a></h1><a href="https://shamela.ws/author/44">${orang}</a><div>الكتاب: ${tajuk}<br>المؤلف: ${orang} (المتوفى: ٦٢٠هـ)</div></body></html>`;
  const ib = hal('كتاب المغني لابن قدامة - ط مكتبة القاهرة', 'أبو محمد موفق الدين عبد الله بن أحمد بن محمد بن قدامة'), sy = hal('كتاب مغني المحتاج إلى معرفة معاني ألفاظ المنهاج', 'شمس الدين، محمد بن أحمد الخطيب الشربيني');
  assert.equal(semakHalaman('ibnqudamah', ib).ok, true);
  assert.equal(semakHalaman('mughni', sy).ok, true);
  assert.match(semakHalaman('ibnqudamah', sy).sebab, /^tajuk tidak sepadan/);
  // Tajuk betul tetapi pengarang lain atau tiada maklumat pengarang: ditolak walaupun nama itu ada di tempat lain pada halaman
  assert.match(semakHalaman('raudhah', hal('روضة الطالبين وعمدة المفتين', 'مؤلف آخر') + '<p>النووي</p>').sebab, /^pengarang tidak sepadan/);
  assert.match(semakHalaman('raudhah', '<title>كتاب روضة الطالبين</title><p>النووي</p>').sebab, /tiada maklumat pengarang/);
  assert.equal(telahSah({}, KITAB[0]), false);
  assert.equal(telahSah({ [KITAB[0].k]: { kunci: 'lain' } }, KITAB[0]), false);
  // Muka surat bergambar mengatasi muka surat yang hanya ada pautan PDF; tanpa gambar, naskhah pertama kekal
  const ocr = { 1: [1, 9], 2: [2, 9], 3: [3, 9] }, lain = { 11: [2, 9], 12: [3, 9], 13: [4, 9] };
  assert.deepEqual(gabung([{ ocr: [ocr], gambar: [false] }, { ocr: [lain], gambar: [true] }], 4), { peta: { 1: [0, 1], 2: [1, 11], 3: [1, 12], 4: [1, 13] }, gambar: 3 });
  assert.deepEqual(gabung([{ ocr: [ocr], gambar: [true] }, { ocr: [lain], gambar: [true] }], 4).peta, { 1: [0, 1], 2: [0, 2], 3: [0, 3], 4: [1, 13] });
  assert.deepEqual(gabung([{ ocr: [ocr], gambar: [false] }, { ocr: [lain], gambar: [false] }], 4), { peta: { 1: [0, 1], 2: [0, 2], 3: [0, 3], 4: [1, 13] }, gambar: 0 });
  // Padanan rangka huruf: OCR cetakan lama yang mencantum perkataan dan tersilap titik huruf masih dikenali; kitab lain tidak
  {
    const { indeksHuruf, padanHuruf } = await import('./scripts/huruf.mjs'), { bina } = await import('./scripts/peta.mjs');
    let b = 7; const rawak = n => (b = (b * 48271) % 2147483647) % n, H = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', TITIK = { ب: 'ت', ف: 'ق', ح: 'ج', ص: 'ض', د: 'ذ' };
    const kata = () => Array.from({ length: 3 + rawak(4) }, () => H[rawak(H.length)]).join(''), hlm = n => Array.from({ length: n }, kata).join(' ');
    const kitab = Array.from({ length: 40 }, () => hlm(200)), I = indeksHuruf(kitab);
    const rosak = t => [...t.replace(/ /g, () => rawak(3) ? '' : ' ')].map(c => rawak(12) ? TITIK[c] || c : H[rawak(H.length)]).join('');
    for (const i of [0, 17, 39]) assert.equal(padanHuruf(rosak(kitab[i]), I)?.n, i + 1);
    assert.equal(padanHuruf(hlm(200), I), null);
    assert.equal(padanHuruf(kitab[3] + kitab[30], I), null, 'dua halaman yang berjauhan sama kuat: tidak pasti');
    // Tiga halaman pendek pada satu muka surat: ketiga-tiganya dipetakan
    const pendek = Array.from({ length: 40 }, () => hlm(30)), m = padanHuruf(pendek.slice(9, 12).join(' '), indeksHuruf(pendek));
    assert.deepEqual([m.n, ...m.lain.map(x => x[0])].sort((x, y) => x - y), [10, 11, 12]);
    assert.deepEqual(bina([{ 5: [11, 0.9, [10, 0.8], [12, 0.4]], 6: [13, 0.9, [12, 0.7]], 7: [14, 0.9] }], 20), { 10: [0, 5], 11: [0, 5], 12: [0, 6], 13: [0, 6], 14: [0, 7] });
    assert.deepEqual(bina([{ 5: [10, 0.9, [13, 0.8]] }], 20), { 10: [0, 5], 11: [0, 5], 12: [0, 5], 13: [0, 5] });
  }
  assert.deepEqual(teksDjvu('<BODY><OBJECT data="a"><WORD coords="1">باب</WORD> <WORD>الصلوة&amp;&#1575;</WORD></OBJECT><OBJECT data="b"/><OBJECT><WORD>کتاب</WORD></OBJECT></BODY>'), ['باب الصلوة&ا', '', 'كتاب']);
  const lip = kiraLiputan(['a', '', 'c', 'd'], { peta: { 1: [0, 1], 3: [1, 5], 4: [1, 6] }, paparan: [null, { gambar: 'x' }] });
  assert.deepEqual(lip, { hlm: 4, teks: 3, pdf: 3, gambar: 2 });
  assert.deepEqual(jumlah([lip, kiraLiputan(null, undefined, 10)]), { hlm: 14, teks: 3, pdf: 3, gambar: 2 });
  // Nama yang mirip tidak bercampur antara mazhab
  assert.deepEqual(kitabDisebut('Mughni al-Muhtaj'), ['mughni']);
  assert.deepEqual(kitabDisebut('al-Mughni karya Ibn Qudamah'), ['ibnqudamah']);
  assert.deepEqual(kitabDisebut('al-Majmu’ Syarh al-Muhazzab'), ['majmu']);
  assert.deepEqual(kitabDisebut('Nihayah al-Muhtaj'), ['nihayah']);
  assert.deepEqual(kitabDisebut('Hasyiah Ibn ‘Abidin'), ['raddmuhtar']);
  // Teks yang sama dalam kitab mazhab lain tidak dianggap rujukan artikel jika kitab itu tidak disebut
  const { padanKitab } = await import('./src/padan-kitab.js');
  const nas = 'ومن اشترى دارا ولم يرها ثم رآها بعد ذلك فله الخيار ان شاء امضى البيع وان شاء رده على بائعه';
  assert.equal(padanKitab([{ id: 1, teks: `Ulama menyatakan: ${nas}.` }], { quduri: [nas] }).size, 0);
  assert.equal(padanKitab([{ id: 1, teks: `Ulama menyatakan: ${nas}.` }], { muhazzab: [nas] }).get(1)[0].k, 'muhazzab');
  assert.equal(padanKitab([{ id: 1, teks: `Dalam Mukhtasar al-Quduri: ${nas}.` }], { quduri: [nas] }).get(1)[0].k, 'quduri');
  console.log('kitab empat mazhab OK');
}
