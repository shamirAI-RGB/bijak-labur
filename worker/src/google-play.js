/*
 * Ar-Rushd: pengesahan langganan Google Play (app Android)
 *
 * POST /play/sahkan  { device, token }  -> { ok, plan, exp, licence, play: { status, tamat, auto, percubaan } }
 *
 * App menghantar token pembelian; pelayan bertanya terus kepada Google Play Developer API
 * (purchases.subscriptionsv2.get), mengikat token kepada satu akaun Ar-Rushd, menyimpan hak pada akaun itu,
 * kemudian barulah mengakui (acknowledge) pembelian. Google memulangkan wang pembelian yang tidak diakui dalam 3 hari.
 *
 * Pembaharuan tanpa notifikasi masa nyata Google: token disimpan pada akaun dan disemak semula apabila app atau laman
 * dibuka (/akaun/sesi) atau token dihantar semula, mengikut jedaSemak(). Kegagalan sementara Google tidak menarik balik hak.
 *
 * Rahsia: GOOGLE_PLAY_SA (JSON akaun perkhidmatan). Tanpa rahsia ini /play/sahkan memulangkan 503 dan ciri lain tidak terjejas.
 * Token pembelian dan token OAuth tidak pernah ditulis dalam log.
 */
import { authed, callDO, cleanDevice, licenceFor } from './akaun.js';
import { semakApple } from './app-store.js';

export const PAKEJ = 'com.arrushd.app';
// Produk langganan yang dijual -> pelan. Pelan lama (Pelajar, Pelabur) tidak pernah dijual dalam app.
export const PRODUK = new Map([['bl_lengkap', 'lengkap']]);

const minit = 60, jam = 3600, hari = 86400;
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';
const OAUTH = 'https://oauth2.googleapis.com/token';
const SKOP = 'https://www.googleapis.com/auth/androidpublisher';
const HAD_MASA = 6000;
// Google mencuba caj semula sehingga sehari (tempoh ihsan senyap) sementara langganan masih ACTIVE
const IHSAN_SENYAP = 2 * hari;
const nowSec = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// ID akaun kabur yang dihantar bersama pembelian (had Google: 64 aksara, tiada maklumat peribadi).
// js/premium.js mengira nilai yang sama; ubah kedua-duanya bersama.
export const idKabur = uid => sha256(`arrushd-play:${uid}`);
// Token Google jauh lebih panjang daripada 20 aksara; aksara lain ditolak supaya laluan API tidak boleh diubah
const cleanToken = t => typeof t === 'string' && /^[A-Za-z0-9._~-]{20,2000}$/.test(t) ? t : null;

/* ---------- Token OAuth daripada akaun perkhidmatan ---------- */
let oauth = { id: null, token: null, until: 0 };
export function resetOauth() { oauth = { id: null, token: null, until: 0 }; }

function akaunPerkhidmatan(env) {
  if (!env.GOOGLE_PLAY_SA) return null;
  try {
    const sa = JSON.parse(env.GOOGLE_PLAY_SA);
    if (sa && typeof sa.client_email === 'string' && typeof sa.private_key === 'string') return sa;
  } catch {}
  console.log('Google Play: GOOGLE_PLAY_SA bukan JSON akaun perkhidmatan yang sah');
  return null;
}

async function tokenOauth(env, baharu) {
  const sa = akaunPerkhidmatan(env);
  if (!sa) return null;
  const id = `${sa.client_email}|${sa.private_key_id}`;
  if (!baharu && oauth.id === id && Date.now() < oauth.until) return oauth.token;
  const t = nowSec();
  const isi = o => b64url(enc.encode(JSON.stringify(o)));
  const body = `${isi({ alg: 'RS256', typ: 'JWT', kid: sa.private_key_id })}.${isi({ iss: sa.client_email, scope: SKOP, aud: OAUTH, iat: t, exp: t + jam })}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(body));
  const r = await fetch(OAUTH, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(HAD_MASA),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${body}.${b64url(sig)}` })
  });
  if (!r.ok) { console.log('Google Play: token OAuth ditolak', r.status); return null; }
  const d = await r.json();
  if (!d.access_token) return null;
  oauth = { id, token: d.access_token, until: Date.now() + Math.max(0, (d.expires_in || jam) - 5 * minit) * 1000 };
  return oauth.token;
}

