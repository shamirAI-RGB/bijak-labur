/* Akaun palsu untuk ujian Tanya AI (worker-fiqh/test.mjs dan scripts/uji-alat): token ID yang ditandatangani dengan kunci
   ujian dan Durable Object KUOTA dalam memori. Tidak dipasang ke pelayan. */
import { Kuota, isiKunciGoogle } from './src/kuota.js';

const b64 = x => Buffer.from(x).toString('base64url');
export const PROJEK = 'bijak-labur';

export async function akaunUji() {
  const alg = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  const { privateKey, publicKey } = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
  isiKunciGoogle([{ ...await crypto.subtle.exportKey('jwk', publicKey), kid: 'uji' }]);
  async function token(uid = 'uji-u1', tambahan = {}) {
    const t = Math.floor(Date.now() / 1000);
    const isi = `${b64(JSON.stringify({ alg: 'RS256', kid: 'uji' }))}.${b64(JSON.stringify({ aud: PROJEK, iss: 'https://securetoken.google.com/' + PROJEK, sub: uid, iat: t - 60, auth_time: t - 60, exp: t + 3600, email_verified: true, ...tambahan }))}`;
    return `${isi}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(isi)))}`;
  }
  const objek = new Map();
  const KUOTA = {
    idFromName: n => n,
    get(n) {
      if (!objek.has(n)) { const m = new Map(); objek.set(n, new Kuota({ storage: { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); } } })); }
      return { fetch: (u, i) => objek.get(n).fetch(new Request(u, i)) };
    }
  };
  return { token, KUOTA, kosongkan: () => objek.clear() };
}
