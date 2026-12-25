// Jana pasangan kunci lesen Premium (ECDSA P-256): node scripts/gen-license-key.mjs <fail kunci peribadi>
// Kunci peribadi (rahsia LICENSE_PRIVATE_JWK) ditulis ke fail itu sahaja dan tidak dipaparkan. Kunci awam dicetak ke stdout.
// Biasanya dijalankan oleh aliran kerja "Jana kunci lesen Premium".
import { writeFile } from 'node:fs/promises';
const fail = process.argv[2];
if (!fail) { console.error('Nyatakan fail untuk kunci peribadi, di luar repo.'); process.exit(1); }
const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = await crypto.subtle.exportKey('jwk', publicKey);
await writeFile(fail, JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)), { mode: 0o600, flag: 'wx' });
console.log(JSON.stringify({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }));
