/*
 * Siapa yang boleh bertanya kepada Tanya AI Fiqh (arahan pemilik, 22 Disember 2026):
 *  - mesti log masuk: Authorization: Bearer <token ID Firebase>
 *  - setiap akaun mendapat HAD_AKAUN soalan percuma secara keseluruhan (bukan sehari)
 *  - Premium mendapat HAD_PREMIUM soalan sehari, waktu Malaysia (arahan pemilik, 27 Disember 2026): pengepala x-lesen, iaitu lesen bertandatangan pelayan Premium yang milik akaun yang sama
 *
 * Kiraan dibuat di pelayan supaya memadam data pelayar atau menukar peranti tidak memulangkan soalan percuma.
 * Satu Durable Object (SQLite, pelan percuma) bagi setiap akaun; hanya nombor kiraan dan cap SHA-256 soalan
 * yang dijawab dalam 24 jam terakhir disimpan, bukan teks soalan.
 */
export const HAD_AKAUN = 3;
export const HAD_PREMIUM = 20;
const hariIni = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

// Kunci awam pelayan Premium (sama seperti PUBLIC_JWK dalam js/premium.js)
const LESEN_JWK = { kty: 'EC', crv: 'P-256', x: '6s-ZFD7k0HhI6JUvZIH5SXWG9NDFAq45K_ie9ueVB4c', y: 'SYqXN6XGYtwAcagE1aRH-X9LDscQkCnuaA4q8iilrJI' };
// Lesen lama (pelajar, pelabur) masih diiktiraf sehingga tamat tempoh
const PELAN = ['lengkap', 'pelajar', 'pelabur'];

const b64urlBytes = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64urlJSON = s => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

/** Lesen Premium yang sah, belum tamat dan milik uid ini */
export async function sahLesen(token, uid, jwk = LESEN_JWK, now = Date.now() / 1000) {
  try {
    const [body, sig] = String(token || '').split('.');
    if (!uid || !body || !sig || body.length > 2000) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64urlBytes(sig), new TextEncoder().encode(body)))) return false;
    const p = b64urlJSON(body);
    return !!p && PELAN.includes(p.p) && p.x > now && p.u === uid;
  } catch { return false; }
}

/* ---------- Token ID Firebase (seperti worker/src/akaun.js) ---------- */
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwks = { keys: null, until: 0 };
async function kunciGoogle(paksa) {
  if (!paksa && jwks.keys && Date.now() < jwks.until) return jwks.keys;
  const r = await fetch(JWKS_URL);
  if (!r.ok) throw new Error('Kunci Google tidak dapat dimuatkan');
  const age = +((r.headers.get('cache-control') || '').match(/max-age=(\d+)/) || [])[1] || 3600;
  jwks = { keys: (await r.json()).keys || [], until: Date.now() + age * 1000 };
  return jwks.keys;
}
// Untuk ujian: isi kunci awam (atau kosongkan) tanpa rangkaian
export function isiKunciGoogle(keys) { jwks = { keys: keys || null, until: keys ? Date.now() + 3600e3 : 0 }; }

/** Tuntutan token ID Firebase jika sah, atau null */
export async function sahToken(token, projectId) {
  try {
    const [h, p, s] = String(token || '').split('.');
    if (!projectId || !h || !p || !s) return null;
    const head = b64urlJSON(h), c = b64urlJSON(p), t = Math.floor(Date.now() / 1000);
    if (head.alg !== 'RS256' || !head.kid) return null;
    if (c.aud !== projectId || c.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!c.sub || typeof c.sub !== 'string' || c.sub.length > 128) return null;
    if (!(c.exp > t) || !(c.iat <= t + 300) || !(c.auth_time <= t + 300)) return null;
    const jwk = (await kunciGoogle()).find(k => k.kid === head.kid) || (await kunciGoogle(true)).find(k => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(s), new TextEncoder().encode(`${h}.${p}`))) ? c : null;
  } catch { return null; }
}

// E-mel yang disahkan sahaja mendapat soalan percuma, supaya akaun e-mel palsu tidak boleh dicipta berulang kali.
// Google dan Facebook mengesahkan e-mel sendiri. Dasar ini sama dengan percubaan Premium (worker/src/akaun.js).
const emelSah = c => c.email_verified === true || ['google.com', 'facebook.com'].includes(c.firebase && c.firebase.sign_in_provider);

const objek = async (env, uid, op) => {
  const r = await env.KUOTA.get(env.KUOTA.idFromName(uid)).fetch('https://kuota/' + op, { method: 'POST' });
  if (!r.ok) throw new Error('kuota ' + r.status);
  return r.json();
};

/** Siapa pemanggil: { uid, premium, sah } atau { ralat: { status, error, kod } } */
export async function siapa(req, env) {
  if (!env.KUOTA || !env.FIREBASE_PROJECT_ID) return { ralat: { status: 503, kod: 'akaun', error: 'Tanya AI tidak tersedia buat masa ini.' } };
  const c = await sahToken((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), env.FIREBASE_PROJECT_ID);
  if (!c) return { ralat: { status: 401, kod: 'auth', error: 'Log masuk dahulu untuk bertanya kepada Tanya AI Fiqh.' } };
  return { uid: c.sub, premium: await sahLesen(req.headers.get('x-lesen'), c.sub), sah: emelSah(c) };
}

