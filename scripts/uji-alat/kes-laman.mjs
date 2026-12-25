/* Setiap halaman Ar-Rushd: dibuka tanpa ralat pada telefon dan desktop, tema cerah dan gelap, tiada tatal mendatar,
   tiada gambar atau fail tempatan yang rosak, dan setiap pautan dalaman menuju ke halaman yang wujud. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './harness.mjs';
import { bina } from '../bina-solat-negeri.mjs';

const VIEWS = ['utama', 'pasaran', 'solat', 'ibadah', 'alat', 'jadual', 'emel', 'nota', 'komuniti', 'premium', 'soalan', 'demo'];
const NEGERI = ['johor', 'kedah', 'kelantan', 'melaka', 'negeri-sembilan', 'pahang', 'perak', 'perlis', 'pulau-pinang', 'sabah', 'sarawak', 'selangor', 'terengganu', 'wilayah-persekutuan'];
const PANDUAN = ['jadual-uitm.html', 'jadual-uiam.html', 'tanya-fiqh.html', 'waktu-solat/', ...NEGERI.map(n => `waktu-solat/${n}.html`)];
const LAMAN = [...PANDUAN, 'siswa.html', 'tentang.html', 'servis.html', 'cara.html', 'terma.html', 'terma-guna.html', 'terma-app.html', 'privacy.html', 'penafian-ai.html', 'bayaran-balik.html', 'padam-data.html', '404.html'];

// Pantau fail tempatan yang gagal dimuat (404) sepanjang kes
function pantau404(page) {
  const rosak = [];
  page.on('response', r => { const u = r.url(); if (u.startsWith('http://127.0.0.1') && r.status() >= 400) rosak.push(`${r.status()} ${new URL(u).pathname}`); });
  return rosak;
}

async function semakHalaman(t, page, v, lebar) {
  await t.ada(`#view-${v}.active`, /\S/);
  const h = await page.evaluate(([v]) => {
    const el = document.getElementById('view-' + v);
    const tajuk = el.querySelector('h1, h2');
    // Elemen yang terkeluar dari skrin (punca tatal mendatar pada telefon)
    const lebar = document.documentElement.clientWidth;
    const luar = [];
    if (document.documentElement.scrollWidth > lebar + 1) {
      for (const x of el.querySelectorAll('*')) {
        const r = x.getBoundingClientRect();
        if (r.width && r.right > lebar + 1 && getComputedStyle(x).position !== 'fixed') {
          let p = x.parentElement, dipotong = false;
          while (p && p !== document.body) { const o = getComputedStyle(p); if (/hidden|auto|scroll|clip/.test(o.overflowX)) { dipotong = true; break; } p = p.parentElement; }
          if (!dipotong) luar.push(`${x.tagName.toLowerCase()}${x.id ? '#' + x.id : ''}${x.className && typeof x.className === 'string' ? '.' + x.className.trim().split(/\s+/).join('.') : ''} (${Math.round(r.right)}px)`);
        }
        if (luar.length > 4) break;
      }
    }
    const gambar = [...el.querySelectorAll('img')].filter(i => i.complete && i.src.startsWith(location.origin) && !i.naturalWidth).map(i => i.getAttribute('src'));
    return { tajuk: tajuk ? tajuk.textContent.trim() : '', sw: document.documentElement.scrollWidth, lebar, luar, gambar };
  }, [v]);
  if (!h.tajuk) throw new Error(`#view-${v} tiada tajuk h1/h2`);
  if (h.sw > h.lebar + 1) throw new Error(`tatal mendatar pada ${lebar}px: lebar kandungan ${h.sw}px. Punca: ${h.luar.join(', ') || 'tidak dikesan dalam halaman ini'}`);
  if (h.gambar.length) throw new Error(`gambar rosak: ${h.gambar.join(', ')}`);
}

const sama = (d, j, l) => { if (JSON.stringify(d) !== JSON.stringify(j)) throw new Error(`${l}: dijangka ${JSON.stringify(j)}, dapat ${JSON.stringify(d)}`); };

const kes = [];
for (const v of VIEWS) {
  for (const [lebar, gelap] of [[390, false], [1280, true]]) {
    kes.push({ kumpulan: 'Halaman', nama: `#${v} ${lebar}px ${gelap ? 'gelap' : 'cerah'}`, lebar,
      storan: { bl_theme: JSON.stringify(gelap ? 'dark' : 'light') },
      langkah: async (t, page) => {
        const rosak = pantau404(page);
        await t.buka('#' + v);
        await semakHalaman(t, page, v, lebar);
        const tema = await page.evaluate(() => document.documentElement.dataset.theme);
        if (tema !== (gelap ? 'dark' : 'light')) throw new Error(`tema ${tema}, sepatutnya ${gelap ? 'dark' : 'light'}`);
        if (rosak.length) throw new Error(`fail tempatan gagal dimuat: ${[...new Set(rosak)].join(', ')}`);
      } });
  }
}

kes.push({ kumpulan: 'Halaman', nama: 'Navigasi bawah dan suis tema', langkah: async (t, page) => {
  await t.buka('#utama');
  sama(await page.$$eval('.tabbar a', as => as.map(a => a.getAttribute('href'))), ['#utama', '#solat', '#ibadah', '#ibadah/fiqh/tanya', '#pasaran', '#alat'], 'Enam item bar bawah');
  await t.klik('.tabbar [data-nav="tanya"]'); await t.ada('#fqAsk', /^$/);
  sama(await page.$$eval('.tabbar a.active', as => as.map(a => a.dataset.nav)), ['tanya'], 'Tanya AI aktif');
  for (const v of ['pasaran', 'solat', 'ibadah', 'alat']) {
    await t.klik(`.tabbar [data-nav="${v}"]`); await t.ada(`#view-${v}.active`, /\S/);
    if (await page.evaluate(() => location.hash.split('/')[0]) !== '#' + v) throw new Error(`hash tidak berubah ke #${v}`);
  }
  const awal = await page.evaluate(() => document.documentElement.dataset.theme || 'auto');
  await t.klik('#themeBtn');
  const lepas = await page.evaluate(() => document.documentElement.dataset.theme);
  if (lepas === awal) throw new Error('suis tema tidak menukar tema');
  await page.reload(); await t.rehat(300);
  if (await page.evaluate(() => document.documentElement.dataset.theme) !== lepas) throw new Error('tema tidak kekal selepas muat semula');
} });

// Pasangan yang pernah dilaporkan bertindih semasa peralihan, kemudian setiap halaman secara berturut-turut
kes.push({ kumpulan: 'Halaman', nama: 'Navigasi hash: hanya satu halaman kelihatan, menu Alat ditutup, tatal ke atas, peralihan tanpa tindih', lebar: 1280, langkah: async (t, page) => {
  const kelihatan = () => page.evaluate(() => [...document.querySelectorAll('.view')].filter(el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().height > 0; }).map(el => el.id));
  await t.buka('#utama');
  const urutan = ['jadual', 'komuniti', 'demo', ...VIEWS];
  for (const v of urutan) {
    // Buka menu Alat dan tatal ke bawah dahulu: kedua-duanya mesti ditetapkan semula selepas bertukar halaman
    await page.evaluate(() => { const d = document.querySelector('details.nav-more'); if (d) d.open = true; scrollTo(0, 600); });
    const masa = await page.evaluate(v => new Promise(selesai => {
      const lama = [], baru = [];
      location.hash = '#' + v;
      // Animasi peralihan halaman: halaman lama mesti hilang sepenuhnya sebelum halaman baharu mula muncul
      let n = 0;
      const lihat = () => {
        for (const a of document.getAnimations()) {
          const pe = a.effect && a.effect.pseudoElement || '';
          const tm = a.effect.getComputedTiming();
          if (/view-transition-old\(root\)/.test(pe)) lama.push(tm.delay + tm.activeDuration);
          if (/view-transition-new\(root\)/.test(pe)) baru.push(tm.delay);
        }
        if (lama.length || baru.length || ++n > 30) selesai({ lama, baru }); else setTimeout(lihat, 10);
      };
      lihat();
    }), v);
    if (masa.lama.length && masa.baru.length && Math.max(...masa.lama) > Math.min(...masa.baru) + 1) throw new Error(`#${v}: halaman lama masih kelihatan (${Math.max(...masa.lama)} ms) selepas halaman baharu mula muncul (${Math.min(...masa.baru)} ms)`);
    await t.ada(`#view-${v}.active`, /\S/);
    await t.rehat(450);
    const k = await kelihatan();
    if (k.length !== 1 || k[0] !== 'view-' + v) throw new Error(`#${v}: halaman kelihatan ${JSON.stringify(k)}`);
    const st = await page.evaluate(() => ({ menu: !!document.querySelector('details.nav-more[open]'), y: scrollY, tersembunyi: [...document.querySelectorAll('.view:not(.active)')].every(el => el.hidden) }));
    if (st.menu) throw new Error(`#${v}: menu Alat masih terbuka`);
    if (st.y > 1) throw new Error(`#${v}: halaman tidak ditatal ke atas (scrollY ${st.y})`);
    if (!st.tersembunyi) throw new Error(`#${v}: halaman lain tidak disembunyikan (atribut hidden)`);
  }
  // Laluan yang tiada (cth. #agen) jatuh ke Utama, juga dengan satu halaman sahaja
  await page.evaluate(() => { location.hash = '#agen'; });
  await t.ada('#view-utama.active', /\S/); await t.rehat(450);
  const k = await kelihatan();
  if (k.length !== 1 || k[0] !== 'view-utama') throw new Error(`#agen: halaman kelihatan ${JSON.stringify(k)}`);
} });

// Halaman Alat menghimpunkan semua alat (arahan pemilik 22 Dis 2026); #uitm lama dibawa ke Jadual, dan bahagian yang dibuang ke Utama
kes.push({ kumpulan: 'Halaman', nama: 'Menu Alat, laluan lama #uitm dan bahagian yang dibuang (Belajar, Taklimat, Peta Dunia)', lebar: 1280, langkah: async (t, page) => {
  await t.buka('#utama');
  await t.klik('details.nav-more > summary');
  await t.klik('.nav-pop a[href="#komuniti"]');
  await t.ada('#view-komuniti.active', /\S/);
  if (await page.$('details.nav-more[open]')) throw new Error('menu Alat tidak ditutup selepas memilih');
  await page.evaluate(() => { location.hash = '#uitm'; });
  await t.ada('#view-jadual.active h1', /^Jadual kelas$/);
  await page.evaluate(() => { location.hash = '#belajar'; });
  await t.ada('#view-utama.active', /\S/);
  sama(await page.$$eval('a[href*="#belajar"], a[href*="peta.html"], a[href="#uitm"], #view-belajar, .md-taklimat, [data-xb-taklimat]', l => l.length), 0, 'Pautan ke bahagian yang dibuang');
  const teks = await page.evaluate(() => document.body.textContent);
  if (/dalam satu app percuma|taklimat/i.test(teks)) throw new Error('teks lama masih ada');
} });

// Semak kertas kerja dibuang (arahan pemilik 31 Okt 2026): tiada pautan tinggal, dan #semak lama dibawa ke halaman utama
kes.push({ kumpulan: 'Halaman', nama: 'Semak kertas kerja sudah dibuang: tiada pautan, #semak ke halaman utama', langkah: async (t, page) => {
  await t.buka('#utama');
  const pautan = await page.$$eval('a[href^="#semak"], [data-nav="semak"], #view-semak, #paper', l => l.length);
  if (pautan) throw new Error(`masih ada ${pautan} pautan atau elemen Semak Kertas`);
  await page.evaluate(() => { location.hash = '#semak'; });
  await t.ada('#view-utama.active', /\S/);
} });

// Kad dalam halaman Alat; bahagian halal dan kedai nota sudah dibuang (arahan pemilik, 25 Disember 2026)
kes.push({ kumpulan: 'Halaman', nama: 'Halaman Alat: kad menuju ke setiap ciri, tanpa Pelajar Halal, Audit Halal dan kedai nota', langkah: async (t, page) => {
  await t.buka('#alat');
  await t.ada('#view-alat.active h1', /^Alat$/);
  sama(await page.$$eval('#view-alat .card.shortcut', as => as.map(a => a.getAttribute('href'))), ['#jadual', '#emel', '#ibadah/fiqh', '#komuniti', '#demo'], 'Kad Alat');
  sama(await page.$$eval('a[href^="#halal"], a[href^="#pelajar-halal"], a[href^="#nota"], #view-halal, #view-pelajar-halal', e => e.length), 0, 'Pautan ke bahagian yang dibuang');
  for (const h of ['#halal', '#pelajar-halal']) {
    await t.buka('#alat');
    await page.evaluate(x => { location.hash = x; }, h);
    await t.ada('#view-utama.active', /\S/);
  }
} });

// Alamat lama /terms.html melencong ke Terma Perkhidmatan
kes.push({ kumpulan: 'Halaman', nama: 'terms.html melencong ke terma-guna.html', langkah: async (t, page) => {
  await t.buka('terms.html');
  await page.waitForURL(/\/terma-guna\.html$/, { timeout: 5000 });
  await t.ada('h1', /\S/);
} });

for (const [kod, re] of [['en', /[A-Za-z]/], ['ar', /[؀-ۿ]/]]) {
  kes.push({ kumpulan: 'Halaman', nama: `Bahasa ${kod.toUpperCase()}: setiap halaman dibuka tanpa ralat`, storan: { bl_bahasa: JSON.stringify(kod) }, langkah: async (t, page) => {
    await t.buka('#utama');
    const lang = await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir]);
    if (lang[0] !== kod) throw new Error(`lang="${lang[0]}", sepatutnya ${kod}`);
    if (kod === 'ar' && lang[1] !== 'rtl') throw new Error('bahasa Arab tidak kanan ke kiri');
    for (const v of VIEWS) {
      await page.evaluate(v => { location.hash = '#' + v; }, v);
      await t.ada(`#view-${v}.active`, /\S/);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (sw > 1) throw new Error(`#${v}: tatal mendatar ${sw}px dalam bahasa ${kod}`);
    }
    await t.ada('nav, header', re);
  } });
}

// Placeholder textarea, rekod solat (nombor + ayat) dan waktu "mlm" turut diterjemah
kes.push({ kumpulan: 'Halaman', nama: 'Bahasa EN: placeholder textarea, rekod solat dan waktu malam diterjemah', storan: { bl_bahasa: '"en"' }, langkah: async (t, page) => {
  await t.buka('#soalan');
  await page.waitForFunction(() => /Write your question here/.test(document.querySelector('#view-soalan textarea')?.placeholder || ''), null, { timeout: 8000 })
    .catch(async () => { throw new Error('placeholder textarea Ruang soalan tidak diterjemah: ' + await page.evaluate(() => document.querySelector('#view-soalan textarea')?.placeholder)); });
  await t.buka('#solat');
  await t.ada('#trackerSub', /^\d+ of 5 prayers ticked/);
  const mlm = await page.evaluate(() => [...document.querySelectorAll('#view-solat')].map(e => e.textContent).join(' ').match(/\d:\d\d (pg|ptg|mlm)\b/));
  if (mlm) throw new Error('waktu masih BM: ' + mlm[0]);
} });

const pastikan = (syarat, mesej) => { if (!syarat) throw new Error(mesej); };
// Servis Ar-Rushd: selepas surat pengasas di Utama, pautan kaki laman, dan diterjemah ke EN
kes.push({ kumpulan: 'Halaman', nama: 'Utama: bahagian Servis Ar-Rushd selepas pengasas', langkah: async (t, page) => {
  await t.buka('#utama');
  pastikan(await page.$eval('.founders', s => s.nextElementSibling && s.nextElementSibling.matches('#servis')), 'Servis tidak terletak selepas pengasas');
  sama(await page.$$eval('#servis .sv-senarai h3', x => x.map(h => h.textContent)), ['Bina laman web dengan AI', 'Kelas buat video dengan AI'], 'Senarai servis');
  sama(await page.$$eval('#servis .sv-harga', x => x.map(h => h.textContent)), ['RM 750', 'RM 550'], 'Harga servis');
  pastikan(await page.$('#servis a[href^="https://wa.me/60102546720"]'), 'Butang WhatsApp tiada');
  pastikan(await page.$('.site-footer a[href="servis.html"]'), 'Pautan kaki laman tiada');
} });
kes.push({ kumpulan: 'Halaman', nama: 'Bahasa EN: bahagian Servis diterjemah', storan: { bl_bahasa: '"en"' }, langkah: async (t, page) => {
  await t.buka('#utama');
  await t.ada('#h-servis', /^We also build websites and teach AI$/);
  await t.ada('#servis .sv-senarai li:nth-child(2) h3', /^Making videos with AI$/);
  await t.ada('#servis .sv-senarai li:nth-child(1) h3', /^Website building with AI$/);
} });

kes.push({ kumpulan: 'Halaman', nama: 'Pusat Kawalan: pintu kunci muat dalam skrin telefon', langkah: async (t, page) => {
  await t.buka('pusat.html');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (sw > 1) throw new Error(`tatal mendatar ${sw}px`);
} });

kes.push({ kumpulan: 'Halaman', nama: 'Setiap pautan dalaman menuju ke halaman yang wujud', lebar: 1280, langkah: async (t, page) => {
  await t.buka('#utama');
  const pautan = await page.evaluate(VIEWS => {
    const salah = [], fail = new Set();
    for (const a of document.querySelectorAll('a[href]')) {
      const h = a.getAttribute('href');
      if (h.startsWith('#')) {
        const v = h.slice(1).split('/')[0];
        if (v && !VIEWS.includes(v) && !document.getElementById(v) && !/^(main|kandungan)$/.test(v)) salah.push(h);
      } else if (!/^(https?:|mailto:|tel:|whatsapp:|sms:|javascript:)/.test(h)) fail.add(h.split('#')[0].split('?')[0]);
    }
    return { salah: [...new Set(salah)], fail: [...fail].filter(Boolean) };
  }, VIEWS);
  if (pautan.salah.length) throw new Error(`pautan # ke halaman yang tiada: ${pautan.salah.join(', ')}`);
  const tiada = [];
  for (const f of pautan.fail) { const r = await page.request.get(new URL(f, page.url()).href); if (r.status() >= 400) tiada.push(`${f} (${r.status()})`); }
  if (tiada.length) throw new Error(`pautan ke fail yang tiada: ${tiada.join(', ')}`);
} });

for (const f of LAMAN) {
  kes.push({ kumpulan: 'Halaman', nama: f, langkah: async (t, page) => {
    const rosak = pantau404(page);
    await t.buka(f);
    await t.ada('h1', /\S/);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (sw > 1) throw new Error(`tatal mendatar ${sw}px pada telefon`);
    const tiada = [];
    for (const h of await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => !/^(https?:|mailto:|tel:|#)/.test(h)))) {
      const r = await page.request.get(new URL(h.split('#')[0], page.url()).href); if (r.status() >= 400) tiada.push(h);
    }
    if (tiada.length) throw new Error(`pautan rosak: ${tiada.join(', ')}`);
    if (rosak.length) throw new Error(`fail tempatan gagal dimuat: ${[...new Set(rosak)].join(', ')}`);
  } });
}


kes.push({ kumpulan: 'Halaman', nama: 'E-mel pelajar: 20 universiti awam, carian dan pautan log masuk', langkah: async (t, page) => {
  await t.buka('#emel');
  sama(await page.$$eval('.em-uni', l => l.length), 20, 'Bilangan universiti');
  await t.ada('.em-uni[data-uni="UiTM"]', /student\.uitm\.edu\.my/);
  // Domain yang belum disahkan tidak diteka
  await t.ada('.em-uni[data-uni="UUM"]', /belum dapat kami sahkan/);
  await t.isi('#emCari', 'islam antarabangsa');
  await t.ada('#emHasil', /live\.iium\.edu\.my/);
  sama(await page.$$eval('.em-uni', l => l.map(x => x.dataset.uni)), ['UIAM'], 'Hasil carian');
  await t.isi('#emCari', 'zzzz'); await t.ada('#emHasil', /\S/);
  sama(await page.$$eval('.em-uni', l => l.length), 0, 'Tiada padanan');
  if (await page.$('#view-emel input[type=password]')) throw new Error('kata laluan tidak boleh diminta');
} });

/* Halaman panduan untuk enjin carian: metadata, CSP, data berstruktur dan fakta produk mesti sepadan dengan kod */
const baca = f => readFileSync(join(ROOT, f), 'utf8');
kes.push({ kumpulan: 'Panduan', nama: 'Panduan: tajuk, canonical, CSP, JSON-LD dan sitemap', langkah: async (t, page) => {
  const tajuk = new Set(), peta = baca('sitemap.xml');
  for (const f of PANDUAN) {
    await t.buka(f);
    const d = await page.evaluate(() => {
      const m = s => document.querySelector(s)?.getAttribute('content') || '', rata = x => x.replace(/\s+/g, ' ').trim();
      const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
      const jawab = Object.fromEntries([...document.querySelectorAll('h3')].map(h => [rata(h.textContent), rata(h.nextElementSibling?.textContent || '')]));
      return { tajuk: document.title, desc: m('meta[name="description"]'), can: document.querySelector('link[rel="canonical"]').href, og: m('meta[property="og:url"]'), csp: m('meta[http-equiv]'), h1: document.querySelectorAll('h1').length,
        sebaris: document.querySelectorAll('[style], style, script:not([src]):not([type="application/ld+json"])').length, laluan: ld.find(x => x['@type'] === 'BreadcrumbList').itemListElement.at(-1).item,
        faqSalah: (ld.find(x => x['@type'] === 'FAQPage')?.mainEntity || []).filter(q => jawab[q.name] !== rata(q.acceptedAnswer.text)).map(q => q.name), butang: !!document.querySelector('a.btn[href^="/#"]') };
    });
    const url = 'https://siswacap.my/' + f;
    sama([d.can, d.og, d.laluan], [url, url, url], f + ' alamat');
    pastikan(!tajuk.has(d.tajuk) && d.h1 === 1 && d.desc.length > 70, `${f}: tajuk berulang, h1 bukan satu atau penerangan pendek`);
    tajuk.add(d.tajuk);
    pastikan(!/unsafe/.test(d.csp) && !d.sebaris, `${f}: CSP longgar atau gaya/skrip sebaris`);
    sama(d.faqSalah, [], f + ' FAQ JSON-LD tidak sepadan dengan teks');
    pastikan(d.butang, `${f}: tiada butang ke alat`);
    pastikan(peta.includes(`<loc>${url}</loc>`), `${f}: tiada dalam sitemap`);
  }
  if (page.konsol.length) throw new Error('ralat konsol: ' + page.konsol[0]);
} });

