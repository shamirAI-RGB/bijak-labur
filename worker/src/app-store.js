/*
 * Ar-Rushd: pengesahan langganan App Store (app iPhone dan iPad)
 *
 * POST /apple/sahkan  { device, token }  -> { ok, plan, exp, licence, play: { status, tamat, auto, percubaan } }
 *
 * token ialah transactionId StoreKit 2. Nombor itu bukan rahsia, jadi ia tidak pernah dipercayai dengan sendirinya:
 * pelayan bertanya terus kepada App Store Server API (Get All Subscription Statuses), dan hak hanya diberi kepada akaun
 * yang appAccountToken-nya direkod oleh Apple semasa pembelian. Data JWS diterima terus daripada Apple melalui TLS.
 *
 * Rekod disimpan dan disemak semula bersama langganan Google Play (a.play dalam akaun.js, medan toko: 'apple').
 *
 * Rahsia: APPLE_IAP_KEY (isi fail .p8), APPLE_IAP_KEY_ID, APPLE_IAP_ISSUER_ID. Tanpa ketiga-tiganya /apple/sahkan memulangkan 503.
 */
import { authed, callDO, cleanDevice, licenceFor } from './akaun.js';

export const BUNDLE = 'com.arrushd.app';
export const PRODUK_APPLE = new Map([['bl.lengkap.bulanan', 'lengkap']]);

// App yang belum diterbitkan, TestFlight dan penyemak Apple menggunakan persekitaran sandbox
const API = ['https://api.storekit.apple.com', 'https://api.storekit-sandbox.apple.com'];
const minit = 60, jam = 3600, hari = 86400;
const HAD_MASA = 6000;
const nowSec = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();
const sha256 = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const isiJws = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(s).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));

