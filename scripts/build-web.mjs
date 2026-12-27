// Salin fail laman web ke folder www/ untuk dibungkus oleh Capacitor (Android & iOS)
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const FILES = ['index.html', 'privacy.html', 'terma.html', 'terma-app.html', 'tentang.html', 'servis.html', 'terma-guna.html', 'bayaran-balik.html', 'penafian-ai.html', 'cara.html', 'siswa.html', 'padam-data.html', 'pejabat-agen.html', 'manifest.webmanifest', 'css', 'fonts', 'js', 'icons', 'images', 'data', 'audio'];
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of FILES) {
  try { cpSync(f, `www/${f}`, { recursive: true }); } catch (e) { if (e.code !== 'ENOENT') throw e; }
}
// RM15 ialah harga laman web. Harga app ditetapkan dalam Google Play dan App Store, jadi halaman maklumat dalam app tidak menyebut harga
for (const f of ['cara.html', 'tentang.html', 'siswa.html']) {
  const s = readFileSync(`www/${f}`, 'utf8').replaceAll(' (RM15 untuk 30 hari)', '').replaceAll(' (RM15 sebulan untuk 50 soalan sehari)', ', dan Premium 50 soalan sehari').replaceAll('Premium RM15 sebulan', 'Premium');
  if (/RM ?15\b/.test(s)) throw new Error(`www/${f} masih menyebut harga laman web`);
  writeFileSync(`www/${f}`, s);
}
console.log('www/ sedia');