kes.push({ kumpulan: 'Panduan', nama: 'Panduan: had, harga, kitab dan kuliyyah sepadan dengan kod', langkah: async (t, page) => {
  await t.buka('#utama');
  const D = await page.evaluate(() => ({ kitab: Object.values(FiqhData.KITAB).map(k => k.name), mufti: FiqhData.MUFTI.length, moden: FiqhData.MODEN.length }));
  pastikan(/HAD_AKAUN = 5;/.test(baca('worker-fiqh/src/kuota.js')) && /MAX_Q = 500;/.test(baca('worker-fiqh/src/app.js')) && /MAX_PICKS = 15;/.test(baca('worker-jadual/src/index.js')), 'had pelayan berubah: kemas kini tanya-fiqh.html atau jadual-uitm.html');
  pastikan(/COUNT=14/.test(baca('js/jadual.js')) && /-PT15M/.test(baca('js/jadual.js')), 'kalendar berubah: kemas kini jadual-uitm.html');
  sama([D.mufti, D.moden], [15, 4], 'Bilangan sumber dalam tanya-fiqh.html');
  await t.buka('tanya-fiqh.html');
  await t.ada('main', /5 soalan percuma[^]*RM15 untuk 30 hari/);
  sama(await page.$$eval('.tindan tbody th', x => x.map(e => e.textContent)), D.kitab, 'Senarai kitab');
  await t.buka('jadual-uiam.html');
  const { KULIYYAH } = await import('../../worker-jadual/src/uiam.js');
  sama(await page.$$eval('.ws-negeri b', x => x.map(e => e.textContent)), KULIYYAH.map(k => k.text), 'Senarai kuliyyah');
} });