// Panggil Google Play Developer API. Pulangkan Response, atau null jika Google tidak dapat dihubungi.
async function google(env, laluan, init = {}) {
  try {
    for (const baharu of [false, true]) {
      const tok = await tokenOauth(env, baharu);
      if (!tok) return null;
      const r = await fetch(API + PAKEJ + laluan, { ...init, headers: { authorization: `Bearer ${tok}`, ...init.headers }, signal: AbortSignal.timeout(HAD_MASA) });
      if (r.status !== 401 || baharu) return r;
    }
  } catch (e) {
    // Nama ralat sahaja: mesej atau URL boleh mengandungi token pembelian
    console.log('Google Play: tidak dapat dihubungi', e && e.name);
  }
  return null;
}

/* ---------- Keadaan langganan ---------- */
const STATUS = new Map([
  ['SUBSCRIPTION_STATE_ACTIVE', 'aktif'],
  ['SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'ihsan'],
  ['SUBSCRIPTION_STATE_CANCELED', 'batal'],          // dibatalkan, sah sehingga tarikh tamat
  ['SUBSCRIPTION_STATE_ON_HOLD', 'tahan'],
  ['SUBSCRIPTION_STATE_PAUSED', 'jeda'],
  ['SUBSCRIPTION_STATE_EXPIRED', 'tamat'],           // termasuk yang dibayar balik dan ditarik balik (revoked)
  ['SUBSCRIPTION_STATE_PENDING', 'tertunda'],
  ['SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED', 'tamat']
]);

/**
 * Tafsir SubscriptionPurchaseV2. Pulangkan { status, pelan, produk, tamat, hak, auto, percubaan } atau { ralat }.
 * hak = saat Unix hak tamat, atau 0 jika tiada hak.
 */
export function tafsir(d, t = nowSec()) {
  const item = (Array.isArray(d.lineItems) ? d.lineItems : []).filter(i => i && PRODUK.has(i.productId))
    .map(i => ({ i, x: Math.floor(Date.parse(i.expiryTime) / 1000) || 0 })).sort((a, b) => b.x - a.x)[0];
  if (!item) return { ralat: 'produk' };
  let status = STATUS.get(d.subscriptionState);
  if (!status) return { ralat: 'keadaan' };
  const tamat = item.x;
  // Digantikan oleh pembelian lain (naik taraf atau langgan semula): token baharu yang membawa hak
  if (d.canceledStateContext && d.canceledStateContext.replacementCancellation) status = 'tamat';
  let hak = 0;
  if (['aktif', 'ihsan', 'batal'].includes(status) && tamat > t) hak = tamat;
  else if (['aktif', 'ihsan'].includes(status) && tamat > t - IHSAN_SENYAP) hak = t + jam;
  if (status === 'batal' && !hak) status = 'tamat';
  return { status, pelan: PRODUK.get(item.i.productId), produk: item.i.productId, tamat, hak,
    auto: !!(item.i.autoRenewingPlan && item.i.autoRenewingPlan.autoRenewEnabled), percubaan: !!(item.i.offerPhase && item.i.offerPhase.freeTrial) };
}

/** Berapa lama keputusan terakhir boleh digunakan sebelum Google ditanya semula (saat) */
export function jedaSemak(r, t = nowSec()) {
  if (r.gagal) return 2 * minit;
  if (['tahan', 'jeda'].includes(r.status)) return 10 * minit;
  if (r.status === 'tamat') return hari;
  if (!r.akui) return 5 * minit;                 // pengakuan belum berjaya: cuba lagi sebelum Google memulangkan wang
  const baki = r.tamat - t;
  return baki > hari ? 12 * jam : baki > jam ? jam : minit;
}
export const perluSemak = (r, t = nowSec()) => t - Math.max(r.semak || 0, r.gagal || 0) >= jedaSemak(r, t);

/* ---------- Pengesahan ---------- */
const bilPlay = h => `GP-${h.slice(0, 16)}`;
const GAGAL = { status: 503, data: { code: 'sementara', error: 'Google Play tidak dapat dihubungi buat masa ini. Langganan anda belum disahkan; kami akan cuba lagi sebentar.' } };
const LAIN = { status: 403, data: { code: 'akaun-lain', error: 'Langganan Google Play ini milik akaun Ar-Rushd lain. Log masuk dengan akaun yang membelinya.' } };

/**
 * Tanya Google tentang satu token dan kemas kini akaun uid.
 * Pulangkan { data: ringkasan akaun, play }, { ganti } jika token telah digantikan, atau { ralat: { status, data } }.
 */
async function semakGoogle(env, uid, token, h) {
  const u = `u:${uid}`, g = `g:${h}`;
  // Hak yang masih sah kekal apabila Google gagal
  const gagal = async () => { await callDO(env, u, { op: 'playGagal', h }); return { ralat: GAGAL }; };
  const r = await google(env, `/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`);
  if (!r) return gagal();
  if (r.status === 410) {
    // Token tamat lebih 60 hari: tidak lagi wujud pada Google
    await callDO(env, u, { op: 'playBuang', h });
    return { ralat: { status: 410, data: { code: 'tamat', error: 'Langganan Google Play ini telah lama tamat.' } } };
  }
  if (r.status === 400 || r.status === 404) {
    console.log('Google Play: token tidak dikenali', r.status);
    // Token yang pernah disahkan tidak dibuang di sini: 404 juga berpunca daripada tetapan Play Console yang salah
    await callDO(env, u, { op: 'playGagal', h });
    return { ralat: { status: 400, data: { code: 'token', error: 'Google Play tidak mengenali pembelian ini.' } } };
  }
  if (!r.ok) { console.log('Google Play: subscriptionsv2.get', r.status); return gagal(); }
  const d = await r.json().catch(() => null);
  if (!d || typeof d !== 'object') return gagal();

  const k = tafsir(d);
  if (k.ralat === 'produk') return { ralat: { status: 400, data: { code: 'produk', error: 'Pembelian ini bukan langganan Ar-Rushd Premium.' } } };
  if (k.ralat) { console.log('Google Play: keadaan tidak dikenali', String(d.subscriptionState).slice(0, 60)); return gagal(); }

  // Pemilik: ID kabur semasa pembelian diutamakan; jika tiada, pemilik token yang digantikan atau yang tamat
  const luar = d.outOfAppPurchaseContext || {};
  const id = [d.externalAccountIdentifiers, luar.expiredExternalAccountIdentifiers].map(x => x && x.obfuscatedExternalAccountId).find(Boolean);
  const lama = typeof d.linkedPurchaseToken === 'string' && d.linkedPurchaseToken ? await sha256(d.linkedPurchaseToken) : null;
  if (id) { if (id !== await idKabur(uid)) return { ralat: LAIN }; }
  else for (const x of [lama, luar.expiredPurchaseToken && await sha256(luar.expiredPurchaseToken)]) {
    if (!x) continue;
    const pemilik = (await callDO(env, `g:${x}`, { op: 'playLihat' })).data.uid;
    if (pemilik && pemilik !== uid) return { ralat: LAIN };
  }

  // Bayaran belum selesai: jangan ikat, beri hak, gantikan token lama atau akui pembelian
  if (k.status === 'tertunda') {
    const s = await callDO(env, u, { op: 'playRingkas' });
    return { data: s.data, play: { status: 'tertunda', tamat: null, auto: false, percubaan: false } };
  }

  // Satu token untuk satu akaun sahaja (operasi atom dalam objek token)
  const milik = await callDO(env, g, { op: 'playMilik', uid });
  if (milik.status === 403) return { ralat: LAIN };
  if (milik.status !== 200) return { ganti: true };

  const perluAkui = d.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING' && k.hak > 0;
  const rekod = { token, status: k.status, tamat: k.tamat, auto: k.auto, percubaan: k.percubaan, akui: !perluAkui };
  let s = await callDO(env, u, { op: 'playSimpan', h, rekod, ent: k.hak ? { p: k.pelan, x: k.hak, b: bilPlay(h) } : null });

  // Token lama tidak boleh terus menghidupkan akaun kedua
  if (lama && lama !== h) {
    const pg = await callDO(env, `g:${lama}`, { op: 'playGanti', oleh: h });
    if (pg.data.uid) {
      const b = await callDO(env, `u:${pg.data.uid}`, { op: 'playBuang', h: lama });
      if (pg.data.uid === uid) s = b;
    }
  }

  // Akui hanya selepas hak direkod. Kegagalan di sini dicuba semula dalam semakan seterusnya.
  if (perluAkui) {
    const badan = d.outOfAppPurchaseContext ? { externalAccountIds: { obfuscatedAccountId: await idKabur(uid) } } : {};
    const a = await google(env, `/purchases/subscriptions/${encodeURIComponent(k.produk)}/tokens/${encodeURIComponent(token)}:acknowledge`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(badan) });
    if (a && a.ok) await callDO(env, u, { op: 'playAkui', h });
    else console.log('Google Play: pengakuan pembelian gagal', a ? a.status : 'tiada jawapan');
  }
  return { data: s.data, play: { status: k.status, tamat: k.tamat, auto: k.auto, percubaan: k.percubaan } };
}

