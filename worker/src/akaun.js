/*
 * Ar-Rushd: akaun pengguna dan had satu peranti
 *
 * Log masuk dibuat oleh Firebase Authentication (Google, Facebook, nombor telefon, e-mel).
 * Pelayan ini mengesahkan token ID Firebase, kemudian menyimpan peranti aktif setiap akaun
 * dalam Durable Object (satu objek bagi setiap akaun, pelan percuma Cloudflare).
 *
 * POST /akaun/sesi        { device, label, takeover }  -> { licence, ... } atau 409 peranti lain
 * POST /akaun/percubaan   { device }                   -> { licence }  percubaan 1 hari, sekali bagi setiap akaun
 * POST /akaun/keluar      { device }                   -> { ok }       lepaskan peranti ini
 * POST /akaun/padam       { device, sah: 'PADAM' }     -> { ok }       padam akaun log masuk, rekod akaun dan data Komuniti
 */
import { perluSemak, playSedia, segarPlay } from './google-play.js';
import { appleSedia } from './app-store.js';
import { padamKomuniti } from './komuniti.js';

export const TRIAL_DAYS = 1;
// Lesen dalam peranti mesti diperbaharui dalam tempoh ini. Peranti lama yang luar talian
// kehilangan Premium selewat-lewatnya selepas tempoh ini.
export const LICENCE_GRACE_DAYS = 7;
// Langganan kedai app boleh ditarik balik bila-bila masa, dan Tanya AI sentiasa memerlukan talian: lesen lebih singkat
const LICENCE_PLAY_DAYS = 1;
const SWITCH_WINDOW_DAYS = 30;
const day = 86400;
const nowSec = () => Math.floor(Date.now() / 1000);

const b64urlBytes = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64urlJSON = s => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

/* ---------- Token ID Firebase ---------- */
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwksCache = { keys: null, until: 0 };

async function googleKeys(force) {
  if (!force && jwksCache.keys && Date.now() < jwksCache.until) return jwksCache.keys;
  const r = await fetch(JWKS_URL);
  if (!r.ok) throw new Error('Kunci Google tidak dapat dimuatkan');
  const age = +((r.headers.get('cache-control') || '').match(/max-age=(\d+)/) || [])[1] || 3600;
  jwksCache = { keys: (await r.json()).keys || [], until: Date.now() + age * 1000 };
  return jwksCache.keys;
}

export function resetKeyCache() { jwksCache = { keys: null, until: 0 }; }

// Pulangkan tuntutan token jika sah, atau null
export async function verifyIdToken(token, projectId) {
  try {
    if (!projectId) return null;
    const [h, p, s] = String(token || '').split('.');
    if (!h || !p || !s) return null;
    const head = b64urlJSON(h), claims = b64urlJSON(p), t = nowSec();
    if (head.alg !== 'RS256' || !head.kid) return null;
    if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!claims.sub || typeof claims.sub !== 'string' || claims.sub.length > 128) return null;
    if (!(claims.exp > t) || !(claims.iat <= t + 300) || !(claims.auth_time <= t + 300)) return null;
    let jwk = (await googleKeys()).find(k => k.kid === head.kid);
    if (!jwk) jwk = (await googleKeys(true)).find(k => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(s), new TextEncoder().encode(`${h}.${p}`));
    return ok ? claims : null;
  } catch { return null; }
}

// Setiap akaun wajib ada kata laluan: semak dengan Firebase sama ada penyedia "password" dipautkan
export async function hasPassword(idToken, env) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken })
  });
  if (!r.ok) return false;
  const u = ((await r.json()).users || [])[0];
  return !!u && (u.providerUserInfo || []).some(p => p.providerId === 'password');
}

// Percubaan hanya untuk e-mel yang disahkan, atau log masuk Google/Facebook (e-mel disahkan oleh penyedia).
// Elak akaun e-mel palsu tanpa had untuk percubaan berulang. Token mungkin lama, jadi semak semula dengan Firebase.
export async function verifiedEmail(who, env) {
  const c = who.claims;
  if (c.email_verified === true || ['google.com', 'facebook.com'].includes(c.firebase && c.firebase.sign_in_provider)) return true;
  if (!env.FIREBASE_API_KEY) return false;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: who.token })
  });
  if (!r.ok) return false;
  const u = ((await r.json()).users || [])[0];
  return !!(u && u.emailVerified);
}

