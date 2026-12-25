/* Google Play palsu untuk ujian app Android: plugin NativePurchases tiruan dalam halaman, dan pelayan Premium sebenar
   (worker/src/index.js) dalam proses ini dengan Google Play Developer API tiruan. Kunci lesen dan token log masuk dijana di sini. */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { ROOT, logMasuk } from './harness.mjs';
// Pengepala PEM dibina semasa ujian; kuncinya dijana setiap kali dan tidak disimpan
const pagar = x => `-----${x} ${'PRIVATE'} KEY-----`;

const b64 = x => Buffer.from(typeof x === 'string' ? x : new Uint8Array(x)).toString('base64url');
const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const HARI = 86400;

export async function appPlay(page, { sudahBeli = [], rahsia = true } = {}) {
  const { default: worker, Akaun } = await import(pathToFileURL(join(ROOT, 'worker', 'src', 'index.js')));
  const { idKabur } = await import(pathToFileURL(join(ROOT, 'worker', 'src', 'google-play.js')));
  const { resetKeyCache } = await import(pathToFileURL(join(ROOT, 'worker', 'src', 'akaun.js')));
  const lesen = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const log = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']), sa = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
  const kini = () => Math.floor(Date.now() / 1000);
  const isi = `${b64(JSON.stringify({ alg: 'RS256', kid: 'play1' }))}.${b64(JSON.stringify({ iss: 'https://securetoken.google.com/bijak-labur', aud: 'bijak-labur', sub: 'uji-u1', iat: kini() - 10, auth_time: kini() - 10, exp: kini() + 3600 }))}`;
  const token = `${isi}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', log.privateKey, new TextEncoder().encode(isi)))}`;

  const objek = {}, simpan = () => { const m = new Map(); return { get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); } }; };
  const env = { FIREBASE_PROJECT_ID: 'bijak-labur', FIREBASE_API_KEY: 'k', LICENSE_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', lesen.privateKey)),
    GOOGLE_PLAY_SA: rahsia ? JSON.stringify({ client_email: 'uji@contoh', private_key_id: 'k', private_key: `${pagar('BEGIN')}\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', sa.privateKey)).toString('base64')}\n${pagar('END')}` }) : '',
    AKAUN: { idFromName: n => n, get: n => ({ fetch: (u, i) => (objek[n] = objek[n] || new Akaun({ storage: simpan() }, env)).fetch(new Request(u, i)) }) } };

  const g = { rosak: false, langganan: {}, diakui: [], minta: [], idKabur,
    // Daftar langganan pada Google palsu
    langgan(tok, id, lain = {}) {
      g.langganan[tok] = { subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', ...(id ? { externalAccountIdentifiers: { obfuscatedExternalAccountId: id } } : {}),
        lineItems: [{ productId: 'bl_lengkap', expiryTime: new Date((kini() + 30 * HARI) * 1000).toISOString(), autoRenewingPlan: { autoRenewEnabled: true } }], ...lain };
    } };
  const googlePalsu = async (u, init = {}) => {
    u = String(u);
    if (u.startsWith('https://www.googleapis.com/service_accounts/')) return Response.json({ keys: [{ ...(await crypto.subtle.exportKey('jwk', log.publicKey)), kid: 'play1' }] });
    if (u.startsWith('https://identitytoolkit.')) return Response.json({ users: [{ providerUserInfo: [{ providerId: 'password' }] }] });
    if (u === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'x', expires_in: 3600 });
    const m = u.match(/\/tokens\/([^/:]+)(:acknowledge)?$/);
    if (!m || !u.startsWith('https://androidpublisher.googleapis.com/')) return new Response('{}', { status: 503 });
    if (g.rosak) return new Response('{}', { status: 503 });
    if (m[2]) { g.diakui.push(m[1]); return new Response(''); }
    return g.langganan[m[1]] ? Response.json(g.langganan[m[1]]) : new Response('{}', { status: 404 });
  };

  resetKeyCache();
  await logMasuk(page, token);
  await page.route('**/js/premium.js', async r => {
    const pub = await crypto.subtle.exportKey('jwk', lesen.publicKey);
    const js = (await readFile(join(ROOT, 'js', 'premium.js'), 'utf8')).replace(/x: '[^']+', y: '[^']+'/, `x: '${pub.x}', y: '${pub.y}'`);
    await r.fulfill({ contentType: 'text/javascript', body: js });
  });
  await page.route('https://bijak-labur-premium.khanz-amir.workers.dev/**', async r => {
    const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    g.minta.push(new URL(q.url()).pathname);
    const asal = globalThis.fetch; globalThis.fetch = googlePalsu;
    try {
      const res = await worker.fetch(new Request(q.url(), { method: q.method(), headers: q.headers(), body: q.postData() || undefined }), env);
      await r.fulfill({ status: res.status, headers: { ...cors, 'content-type': 'application/json' }, body: await res.text() });
    } finally { globalThis.fetch = asal; }
  });
  // Google Play pada peranti: pembelian dan jejak panggilan plugin kekal dalam window.__iap
  await page.exposeFunction('__googleLanggan', (tok, id) => g.langgan(tok, id));
  await page.addInitScript(sudah => {
    const beli = sudah.map(t => ({ productIdentifier: 'bl_lengkap', purchaseState: '1', purchaseToken: t }));
    const I = window.__iap = { beli, panggil: [], ralat: null };
    const NativePurchases = {
      isBillingSupported: async () => ({ isBillingSupported: true }),
      getProducts: async () => ({ products: [{ planIdentifier: 'bl_lengkap', identifier: 'bulanan', offerToken: 'asas', priceString: 'RM 15.00' }] }),
      getPurchases: async () => ({ purchases: [...beli] }),
      purchaseProduct: async o => {
        I.panggil.push(['purchaseProduct', o]);
        if (I.ralat) throw new Error(I.ralat);
        const t = 'token-baharu-' + 'z'.repeat(30);
        await window.__googleLanggan(t, o.appAccountToken);
        beli.push({ productIdentifier: 'bl_lengkap', purchaseState: '1', purchaseToken: t });
        return { purchaseToken: t, purchaseState: '1', productIdentifier: 'bl_lengkap' };
      },
      restorePurchases: async () => { I.panggil.push(['restorePurchases']); },
      manageSubscriptions: async () => {}
    };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { NativePurchases } };
  }, sudahBeli);
  return g;
}