/** Baki soalan untuk dipaparkan. */
export async function lihat(env, s) {
  if (s.premium) {
    const { n } = await objek(env, s.uid, 'premium-lihat');
    return { premium: true, had: HAD_PREMIUM, baki: Math.max(0, HAD_PREMIUM - n), sah: true };
  }
  const { n } = await objek(env, s.uid, 'lihat');
  return { premium: false, had: HAD_AKAUN, baki: Math.max(0, HAD_AKAUN - n), sah: s.sah };
}

/**
 * Ambil satu soalan. Pulangkan { ok, baki, pulang() } atau { ok: false, status, kod, error }.
 * pulang() memulangkan soalan itu jika jawapan gagal, supaya ralat pelayan tidak menghabiskan soalan pengguna.
 * Jika storan rosak, permintaan ditolak (bukan dibenarkan), kerana had ini mengawal kos AI.
 */
export async function ambil(env, s) {
  if (!s.premium && !s.sah) return { ok: false, status: 403, kod: 'sahkan', error: 'Sahkan e-mel anda dahulu: buka pautan pengesahan yang dihantar ke e-mel anda (semak folder spam), kemudian cuba lagi.' };
  try {
    if (s.premium) {
      const p = await objek(env, s.uid, 'premium-ambil');
      if (!p.ok) return { ok: false, status: 429, kod: 'had-hari', error: `Anda telah menggunakan kesemua ${HAD_PREMIUM} soalan untuk hari ini. Had dimulakan semula selepas tengah malam (waktu Malaysia).` };
      return { ok: true, baki: Math.max(0, HAD_PREMIUM - p.n), pulang: () => objek(env, s.uid, 'premium-pulang').catch(() => {}) };
    }
    const d = await objek(env, s.uid, 'ambil');
    if (!d.ok) return { ok: false, status: 403, kod: 'habis', error: `Anda telah menggunakan kesemua ${HAD_AKAUN} soalan percuma untuk akaun ini. Langgan Premium untuk terus bertanya.` };
    return { ok: true, baki: Math.max(0, HAD_AKAUN - d.n), pulang: () => objek(env, s.uid, 'pulang').catch(() => {}) };
  } catch (e) {
    console.log('kuota', e && e.message);
    return { ok: false, status: 503, kod: 'akaun', error: 'Tanya AI tidak tersedia buat masa ini. Cuba lagi sebentar.' };
  }
}

/* Soalan yang sama daripada akaun yang sama dalam 24 jam tidak dikira dua kali. Gagal = dikira seperti biasa. */
export const capSoalan = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
export const sudahDijawab = (env, s, cap) => objek(env, s.uid, 'sudah?k=' + cap).then(r => r.ya === true).catch(() => false);
export const tandaDijawab = (env, s, cap) => objek(env, s.uid, 'tanda?k=' + cap).catch(() => {});

/* ---------- Durable Object: kiraan satu akaun ---------- */
export class Kuota {
  constructor(state) { this.storage = state.storage; }
  async fetch(req) {
    const op = new URL(req.url).pathname.slice(1), n = (await this.storage.get('n')) || 0;
    if (op === 'lihat') return Response.json({ n });
    if (op === 'sudah' || op === 'tanda') {
      const k = new URL(req.url).searchParams.get('k'), had = Date.now() - 86400e3;
      const senarai = ((await this.storage.get('dijawab')) || []).filter(x => x[1] > had);
      if (op === 'sudah') return Response.json({ ya: senarai.some(x => x[0] === k) });
      if (k && !senarai.some(x => x[0] === k)) await this.storage.put('dijawab', [...senarai, [k, Date.now()]].slice(-40));
      return Response.json({ ok: true });
    }
    if (op === 'ambil') {
      if (n >= HAD_AKAUN) return Response.json({ ok: false, n });
      await this.storage.put('n', n + 1);
      return Response.json({ ok: true, n: n + 1 });
    }
    if (op === 'pulang') {
      if (n > 0) await this.storage.put('n', n - 1);
      return Response.json({ ok: true });
    }
    if (op.startsWith('premium-')) {
      // Kiraan harian Premium: hari lain bermula semula daripada sifar
      const hari = hariIni(), p = await this.storage.get('p'), m = p && p.hari === hari ? p.n : 0;
      if (op === 'premium-lihat') return Response.json({ n: m });
      if (op === 'premium-ambil') {
        if (m >= HAD_PREMIUM) return Response.json({ ok: false, n: m });
        await this.storage.put('p', { hari, n: m + 1 });
        return Response.json({ ok: true, n: m + 1 });
      }
      if (op === 'premium-pulang') {
        if (m > 0) await this.storage.put('p', { hari, n: m - 1 });
        return Response.json({ ok: true });
      }
    }
    return Response.json({ error: 'op' }, { status: 400 });
  }
}