// appAccountToken mesti UUID. js/premium.js mengira nilai yang sama; ubah kedua-duanya bersama.
export async function uuidAkaun(uid) {
  const b = (await sha256(`arrushd-apple:${uid}`)).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x80; b[8] = (b[8] & 0x3f) | 0x80;
  return hex(b).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

export const appleSedia = env => !!(env.APPLE_IAP_KEY && env.APPLE_IAP_KEY_ID && env.APPLE_IAP_ISSUER_ID);

/* ---------- Panggilan kepada Apple ---------- */
let jwt = { id: null, token: null, until: 0 };
export function resetJwt() { jwt = { id: null, token: null, until: 0 }; }

async function tokenApple(env) {
  const id = `${env.APPLE_IAP_ISSUER_ID}|${env.APPLE_IAP_KEY_ID}`;
  if (jwt.id === id && Date.now() < jwt.until) return jwt.token;
  const t = nowSec(), isi = o => b64url(enc.encode(JSON.stringify(o)));
  const body = `${isi({ alg: 'ES256', kid: env.APPLE_IAP_KEY_ID.trim(), typ: 'JWT' })}.${isi({ iss: env.APPLE_IAP_ISSUER_ID.trim(), iat: t, exp: t + 30 * minit, aud: 'appstoreconnect-v1', bid: BUNDLE })}`;
  const der = Uint8Array.from(atob(env.APPLE_IAP_KEY.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body));
  jwt = { id, token: `${body}.${b64url(sig)}`, until: Date.now() + 25 * minit * 1000 };
  return jwt.token;
}

// Pulangkan Response pertama yang mengenali transaksi, atau null jika Apple tidak dapat dihubungi
async function apple(env, transaksi) {
  try {
    const tok = await tokenApple(env);
    let r;
    for (const asal of API) {
      r = await fetch(`${asal}/inApps/v1/subscriptions/${transaksi}`, { headers: { authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(HAD_MASA) });
      // 404: transaksi persekitaran lain. 401: pengeluaran menolak app yang belum diterbitkan.
      if (r.status !== 404 && r.status !== 401) return r;
    }
    if (r.status === 401) resetJwt();
    return r;
  } catch (e) {
    console.log('App Store: tidak dapat dihubungi', e && e.name);
    return null;
  }
}

/* ---------- Keadaan langganan ---------- */
const STATUS = new Map([[1, 'aktif'], [2, 'tamat'], [3, 'tahan'], [4, 'ihsan'], [5, 'tamat']]);

/** Tafsir StatusResponse. Pulangkan { asal, transaksi, akaun, status, pelan, tamat, hak, auto, percubaan } atau { ralat }. */
export function tafsirApple(d, t = nowSec()) {
  if (d.bundleId !== BUNDLE) return { ralat: 'produk' };
  const semua = (Array.isArray(d.data) ? d.data : []).flatMap(g => Array.isArray(g.lastTransactions) ? g.lastTransactions : [])
    .map(x => ({ x, tx: isiJws(x.signedTransactionInfo), rn: x.signedRenewalInfo ? isiJws(x.signedRenewalInfo) : {} }))
    .filter(({ tx }) => tx.bundleId === BUNDLE && PRODUK_APPLE.has(tx.productId) && tx.originalTransactionId)
    .sort((a, b) => (b.tx.expiresDate || 0) - (a.tx.expiresDate || 0));
  if (!semua.length) return { ralat: 'produk' };
  const { x, tx, rn } = semua[0];
  let status = STATUS.get(x.status);
  if (!status) return { ralat: 'keadaan' };
  const saat = ms => Math.floor((+ms || 0) / 1000);
  const tamat = status === 'ihsan' ? Math.max(saat(rn.gracePeriodExpiresDate), saat(tx.expiresDate)) : saat(tx.expiresDate);
  const auto = rn.autoRenewStatus === 1;
  if (tx.revocationDate) status = 'tamat';
  let hak = 0;
  if (['aktif', 'ihsan'].includes(status)) hak = tamat > t ? tamat : auto && tamat > t - hari ? t + jam : 0;
  if (!hak && ['aktif', 'ihsan'].includes(status)) status = 'tamat';
  else if (status === 'aktif' && !auto) status = 'batal';   // dibatalkan, sah sehingga tarikh tamat
  return { asal: String(tx.originalTransactionId), transaksi: String(tx.transactionId || tx.originalTransactionId), akaun: String(tx.appAccountToken || '').toLowerCase() || null,
    status, pelan: PRODUK_APPLE.get(tx.productId), tamat, hak, auto, percubaan: tx.offerType === 1 && tx.offerDiscountType === 'FREE_TRIAL' };
}

/* ---------- Pengesahan ---------- */
const GAGAL = { status: 503, data: { code: 'sementara', error: 'App Store tidak dapat dihubungi buat masa ini. Langganan anda belum disahkan; kami akan cuba lagi sebentar.' } };
const LAIN = { status: 403, data: { code: 'akaun-lain', error: 'Langganan App Store ini milik akaun Ar-Rushd lain. Log masuk dengan akaun yang membelinya.' } };
const TIADA = { status: 403, data: { code: 'tiada-akaun', error: 'Langganan App Store ini tidak dipautkan kepada mana-mana akaun Ar-Rushd. Hubungi kami untuk bantuan.' } };

/**
 * Tanya Apple tentang satu transaksi dan kemas kini akaun uid. h ialah kunci rekod yang sudah wujud (semakan semula), jika ada.
 * Pulangkan { data, play } atau { ralat: { status, data } }.
 */
export async function semakApple(env, uid, transaksi, h) {
  const u = `u:${uid}`;
  const gagal = async () => { if (h) await callDO(env, u, { op: 'playGagal', h }); return { ralat: GAGAL }; };
  const r = await apple(env, transaksi);
  if (!r) return gagal();
  if (r.status === 400 || r.status === 404) {
    if (h) await callDO(env, u, { op: 'playGagal', h });
    return { ralat: { status: 400, data: { code: 'token', error: 'App Store tidak mengenali pembelian ini.' } } };
  }
  if (!r.ok) { console.log('App Store: status langganan', r.status); return gagal(); }
  let k;
  try { k = tafsirApple(await r.json()); } catch { k = { ralat: 'bentuk' }; }
  if (k.ralat === 'produk') return { ralat: { status: 400, data: { code: 'produk', error: 'Pembelian ini bukan langganan Ar-Rushd Premium.' } } };
  if (k.ralat) { console.log('App Store: jawapan tidak dikenali', k.ralat); return gagal(); }

  // Satu langganan (originalTransactionId) untuk satu akaun: akaun yang membuat pembelian terakhir menurut Apple
  h = hex(await sha256(`apple:${k.asal}`));
  const g = `g:${h}`, pemilik = (await callDO(env, g, { op: 'playLihat' })).data.uid;
  if (k.akaun ? k.akaun !== await uuidAkaun(uid) : pemilik !== uid) {
    await callDO(env, u, { op: 'playBuang', h });
    return { ralat: k.akaun || pemilik ? LAIN : TIADA };
  }
  // Apple mengekalkan originalTransactionId apabila Apple ID yang sama melanggan semula dengan akaun Ar-Rushd lain
  const lama = (await callDO(env, g, { op: 'playPindah', uid })).data.uid;
  if (lama && lama !== uid) await callDO(env, `u:${lama}`, { op: 'playBuang', h });

  const rekod = { toko: 'apple', token: k.transaksi, status: k.status, tamat: k.tamat, auto: k.auto, percubaan: k.percubaan, akui: true };
  const s = await callDO(env, u, { op: 'playSimpan', h, rekod, ent: k.hak ? { p: k.pelan, x: k.hak, b: `AP-${h.slice(0, 16)}` } : null });
  return { data: s.data, play: { status: k.status, tamat: k.tamat, auto: k.auto, percubaan: k.percubaan } };
}

export async function handleApple(req, env, path, sign) {
  if (path !== '/apple/sahkan') return { status: 404, data: { error: 'Tidak dijumpai' } };
  const who = await authed(req, env);
  if (who.error) return who.error;
  if (!appleSedia(env) || !env.LICENSE_PRIVATE_JWK) return { status: 503, data: { code: 'belum', error: 'Pengesahan langganan App Store belum disediakan pada pelayan. Langganan anda belum dapat diaktifkan.' } };
  if (env.PLAY_LIMIT && !(await env.PLAY_LIMIT.limit({ key: who.uid })).success)
    return { status: 429, data: { code: 'had', error: 'Terlalu banyak permintaan. Cuba lagi sebentar.' } };
  const b = await req.json().catch(() => null) || {};
  const device = cleanDevice(b.device), token = typeof b.token === 'string' && /^\d{1,30}$/.test(b.token) ? b.token : null;
  if (!device) return { status: 400, data: { error: 'Peranti tidak sah.' } };
  if (!token) return { status: 400, data: { code: 'token', error: 'Nombor transaksi tidak sah.' } };

  const u = `u:${who.uid}`;
  const kini = await callDO(env, u, { op: 'playRingkas', device, transaksi: token });
  if (kini.status !== 200) return kini;
  const jawab = async (ringkas, play) => {
    const { trialUsed, plan, exp, bill, switchesLeft } = ringkas;
    return { status: 200, data: { ok: true, trialUsed, plan, exp, bill, switchesLeft, play, licence: await licenceFor(env, sign, who.uid, device, ringkas) } };
  };
  const simpanan = x => jawab(x, { status: x.rekod.status, tamat: x.rekod.tamat, auto: x.rekod.auto, percubaan: x.rekod.percubaan });
  const r = kini.data.rekod;
  if (r && !r.perlu) return !r.gagal || r.hidup ? simpanan(kini.data) : GAGAL;

  const s = await semakApple(env, who.uid, token, r ? r.h : null);
  if (s.ralat === GAGAL && r) {
    // Apple gagal seketika, tetapi hak yang direkod masih sah
    const x = (await callDO(env, u, { op: 'playRingkas', h: r.h })).data;
    return x.rekod && x.rekod.hidup ? simpanan(x) : GAGAL;
  }
  return s.ralat || jawab(s.data, s.play);
}