// Akaun pemilik boleh aktif pada dua peranti serentak. E-mel disimpan sebagai rahsia pelayan AKAUN_DUA_PERANTI
// (dipisahkan koma) supaya tidak tersiar dalam kod, dan mesti e-mel yang disahkan.
export async function duaPeranti(who, env) {
  const e = String(who.claims.email || '').toLowerCase();
  if (!e || !String(env.AKAUN_DUA_PERANTI || '').toLowerCase().split(',').map(x => x.trim()).includes(e)) return false;
  return verifiedEmail(who, env);
}

/* ---------- Hak Premium ---------- */
// Pilih hak terbaik yang masih aktif: Lengkap, atau Pelajar + Pelabur = Lengkap
export function bestEntitlement(ents, t = nowSec()) {
  const live = (ents || []).filter(e => e.x > t);
  if (!live.length) return null;
  const by = p => live.filter(e => e.p === p).sort((a, b) => b.x - a.x)[0];
  const full = by('lengkap'), st = by('pelajar'), inv = by('pelabur');
  if (full) return full;
  if (st && inv) return { p: 'lengkap', x: Math.min(st.x, inv.x), b: `${st.b}+${inv.b}` };
  return live.sort((a, b) => b.x - a.x)[0];
}

/* ---------- Durable Object: satu bagi setiap akaun, dan satu bagi setiap bil ---------- */
export class Akaun {
  constructor(state, env) { this.storage = state.storage; this.env = env; }

  async fetch(req) {
    const b = await req.json();
    const op = this[`op_${b.op}`];
    if (!op) return Response.json({ error: 'op' }, { status: 400 });
    const r = await op.call(this, b);
    return Response.json(r.data, { status: r.status || 200 });
  }

  async load() {
    const a = (await this.storage.get('a')) || { device: null, last: null, switches: [], trial: null, ents: [], pw: false, play: {} };
    // Google melupakan token 60 hari selepas tamat; kita juga
    a.play = Object.fromEntries(Object.entries(a.play || {}).filter(([, r]) => r.tamat > nowSec() - 60 * day));
    return a;
  }
  save(a) { return this.storage.put('a', a); }

  // Peranti aktif akaun; device2 hanya wujud pada akaun pemilik (lihat duaPeranti)
  aktif(a, device) { return [a.device, a.device2].find(d => d && d.id === device) || null; }

  maxSwitches() { return Math.max(0, parseInt(this.env.MAX_DEVICE_SWITCHES || '3', 10)); }

  switchesLeft(a, t) {
    const recent = a.switches.filter(s => s > t - SWITCH_WINDOW_DAYS * day);
    return { left: Math.max(0, this.maxSwitches() - recent.length), next: recent.length ? recent[0] + SWITCH_WINDOW_DAYS * day : null, recent };
  }

  summary(a, t) {
    const ent = bestEntitlement(a.ents, t);
    return { trialUsed: !!a.trial, plan: ent ? ent.p : null, exp: ent ? ent.x : null, bill: ent ? ent.b : null, switchesLeft: this.switchesLeft(a, t).left };
  }

  // Sahkan atau ikat peranti
  async op_sesi({ device, label, takeover, pw, dua }) {
    const t = nowSec(), a = await this.load();
    if (pw) a.pw = true;
    if (!dua) delete a.device2;
    if (!a.pw) return { status: 403, data: { code: 'password', error: 'Sila tetapkan kata laluan untuk akaun ini.' } };
    const kini = this.aktif(a, device);
    if (kini) {
      kini.seen = t; await this.save(a);
      return { data: { ok: true, ...this.summary(a, t), playSemak: this.playSenarai(a, t).length > 0 } };
    }
    const baharu = { id: device, label: String(label || 'Peranti').slice(0, 60), since: t, seen: t };
    if (dua) {
      // Dua peranti serentak: yang ketiga menggantikan yang paling lama, tanpa had tukar
      a.device2 = a.device || a.device2;
      a.device = baharu;
      a.last = device;
      await this.save(a);
      return { data: { ok: true, bound: true, ...this.summary(a, t), playSemak: this.playSenarai(a, t).length > 0 } };
    }
    const sw = this.switchesLeft(a, t);
    // Peranti baharu dikira sebagai pertukaran, kecuali peranti pertama atau peranti terakhir yang sama
    const isSwitch = !!a.last && a.last !== device;
    if (a.device && !takeover) {
      return { status: 409, data: { code: 'device', error: 'Akaun ini sedang digunakan pada peranti lain.', other: { label: a.device.label, since: a.device.since }, switchesLeft: isSwitch ? sw.left : null } };
    }
    if (isSwitch && sw.left <= 0) {
      return { status: 429, data: { code: 'limit', error: `Had ${this.maxSwitches()} kali tukar peranti dalam ${SWITCH_WINDOW_DAYS} hari telah dicapai.`, next: sw.next } };
    }
    if (isSwitch) a.switches = [...sw.recent, t];
    a.device = baharu;
    a.last = device;
    await this.save(a);
    return { data: { ok: true, bound: true, ...this.summary(a, t), playSemak: this.playSenarai(a, t).length > 0 } };
  }

