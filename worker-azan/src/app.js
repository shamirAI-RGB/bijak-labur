/*
 * SiswaCap: notifikasi azan di latar belakang (Cloudflare Worker + Durable Object)
 *
 * Awam (asal laman dan app sahaja, kecuali /kunci yang hanya kunci awam):
 *   GET  /kunci                    -> { awam }   kunci awam VAPID untuk pushManager.subscribe
 *   POST /langgan { endpoint, keys: { p256dh, auth }, zon, solat }   daftar atau kemas kini (solat = bitmask 1..31)
 *   POST /batal   { endpoint }     padam langganan
 *   POST /uji     { endpoint }     hantar satu notifikasi ujian
 * Cron setiap minit: hantar notifikasi bagi waktu solat yang baru masuk (lihat langgan.js)
 *
 * Keselamatan: asal dibenarkan sahaja, had kadar bagi setiap IP, endpoint mesti https dan milik perkhidmatan tolak yang dikenali
 * (pelayan tidak boleh disuruh menghantar ke alamat sembarangan), kunci p256dh disahkan sebagai titik P-256, zon JAKIM disemak,
 * muatan disulitkan hujung ke hujung, dan tiada data peribadi disimpan.
 */
import { endpointSah, ZON_RE, SEMUA_SOLAT } from './waktu.js';
import { semakKunciAwam, unb64u } from './webpush.js';
export { Langgan } from './langgan.js';

const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...SEC, ...h } });
const stubOf = env => env.LANGGAN.get(env.LANGGAN.idFromName('utama'));

function cors(req, env) {
  const origin = req.headers.get('origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return {};
  return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' };
}
export async function sha256hex(s) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function badan(req, max = 2000) {
  if (+(req.headers.get('content-length') || 0) > max) return null;
  const t = await req.text();
  if (t.length > max) return null;
  try { const j = JSON.parse(t); return j && typeof j === 'object' && !Array.isArray(j) ? j : null; } catch { return null; }
}
const dalam = (stub, path, data) => stub.fetch(`https://langgan${path}`, { method: 'POST', body: JSON.stringify(data) });

/** Sahkan dan bersihkan badan /langgan. Pulangkan { ralat } atau medan yang boleh dipercayai. */
export async function semakLanggan(b) {
  if (!b || !endpointSah(b.endpoint)) return { ralat: 'Endpoint tidak dibenarkan.' };
  const k = b.keys || {};
  try { await semakKunciAwam(k.p256dh); if (unb64u(k.auth).length !== 16) throw new Error('auth'); } catch { return { ralat: 'Kunci langganan tidak sah.' }; }
  if (!ZON_RE.test(String(b.zon || ''))) return { ralat: 'Zon waktu solat tidak sah.' };
  const solat = b.solat === undefined ? SEMUA_SOLAT : b.solat;
  if (!Number.isInteger(solat) || solat < 1 || solat > SEMUA_SOLAT) return { ralat: 'Pilihan waktu solat tidak sah.' };
  return { id: await sha256hex(b.endpoint), endpoint: b.endpoint, p256dh: k.p256dh, auth: k.auth, zon: b.zon, solat };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '') || '/', h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    try {
      if (!env.LANGGAN) return json({ error: 'Storan belum disediakan.' }, 503, h);
      if (p === '/' && req.method === 'GET') return json({ ok: true, service: 'bijak-labur-azan' }, 200, h);
      if (p === '/kunci' && req.method === 'GET') {
        const r = await stubOf(env).fetch('https://langgan/kunci');
        return json(await r.json(), r.status, { ...h, 'cache-control': 'public, max-age=3600' });
      }
      if (req.method === 'POST' && ['/langgan', '/batal', '/uji'].includes(p)) {
        if (!h['access-control-allow-origin']) return json({ error: 'Tidak dibenarkan.' }, 403, h);
        if (env.LANGGAN_LIMIT && !(await env.LANGGAN_LIMIT.limit({ key: req.headers.get('cf-connecting-ip') || 'x' })).success)
          return json({ error: 'Terlalu banyak permintaan. Cuba lagi sebentar.' }, 429, h);
        const b = await badan(req);
        if (!b) return json({ error: 'Permintaan tidak sah.' }, 400, h);
        if (p === '/langgan') {
          const s = await semakLanggan(b);
          if (s.ralat) return json({ error: s.ralat }, 400, h);
          const r = await dalam(stubOf(env), '/langgan', s);
          return json(await r.json(), r.status, h);
        }
        if (!endpointSah(b.endpoint)) return json({ error: 'Endpoint tidak dibenarkan.' }, 400, h);
        const id = await sha256hex(b.endpoint);
        const r = await dalam(stubOf(env), p, { id });
        return json(await r.json(), r.status, h);
      }
      return json({ error: 'Tidak dijumpai' }, 404, h);
    } catch (e) {
      console.log('ralat', e && e.stack || e);
      return json({ error: 'Ralat pelayan. Cuba lagi sebentar.' }, 500, h);
    }
  },
  async scheduled(ev, env, ctx) {
    if (!env.LANGGAN) return;
    ctx.waitUntil(dalam(stubOf(env), '/tik', {}).then(r => r.text()).catch(e => console.log('cron ralat', e && e.message)));
  }
};