/** Semak semula langganan Google Play dan App Store yang tersimpan pada akaun apabila tiba masanya. Pulangkan ringkasan baharu atau null. */
export async function segarPlay(env, uid) {
  const l = await callDO(env, `u:${uid}`, { op: 'playPerlu' });
  if (!(l.data.senarai || []).length) return null;
  for (const { h, token, toko } of l.data.senarai) await (toko === 'apple' ? semakApple : semakGoogle)(env, uid, token, h);
  return (await callDO(env, `u:${uid}`, { op: 'playRingkas' })).data;
}

export const playSedia = env => !!env.GOOGLE_PLAY_SA;

export async function handlePlay(req, env, path, sign) {
  if (path !== '/play/sahkan') return { status: 404, data: { error: 'Tidak dijumpai' } };
  const who = await authed(req, env);
  if (who.error) return who.error;
  if (!playSedia(env) || !env.LICENSE_PRIVATE_JWK) return { status: 503, data: { code: 'belum', error: 'Pengesahan langganan Google Play belum disediakan pada pelayan. Langganan anda belum dapat diaktifkan.' } };
  if (env.PLAY_LIMIT && !(await env.PLAY_LIMIT.limit({ key: who.uid })).success)
    return { status: 429, data: { code: 'had', error: 'Terlalu banyak permintaan. Cuba lagi sebentar.' } };
  const b = await req.json().catch(() => null) || {};
  const device = cleanDevice(b.device), token = cleanToken(b.token);
  if (!device) return { status: 400, data: { error: 'Peranti tidak sah.' } };
  if (!token) return { status: 400, data: { code: 'token', error: 'Token pembelian tidak sah.' } };

  const u = `u:${who.uid}`, h = await sha256(token);
  const kini = await callDO(env, u, { op: 'playRingkas', device, h });
  if (kini.status !== 200) return kini;
  const jawab = async (ringkas, play) => {
    // Medan simpanan (rekod, playSemak) tidak dihantar kepada pelanggan
    const { trialUsed, plan, exp, bill, switchesLeft } = ringkas;
    return { status: 200, data: { ok: true, trialUsed, plan, exp, bill, switchesLeft, play, licence: await licenceFor(env, sign, who.uid, device, ringkas) } };
  };
  const tamatLama = { status: 'tamat', tamat: null, auto: false, percubaan: false };

  // Token milik akaun lain atau yang telah diganti ditolak tanpa menghubungi Google
  const rec = (await callDO(env, `g:${h}`, { op: 'playLihat' })).data;
  if (rec.uid && rec.uid !== who.uid) return LAIN;
  if (rec.ganti) return jawab(kini.data, tamatLama);
  const r = kini.data.rekod;
  const simpanan = x => jawab(x, { status: x.rekod.status, tamat: x.rekod.tamat, auto: x.rekod.auto, percubaan: x.rekod.percubaan });
  if (r && !r.perlu && (!r.gagal || r.hidup)) return simpanan(kini.data);
  if (r && !r.perlu) return GAGAL;

  const s = await semakGoogle(env, who.uid, token, h);
  if (s.ganti) return jawab(kini.data, tamatLama);
  if (s.ralat === GAGAL) {
    // Google gagal seketika, tetapi hak yang direkod masih sah: teruskan dengan rekod itu
    const x = (await callDO(env, u, { op: 'playRingkas', h })).data;
    return x.rekod && x.rekod.hidup ? simpanan(x) : GAGAL;
  }
  return s.ralat || jawab(s.data, s.play);
}
