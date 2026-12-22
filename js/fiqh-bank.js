/* Ar-Rushd: bank soalan Jabatan Mufti. Soal jawab, irsyad dan fatwa yang ditulis oleh jabatan mufti sendiri, dibaca terus daripada
   pelayan (worker-fiqh/src/soalan.js) tanpa AI, tanpa log masuk dan tanpa mengurangkan baki soalan Tanya AI.
   Senarai soalan dimuat sekali apabila diperlukan dan dicari dalam pelayar; isi jawapan dimuat apabila dibuka. */
const FiqhBank = (function () {
  const API = (store.get('fiqh_api', '') || 'https://fiqh.siswacap.my').replace(/\/$/, '');
  const BAB = { solat: 'Solat', taharah: 'Taharah', puasa: 'Puasa', zakat: 'Zakat dan wakaf', haji: 'Haji dan korban', munakahat: 'Nikah cerai', muamalat: 'Muamalat', makanan: 'Makanan dan ubat', jenazah: 'Jenazah', akidah: 'Akidah', hadis: 'Hadis', semasa: 'Isu lain' };
  const JENIS = { hukum: 'Soal jawab hukum', hadis: 'Penjelasan hadis', fatwa: 'Fatwa' };
  const NEGERI = Object.fromEntries((FiqhData.MUFTI || []).map(m => [m.k, m]));
  const HAD = 20;
  const nama = k => Object.hasOwn(NEGERI, k) ? NEGERI[k].by : 'Jabatan Mufti';
  const negeri = k => Object.hasOwn(NEGERI, k) ? NEGERI[k].negeri : '';
  const isAr = t => { const a = (t.match(/[\u0600-\u06FF]/g) || []).length; return a > 0 && a > (t.match(/[A-Za-z]/g) || []).length; };
  const tarikh = t => /^\d{4}-\d{2}-\d{2}$/.test(t || '') ? new Date(t + 'T00:00:00').toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const nota = t => `<p class="note">${icon('alert')}<span>${esc(t)}</span></p>`;

  /* ---------- Senarai dan carian ---------- */
  let janji = null, S = null, indeks = null;
  async function minta(laluan) {
    let r; try { r = await fetch(API + laluan); } catch { throw new Error('Tidak dapat menghubungi pelayan. Semak sambungan internet anda.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Bank soalan tidak tersedia buat masa ini.');
    return d;
  }
  const muat = () => janji || (janji = minta('/soalan').then(d => {
    S = (d.senarai || []).filter(x => Array.isArray(x)).map(([id, q, k, bab, jenis, t, kata, konteks, kitab]) => ({ id, q, k, bab, jenis, t, kata, konteks: konteks || '', kitab: kitab === 1 ? 'memetik kitab' : kitab === 2 ? 'ada bab kitab' : '' }));
    // Indeks songsang: kata -> [[nombor soalan, berat], ...]; kata dalam tajuk lebih berat daripada kata dalam soalan
    indeks = new Map();
    S.forEach((s, i) => {
      const q = new Set(FiqhSoalan.kata(s.q));
      q.forEach(w => { if (!indeks.has(w)) indeks.set(w, []); indeks.get(w).push([i, 1.15]); });
      FiqhSoalan.kata(`${s.kata} ${s.konteks}`).forEach(w => { if (q.has(w)) return; if (!indeks.has(w)) indeks.set(w, []); indeks.get(w).push([i, 0.85]); });
    });
    return S;
  }).catch(e => { janji = null; throw e; }));

  function cari(teks, ambang = 0.5) {
    if (!S) return [];
    const w = FiqhSoalan.kata(teks); if (!w.length) return [];
    const berat = x => Math.log(1 + S.length / ((indeks.get(x) || []).length || 0.5)), jumlah = w.reduce((n, x) => n + berat(x), 0), skor = new Map();
    w.forEach(x => (indeks.get(x) || []).forEach(([i, b]) => skor.set(i, (skor.get(i) || 0) + b * berat(x))));
    return [...skor].map(([i, n]) => [i, n / jumlah]).filter(x => x[1] >= ambang).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(x => S[x[0]]);
  }
  const baris = s => `<a class="fq-row fq-soal fq-bank-baris" href="#ibadah/fiqh/soalan/${esc(s.id)}"><span class="q-main"><b>${esc(s.q)}</b>${s.konteks ? `<span class="fq-bank-konteks">${esc(s.konteks)}</span>` : ''}<small>${esc([JENIS[s.jenis] || JENIS.hukum, negeri(s.k), s.kitab].filter(Boolean).join(', '))}</small></span>${icon('chev', 'ic chev')}</a>`;

  /* ---------- Halaman senarai ---------- */
  const kini = { bab: 'solat', q: '', had: HAD, y: 0 };
  let el = null, seq = 0;
  function senarai(target, head) {
    el = target; const my = ++seq;
    el.innerHTML = head + `
      <div class="fq-crumb"><a href="#ibadah/fiqh">Fiqh</a>${icon('chev')}<a href="#ibadah/fiqh/tanya">Tanya AI</a>${icon('chev')}<span>Bank soalan</span></div>
      <h2 class="fq-bank-h">Bank soalan Jabatan Mufti</h2>
      <p class="muted" id="fbJumlah">Memuatkan senarai soalan</p>
      <div class="search-in"><svg class="ic"><use href="#i-search"/></svg><input id="fbCari" type="search" maxlength="200" value="${esc(kini.q)}" placeholder="Cari soalan, cth. jamak solat di pejabat" aria-label="Cari dalam bank soalan" autocomplete="off"></div>
      <div class="chips fq-ai-eg" role="group" aria-label="Pilih bab">${Object.entries(BAB).map(([k, n]) => `<button type="button" class="chip" data-fb-bab="${k}">${n}</button>`).join('')}</div>
      <div id="fbSenarai" aria-live="polite"></div>
      ${nota('Soalan dan jawapan ini ditulis oleh jabatan mufti dan disalin daripada laman rasmi mereka. Fatwa sesebuah negeri terpakai di negeri itu, dan keputusan boleh berubah, jadi semak laman asal untuk kedudukan terkini.')}`;
    papar();
    muat().then(() => { if (my === seq) { papar(); if (kini.y) window.scrollTo({ top: kini.y }); } })
      .catch(e => { if (my !== seq) return; $('#fbJumlah').textContent = ''; $('#fbSenarai').innerHTML = `${nota(e.message)}<button type="button" class="btn sm" data-fb-semula>Cuba lagi</button>`; });
  }
  function papar() {
    const n = $('#fbSenarai'); if (!n) return;
    $$('[data-fb-bab]').forEach(b => { const on = !kini.q && b.dataset.fbBab === kini.bab; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    if (!S) return;
    $('#fbJumlah').textContent = `${S.length.toLocaleString('en-MY')} soal jawab dan fatwa yang ditulis oleh jabatan mufti. Terbuka kepada semua, tanpa log masuk dan tanpa AI.`;
    const L = kini.q ? cari(kini.q) : S.filter(s => s.bab === kini.bab);
    n.innerHTML = !L.length ? (kini.q ? `<p class="muted">Tiada soalan yang sepadan dengan "${esc(kini.q)}". Cuba kata yang lebih ringkas, atau <a href="#ibadah/fiqh/tanya">tanya AI</a>.</p>` : '<p class="muted">Tiada soalan dalam bab ini.</p>')
      : `<p class="small muted">${L.length.toLocaleString('en-MY')} soalan ${kini.q ? 'sepadan' : `dalam bab ${esc(BAB[kini.bab])}`}</p><div class="list">${L.slice(0, kini.had).map(baris).join('')}${L.length > kini.had ? `<button type="button" class="fq-row fq-soal fq-lagi" data-fb-lagi>Tunjuk ${Math.min(HAD, L.length - kini.had)} soalan lagi</button>` : ''}</div>`;
  }

  /* ---------- Satu soal jawab ---------- */
  const perenggan = t => String(t || '').split('\n').filter(Boolean).map(b => isAr(b) ? `<p class="fq-ar fq-hadis-baris" lang="ar" dir="rtl">${esc(b)}</p>` : `<p>${esc(b)}</p>`).join('');
  const halamanKitab = s => `<div class="fq-src fq-bank-kitab"><b>${esc(s.tajuk)}</b>
      <p class="small muted">${esc(s.oleh)}. ${s.bab ? '' : s.sebut ? 'Kitab ini disebut dalam jawapan.' : 'Petikan yang sama terdapat dalam kitab ini.'}${s.penerbit || s.edisi ? ` Cetakan: ${esc([s.penerbit, s.edisi].filter(Boolean).join(', '))}.` : ''}</p>
      <blockquote class="ar fq-ar" lang="ar" dir="rtl">${esc(s.bab || s.petikan)}</blockquote>${Fiqh.cetakPage(s)}</div>`;
  const senaraiDalil = (tajuk, L) => L && L.length ? `<h4>${tajuk}</h4><ul class="fq-bank-ruj">${L.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  let buka = null;
  async function satu(target, id, head) {
    el = target; const my = ++seq; buka = null;
    const crumb = `<div class="fq-crumb"><a href="#ibadah/fiqh/tanya">Tanya AI</a>${icon('chev')}<a href="#ibadah/fiqh/soalan">Bank soalan</a></div>`;
    el.innerHTML = head + crumb + '<p class="muted" role="status">Memuatkan jawapan</p>';
    window.scrollTo({ top: 0 });
    let d;
    try { if (!/^[a-z]{2,12}-[a-z0-9]{14}$/.test(id)) throw new Error('Soalan tidak dijumpai.'); d = await minta('/soalan/' + id); }
    catch (e) { if (my === seq) el.innerHTML = head + crumb + nota(e.message) + '<a class="btn sm ghost" href="#ibadah/fiqh/soalan">Kembali ke bank soalan</a>'; return; }
    if (my !== seq) return;
    buka = d;
    const laman = /^https?:\/\//.test(d.url || '') ? d.url : '', t = tarikh(d.tarikh), adaDalil = [d.quran, d.hadis, d.kitab].some(x => x && x.length), kitab = Array.isArray(d.halaman) ? d.halaman : [], topik = !kitab.length && d.topik && Array.isArray(d.topik.halaman) && d.topik.halaman.length ? d.topik : null;
    el.innerHTML = head + crumb + `<article class="fq-detail fq-bank">
      <div class="row-between fq-title"><h2>${esc(d.q)}</h2><span class="fq-ai-st">${esc(JENIS[d.jenis] || JENIS.hukum)}</span></div>
      <p class="muted small">${esc(nama(d.k))}${t ? `, ${esc(t)}` : ''}</p>
      ${d.tanya ? `<section class="fq-bank-tanya"><h3>Soalan</h3>${perenggan(d.tanya)}</section>` : ''}
      ${d.ringkas ? `<h3 class="fq-sec">Ringkasan jawapan</h3><div class="fq-bank-isi">${perenggan(d.ringkas)}</div>` : ''}
      ${d.isi ? `<h3 class="fq-sec">${d.ringkas ? 'Huraian' : d.jenis === 'fatwa' ? 'Teks fatwa' : 'Jawapan'}</h3><div class="fq-bank-isi">${perenggan(d.isi)}</div>` : ''}
      ${d.penuh === false ? '<p class="muted small">Jawapan ini panjang. Sambungannya ada di laman asal.</p>' : ''}
      ${laman ? `<p><a class="btn sm" href="${esc(laman)}" target="_blank" rel="noopener">${d.penuh === false ? 'Baca jawapan penuh' : 'Buka laman asal'}${icon('link')}</a></p>` : ''}
      ${kitab.length ? `<h3 class="fq-sec">Muka surat kitab</h3><p class="muted small">Petikan Arab dalam jawapan ini dipadankan perkataan demi perkataan dengan teks kitab. Nombor muka surat mengikut naskhah yang dipaparkan, jadi ia boleh berbeza daripada nombor dalam jawapan. Petikan di hujung halaman boleh bersambung ke muka surat seterusnya.</p>${kitab.map(halamanKitab).join('')}` : ''}
      ${topik ? `<h3 class="fq-sec">Bab berkaitan dalam kitab: ${esc(topik.nama)}</h3><p class="muted small">Jawapan ini tidak memetik teks kitab secara langsung. Halaman di bawah ialah permulaan bab tentang topik ini dalam kitab fiqh, untuk bacaan lanjut. Ia bukan sumber jawapan mufti.</p>${topik.halaman.map(halamanKitab).join('')}` : ''}
      ${adaDalil ? `<h3 class="fq-sec">Dalil dan rujukan yang disebut</h3>
        ${(d.quran || []).filter(r => /^\d{1,3}:\d{1,3}$/.test(r)).map(r => `<div class="fq-src fq-bank-ayat" data-fb-ayat="${r}"></div>`).join('')}
        ${senaraiDalil('Hadis', d.hadis)}${senaraiDalil('Kitab', d.kitab)}` : ''}
      <div class="actions"><button type="button" class="btn sm ghost" data-fb-salin>${icon('quote')}Salin jawapan</button></div>
      ${nota(d.jenis === 'fatwa' ? 'Fatwa ini daripada laman rasmi jabatan. Status pewartaannya berbeza mengikut negeri, jadi sahkan dengan jabatan mufti negeri anda.' : 'Jawapan ini menjawab keadaan orang yang bertanya. Untuk kes anda sendiri, terutama talak, pusaka dan nazar, rujuk jabatan mufti atau mahkamah syariah negeri anda.')}
    </article>`;
    $$('[data-fb-ayat]', el).forEach(n => QuranSrc.papar(n, n.dataset.fbAyat));
  }
  const teksSalin = d => [d.q, '', d.tanya && `Soalan: ${d.tanya}`, d.ringkas && `Ringkasan jawapan: ${d.ringkas}`, d.isi, ...(d.halaman || []).map(s => `Kitab: ${s.tajuk}, ${s.lihat_url || s.url}`), '', `Sumber: ${nama(d.k)}${d.tarikh ? ` (${d.tarikh})` : ''}, ${d.url}`].filter(x => x || x === '').join('\n');

  /* ---------- Peristiwa ---------- */
  let tangguh = 0;
  document.addEventListener('input', e => {
    if (e.target.id !== 'fbCari') return;
    clearTimeout(tangguh);
    tangguh = setTimeout(() => { kini.q = e.target.value.trim(); kini.had = HAD; kini.y = 0; papar(); }, 120);
  });
  document.addEventListener('click', async e => {
    if (e.target.closest('.fq-bank-baris') && $('#fbSenarai')) { kini.y = window.scrollY; return; }
    const b = e.target.closest('[data-fb-bab]');
    if (b) { kini.bab = b.dataset.fbBab; kini.q = ''; kini.had = HAD; kini.y = 0; $('#fbCari').value = ''; papar(); return; }
    if (e.target.closest('[data-fb-lagi]')) { const n = kini.had; kini.had += HAD; papar(); const f = $$('#fbSenarai .fq-bank-baris')[n]; if (f) f.focus({ preventScroll: true }); return; }
    if (e.target.closest('[data-fb-semula]')) { $('#fbJumlah').textContent = 'Memuatkan senarai soalan'; $('#fbSenarai').innerHTML = ''; const my = seq; muat().then(() => my === seq && papar()).catch(x => { if (my === seq) { $('#fbJumlah').textContent = ''; $('#fbSenarai').innerHTML = `${nota(x.message)}<button type="button" class="btn sm" data-fb-semula>Cuba lagi</button>`; } }); return; }
    if (e.target.closest('[data-fb-salin]') && buka) { try { await navigator.clipboard.writeText(teksSalin(buka)); toast('Jawapan disalin'); } catch { toast('Tidak dapat menyalin'); } }
  });

  return { senarai, satu, muat, cari, baris, tutup: () => { seq++; } };
})();