// Setiap waktu yang dicetak dibandingkan semula dengan JSON melalui Intl pelayar (bukan kiraan skrip penjana)
kes.push({ kumpulan: 'Panduan', nama: 'Waktu solat negeri: semua waktu sepadan dengan data JSON, hari ini ditandakan', langkah: async (t, page) => {
  const zon = new Set();
  for (const n of NEGERI) {
    await page.clock.setFixedTime(new Date('2030-01-01T00:00:00Z'));
    await t.buka(`waktu-solat/${n}.html`);
    pastikan(await page.isVisible('#wsLuput'), `${n}: halaman lapuk tidak memberi amaran`);
    const bulan = await page.$eval('table.ws', e => e.dataset.bulan);
    // 20:00 UTC pada 14 hari bulan sudah 15 hari bulan di Malaysia
    await page.clock.setFixedTime(new Date(`${bulan}-14T20:00:00Z`));
    await page.reload();
    // Dibaca di sini kerana CSP halaman (connect-src 'none') menyekat fetch. Halaman bulan lama yang datanya sudah dibuang tidak dibandingkan.
    const data = Object.fromEntries((await page.$$eval('table.ws', x => x.map(e => `${e.dataset.zon}-${e.dataset.bulan}`))).map(k => { try { return [k, JSON.parse(baca(`data/solat/${k}.json`)).prayers]; } catch { return [k, null]; } }));
    const r = await page.evaluate(data => {
      const f = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kuching', hour: 'numeric', minute: '2-digit' }), salah = [], kod = [];
      for (const e of document.querySelectorAll('table.ws')) {
        const P = data[`${e.dataset.zon}-${e.dataset.bulan}`];
        kod.push(e.dataset.zon);
        if (!P) continue;
        if (P.length !== e.tBodies[0].rows.length) salah.push(e.dataset.zon + ' bilangan hari');
        P.forEach((p, i) => { const c = [...e.tBodies[0].rows[i].querySelectorAll('td:not(.hj)')].map(x => x.textContent);
          ['fajr', 'syuruk', 'dhuhr', 'asr', 'maghrib', 'isha'].forEach((k, j) => { if (c[j] !== '–' && c[j] !== f.format(new Date(p[k] * 1000)).replace(/\s*[AP]M$/, '')) salah.push(`${e.dataset.zon} ${p.day} ${k} ${c[j]}`); }); });
      }
      return { salah, kod, tanda: [...document.querySelectorAll('tr.hari-ini b')].map(x => x.textContent), tajuk: document.getElementById('wsHari').textContent, zon: document.querySelectorAll('.ws-zon li').length };
    }, data);
    sama(r.salah, [], n);
    pastikan(r.tanda.length === r.zon && r.tanda.every(x => x === '15') && /^Hari ini,.*15/.test(r.tajuk), `${n}: hari ini tidak ditandakan dengan betul (${r.tanda})`);
    r.kod.forEach(k => zon.add(k));
  }
  sama([...zon].sort(), JSON.parse(baca('data/solat/zones.json')).map(z => z.jakimCode).sort(), 'Zon yang diliputi');
} });

