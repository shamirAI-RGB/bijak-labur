/*
 * Web Push tanpa pustaka (hanya WebCrypto, tersedia dalam Cloudflare Workers dan Node):
 *  - VAPID (RFC 8292): JWT ES256 yang mengesahkan pelayan ini kepada perkhidmatan tolak (FCM, Mozilla, Apple, Windows)
 *  - Penyulitan muatan aes128gcm (RFC 8291 dan RFC 8188): hanya penerima (pelayar pengguna) boleh membaca muatan
 * Ujian: worker-azan/test.mjs menyemak vektor ujian RFC 8291 lampiran A dan membuka muatan semula dengan pelaksanaan berasingan.
 */
const te = new TextEncoder();

export const b64u = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = s => {
  const t = String(s || '');
  if (!/^[A-Za-z0-9_-]*$/.test(t)) throw new Error('base64url tidak sah');
  const p = t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4);
  return Uint8Array.from(atob(p), c => c.charCodeAt(0));
};
const cat = (...xs) => { const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of xs) { out.set(x, o); o += x.length; } return out; };

async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}

/** Kunci awam pelanggan (65 bait, bermula 0x04) mestilah titik P-256 yang sah. Lontar ralat jika tidak. */
export async function semakKunciAwam(p256dh) {
  const raw = unb64u(p256dh);
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('kunci p256dh tidak sah');
  await crypto.subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  return raw;
}

/**
 * Sulitkan muatan untuk satu pelanggan. sub = { p256dh, auth } (base64url). Pilihan ujian: salt (16 bait) dan
 * kunci ECDH sementara (jwk peribadi + raw awam) bagi menghasilkan vektor tetap.
 * Pulangkan badan permintaan (Uint8Array): salt(16) | rs(4) | idlen(1) | kunci awam pelayan(65) | teks sifir.
 */
export async function sulitMuatan(sub, muatan, opt = {}) {
  const uaPub = await semakKunciAwam(sub.p256dh);
  const auth = unb64u(sub.auth);
  if (auth.length !== 16) throw new Error('rahsia auth tidak sah');
  const data = typeof muatan === 'string' ? te.encode(muatan) : muatan;
  if (data.length > 3800) throw new Error('muatan terlalu besar');

  let asPriv, asPub;
  if (opt.kunciSementara) { asPriv = opt.kunciSementara.peribadi; asPub = opt.kunciSementara.awam; }
  else {
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    asPriv = kp.privateKey; asPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  }
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const rahsia = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPriv, 256));
  const ikm = await hkdf(auth, rahsia, cat(te.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = opt.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const sifir = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(data, Uint8Array.of(2))));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return cat(salt, rs, Uint8Array.of(asPub.length), asPub, sifir);
}

/** JWT VAPID (ES256). kunciPeribadi = JWK peribadi P-256. aud = asal perkhidmatan tolak. */
export async function jwtVapid(kunciPeribadi, aud, subjek, tamat) {
  const k = await crypto.subtle.importKey('jwk', kunciPeribadi, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const isi = `${b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))}.${b64u(te.encode(JSON.stringify({ aud, exp: tamat, sub: subjek })))}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, te.encode(isi));   // r|s 64 bait (P1363), seperti yang diperlukan JWT
  return `${isi}.${b64u(sig)}`;
}

/** Jana pasangan kunci VAPID baharu: { peribadi: JWK, awam: base64url (65 bait) } */
export async function janaKunciVapid() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { peribadi: await crypto.subtle.exportKey('jwk', kp.privateKey), awam: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)) };
}

/**
 * Hantar satu tolakan. Pulangkan { status, ok, tamat }: tamat = pelanggan sudah tidak sah (404 atau 410), padamkan.
 * ttl dalam saat: notifikasi waktu solat yang terlewat tidak berguna, jadi perkhidmatan tolak membuangnya selepas ttl.
 */
export async function hantarTolak(sub, muatan, vapid, { ttl = 600, subjek = 'mailto:hello@siswacap.my', urgensi = 'high', topik = '', fetchFn = fetch, sekarang = Date.now() } = {}) {
  const badan = await sulitMuatan(sub, muatan);
  const aud = new URL(sub.endpoint).origin;
  const jwt = await jwtVapid(vapid.peribadi, aud, subjek, Math.floor(sekarang / 1000) + 12 * 3600);
  const headers = {
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
    TTL: String(ttl), Urgency: urgensi, Authorization: `vapid t=${jwt}, k=${vapid.awam}`
  };
  if (topik) headers.Topic = topik;
  const r = await fetchFn(sub.endpoint, { method: 'POST', headers, body: badan, redirect: 'manual', signal: AbortSignal.timeout(10000) });
  try { await r.body?.cancel(); } catch {}
  return { status: r.status, ok: r.status >= 200 && r.status < 300, tamat: r.status === 404 || r.status === 410 };
}