  async op_keluar({ device }) {
    const a = await this.load();
    if (a.device && a.device.id === device) { a.device = null; await this.save(a); }
    else if (a.device2 && a.device2.id === device) { delete a.device2; await this.save(a); }
    return { data: { ok: true } };
  }

  async op_percubaan({ device }) {
    const t = nowSec(), a = await this.load();
    if (!this.aktif(a, device)) return { status: 409, data: { code: 'device', error: 'Peranti ini tidak aktif untuk akaun anda.' } };
    if (a.trial) return { status: 409, data: { code: 'used', error: 'Percubaan percuma untuk akaun ini telah digunakan.' } };
    a.trial = t;
    a.ents.push({ p: 'lengkap', x: t + TRIAL_DAYS * day, b: 'PERCUBAAN' });
    await this.save(a);
    return { data: { ok: true, ...this.summary(a, t) } };
  }

  async op_tambah({ device, ent }) {
    const t = nowSec(), a = await this.load();
    if (!this.aktif(a, device)) return { status: 409, data: { code: 'device', error: 'Peranti ini tidak aktif untuk akaun anda.' } };
    if (!a.ents.some(e => e.b === ent.b)) a.ents.push(ent);
    a.ents = a.ents.filter(e => e.x > t - 30 * day);
    await this.save(a);
    return { data: { ok: true, ...this.summary(a, t) } };
  }

  /* Langganan Google Play (google-play.js) dan App Store (app-store.js, toko: 'apple'):
     a.play[cincang token] = { toko, token, status, tamat, auto, percubaan, akui, semak, gagal } */
  playSenarai(a, t) {
    return Object.entries(a.play).filter(([, r]) => perluSemak(r, t))
      .sort((x, y) => y[1].tamat - x[1].tamat).slice(0, 3).map(([h, r]) => ({ h, token: r.token, toko: r.toko }));
  }

  // Ringkasan akaun; device memastikan peranti aktif, h (atau transaksi App Store) menyertakan rekod itu (tanpa token)
  async op_playRingkas({ device, h, transaksi }) {
    const t = nowSec(), a = await this.load();
    if (device && !this.aktif(a, device)) return { status: 409, data: { code: 'device', error: 'Peranti ini tidak aktif untuk akaun anda.' } };
    if (transaksi) h = (Object.entries(a.play).find(([, r]) => r.toko === 'apple' && r.token === transaksi) || [])[0];
    const r = h && Object.hasOwn(a.play, h) ? a.play[h] : null;
    const rekod = r && { h, status: r.status, tamat: r.tamat, auto: r.auto, percubaan: r.percubaan, gagal: !!r.gagal, perlu: perluSemak(r, t), hidup: a.ents.some(e => e.g === h && e.x > t) };
    return { data: { ok: true, ...this.summary(a, t), rekod } };
  }

  async op_playPerlu() { return { data: { senarai: this.playSenarai(await this.load(), nowSec()) } }; }

  // Keputusan Google: pembaharuan melanjutkan hak, dan keadaan tanpa hak (ent null) membuangnya
  async op_playSimpan({ h, rekod, ent }) {
    const t = nowSec(), a = await this.load();
    a.play[h] = { ...rekod, semak: t };
    a.ents = a.ents.filter(e => e.g !== h && e.x > t - 30 * day);
    if (ent) a.ents.push({ ...ent, g: h });
    await this.save(a);
    return { data: { ok: true, ...this.summary(a, t) } };
  }

  async op_playAkui({ h }) {
    const a = await this.load();
    if (Object.hasOwn(a.play, h)) { a.play[h].akui = true; await this.save(a); }
    return { data: { ok: true } };
  }

