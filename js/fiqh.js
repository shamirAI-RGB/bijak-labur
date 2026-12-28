/* Ar-Rushd: Fiqh. Setiap masalah dipautkan kepada Al-Quran, hadis, kitab muktabar (dilabel dengan mazhabnya) dan fatwa rasmi.
   Teks ayat dan hadis dimuat terus daripada sumber, bukan ditulis semula, supaya rujukan tidak tersasar. */
(function () {
  const D = FiqhData;
  const HAPI = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions';
  // Pelayan Tanya AI (worker-fiqh). Boleh ditukar untuk ujian: store.set('fiqh_api', 'https://...workers.dev')
  const AI_API = (store.get('fiqh_api', '') || 'https://fiqh.siswacap.my').replace(/\/$/, '');
  const BAB = Object.fromEntries(D.BAB.map(b => [b.k, b]));
  const SCALE = ['wajib', 'sunat', 'harus', 'makruh', 'haram'];
  let el = null, seq = 0;

  const badge = h => `<span class="hk hk-${h}">${D.HUKUM[h][0]}</span>`;
  const sunnahUrl = h => `https://sunnah.com/${h.c}:${h.n}`;
  const hRef = h => `${D.KOLEKSI[h.c]} ${h.n.replace(/[a-z]$/, '')}`;
  const ext = (href, label) => /^https:\/\//.test(href) ? `<a class="link-btn" href="${esc(href)}" target="_blank" rel="noopener">${label}${icon('link')}</a>` : '';
  // Muka surat yang dipetik sahaja, bukan PDF penuh yang berat:
  //  1. Kitab: gambar satu muka surat cetakan dari archive.org (jika telah dipadankan dengan OCR)
  //  2. Dokumen rasmi: gambar satu muka surat yang dijana oleh pelayan Tanya AI
  //  3. Jika tiada gambar: teks muka surat itu (halaman Shamela atau muka surat PDF)
  /* Mazhab kitab datang daripada metadata (FiqhData.KITAB atau pelayan), bukan daripada jawapan AI. Warna sentiasa disertai nama. */
  const MAZHAB = { syafii: "Syafi'i", hanafi: 'Hanafi', maliki: 'Maliki', hanbali: 'Hanbali' };
  const mazhabKitab = b => !b ? '' : b.lvl === 'Hadis hukum' ? 'hadis' : b.mazhab ? (Object.hasOwn(MAZHAB, b.mazhab) || ['banding', 'hadis'].includes(b.mazhab) ? b.mazhab : '') : b.banding ? 'banding' : 'syafii';
  const SHAMELA = Object.fromEntries(Object.values(D.KITAB).map(b => [b.id, b]));
  // Jawapan lama dan halaman bank soalan tidak membawa medan mazhab: ia dicari daripada ID kitab dalam pautan Shamela
  const mazhabSumber = s => s.jenis !== 'kitab' ? '' : typeof s.mazhab === 'string' ? mazhabKitab({ mazhab: s.mazhab || '-' })
    : mazhabKitab(SHAMELA[(String(s.url || '').match(/^https:\/\/shamela\.ws\/book\/(\d+)/) || [])[1]]);
  const namaMazhab = m => m === 'banding' ? 'Perbandingan mazhab' : m === 'hadis' ? 'Hadis hukum' : m ? `Mazhab ${MAZHAB[m]}` : '';
  const tandaMazhab = m => m ? `<span class="fq-mz fq-mz-${m}">${esc(namaMazhab(m))}</span>` : '';
  const pageImg = (src, alt) => `<img class="fq-page-img" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
  // Gambar satu muka surat dokumen rasmi di pelayan Tanya AI (bukan PDF penuh)
  const gambarDok = s => s.jenis !== 'kitab' && /^\/halaman\/[a-z]{2,12}\/\d{1,4}\.jpg$/.test(s.gambar || '') ? AI_API + s.gambar : '';
  const cetakPage = (s, { lipat = false, tanda = true } = {}) => {
    const mz = mazhabSumber(s), kitab = s.jenis === 'kitab', mufti = !!s.negeri;
    const img = kitab && /^https:\/\/(iiif\.)?archive\.org\//.test(s.gambar_url || '') ? s.gambar_url
      : gambarDok(s);
    const label = kitab ? (img ? `Muka surat ${esc(s.pdf)} dalam cetakan` : `Teks digital Shamela, halaman ${esc(s.shamela)} (gambar cetakan belum tersedia)`)
      : mufti ? 'Teks artikel yang dipetik' : `Muka surat ${esc(s.pdf)}`;
    const teks = s.teks_halaman ? `<div class="fq-page-teks${isAr(s.teks_halaman) ? ' ar' : ''}"${isAr(s.teks_halaman) ? ' lang="ar" dir="rtl"' : ''}>${esc(s.teks_halaman)}</div>` : '';
    if (!img && !teks) return s.pdf_url ? `<p class="small">${ext(s.pdf_url, `Buka PDF cetakan, muka surat ${esc(s.pdf)}`)}</p>` : '';
    const links = [kitab && img && ext(s.lihat_url, 'Buka di archive.org'), !mufti && ext(s.pdf_url || (!kitab && s.url), 'PDF penuh')].filter(Boolean).join('');
    // Artikel Mufti boleh panjang: teksnya dilipat, petikan tepat tetap dipaparkan di bawah
    return `<details class="fq-cetak"${mufti || lipat ? '' : ' open'}><summary>${icon('book')}${tanda ? tandaMazhab(mz) : ''}<span>${label}</span></summary>
      ${img ? pageImg(img, [label, s.tajuk, namaMazhab(mz)].filter(Boolean).join(', ')) : teks}
      ${links ? `<p class="small fq-links">${links}</p>` : ''}</details>`;
  };

  /* ---------- Muat sumber ---------- */
  const cache = {};
  const getJSON = u => cache[u] || (cache[u] = fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete cache[u]; throw e; }));
  const ayah = ref => QuranSrc.ayah(ref);
  async function hadith(h) {
    const [ar, en] = await Promise.all([`ara-${h.c}`, `eng-${h.c}`].map(ed => getJSON(`${HAPI}/${ed}/${h.i}.json`)));
    const a = ar.hadiths[0], e = en.hadiths[0];
    return { ar: a.text, en: e.text, grades: (e.grades && e.grades.length ? e.grades : a.grades) || [], book: e.reference };
  }

  /* ---------- Visual ---------- */
  function chainVisual() {
    const nodes = [['Al-Quran', 'Kalam Allah', '#1f9d63'], ['Hadis', 'Sunnah Nabi SAW', '#7b5cf0'], ['Kitab muktabar', 'Huraian ulama mazhab', '#f2704d'], ['Fatwa Malaysia', 'Keputusan rasmi semasa', '#1192d6']];
    return `<figure class="fq-chain" aria-label="Rantaian rujukan">${nodes.map(([t, s, c], i) => `<div class="fq-node" style="--c:${c}"><span class="fq-dot num">${i + 1}</span><b>${t}</b><small>${s}</small></div>`).join('<span class="fq-arrow" aria-hidden="true"></span>')}</figure>`;
  }
  function pyramid() {
    const L = [['Al-Quran', 'Sumber utama, qat\'i'], ['Sunnah', 'Perkataan, perbuatan dan pengakuan Nabi SAW'], ['Ijmak', 'Kesepakatan mujtahid'], ['Qiyas', 'Menyamakan hukum berdasarkan illah yang sama']];
    return `<div class="fq-pyr">${L.map(([t, s], i) => `<div class="fq-lvl" style="--w:${58 + i * 14}%"><b>${t}</b><small>${s}</small></div>`).join('')}</div>`;
  }
  function scale(active) {
    return `<div class="fq-scale" role="list">${SCALE.map(k => `<div role="listitem" class="fq-seg hk-${k} ${active === k ? 'on' : ''} ${active && active !== k ? 'dim' : ''}"><b>${D.HUKUM[k][0]}</b></div>`).join('')}</div>`;
  }
  function flow(steps) {
    return `<ol class="fq-flow">${steps.map((s, i) => `<li><span class="num">${i + 1}</span>${esc(s)}</li>`).join('')}</ol>`;
  }

  /* ---------- Utama ---------- */
  function home(head) {
    const counts = Object.fromEntries(D.BAB.map(b => [b.k, D.MASALAH.filter(m => m.bab === b.k).length]));
    el.innerHTML = head + `
      <p class="lead">Setiap jawapan dipautkan terus kepada sumbernya. Teks ayat dan hadis dimuat daripada pangkalan data asal semasa anda membukanya, bukan ditulis semula oleh AI. Rujukan yang tidak dapat disahkan tidak dimasukkan.</p>
      ${chainVisual()}
      <a class="card fq-ai-cta" href="#ibadah/fiqh/tanya"><span class="fq-ai-ico">${icon('quote')}</span><span class="q-main"><b>Tanya AI berasaskan rujukan</b><small>Jawapan hanya daripada kitab muktabar, Al-Quran, hadis, fatwa dan keputusan rasmi moden, dengan pautan ke muka surat sumber.</small></span>${icon('chev', 'ic chev')}</a>
      <div class="search-in"><svg class="ic"><use href="#i-search"/></svg><input id="fqFind" placeholder="Cari masalah, cth. riba, forex, CFD, kripto" aria-label="Cari masalah fiqh" autocomplete="off"></div>
      <div id="fqHits"></div>
      <h2 class="grid-title">Bab</h2>
      <div class="fq-babs">${D.BAB.map(b => `<a class="fq-bab card" href="#ibadah/fiqh/${b.k}" style="--c:${b.color}"><span class="fq-bab-ar" lang="ar" dir="rtl">${b.ar}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small><span class="fq-count num">${counts[b.k]} masalah</span></a>`).join('')}</div>
      <div class="two-col">
        <div class="card"><h3>Sumber hukum Islam</h3><p class="muted small">Mengikut susunan keutamaan dalam usul fiqh mazhab Syafie.</p>${pyramid()}</div>
        <div class="card"><h3>Lima hukum taklifi</h3>${scale()}<dl class="fq-defs">${SCALE.map(k => `<div><dt>${badge(k)}</dt><dd>${D.HUKUM[k][1]}</dd></div>`).join('')}</dl></div>
      </div>
      <div class="card"><h3>Cari dalil terus dari sumber</h3>
        <div class="fq-q"><input id="fqDalil" placeholder="Perkataan, cth. riba, forex atau solat" aria-label="Kata kunci dalil" autocomplete="off"><button class="btn sm" data-fq-ayat>Cari dalil</button></div>
        <div id="fqAyat"></div>
        <div class="fq-out" id="fqOut">${outLinks('')}</div></div>
      <h2 class="grid-title">Perpustakaan kitab muktabar</h2>
      ${perpustakaan()}
      <h2 class="grid-title">Rujukan rasmi moden</h2>
      <p class="muted small">Himpunan keputusan rasmi untuk isu semasa seperti kewangan Islam, pelaburan, perubatan dan teknologi. Tanya AI mencari dalam teks dokumen ini dan memaut terus ke muka surat PDF yang dipetik.</p>
      <div class="list">${D.MODEN.map(m => `<a class="fq-kitab" href="${esc(m.url)}" target="_blank" rel="noopener"><span class="fq-kitab-ar fq-pdf">PDF</span><span class="q-main"><b>${esc(m.name)}</b><small>${esc(m.by)}, ${m.tahun} · ${esc(m.skop)}</small></span><span class="fq-lvl-tag">${m.bahasa === 'ms' ? 'BM' : 'EN'}</span>${icon('link')}</a>`).join('')}</div>
      <h2 class="grid-title">Laman Jabatan Mufti</h2>
      <p class="muted small">Fatwa, irsyad dan soal jawab hukum daripada laman web rasmi Jabatan Mufti setiap negeri dan portal fatwa kebangsaan, dikemas kini setiap hari supaya isu yang baru timbul turut dirujuk. Tanya AI menyebut negeri yang mengeluarkannya dan memaut terus ke halaman asal.</p>
      <div class="list">${(D.MUFTI || []).map(m => `<a class="fq-kitab" href="${esc(m.laman[0])}" target="_blank" rel="noopener"><span class="fq-kitab-ar fq-pdf">Fatwa</span><span class="q-main"><b>${esc(m.by)}</b><small>${esc(m.negeri)}</small></span>${icon('link')}</a>`).join('')}</div>
      <p class="note">${icon('alert')}<span>Bahagian ini untuk belajar dan bukan fatwa. Untuk kes peribadi, rujuk Jabatan Mufti negeri anda atau guru yang bertauliah.</span></p>`;
  }
  // Kitab dikumpulkan mengikut mazhab; kumpulan tanpa kitab tidak dipaparkan
  function perpustakaan() {
    return [...Object.keys(MAZHAB), 'banding', 'hadis'].map(m => {
      const L = Object.values(D.KITAB).filter(b => mazhabKitab(b) === m);
      return L.length ? `<section class="fq-pustaka" aria-labelledby="fqPustaka-${m}"><h3 id="fqPustaka-${m}">${tandaMazhab(m)}<span class="fq-pustaka-n">${L.length} kitab</span></h3>
        ${m === 'banding' ? '<p class="muted small">Kitab yang menghuraikan pendapat pelbagai mazhab. Ia bukan kitab rasmi mana-mana satu mazhab.</p>' : m === 'hadis' ? '<p class="muted small">Himpunan hadis tentang hukum. Hadis di dalamnya ialah dalil, bukan huraian pandangan mazhab.</p>' : ''}
        <div class="list">${L.map(b => `<a class="fq-kitab" href="${D.shamela(b.id)}" target="_blank" rel="noopener"><span class="fq-kitab-ar" lang="ar" dir="rtl">${b.ar}</span><span class="q-main"><b>${esc(b.name)}</b><small>${esc(b.by)}</small></span><span class="fq-lvl-tag">${b.lvl}</span>${icon('link')}</a>`).join('')}</div></section>` : '';
    }).join('');
  }
  const mazhabAda = () => { const L = Object.keys(MAZHAB).filter(m => Object.values(D.KITAB).some(b => mazhabKitab(b) === m)).map(m => MAZHAB[m]); return `mazhab ${L.length > 1 ? `${L.slice(0, -1).join(', ')} dan ${L.at(-1)}` : L[0]}`; };
  function outLinks(q) {
    return D.CARI.map(([n, s, u]) => `<a class="fq-out-link" href="${esc(u(q || ''))}" target="_blank" rel="noopener"><b>${n}</b><small>${s}</small>${icon('link')}</a>`).join('');
  }
  function hitRow(m) {
    return `<a class="fq-row" href="#ibadah/fiqh/${m.bab}/${m.k}"><span class="q-main"><b>${esc(m.t)}</b><small>${esc(BAB[m.bab].name)} · ${refCount(m)} rujukan</small></span>${badge(m.hukum)}${icon('chev', 'ic chev')}</a>`;
  }
  const refCount = m => (m.q || []).length + (m.h || []).length + (m.f || []).length + BAB[m.bab].kitab.length;

  // Carian ayat (sumber utama dan sandaran dalam js/quran-src.js); tiada padanan = senarai kosong
  const quranFind = w => QuranSrc.search(w).then(ms => ms.map(m => ({ surah: { number: m.s, englishName: m.surah }, numberInSurah: m.a, text: m.text })));
  const wordRe = w => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu');
  const findMasalah = q => { q = q.toLowerCase(); return D.MASALAH.filter(m => (m.t + ' ' + (m.alias || '') + ' ' + m.ringkas + ' ' + BAB[m.bab].name).toLowerCase().includes(q)); };

  async function searchAyat() {
    const kw = ($('#fqDalil').value || '').trim(), box = $('#fqAyat');
    if (kw.length < 2) { box.innerHTML = '<p class="muted small">Masukkan sekurang-kurangnya 2 huruf.</p>'; return; }
    const rel = findMasalah(kw);
    const mapped = [...new Set(D.ISTILAH.filter(([re]) => re.test(kw)).flatMap(([, w]) => w))].filter(w => w.toLowerCase() !== kw.toLowerCase());
    const relHtml = rel.length ? `<p class="muted small">Masalah fiqh berkaitan "${esc(kw)}" dengan dalil dan fatwa:</p><div class="list">${rel.slice(0, 6).map(hitRow).join('')}</div>` : '';
    box.innerHTML = relHtml + '<p class="muted small">Mencari dalam terjemahan Basmeih</p>';
    const words = [kw, ...mapped];
    let res;
    try { res = await Promise.all(words.map(w => quranFind(w).then(ms => ms.filter(m => wordRe(w).test(m.text)).map(m => ({ ...m, w }))))); }
    catch { box.innerHTML = relHtml + '<p class="muted small">Carian ayat perlukan sambungan internet.</p>'; return; }
    const seen = new Set(), hits = res.flat().filter(m => { const k = m.surah.number + ':' + m.numberInSurah; return !seen.has(k) && seen.add(k); });
    const direct = res[0].length;
    const intro = direct ? `${direct} ayat mengandungi "${esc(kw)}"` + (mapped.length ? `, dan ayat tentang ${mapped.map(w => `"${esc(w)}"`).join(', ')}` : '')
      : mapped.length ? `Perkataan "${esc(kw)}" tiada dalam Al-Quran kerana ia istilah moden. Hukumnya diambil daripada ayat tentang ${mapped.map(w => `"${esc(w)}"`).join(' dan ')}:` : '';
    box.innerHTML = relHtml + (hits.length ? `<p class="muted small">${intro}</p><div class="list fq-ayat-list">${hits.slice(0, 25).map(m => `<a class="fq-row" href="#ibadah/quran/${m.surah.number}/${m.numberInSurah}"><span class="q-main"><b>${esc(m.surah.englishName)} ${m.surah.number}:${m.numberInSurah}${m.w !== kw ? ` <span class="fq-w">${esc(m.w)}</span>` : ''}</b><small>${esc(m.text.length > 160 ? m.text.slice(0, 160) + '…' : m.text)}</small></span>${icon('chev', 'ic chev')}</a>`).join('')}</div>`
      : `<p class="muted small">Tiada ayat dengan perkataan "${esc(kw)}" dalam terjemahan Basmeih.${rel.length ? ' Lihat masalah berkaitan di atas.' : ' Cuba perkataan asas seperti riba, judi atau hutang, atau gunakan pautan sumber di bawah.'}</p>`);
  }

  /* ---------- Bab ---------- */
  function bab(b, head) {
    const list = D.MASALAH.filter(m => m.bab === b.k);
    el.innerHTML = head + `
      <div class="fq-crumb"><a href="#ibadah/fiqh">Fiqh</a>${icon('chev')}<span>${esc(b.name)}</span></div>
      <div class="fq-hero" style="--c:${b.color}"><span lang="ar" dir="rtl">${b.ar}</span><div><h2>${esc(b.name)}</h2><p>${esc(b.desc)}</p></div></div>
      <div class="list">${list.map(hitRow).join('')}</div>
      <h2 class="grid-title">Bab ini dalam kitab</h2>
      ${kitabList(b)}`;
  }
  function kitabList(b) {
    return `<div class="list">${b.kitab.map(([k, p, ch]) => { const kb = D.KITAB[k]; return `<a class="fq-kitab" href="${D.shamela(kb.id, p)}" target="_blank" rel="noopener"><span class="fq-kitab-ar" lang="ar" dir="rtl">${ch}</span><span class="q-main"><b>${esc(kb.name)}</b><small>${esc(kb.by)} · Shamela, hlm. ${p}</small>${tandaMazhab(mazhabKitab(kb))}</span>${icon('link')}</a>`; }).join('')}</div>`;
  }

  /* ---------- Masalah ---------- */
  function masalah(m, head) {
    const b = BAB[m.bab], my = ++seq;
    const onScale = SCALE.includes(m.hukum);
    el.innerHTML = head + `
      <div class="fq-crumb"><a href="#ibadah/fiqh">Fiqh</a>${icon('chev')}<a href="#ibadah/fiqh/${b.k}">${esc(b.name)}</a></div>
      <article class="fq-detail">
        <div class="row-between fq-title"><h2>${esc(m.t)}</h2>${badge(m.hukum)}</div>
        ${onScale ? scale(m.hukum) : ''}
        <p class="fq-sum">${esc(m.ringkas)}</p>
        ${m.langkah ? flow(m.langkah) : ''}
        ${m.nota ? `<p class="note">${icon('alert')}<span>${esc(m.nota)}</span></p>` : ''}
        ${m.app ? `<a class="card shortcut" href="${m.app[0]}"><span class="sc-ico">${icon('book')}</span><div class="sc-body"><div class="sc-title">${esc(m.app[1])}</div></div>${icon('chev', 'ic chev')}</a>` : ''}
        <h3 class="fq-sec">Rantaian rujukan</h3>
        ${rantaian(m)}
        <div class="actions"><button class="btn sm ghost" data-fq-copy="${m.k}">${icon('copy')}Salin senarai rujukan</button>${ext('https://github.com/shamirAI-RGB/bijak-labur/issues', 'Laporkan kesilapan')}</div>
        <p class="source">Teks ayat dan terjemahan Tafsir Pimpinan Ar-Rahman melalui api.alquran.cloud (sandaran: Quran.com). Teks hadis dan gred melalui hadith-api (data sunnah.com) di jsDelivr. Kitab melalui Al-Maktabah al-Shamela.</p>
      </article>`;
    fillSources(my);
  }
  // Dalil satu masalah; tambahan = kunci fatwa lain yang disebut dalam jawapan sedia ada
  function rantaian(m, tambahan = []) {
    const f = [...new Set([...(m.f || []), ...tambahan])];
    return `<ol class="fq-refs">
          ${(m.q || []).length ? `<li style="--c:#1f9d63"><h4>Al-Quran</h4>${m.q.map(r => `<div class="fq-src" data-ayah="${r}"><p class="muted small">Memuatkan ayat ${r}</p></div>`).join('')}</li>` : ''}
          ${(m.h || []).length ? `<li style="--c:#7b5cf0"><h4>Hadis</h4>${m.h.map(k => hadithShell(k)).join('')}</li>` : ''}
          <li style="--c:#f2704d"><h4>Kitab muktabar</h4>${kitabList(BAB[m.bab])}</li>
          ${f.length ? `<li style="--c:#1192d6"><h4>Fatwa dan keputusan rasmi</h4>${f.map(fatwaCard).join('')}</li>` : ''}
        </ol>`;
  }
  function hadithShell(k) {
    const h = D.H[k];
    return `<div class="fq-src" data-hadith="${k}"><div class="row-between"><b>${hRef(h)}</b>${ext(sunnahUrl(h), 'sunnah.com')}</div><p class="small muted">Riwayat ${esc(h.by)}</p><p class="fq-isi"><span>Isi ringkas</span>${esc(h.isi)}</p><div class="fq-live"><p class="muted small">Memuatkan teks hadis</p></div></div>`;
  }
  function fatwaCard(k) {
    const f = D.F[k];
    return `<div class="fq-src"><b>${esc(f.t)}</b><p class="small muted">${esc(f.by)}</p><p class="fq-isi"><span>Ringkasan keputusan</span>${esc(f.petik)}</p>${ext(f.url, 'Baca dokumen asal')}</div>`;
  }
  function fillSources(my) {
    $$('[data-ayah]', el).forEach(async n => {
      const ref = n.dataset.ayah;
      if (!/^\d{1,3}:\d{1,3}$/.test(ref)) return;
      try {
        const a = await ayah(ref); if (my !== seq) return;
        n.innerHTML = `<div class="row-between"><b>Surah ${esc(a.surah)} (${a.s}:${a.a})</b><span class="fq-links"><a class="link-btn" href="#ibadah/quran/${a.s}/${a.a}">Buka</a>${ext(`https://quran.com/${a.s}/${a.a}`, 'quran.com')}</span></div><p class="ar fq-ar" lang="ar" dir="rtl">${esc(a.ar)}</p><p class="fq-tr">${esc(a.ms)}</p>`;
      } catch { if (my === seq) n.innerHTML = `<div class="row-between"><b>Ayat ${ref}</b><span class="fq-links"><a class="link-btn" href="#ibadah/quran/${ref.replace(':', '/')}">Buka</a>${ext(`https://quran.com/${ref.replace(':', '/')}`, 'quran.com')}</span></div><p class="muted small">Teks tidak dapat dimuat tanpa internet. Rujukan di atas tetap boleh dibuka.</p>`; }
    });
    $$('[data-hadith]', el).forEach(async n => {
      const h = D.H[n.dataset.hadith], box = $('.fq-live', n);
      try {
        const x = await hadith(h); if (my !== seq) return;
        box.innerHTML = `<p class="ar fq-ar fq-hadis" lang="ar" dir="rtl">${esc(x.ar)}</p><p class="fq-tr" lang="en">${esc(x.en)}</p>${x.grades.length ? `<div class="fq-grades">${x.grades.map(g => `<span class="fq-grade ${/sahih/i.test(g.grade) ? 'ok' : /da.?if/i.test(g.grade) ? 'weak' : ''}">${esc(g.name)}: ${esc(g.grade)}</span>`).join('')}</div>` : `<div class="fq-grades"><span class="fq-grade ok">${D.KOLEKSI[h.c]}: Sahih</span></div>`}`;
      } catch { if (my === seq) box.innerHTML = '<p class="muted small">Teks tidak dapat dimuat tanpa internet. Buka pautan sunnah.com untuk teks penuh.</p>'; }
    });
  }
  function citeText(m) {
    const b = BAB[m.bab], out = [m.t, ''];
    (m.q || []).forEach(r => out.push(`Al-Quran ${r} (https://quran.com/${r.replace(':', '/')})`));
    (m.h || []).forEach(k => { const h = D.H[k]; out.push(`${hRef(h)}, riwayat ${h.by} (${sunnahUrl(h)})`); });
    b.kitab.forEach(([k, p, ch]) => out.push(`${D.KITAB[k].name}, ${ch}, Shamela hlm. ${p} (${D.shamela(D.KITAB[k].id, p)})`));
    (m.f || []).forEach(k => out.push(`${D.F[k].by}, ${D.F[k].t} (${D.F[k].url})`));
    return out.join('\n');
  }

  /* ---------- Tanya AI ---------- */
  const JENIS = { kitab: ['Kitab muktabar', '#f2704d'], quran: ['Al-Quran', '#1f9d63'], hadis: ['Hadis', '#7b5cf0'], fatwa: ['Fatwa', '#1192d6'], dokumen: ['Rujukan rasmi moden', '#0f8b8d'], bijaklabur: ['Rujukan Ar-Rushd', '#c9853a'], lain: ['Sumber rasmi', '#66718f'] };
  const isAr = t => /[\u0600-\u06FF]/.test(t);
  let asking = false;

  function tanya(head) {
    el.innerHTML = head + `
      <div class="fq-crumb"><a href="#ibadah/fiqh">Fiqh</a>${icon('chev')}<span>Tanya AI</span></div>
      <div class="fq-hero" style="--c:#c9853a"><span lang="ar" dir="rtl">اسأل</span><div><h2>Tanya AI berasaskan rujukan</h2><p>Setiap jawapan mesti bersandarkan sumber yang boleh anda buka sendiri.</p></div></div>
      <div class="card">
        <label for="fqAsk" class="small muted">Soalan anda</label>
        <textarea id="fqAsk" rows="3" maxlength="500" placeholder="Cth. Apakah hukum menggunakan leverage dalam trading saham?"></textarea>
        <p class="small muted fq-pecah" id="fqPecah" role="status"></p>
        <div id="fqSerupa"></div>
        <button class="btn" data-fq-ask>${icon('search')}Tanya</button>
        <p class="small muted fq-baki" id="fqBaki"></p>
      </div>
      <div id="fqAns" aria-live="polite"></div>
      <ol class="fq-flow fq-ai-rules">
        <li><span class="num">1</span>AI hanya boleh memetik ${Object.keys(D.KITAB).length} kitab muktabar (Shamela; ${mazhabAda()}, serta kitab perbandingan mazhab), Al-Quran, hadis, fatwa rasmi Malaysia, ${D.MODEN.length} dokumen keputusan rasmi moden untuk isu semasa, dan fatwa serta irsyad terkini daripada laman web rasmi Jabatan Mufti setiap negeri dan portal e-SMAF.</li>
        <li><span class="num">2</span>Setiap petikan disemak dengan teks halaman sumber. Petikan yang tidak sepadan dibuang. Petikan kitab dipaparkan bersama gambar muka surat cetakannya, atau teks digital halaman itu daripada Shamela jika gambarnya belum tersedia.</li>
        <li><span class="num">3</span>Jika tiada sumber yang sah, AI menjawab "tidak pasti" dan meminta anda merujuk mufti.</li>
      </ol>
      <section aria-labelledby="fqSedia">
        <h2 class="grid-title" id="fqSedia">Soalan yang kerap ditanya</h2>
        <p class="muted small"><span id="fqJum">${FiqhSoalan.S.length.toLocaleString('en-MY')}</span> soalan dengan jawapan dan dalil yang sudah disediakan. Terbuka kepada semua, tanpa log masuk, dan tidak mengurangkan baki soalan anda.</p>
        <div class="chips fq-ai-eg" role="group" aria-label="Pilih bab" id="fqBab">${cipBab()}</div>
        <div class="list" id="fqSenarai"></div>
      </section>
      <a class="card fq-ai-cta fq-bank-cta" href="#ibadah/fiqh/soalan"><span class="fq-ai-ico">${icon('book')}</span><span class="q-main"><b>Bank soalan Jabatan Mufti</b><small>Lebih 10,000 soal jawab dan fatwa yang ditulis oleh jabatan mufti, bersama dalilnya. Percuma, tanpa log masuk.</small></span>${icon('chev', 'ic chev')}</a>
      <p class="note">${icon('alert')}<span>Tanya AI membantu mencari dan menyusun rujukan. Ia bukan mufti dan jawapannya bukan fatwa. AI boleh tersilap memahami teks, jadi bukalah muka surat sumber untuk menyemak. Untuk kes peribadi, rujuk Jabatan Mufti negeri anda atau guru yang bertauliah.</span></p>`;
  }

  /* ---------- Draf, petunjuk soalan bercantum dan masa menunggu ---------- */
  // Draf disimpan untuk tab ini sahaja, supaya soalan tidak hilang apabila halaman ditukar atau dimuat semula (cth. selepas log masuk)
  const DRAF = 'bl_fiqh_draf';
  const draf = () => { try { return sessionStorage.getItem(DRAF) || ''; } catch { return ''; } };
  const simpanDraf = v => { try { v ? sessionStorage.setItem(DRAF, v) : sessionStorage.removeItem(DRAF); } catch {} };
  const rata = v => String(v || '').replace(/\s+/g, ' ').trim();
  // Petunjuk sahaja: tidak menahan penghantaran dan tidak menggunakan baki soalan
  function petunjuk() {
    const n = $('#fqPecah'), ta = $('#fqAsk'); if (!n || !ta) return;
    const q = rata(ta.value);
    const banyak = (q.match(/[?؟]/g) || []).length >= 2 || q.length > 300;
    const teks = [ta.value.length >= ta.maxLength ? `Had ${ta.maxLength} aksara sudah dicapai. Semak supaya hujung soalan anda tidak terpotong.` : '',
      banyak ? 'Soalan ini nampak mengandungi beberapa perkara. Bertanya satu demi satu memberi jawapan yang lebih tepat. Anda masih boleh menghantarnya sekali gus.' : ''].filter(Boolean).join(' ');
    if (n.textContent !== teks) n.textContent = teks;
  }
  const diTanya = () => location.hash.startsWith('#ibadah/fiqh/tanya');
  let tunggu = null, gagal = null, jam = 0;   // tunggu = soalan yang sedang dijawab; gagal = kegagalan terakhir
  const hentiJam = () => { clearInterval(jam); jam = 0; };
  function detik() {
    const n = $('#fqMasa');
    if (!tunggu || !n || !diTanya()) return hentiJam();
    const s = Math.floor((Date.now() - tunggu.mula) / 1000);
    n.textContent = `Masa berlalu: ${s} saat`;
    // Hanya ayat status ini dibacakan oleh pembaca skrin, dan hanya apabila ia berubah
    const st = $('#fqStatus'), teks = s < 45 ? 'Rujukan sedang dicari dan petikan disemak. Soalan yang sukar boleh mengambil masa sehingga satu minit atau lebih.'
      : s < 100 ? 'Masih menunggu jawapan. Soalan yang sukar atau panjang kadangkala mengambil masa lebih lama.'
      : 'Ini lebih lama daripada biasa. Sila tunggu; jika gagal, mesej akan dipaparkan di sini.';
    if (st && st.textContent !== teks) st.textContent = teks;
  }
  function paparTunggu(box) {
    box.innerHTML = `<div class="card fq-ai-wait" data-fq-tunggu><span class="fq-ai-spin" aria-hidden="true"></span><div><b>Menunggu jawapan Tanya AI</b><p class="muted small" id="fqStatus"></p><p class="muted small num" id="fqMasa" aria-hidden="true"></p></div></div>`;
    hentiJam(); detik(); jam = setInterval(detik, 1000);
  }
  window.addEventListener('hashchange', () => { if (!diTanya()) hentiJam(); });
  // Soalan dipaparkan dalam mesej hanya jika kotak soalan sudah mengandungi teks lain
  function notaGagal({ q, mesej }) {
    const ta = $('#fqAsk'), sama = ta && rata(ta.value) === q;
    return notaAI(`${mesej} ${sama ? 'Soalan anda masih ada dalam kotak di atas.' : `Soalan anda: "${q}"`}`);
  }

  /* ---------- Soalan sedia ada (js/fiqh-soalan.js) ---------- */
  const M = Object.fromEntries(D.MASALAH.map(m => [m.k, m]));
  const barisSoalan = s => `<button class="fq-row fq-soal" data-fq-soal="${FiqhSoalan.S.indexOf(s)}"><span class="q-main"><b>${esc(s.q)}</b></span>${icon('chev', 'ic chev')}</button>`;
  const babSoalan = s => s.bab || M[s.m].bab;
  // Bab kitab dahulu, kemudian bab yang hanya ada dalam jawapan jabatan mufti (haji, nikah, makanan ...)
  const babSedia = () => [...D.BAB.map(b => [b.k, b.name]), ...Object.entries(FiqhBank.BAB).filter(([k]) => !BAB[k] && FiqhSoalan.S.some(s => s.bab === k))];
  const cipBab = () => babSedia().map(([k, n]) => `<button class="chip" data-fq-bab="${k}">${esc(n)}</button>`).join('');
  // Jawapan jabatan mufti ditambah pada halaman yang sudah terbuka, tanpa mengubah bab yang sedang dipilih
  function muatSedia() {
    const jum = $('#fqJum'), ada = FiqhSoalan.S.length;
    FiqhSoalan.muat().then(() => {
      if (!jum.isConnected || FiqhSoalan.S.length === ada) return;
      const k = $('[data-fq-bab].active')?.dataset.fqBab || 'muamalat';
      jum.textContent = FiqhSoalan.S.length.toLocaleString('en-MY'); $('#fqBab').innerHTML = cipBab();
      senaraiSoalan(k, $$('#fqSenarai [data-fq-soal]').length > 8); if ($('#fqSerupa').innerHTML) serupa();
    }).catch(() => {});
  }
  function senaraiSoalan(k, semua) {
    const n = $('#fqSenarai'); if (!n) return;
    $$('[data-fq-bab]').forEach(b => { const on = b.dataset.fqBab === k; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    const L = FiqhSoalan.S.filter(s => babSoalan(s) === k), had = semua ? L.length : 8;
    n.innerHTML = L.slice(0, had).map(barisSoalan).join('') + (L.length > had ? `<button class="fq-row fq-soal fq-lagi" data-fq-lagi="${k}">Tunjuk ${L.length - had} soalan lagi</button>` : '');
  }
  function serupa() {
    const n = $('#fqSerupa'), ta = $('#fqAsk'); if (!n || !ta) return;
    const r = ta.value.trim().length < 4 ? [] : FiqhSoalan.cari(ta.value);
    const papar = bank => { n.innerHTML = r.length || bank.length ? `<p class="small muted">Soalan berkaitan yang sudah dijawab. Pilih jika sama dengan soalan anda:</p><div class="list">${r.map(barisSoalan).join('')}${bank.map(FiqhBank.baris).join('')}</div>` : ''; };
    const q = ta.value.trim();
    // Paling banyak empat cadangan, supaya butang Tanya tidak tertolak jauh ke bawah
    const lain = () => FiqhBank.cadangan(q).slice(0, Math.max(1, 3 - r.length));
    papar(q.length < 4 ? [] : lain());
    // Bank soalan Jabatan Mufti dimuat kali pertama pengguna menaip; cadangan ditambah apabila ia siap
    if (q.length >= 4) FiqhBank.muat().then(() => { if (n.isConnected && ta.value.trim() === q) papar(lain()); }).catch(() => {});
  }
  // Sesetengah laman mufti tiada tajuk, jadi "tajuk" ialah potongan ayat atau surat penanya: label umum dipakai
  const labelMufti = t => /…$|^(?:T |merujuk|saya|assalam|salam|berkenaan|berhubung|mohon|terima kasih|adapun|juga|sebagaimana|tuan|ustaz)/i.test(t) || t.length > 140 ? 'Buka jawapan penuh' : t;
  /* Soalan dan jawapan yang ditinggalkan untuk membuka artikel mufti dipaparkan semula apabila pengguna kembali */
  let tinggal = null, sediaKini = null;
  function sambung() {
    const t = tinggal; tinggal = null; if (!t) return false;
    $('#fqAsk').value = t.q; petunjuk();
    if (t.s) jawabSedia(t.s, true); else if (t.tawar) tawarBank(t.q, $('#fqAns')); else serupa();
    return true;
  }
  function jawabSedia(s, skrol) {
    const m = M[s.m], box = $('#fqAns'); if (!box) return;
    if (asking) { toast('Tunggu jawapan Tanya AI siap dahulu.'); return; }
    seq++; box._ans = null; sediaKini = s; gagal = null;
    box.innerHTML = `<article class="fq-detail fq-ai-ans" data-fq-sedia>
      <div class="row-between"><p class="small muted fq-ai-q">${esc(s.q)}</p><span class="fq-ai-st ok">${icon('check')}Jawapan sedia ada</span></div>
      <p class="fq-sum">${esc(s.j)}</p>
      ${s.b ? `<p class="small muted">Ringkasan ini disusun daripada jawapan jabatan mufti di bawah, bukan fatwa baharu. Buka jawapan penuh untuk membaca dalil dan syaratnya.</p>
      <h3 class="fq-sec">Jawapan penuh jabatan mufti</h3>
      <div class="list">${s.b.map(([id, t]) => FiqhBank.baris({ id, q: labelMufti(t), k: id.split('-')[0] })).join('')}</div>
      <div class="actions"><button class="btn sm ghost" data-fq-lanjut="${esc(s.q)}">${icon('quote')}Tanya AI untuk huraian</button></div>
    </article>` : `${m.nota ? `<p class="note">${icon('alert')}<span>${esc(m.nota)}</span></p>` : ''}
      <h3 class="fq-sec">Dalil dan rujukan</h3>
      ${rantaian(m, s.f)}
      <div class="actions"><a class="btn sm ghost" href="#ibadah/fiqh/${m.bab}/${m.k}">${icon('book')}${esc(m.t)}</a><button class="btn sm ghost" data-fq-lanjut="${esc(s.q)}">${icon('quote')}Tanya AI untuk huraian</button></div>
    </article>`}`;
    fillSources(seq);
    if (skrol) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /* ---------- Log masuk dan baki soalan (dikira oleh pelayan, worker-fiqh/src/kuota.js) ---------- */
  // Premium dan Akaun dimuat selepas fail ini, jadi hanya dibaca semasa digunakan
  const sediaAkaun = () => typeof Akaun !== 'undefined' && typeof Premium !== 'undefined';
  const had5 = () => Premium.HAD_TANYA;
  let kuota = null, kuotaUid = '', kuotaSeq = 0, akhir = null;   // akhir = jawapan AI terakhir, supaya soalan yang telah dikira tidak hilang
  async function mintaAI(laluan, init = {}) {
    const hantar = async paksa => fetch(AI_API + laluan, { ...init, headers: { ...(init.headers || {}), ...await Akaun.kepala(paksa) } });
    let r = await hantar(false), d = await r.json().catch(() => ({}));
    // Token lama, atau e-mel yang baru disahkan: minta token baharu sekali sahaja
    if (d.kod === 'auth' || d.kod === 'sahkan' || d.sah === false) { r = await hantar(true); d = await r.json().catch(() => ({})); }
    return { r, d };
  }
  async function muatKuota() {
    if (!sediaAkaun()) return;
    const u = Akaun.active && Akaun.user, my = ++kuotaSeq;
    if (!u) { kuota = null; kuotaUid = ''; baki(); return; }
    if (kuotaUid !== u.uid) { kuota = null; kuotaUid = u.uid; }
    baki();
    if (!$('#fqBaki')) return;
    try {
      const { r, d } = await mintaAI('/tanya/baki');
      if (my !== kuotaSeq) return;
      if (r.ok) kuota = d;
    } catch {}
    baki();
  }
  function baki() {
    const n = $('#fqBaki'), btn = $('[data-fq-ask]'); if (!n || !sediaAkaun()) return;
    const lgn = Premium.native ? 'Lihat Premium' : '20 sehari, RM15 sebulan';
    if (!Akaun.active) {
      n.innerHTML = Akaun.state === 'loading' ? 'Menyemak akaun'
        : `<span>Log masuk untuk bertanya. Setiap akaun mendapat ${had5()} soalan percuma.</span> <button type="button" class="link-btn" data-akaun-open>Log masuk</button>`;
    } else if (!kuota) n.textContent = '';
    else if (kuota.premium) n.textContent = typeof kuota.baki === 'number' ? `Premium: baki ${kuota.baki} daripada ${kuota.had} soalan hari ini.` : 'Premium aktif.';
    else if (!kuota.sah) n.innerHTML = 'Sahkan e-mel anda dahulu untuk menggunakan soalan percuma. Buka pautan yang dihantar ke e-mel anda (semak folder spam). <button type="button" class="link-btn" data-fq-hantar>Hantar semula</button>';
    else n.innerHTML = `<span>${kuota.baki ? `Baki ${kuota.baki} daripada ${kuota.had} soalan percuma.` : `Kesemua ${kuota.had} soalan percuma telah digunakan.`}</span> <a href="#premium">${lgn}</a>`;
    if (btn && !asking) btn.innerHTML = Akaun.active || Akaun.state === 'loading' ? `${icon('search')}Tanya` : `${icon('user')}Log masuk untuk bertanya`;
  }
  // premiumchange sentiasa menyusul akaunchange (lesen disahkan dahulu), jadi pelayan ditanya sekali sahaja
  document.addEventListener('akaunchange', baki);
  document.addEventListener('premiumchange', muatKuota);

  const notaAI = (teks, pautan = '') => `<p class="note">${icon('alert')}<span>${esc(teks)}${pautan}</span></p>`;
  /* Soalan serupa yang sudah dijawab oleh jabatan mufti ditawarkan dahulu, tanpa AI, log masuk atau baki soalan. Pengguna yang
     memilih, kerana soalan hukum yang nampak serupa boleh berbeza jawapannya. Hanya padanan ketat (FiqhPadan) ditawarkan. Bank yang lambat atau gagal tidak menahan soalan. */
  let menyemak = false;
  const HAD_TUNGGU = 240000;
  async function tawarBank(q, box) {
    if (menyemak) return true;
    const siap = FiqhSoalan.serupa(q);
    if (FiqhPadan.huraikan(q).kata.length < 2 && !siap.length) return false;
    menyemak = true; const my = ++seq;
    // Bank mufti yang gagal dimuat tidak menghalang jawapan sedia ada dalam app
    let bankSedia = true;
    try { await Promise.race([FiqhBank.muat(), new Promise((_, x) => setTimeout(x, 4000))]); } catch { bankSedia = false; } finally { menyemak = false; }
    if (my !== seq || !box.isConnected) return true;
    const L = bankSedia ? FiqhBank.tawaran(q).slice(0, 3) : []; if (!L.length && !siap.length) return false;
    box._ans = null;
    box.innerHTML = `<section class="card fq-tawar" aria-labelledby="fqTawarH">
      <h3 id="fqTawarH" tabindex="-1">${L.length && !siap.length ? 'Soalan serupa sudah dijawab oleh jabatan mufti' : 'Soalan serupa sudah ada jawapannya'}</h3>
      <p class="muted small">Buka jawapannya terus, tanpa menunggu AI dan tanpa mengurangkan baki soalan anda. Pastikan soalan itu sama dengan keadaan anda.</p>
      <div class="list">${siap.map(barisSoalan).join('')}${L.map(FiqhBank.baris).join('')}</div>
      <div class="actions"><button type="button" class="btn sm ghost" data-fq-lanjut="${esc(q)}">${icon('search')}Tetap tanya AI</button></div>
    </section>`;
    $('#fqSerupa').innerHTML = '';
    $('#fqTawarH').focus({ preventScroll: true }); box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return true;
  }
  async function ask(terusAI) {
    const q = ($('#fqAsk').value || '').replace(/\s+/g, ' ').trim(), box = $('#fqAns');
    if (asking) return;
    simpanDraf($('#fqAsk').value); petunjuk();
    if (q.length < 5) { box.innerHTML = '<p class="muted small">Tulis soalan sekurang-kurangnya 5 huruf.</p>'; return; }
    // Jawapan jabatan mufti biasanya sudah dimuat; yang lambat atau gagal tidak menahan soalan
    if (!terusAI) { const my = seq; await Promise.race([FiqhSoalan.muat(), new Promise(r => setTimeout(r, 3000))]).catch(() => {}); if (asking || my !== seq || !box.isConnected) return; }
    // Soalan yang sama dengan soalan sedia ada dijawab terus, tanpa AI dan tanpa mengurangkan baki
    const sedia = !terusAI && FiqhSoalan.tepat(q);
    if (sedia) return jawabSedia(sedia, true);
    // Tawaran untuk soalan sebelum ini tidak boleh kekal di bawah soalan baharu
    if (!terusAI) $('.fq-tawar', box)?.remove();
    if (!terusAI && await tawarBank(q, box)) return;
    if (Akaun.state === 'loading') await Akaun.ready.catch(() => {});
    if (!Akaun.active) { Akaun.open(); return; }
    if (asking) return;
    if (kuota && !kuota.premium && kuota.sah && !kuota.baki) { box.innerHTML = habis(); return; }
    asking = true; gagal = null; tunggu = { q, mula: Date.now() };
    const btn = $('[data-fq-ask]'); if (btn) btn.disabled = true;
    const my = ++seq;
    paparTunggu(box);
    // Had di sisi peranti lebih panjang daripada had pelayan, supaya permintaan yang tergantung tidak menunggu selama-lamanya
    const henti = new AbortController(), had = setTimeout(() => henti.abort(), HAD_TUNGGU);
    // Kotak jawapan yang sedang dipaparkan: yang asal, atau yang dibina semula apabila pengguna kembali semasa menunggu
    const kotak = () => { const n = $('#fqAns'); return n && (my === seq || $('[data-fq-tunggu]', n)) ? n : null; };
    let ulang = true;
    try {
      const { r, d } = await mintaAI('/tanya', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q }), signal: henti.signal });
      const siap = r.ok && typeof d.status === 'string';
      if (r.ok && kuota && typeof d.baki === 'number') kuota = { ...kuota, baki: d.baki, sah: true };
      if (d.kod === 'habis') kuota = { premium: false, had: had5(), baki: 0, sah: true };
      if (siap) { akhir = { d, q }; if (rata(draf()) === q) simpanDraf(''); }
      const n = kotak();
      if (d.kod === 'habis') { if (n) n.innerHTML = habis(); return; }
      if (!siap) {
        // Had harian, e-mel belum disahkan dan log masuk: mesej pelayan sudah menyatakan langkahnya
        ulang = !['had-hari', 'sahkan', 'auth'].includes(d.kod);
        const e = new Error(r.ok ? 'Jawapan yang diterima tidak lengkap.' : d.error || (r.status === 503 ? 'Tanya AI belum diaktifkan.' : 'Tanya AI tidak tersedia buat masa ini.'));
        e.papar = true; throw e;
      }
      if (n) answer(d, q);
      if (!n || !diTanya()) toast('Jawapan Tanya AI sudah siap. Buka Tanya AI Fiqh untuk membacanya.', 5000);
    } catch (e) {
      const sebab = e.papar ? e.message : henti.signal.aborted ? 'Jawapan mengambil masa terlalu lama.' : 'Tidak dapat menghubungi Tanya AI. Semak sambungan internet anda.';
      gagal = { q, mesej: ulang ? `${sebab} Tekan Tanya untuk mencuba lagi.` : sebab };
      const n = kotak();
      if (n) n.innerHTML = notaGagal(gagal);
      if (!n || !diTanya()) toast('Tanya AI tidak berjaya menjawab. Buka Tanya AI Fiqh untuk mencuba lagi.', 5000);
    } finally {
      clearTimeout(had); hentiJam(); asking = false; tunggu = null;
      const b = $('[data-fq-ask]'); if (b) b.disabled = false;
      // Baki disemak semula selepas kegagalan, kerana jawapan ralat tidak membawa baki
      if (gagal) muatKuota(); else baki();
    }
  }
  const habis = () => notaAI(`Anda telah menggunakan kesemua ${had5()} soalan percuma untuk akaun ini. Soalan yang kerap ditanya di bawah masih boleh dibuka. `, `<a href="#premium">${Premium.native ? 'Lihat Premium' : 'Langgan Premium, RM15 sebulan untuk 20 soalan sehari'}</a>`);

  function answer(d, q) {
    const box = $('#fqAns'), src = d.sumber || [], verified = src.filter(s => s.disahkan).length;
    // Rujukan APA 7: dikira bersama supaya huruf a, b, c bagi pengarang dan tahun yang sama sepadan antara kad dan senarai
    const apa = typeof FiqhApa !== 'undefined' ? FiqhApa.senarai(src) : { senarai: [], setiap: [] };
    const head = d.status === 'jawab' ? `<span class="fq-ai-st ok">${icon('check')}${src.length} rujukan${verified ? `, ${verified} petikan disemak` : ''}</span>`
      : d.status === 'luar_skop' ? '<span class="fq-ai-st">Luar skop</span>' : `<span class="fq-ai-st warn">${icon('alert')}Tidak pasti</span>`;
    box.innerHTML = `<article class="fq-detail fq-ai-ans">
      <div class="row-between"><p class="small muted fq-ai-q">${esc(q)}</p>${head}</div>
      <p class="fq-sum">${esc(d.ringkasan || '')}</p>
      ${(d.huraian || []).map(p => `<p>${esc(p)}</p>`).join('')}
      ${d.nota_mazhab ? `<p class="note">${icon('alert')}<span>${esc(d.nota_mazhab)}</span></p>` : ''}
      ${perbandingan(d, src)}
      ${d.khilaf ? `<div class="fq-ai-khilaf"><b>Perbezaan pendapat</b><p>${esc(d.khilaf)}</p></div>` : ''}
      ${d.nasihat ? `<p class="note">${icon('alert')}<span>${esc(d.nasihat)}</span></p>` : ''}
      ${d.nota_pdf ? `<p class="note">${icon('alert')}<span>${esc(d.nota_pdf)}</span></p>` : ''}
      ${src.length ? senaraiSumber(d, src, apa) : ''}
      ${apa.senarai.length ? `<section class="fq-apa-list" aria-labelledby="fqApaH">
        <div class="row-between wrap"><h3 class="fq-sec" id="fqApaH">Senarai rujukan (APA 7)</h3><button class="btn sm ghost" data-fq-apa-semua>${icon('copy')}Salin semua</button></div>
        <div dir="ltr" lang="en">${apa.senarai.map(r => `<p class="fq-apa-ref">${r.html}</p>`).join('')}</div>
        <p class="small muted">Disusun mengikut abjad gaya APA edisi ke-7. Sumber daripada karya yang sama digabungkan; karya pengarang yang sama dalam tahun yang sama dibezakan dengan huruf a, b dan c. Tajuk Arab ditulis dalam transliterasi rumi. Huruf condong dikekalkan apabila ditampal dalam Word atau Google Docs.</p>
      </section>` : ''}
      <div class="actions"><button class="btn sm ghost" data-fq-copyai>${icon('copy')}Salin jawapan dan rujukan</button>${ext('https://github.com/shamirAI-RGB/bijak-labur/issues', 'Laporkan kesilapan')}</div>
    </article>`;
    box._ans = { d, q, apa };
    fillSources(seq);
  }

  /* Perbandingan mazhab: empat bahagian dengan susunan tetap. Pelayan memulangkan indeks sumber yang petikannya telah disahkan;
     di sini mazhab sumber itu disemak sekali lagi supaya muka surat tidak dipaparkan di bawah mazhab yang salah. */
  const bahagianMazhab = (d, src) => Array.isArray(d.mazhab) ? Object.keys(MAZHAB).map(m => {
    const x = d.mazhab.find(y => y && y.mazhab === m) || {};
    const L = (Array.isArray(x.sumber) ? x.sumber : []).map(i => src[i]).filter(s => s && s.petikan && [m, 'banding'].includes(mazhabSumber(s)));
    return { m, L, pandangan: L.length ? String(x.pandangan || '') : '' };
  }) : [];
  const mukaKitab = s => [s.halaman && `${s.jilid ? `juz ${s.jilid}, ` : ''}hlm. ${s.halaman}`, s.shamela && `Shamela ${s.shamela}`].filter(Boolean).join(' · ');
  function perbandingan(d, src) {
    const B = bahagianMazhab(d, src); if (!B.length) return '';
    return `<section class="fq-banding" aria-labelledby="fqBandingH">
      <h3 class="fq-sec" id="fqBandingH">Perbandingan mazhab</h3>
      <p class="muted small">Setiap pandangan dipaparkan bersama muka surat kitab yang menjadi sandarannya. Mazhab kitab ditentukan oleh senarai kitab Ar-Rushd, bukan oleh AI.</p>
      <div class="fq-banding-nav" role="group" aria-label="Pergi ke mazhab">${B.map(({ m, L }) => `<button type="button" class="fq-banding-btn fq-mz-${m}" data-fq-mz="${m}"><b>${esc(MAZHAB[m])}</b><small>${L.length ? 'Ada muka surat' : 'Belum ada'}</small></button>`).join('')}</div>
      <ul class="fq-banding-kad" tabindex="0" aria-labelledby="fqBandingH">${B.map(({ m, L, pandangan }) => `<li class="fq-banding-b fq-mz-${m}${L.length ? '' : ' kosong'}" id="fqMz-${m}">
        <h4>${tandaMazhab(m)}</h4>
        ${L.length ? `<p class="fq-banding-p">${pandangan ? esc(pandangan) : `<span class="fq-banding-l">Terjemahan petikan</span>${esc(L[0].maksud || '')}`}</p>
        <div class="fq-banding-s">${L.map(s => kitabBanding(s, m, pandangan)).join('')}</div>` : `<p class="fq-banding-p muted">Belum ada muka surat kitab mazhab ${esc(MAZHAB[m])} yang dijumpai dan disahkan untuk soalan ini.</p>`}
      </li>`).join('')}</ul>
      <p class="note">${icon('alert')}<span>Jawapan utama di atas mengikut mazhab Syafi'i dan keputusan fatwa rasmi Malaysia. Perbandingan ini untuk memahami perbezaan pendapat, bukan untuk memilih pendapat yang paling mudah. Sebelum mengamalkan pendapat mazhab lain, rujuk Jabatan Mufti negeri anda.</span></p>
    </section>`;
  }
  const kitabBanding = (s, m, pandangan) => `<div class="fq-banding-k">
      <p class="fq-banding-n"><b>${esc(s.tajuk)}</b><small>${esc(mukaKitab(s))}</small></p>
      ${mazhabSumber(s) === m ? '' : `<p class="small muted">Pendapat mazhab ${esc(MAZHAB[m])} seperti yang dinyatakan dalam kitab perbandingan, bukan daripada kitab mazhab itu sendiri.</p>`}
      ${cetakPage(s, { tanda: false })}
      <blockquote class="${isAr(s.petikan) ? 'ar fq-ar' : 'fq-tr'}"${isAr(s.petikan) ? ' lang="ar" dir="rtl"' : ''}>${esc(s.petikan)}</blockquote>
      ${pandangan && s.maksud ? `<p class="fq-tr">${esc(s.maksud)}</p>` : ''}
      ${ext(s.url, 'Buka di Shamela')}
    </div>`;
  // Senarai rujukan: dalil, kitab Syafi'i dan fatwa dahulu, kemudian kitab mazhab lain mengikut susunan mazhab
  function senaraiSumber(d, src, apa) {
    const LAIN = ['hanafi', 'maliki', 'hanbali'], atas = new Set(bahagianMazhab(d, src).flatMap(b => b.L));
    const kad = L => L.map(({ s, i }) => sourceCard(s, apa.setiap[i], i, atas.has(s))).join('');
    const semua = src.map((s, i) => ({ s, i, t: LAIN.indexOf(mazhabSumber(s)) })), utama = semua.filter(x => x.t < 0), lain = semua.filter(x => x.t >= 0).sort((a, b) => a.t - b.t);
    return `${utama.length ? `<h3 class="fq-sec">Rujukan</h3><div>${kad(utama)}</div>` : ''}${lain.length ? `<h3 class="fq-sec">Rujukan mazhab lain</h3><div>${kad(lain)}</div>` : ''}`;
  }

  // Rujukan APA 7 satu sumber dan petikan dalam teks (kurungan dan naratif)
  const apaBlok = (r, i) => r ? `<div class="fq-apa">
      <div class="fq-apa-head"><span>Rujukan APA 7</span><span class="fq-apa-btns"><button class="link-btn" data-fq-apa="${i}">${icon('copy')}Salin rujukan</button><button class="link-btn" data-fq-apa-teks="${i}">${icon('copy')}Salin petikan dalam teks</button></span></div>
      <p class="fq-apa-ref" dir="ltr" lang="en">${r.html}</p>
      <p class="fq-apa-teks"><span>Dalam teks</span><span dir="ltr" lang="en">${r.dalam.html.kurung}</span> atau <span dir="ltr" lang="en">${r.dalam.html.naratif}</span></p>
      ${r.pdf ? '<p class="small muted">Nombor muka surat di atas ialah muka surat PDF. Jika nombor yang tercetak pada halaman itu berbeza, gunakan nombor yang tercetak.</p>' : ''}
    </div>` : '';
  // lipat: muka surat ini sudah dipaparkan dalam perbandingan mazhab, jadi gambarnya dilipat dan tidak dimuat dua kali
  function sourceCard(s, r, i, lipat) {
    const [jenis, c] = JENIS[s.jenis] || JENIS.lain;
    // Artikel laman Jabatan Mufti: negeri yang mengeluarkannya, jabatan dan tarikh terbit
    const label = s.negeri ? `${jenis} · ${esc(s.negeri)}` : jenis;
    const page = s.shamela ? `Shamela, muka surat ${esc(s.shamela)}` : s.pdf ? `${s.oleh ? esc(s.oleh) + ' · ' : ''}PDF, muka surat ${esc(s.pdf)}` : s.negeri && s.oleh ? esc(s.oleh) : '';
    const printed = [s.jilid && `juz ${esc(s.jilid)}`, s.halaman && `hlm. ${esc(s.halaman)}`].filter(Boolean).join(', ');
    // Kandungan [data-ayah] diganti oleh fillSources, jadi blok APA diletak di luarnya
    if (s.jenis === 'quran') return `<div class="fq-src fq-ai-src" style="--c:${c}"><div data-ayah="${esc(s.ref)}"><p class="muted small">Memuatkan ayat ${esc(s.ref)}</p></div>${apaBlok(r, i)}</div>`;
    const hk = s.id && s.id.startsWith('hadis:') && D.H[s.id.slice(6)] ? s.id.slice(6) : '';
    const live = hk ? `<p class="fq-isi"><span>Isi ringkas</span>${esc(D.H[hk].isi)}</p><div class="fq-live"><p class="muted small">Memuatkan teks hadis</p></div>` : '';
    return `<div class="fq-src fq-ai-src" style="--c:${c}"${hk ? ` data-hadith="${hk}"` : ''}>
      <div class="row-between"><span class="fq-ai-kepala"><span class="fq-ai-kind">${label}</span>${tandaMazhab(mazhabSumber(s))}</span>${ext(gambarDok(s) || s.url, s.jenis === 'kitab' || s.pdf ? 'Buka muka surat' : s.negeri ? 'Buka laman Mufti' : 'Buka sumber')}</div>
      <b>${esc(s.tajuk)}</b>${page || printed ? `<p class="small muted">${[page, printed].filter(Boolean).join(' · ')}</p>` : ''}
      ${s.penerbit || s.edisi ? `<p class="small muted">Cetakan: ${esc([s.penerbit, s.edisi && (s.penerbit ? 'cetakan ' + s.edisi : s.edisi), s.tahun].filter(Boolean).join(', '))}</p>` : ''}
      ${cetakPage(s, { lipat, tanda: false })}
      ${s.petikan ? `<blockquote class="${isAr(s.petikan) ? 'ar fq-ar' : 'fq-tr'}"${isAr(s.petikan) ? ' lang="ar" dir="rtl"' : ''}>${esc(s.petikan)}</blockquote>` : ''}
      ${s.maksud ? `<p class="fq-tr">${esc(s.maksud)}</p>` : ''}
      ${s.untuk ? `<p class="small muted">Menyokong: ${esc(s.untuk)}</p>` : ''}
      ${live}
      <div class="fq-grades">${s.petikan ? `<span class="fq-grade ok">${icon('check')}Petikan sepadan dengan teks sumber</span>` : `<span class="fq-grade">Buka pautan untuk membaca teks penuh</span>`}</div>
      ${apaBlok(r, i)}
    </div>`;
  }

  function mazhabTeks(d) {
    const B = bahagianMazhab(d, d.sumber || []);
    return B.length ? ['', 'Perbandingan mazhab:', ...B.map(({ m, L, pandangan }) => `- ${namaMazhab(m)}: ${L.length ? `${pandangan || L[0].maksud} (${L.map(s => [s.tajuk, mazhabSumber(s) === m ? '' : 'kitab perbandingan', mukaKitab(s)].filter(Boolean).join(', ')).join('; ')})` : 'belum ada muka surat kitab yang disahkan'}`), ''] : [];
  }
  function aiCite({ d, q, apa }) {
    const out = [`Soalan: ${q}`, '', d.ringkasan || '', ...(d.huraian || []), ...mazhabTeks(d), d.nota_mazhab || '', d.khilaf ? 'Perbezaan pendapat: ' + d.khilaf : '', '', 'Rujukan:'];
    (d.sumber || []).forEach(s => out.push(`- ${s.tajuk}${mazhabSumber(s) ? ` (${namaMazhab(mazhabSumber(s))})` : ''}${s.negeri && s.oleh ? `, ${s.oleh}` : ''}${s.shamela ? `, Shamela hlm. ${s.shamela}` : ''}${s.penerbit || s.edisi ? `, cetakan ${[s.penerbit, s.edisi, s.tahun].filter(Boolean).join(', ')}` : ''}${s.pdf ? `, PDF hlm. ${s.pdf}${s.pdf_url ? ` (${s.pdf_url})` : ''}` : ''}${s.halaman ? `, hlm. ${s.halaman}` : ''} (${s.url})${s.petikan ? `\n  "${s.petikan}"` : ''}`));
    if (d.nota_pdf) out.push('', d.nota_pdf);
    if (apa && apa.senarai.length) out.push('', 'Senarai rujukan (APA 7):', ...apa.senarai.map(r => r.teks));
    out.push('', 'Dijana oleh Tanya AI Ar-Rushd. Bukan fatwa; semak sumber asal.');
    return out.filter((l, i, a) => l || a[i - 1]).join('\n');
  }

  async function salinKaya(html, teks, msg) {
    try {
      if (window.ClipboardItem && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([teks], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(teks);
      toast(msg);
    } catch {
      try { await navigator.clipboard.writeText(teks); toast(msg); } catch { toast('Tidak dapat menyalin'); }
    }
  }

  // Paparan Tanya AI yang dibina semula: draf, jawapan yang sedang ditunggu atau yang terakhir
  function pulihTanya() {
    const semula = !!tinggal, ta = $('#fqAsk'), box = $('#fqAns');
    ta.value = draf(); petunjuk();
    if (tunggu) { paparTunggu(box); $('[data-fq-ask]').disabled = true; }
    else if (!semula) {
      if (akhir) answer(akhir.d, akhir.q);
      if (gagal) box.insertAdjacentHTML('afterbegin', notaGagal(gagal));
    }
    muatKuota();
    if (!sambung()) window.scrollTo({ top: 0 });
  }

  /* ---------- Penghala ---------- */
  function render(target, args, head) {
    el = target; seq++; FiqhBank.tutup();
    if (args[0] === 'soalan') { args[1] ? FiqhBank.satu(el, args[1], head) : FiqhBank.senarai(el, head); return; }
    if (args[0] === 'tanya') { tanya(head); senaraiSoalan('muamalat'); muatSedia(); pulihTanya(); return; }
    const b = args[0] && BAB[args[0]];
    if (!b) return home(head);
    const m = args[1] && D.MASALAH.find(x => x.bab === b.k && x.k === args[1]);
    if (args[1] && !m) { location.replace('#ibadah/fiqh/' + b.k); return; }
    m ? masalah(m, head) : bab(b, head);
    window.scrollTo({ top: 0 });
  }

  document.addEventListener('input', e => {
    if (e.target.id === 'fqAsk') { simpanDraf(e.target.value); petunjuk(); serupa(); return; }
    if (e.target.id === 'fqFind') {
      const q = e.target.value.toLowerCase().trim(), box = $('#fqHits');
      if (!q) { box.innerHTML = ''; return; }
      const hits = findMasalah(q);
      box.innerHTML = hits.length ? `<div class="list">${hits.map(hitRow).join('')}</div>` : `<p class="muted small">Tiada masalah sepadan. Cuba cari dalil terus dari sumber di bawah.</p>`;
    } else if (e.target.id === 'fqDalil') $('#fqOut').innerHTML = outLinks(e.target.value.trim());
  });
  // Gambar muka surat yang gagal dimuat: paparkan mesej dan kekalkan pautan
  document.addEventListener('error', e => {
    const img = e.target;
    if (img && img.classList && img.classList.contains('fq-page-img') && img.isConnected) img.outerHTML = '<p class="muted small">Gambar muka surat tidak dapat dimuat. Cuba pautan di bawah.</p>';
  }, true);
  document.addEventListener('keydown', e => {
    if (e.target.id === 'fqDalil' && e.key === 'Enter') searchAyat();
    if (e.target.id === 'fqAsk' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); }
  });
  document.addEventListener('click', async e => {
    if (e.target.closest('[data-fq-ayat]')) return searchAyat();
    if (e.target.closest('[data-fq-ask]')) return ask();
    if (e.target.closest('[data-fq-hantar]')) return Akaun.hantarSahkan().then(() => toast('Pautan pengesahan dihantar. Semak folder spam.', 4500), () => toast('Tidak dapat menghantar pautan. Cuba lagi sebentar.', 4500));
    const bk = e.target.closest('[data-fq-bab]'), sl = e.target.closest('[data-fq-soal]'), lj = e.target.closest('[data-fq-lanjut]');
    if (bk) return senaraiSoalan(bk.dataset.fqBab);
    const mz = e.target.closest('[data-fq-mz]'), bhg = mz && document.getElementById(`fqMz-${mz.dataset.fqMz}`);
    if (bhg) { const L = bhg.parentElement; L.scrollTo({ left: L.scrollLeft + bhg.getBoundingClientRect().left - L.getBoundingClientRect().left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    const lg = e.target.closest('[data-fq-lagi]');
    if (lg) { senaraiSoalan(lg.dataset.fqLagi, true); const b = $$('#fqSenarai .fq-soal')[8]; if (b) b.focus(); return; }
    if (sl) return jawabSedia(FiqhSoalan.S[+sl.dataset.fqSoal], true);
    if (lj) { $('#fqAsk').value = lj.dataset.fqLanjut; return ask(true); }
    if (e.target.closest('#fqAns .fq-bank-baris, #fqSerupa .fq-bank-baris') && $('#fqAsk')) { tinggal = { q: $('#fqAsk').value, s: $('#fqAns [data-fq-sedia]') && e.target.closest('#fqAns') ? sediaKini : null, tawar: !!e.target.closest('.fq-tawar') }; return; }
    const apa = e.target.closest('[data-fq-apa], [data-fq-apa-teks], [data-fq-apa-semua]'), A = apa && (($('#fqAns') || {})._ans || {}).apa;
    if (apa) {
      if (!A) return;
      if (apa.hasAttribute('data-fq-apa-semua')) return salinKaya(A.senarai.map(r => `<p style="padding-left:36px;text-indent:-36px">${r.html}</p>`).join(''), A.senarai.map(r => r.teks).join('\n'), 'Senarai rujukan APA 7 disalin');
      const r = A.setiap[+(apa.dataset.fqApa || apa.dataset.fqApaTeks)];
      if (!r) return;
      return apa.hasAttribute('data-fq-apa') ? salinKaya(r.html, r.teks, 'Rujukan APA 7 disalin') : salinKaya(r.dalam.html.kurung, r.dalam.teks.kurung, 'Petikan dalam teks disalin');
    }
    if (e.target.closest('[data-fq-copyai]')) { try { await navigator.clipboard.writeText(aiCite($('#fqAns')._ans)); toast('Jawapan disalin'); } catch { toast('Tidak dapat menyalin'); } return; }
    const c = e.target.closest('[data-fq-copy]');
    if (c) { const m = D.MASALAH.find(x => x.k === c.dataset.fqCopy); try { await navigator.clipboard.writeText(citeText(m)); toast('Rujukan disalin'); } catch { toast('Tidak dapat menyalin'); } }
  });

  window.Fiqh = { render, serupa, cetakPage };
})();
