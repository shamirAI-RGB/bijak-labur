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
  const s = readFileSync(`www/${f}`, 'utf8').replaceAll(' (RM15 untuk 30 hari)', '').replaceAll(' (RM15 sebulan untuk 20 soalan sehari)', ', dan Premium 20 soalan sehari').replaceAll('Premium RM15 sebulan', 'Premium');
  if (/RM ?15\b/.test(s)) throw new Error(`www/${f} masih menyebut harga laman web`);
  writeFileSync(`www/${f}`, s);
}
// App: tiada harga atau cara membayar di laman web (polisi pembayaran kedai app)
cpSync('terma-app.html', 'www/terma.html');
writeFileSync('www/bayaran-balik.html', readFileSync('www/bayaran-balik.html', 'utf8')
  .replace(/<h2>Pembelian di laman web[\s\S]*?(?=<h2>Langganan dalam app)/, '')
  .replace(/<h2>Cara memohon<\/h2>[\s\S]*?(?=<div class="kaki">)/, ''));
for (const f of ['terma.html', 'bayaran-balik.html'])
  if (/RM ?15\b|FPX|kod bil/.test(readFileSync(`www/${f}`, 'utf8'))) throw new Error(`www/${f} masih menyebut pembelian web`);
console.log('www/ sedia');