  // Google tidak menjawab: hak kekal. Langganan yang dijangka diperbaharui diberi ihsan sehingga sehari selepas tarikh tamat.
  async op_playGagal({ h }) {
    const t = nowSec(), a = await this.load(), r = Object.hasOwn(a.play, h) ? a.play[h] : null;
    if (!r) return { data: { ok: true } };
    r.gagal = t;
    const e = a.ents.find(e => e.g === h);
    if (e && r.auto && ['aktif', 'ihsan'].includes(r.status) && r.tamat < t + 3600) e.x = Math.max(e.x, r.tamat + day);
    await this.save(a);
    return { data: { ok: true } };
  }

  async op_playBuang({ h }) {
    const t = nowSec(), a = await this.load();
    delete a.play[h];
    a.ents = a.ents.filter(e => e.g !== h);
    await this.save(a);
    return { data: { ok: true, ...this.summary(a, t) } };
  }

  // Objek token pembelian (g:<cincang>): satu token untuk satu akaun, dan token yang digantikan tidak boleh dituntut lagi
  async op_playLihat() { return { data: (await this.storage.get('play')) || {} }; }

  async op_playMilik({ uid }) {
    const p = (await this.storage.get('play')) || {};
    if (p.ganti) return { status: 410, data: { error: 'Token telah digantikan.' } };
    if (p.uid && p.uid !== uid) return { status: 403, data: { error: 'Token milik akaun lain.' } };
    if (!p.uid) await this.storage.put('play', { uid });
    return { data: { ok: true } };
  }

  // App Store: langganan berpindah kepada akaun yang membelinya semula. Pulangkan pemilik lama.
  async op_playPindah({ uid }) {
    const p = (await this.storage.get('play')) || {};
    if (p.uid !== uid) await this.storage.put('play', { uid });
    return { data: { uid: p.uid || null } };
  }

  async op_playLupa({ uid }) {
    const p = await this.storage.get('play');
    if (p && p.uid === uid) await this.storage.delete('play');
    return { data: { ok: true } };
  }

  // Padam rekod akaun; pulangkan kunci langganan supaya ikatannya turut dilepaskan
  async op_padam() {
    const a = await this.load();
    await this.storage.delete('a');
    return { data: { ok: true, langganan: Object.keys(a.play) } };
  }

  async op_playGanti({ oleh }) {
    const p = (await this.storage.get('play')) || {};
    if (!p.ganti) await this.storage.put('play', { ...p, ganti: oleh });
    return { data: { uid: p.uid || null } };
  }

  // Objek bil: direkod semasa /checkout; satu bil hanya boleh dituntut oleh satu akaun
  async op_cipta({ uid, plan, period, sen }) {
    if (await this.storage.get('bil')) return { status: 409, data: { error: 'Bil sudah wujud.' } };
    await this.storage.put('bil', { by: uid, plan, period, sen, t: nowSec() });
    return { data: { ok: true } };
  }

  async op_lihat() {
    const bil = await this.storage.get('bil');
    if (!bil) return { status: 404, data: { error: 'Kod bil ini bukan daripada Ar-Rushd. Gunakan kod bil yang diterima selepas membayar di laman ini.' } };
    return { data: bil };
  }

  async op_milik({ uid }) {
    const owner = await this.storage.get('uid');
    if (owner && owner !== uid) return { status: 403, data: { error: 'Bil ini sudah diaktifkan oleh akaun lain.' } };
    if (!owner) await this.storage.put('uid', uid);
    return { data: { ok: true } };
  }
}