kes.push({ kumpulan: 'Panduan', nama: 'Penjana waktu solat menolak data yang tiada, tersasar zon waktu atau rosak', langkah: async (t, page) => {
  await t.buka('waktu-solat/johor.html');
  const ym = await page.$eval('table.ws', e => e.dataset.bulan), fail = `data/solat/JHR02-${ym}.json`;
  const cuba = ubah => bina({ tarikh: ym + '-10', baca: f => { if (f !== fail) return baca(f); if (!ubah) throw new Error('tiada'); const j = JSON.parse(baca(f)); ubah(j); return JSON.stringify(j); } });
  const K = ['imsak', 'fajr', 'syuruk', 'dhuha', 'dhuhr', 'asr', 'maghrib', 'isha'], anjak = s => j => j.prayers.forEach(p => K.forEach(k => { p[k] += s; }));
  const elok = cuba(() => {});
  sama([elok.fail.size, elok.ralat], [15, []], 'Data asal');
  for (const [nama, ubah] of [['fail tiada', null], ['sejam awal', anjak(-3600)], ['setengah jam lewat', anjak(1800)], ['sehari hilang', j => j.prayers.pop()], ['zon lain', j => { j.zone = 'JHR01'; }], ['hari pertama silap', j => { j.prayers[0].asr -= 3600; }], ['waktu tiada', j => { j.prayers[4].isha = null; }]]) {
    const r = cuba(ubah);
    pastikan(r.ralat.length === 1 && !r.fail.has('waktu-solat/johor.html') && !r.fail.has('waktu-solat/index.html') && r.fail.has('waktu-solat/kedah.html'), `${nama}: sepatutnya ditolak`);
  }
  const satu = cuba(j => { j.prayers[9].asr -= 3600; }).fail.get('waktu-solat/johor.html');
  pastikan(/Asar pada 10 \S+ \d{4} tidak dipaparkan/.test(satu), 'nilai terpencil yang silap masih dipaparkan');
} });

export default kes;