/* ---------- Laluan HTTP ---------- */
const stub = (env, name) => env.AKAUN.get(env.AKAUN.idFromName(name));
export async function callDO(env, name, body) {
  const r = await stub(env, name).fetch('https://akaun/', { method: 'POST', body: JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
}

export const cleanDevice = d => /^[a-zA-Z0-9-]{16,64}$/.test(String(d || '')) ? String(d) : null;

// Sahkan pemanggil: pulangkan { uid, claims, token } atau respons ralat
export async function authed(req, env) {
  if (!env.FIREBASE_PROJECT_ID || !env.AKAUN) return { error: { status: 503, data: { error: 'Akaun belum disediakan.' } } };
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const claims = await verifyIdToken(token, env.FIREBASE_PROJECT_ID);
  if (!claims) return { error: { status: 401, data: { code: 'auth', error: 'Sila log masuk semula.' } } };
  return { uid: claims.sub, claims, token };
}

export async function licenceFor(env, sign, uid, device, summary) {
  if (!summary.plan || !env.LICENSE_PRIVATE_JWK) return null;
  const x = Math.min(summary.exp, nowSec() + (/^(GP|AP)-/.test(String(summary.bill)) ? LICENCE_PLAY_DAYS : LICENCE_GRACE_DAYS) * day);
  return sign(env, { v: 2, p: summary.plan, x, e: summary.exp, b: summary.bill, u: uid, d: device });
}

// Padam akaun log masuk di Firebase dahulu. Firebase hanya membenarkannya selepas log masuk semula (kata laluan) baru-baru ini,
// jadi token yang dicuri tidak mencukupi, dan rekod percubaan tidak boleh dikosongkan tanpa kehilangan akaun itu sendiri.
async function padamAkaun(who, env, b) {
  if (b.sah !== 'PADAM') return { status: 400, data: { error: 'Pemadaman belum disahkan.' } };
  const LEWAT = { status: 403, data: { code: 'semula', error: 'Masukkan kata laluan anda semula untuk memadam akaun.' } };
  if (!(who.claims.auth_time > nowSec() - 300)) return LEWAT;
  if (!env.FIREBASE_API_KEY) return { status: 503, data: { error: 'Pemadaman akaun belum disediakan pada pelayan.' } };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: who.token })
  });
  if (!r.ok) {
    const d = await r.json().catch(() => ({})), m = String(d.error && d.error.message || '');
    if (/CREDENTIAL_TOO_OLD|TOKEN_EXPIRED/.test(m)) return LEWAT;
    // USER_NOT_FOUND: cubaan sebelum ini berjaya di Firebase tetapi terputus di sini; teruskan membersihkan rekod
    if (!/USER_NOT_FOUND/.test(m)) { console.log('Padam akaun: Firebase', r.status); return { status: 502, data: { error: 'Akaun tidak dapat dipadam buat masa ini. Cuba lagi sebentar.' } }; }
  }
  await padamKomuniti(env, who.uid);
  const a = await callDO(env, `u:${who.uid}`, { op: 'padam' });
  for (const h of a.data.langganan || []) await callDO(env, `g:${h}`, { op: 'playLupa', uid: who.uid });
  return { status: 200, data: { ok: true } };
}

export async function handleAkaun(req, env, path, sign) {
  const who = await authed(req, env);
  if (who.error) return who.error;
  const b = await req.json().catch(() => ({}));
  const device = cleanDevice(b.device);
  if (!device) return { status: 400, data: { error: 'Peranti tidak sah.' } };

  if (path === '/akaun/padam') return padamAkaun(who, env, b);
  if (path === '/akaun/keluar') return callDO(env, `u:${who.uid}`, { op: 'keluar', device });

  if (path === '/akaun/sesi') {
    const dua = await duaPeranti(who, env);
    const ask = pw => callDO(env, `u:${who.uid}`, { op: 'sesi', device, label: b.label, takeover: !!b.takeover, pw, dua });
    let r = await ask(false);
    // Kata laluan diperiksa dengan Firebase sekali sahaja; selepas itu akaun mengingatinya
    if (r.status === 403 && r.data.code === 'password' && env.FIREBASE_API_KEY && await hasPassword(who.token, env)) r = await ask(true);
    if (r.status !== 200) return r;
    // Pembaharuan, pembatalan dan bayaran balik langganan kedai dikesan di sini, apabila app atau laman dibuka
    let baharu = null;
    if (r.data.playSemak) try { baharu = await segarPlay(env, who.uid); } catch (e) { console.log('Langganan kedai: semakan semula gagal', e && e.name); }
    const { playSemak, ...d } = { ...r.data, ...baharu, rekod: undefined };
    return { status: 200, data: { ...d, playSedia: playSedia(env), appleSedia: appleSedia(env), licence: await licenceFor(env, sign, who.uid, device, d) } };
  }

  if (path === '/akaun/percubaan') {
    if (!(await verifiedEmail(who, env))) return { status: 403, data: { code: 'verify', error: 'Sahkan e-mel anda dahulu: buka pautan pengesahan yang dihantar ke e-mel anda (semak folder spam), kemudian cuba lagi.' } };
    const r = await callDO(env, `u:${who.uid}`, { op: 'percubaan', device });
    if (r.status !== 200) return r;
    return { status: 200, data: { ...r.data, licence: await licenceFor(env, sign, who.uid, device, r.data) } };
  }
  return { status: 404, data: { error: 'Tidak dijumpai' } };
}
