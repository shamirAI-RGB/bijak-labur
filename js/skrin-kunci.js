/* Ar-Rushd: Studio Skrin Kunci. Menjana wallpaper skrin kunci daripada jadual kelas (semua universiti).
   Satu gambar tetap untuk seminggu penuh, tanpa tarikh, supaya boleh dipakai sepanjang semester (arahan pemilik,
   24 Disember 2026). Lukisan grid dan pemandangan: js/jadual-poster.js.
   Semua dilukis dalam peranti (kanvas); tiada apa dihantar ke mana-mana pelayan. Foto tidak disimpan. */
(function () {
  const { F, FS, mk, path: rrPath, rr, mix: mixHex, fit, pemandangan, kabur, julatJam, grid, fon } = window.JadualPoster;
  const SYS = '-apple-system, "SF Pro Display", "Segoe UI", Roboto, sans-serif';
  const DEV = { ip: [1170, 2532, 'iPhone 13 hingga 15'], pro: [1206, 2622, 'iPhone 16 Pro'], max: [1290, 2796, 'iPhone Pro Max'], and: [1080, 2400, 'Android'] };
  const BG = {
    fajar: ['Fajar', ['#1c4a5a', '#4d8a8c', '#e7b98a', '#f6dcb4']], senja: ['Senja', ['#3a2352', '#8c4470', '#e0806a', '#f6bf8c']],
    laut: ['Laut', ['#0d2d4d', '#1f6596', '#6fb4c9', '#d5e6dc']], hutan: ['Hutan', ['#0e362b', '#2a6a52', '#9dba83', '#ecdfae']],
    malam: ['Malam', ['#080c1f', '#1b2350', '#4a4583', '#a4809f']], anggur: ['Anggur', ['#2d0d2c', '#6d1f48', '#c05561', '#f0b08d']],
    pasir: ['Pasir', ['#4a2f22', '#94603c', '#d8a468', '#f3ddb2']], karbon: ['Karbon', ['#0f1114', '#24282e', '#4b5058', '#8d9096']]
  };
  const CFG0 = {
    bg: 'fajar', color: '#3a2a5e', blur: 6, dim: 30, pos: 'atas', size: 'm', card: 'kaca', alpha: 55, radius: 22, dev: 'ip', jam: true,
    show: { bilik: true, warna: true, tanda: true }
  };
  const SHOW = [['bilik', 'Bilik atau dewan'], ['warna', 'Warna ikut kursus'], ['tanda', 'siswacap.my']];

  const load = () => { const s = store.get('kunci_cfg', {}) || {}; return { ...CFG0, ...s, show: { ...CFG0.show, ...(s.show || {}) } }; };
  let cfg = load(), tab = 'bg', photo = null, dlg = null, raf = 0;

  /* ---------- Lukisan ---------- */
  const scratch = mk(1, 1).getContext('2d');
  function cover(x, img, W, H) { const s = Math.max(W / img.width, H / img.height); x.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); }

  function background(x, W, H) {
    if (cfg.bg === 'foto' && photo) {
      if (cfg.blur > 0) {
        const f = 1 + cfg.blur * 0.9, sm = mk(W / f, H / f), sx = sm.getContext('2d'); cover(sx, photo, sm.width, sm.height);
        x.imageSmoothingQuality = 'high'; x.drawImage(sm, 0, 0, W, H);
      } else cover(x, photo, W, H);
      x.fillStyle = `rgba(0,0,0,${cfg.dim / 100})`; x.fillRect(0, 0, W, H);
      return;
    }
    const stops = cfg.bg === 'warna' ? [mixHex(cfg.color, '#000000', .55), cfg.color, mixHex(cfg.color, '#ffffff', .62), mixHex(cfg.color, '#ffffff', .3)] : (BG[cfg.bg] || BG.fajar)[1];
    pemandangan(x, 0, 0, W, H, { stops, sx: .85, sy: .118, sr: W * .05, ufuk: .55 });
  }

  function theme() {
    return cfg.card === 'cerah'
      ? { text: '#1a1c22', muted: 'rgba(26,28,34,.66)', line: 'rgba(26,28,34,.13)', neutral: '#4a4f57' }
      : { text: '#ffffff', muted: 'rgba(255,255,255,.74)', line: 'rgba(255,255,255,.15)', neutral: '#5b6068' };
  }

  function cardBg(x, W, H, X, Y, w, h, r) {
    if (cfg.card === 'tiada') return;
    const a = cfg.alpha / 100;
    if (cfg.card !== 'gelap') {   // latar dikaburkan (kecilkan kemudian besarkan semula)
      const sm = kabur(x.canvas, W, H, W > 800 ? 6 : 5);
      x.save(); rrPath(x, X, Y, w, h, r); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(sm, 0, 0, W, H); x.restore();
    }
    rr(x, cfg.card === 'kaca' ? `rgba(10,16,24,${a * .92})` : cfg.card === 'gelap' ? `rgba(14,12,22,${.5 + a * .5})` : `rgba(255,255,255,${.3 + a * .65})`, X, Y, w, h, r);
    rrPath(x, X + .5, Y + .5, w - 1, h - 1, r); x.strokeStyle = cfg.card === 'cerah' ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.16)'; x.lineWidth = Math.max(1, W / 390); x.stroke();
  }

  /** Kad seminggu: tajuk, grid masa sebenar dan kaki. Pulangkan tinggi kad; c.maks ialah ruang yang ada. */
  function kad(c) {
    const { x, X, Y, w, k, th, J, maks } = c, sh = cfg.show, p = 12 * k, kaki = sh.tanda ? 20 * k : 6 * k, tajuk = 40 * k, kepala = 30 * k;
    const { jam } = julatJam(J), ph = Math.max(15 * k, Math.min(39 * k, (maks - tajuk - kepala - kaki - p * 1.6) / jam)), h = p + tajuk + kepala + ph * jam + kaki + p * .6;
    if (!x) return h;
    x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = th.text;
    x.font = FS(500, 25 * k); x.fillText('Jadual kelas', X + p, Y + p + 20 * k);
    const mins = J.slots.reduce((a, s) => a + s.e - s.s, 0);
    x.textAlign = 'right'; x.font = F(600, 10 * k); x.fillStyle = th.muted; x.fillText(`${J.S.items.length} kursus, ${Math.round(mins / 6) / 10} jam`, X + w - p, Y + p + 18 * k);
    const gut = 17 * k, y = grid(x, J, { X: X + p - 3 * k, Y: Y + p + tajuk, W: w - p * 2 + 5 * k, ph, k, gut, kepala, bilik: sh.bilik, masa: false, nama: false, warna: sh.warna, th, pal: J.PAL.light, kod: 11.5, kecil: 7.6 });
    x.font = F(500, 9 * k); x.fillStyle = th.muted; x.textAlign = 'left';
    if (sh.tanda) { x.textAlign = 'right'; x.fillText('siswacap.my', X + w - p, y + 15 * k); }
    x.textAlign = 'left';
    return h;
  }

  /* ---------- Pelukis utama ---------- */
  function overlay(x, W, H, J) {
    const k = W / 390, t = new Date();
    x.save(); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    rr(x, '#000', W / 2 - 60 * k, 11 * k, 120 * k, 34 * k, 17 * k);
    x.fillStyle = 'rgba(255,255,255,.92)'; x.font = `600 ${17 * k}px ${SYS}`; x.fillText(t.toLocaleDateString('ms-MY', { weekday: 'long', day: 'numeric', month: 'long' }), W / 2, 92 * k);
    x.fillStyle = 'rgba(255,255,255,.96)'; x.font = `700 ${96 * k}px ${SYS}`; x.fillText('9:41', W / 2, 196 * k);
    for (const cx of [52 * k, W - 52 * k]) { x.beginPath(); x.arc(cx, H - 76 * k, 24 * k, 0, 7); x.fillStyle = 'rgba(0,0,0,.30)'; x.fill(); }
    x.fillStyle = 'rgba(255,255,255,.9)'; rr(x, 'rgba(255,255,255,.9)', 47 * k, H - 88 * k, 10 * k, 13 * k, 2 * k); rr(x, 'rgba(255,255,255,.9)', 45 * k, H - 74 * k, 14 * k, 14 * k, 3 * k);
    rr(x, 'rgba(255,255,255,.9)', W - 66 * k, H - 86 * k, 28 * k, 20 * k, 5 * k); x.beginPath(); x.arc(W - 52 * k, H - 76 * k, 5 * k, 0, 7); x.fillStyle = 'rgba(0,0,0,.45)'; x.fill();
    rr(x, 'rgba(255,255,255,.85)', W / 2 - 67 * k, H - 13 * k, 134 * k, 5 * k, 2.5 * k);
    x.restore();
  }

  /** Lukis wallpaper pada kanvas berlebar W. opt.overlay: jam dan butang iOS (pratonton sahaja). */
  function paint(canvas, W, opt = {}) {
    const J = window.Jadual.kunci(), dev = DEV[cfg.dev] || DEV.ip, H = Math.round(W * dev[1] / dev[0]), u = W / 390;
    canvas.width = W; canvas.height = H;
    const x = canvas.getContext('2d'); x.clearRect(0, 0, W, H);
    background(x, W, H);
    const c = { X: 12 * u, Y: 0, w: W - 24 * u, th: theme(), J }, atas = H * .275, bawah = H - 104 * u;
    let k = u * ({ k: .9, m: 1, b: 1.1 }[cfg.size] || 1), h;
    // Jadual yang panjang (kelas malam) dikecilkan sehingga muat antara jam dan butang skrin kunci
    for (;; k *= .95) { c.k = k; c.maks = bawah - atas; h = kad(c); if (h <= bawah - atas + 1 || k < u * .55) break; }
    c.Y = cfg.pos === 'atas' ? atas : cfg.pos === 'bawah' ? bawah - h : (atas + bawah - h) / 2;
    x.save();
    cardBg(x, W, H, c.X, c.Y, c.w, h, cfg.radius * u);
    if (cfg.card === 'tiada') { x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 8 * u; x.shadowOffsetY = 1 * u; }
    kad({ ...c, x });
    x.restore();
    if (opt.overlay) overlay(x, W, H, J);
    return canvas;
  }

  /* ---------- Eksport ---------- */
  const FAIL = 'jadual-seminggu.jpg';
  async function blobFor() {
    await fon();
    const dev = DEV[cfg.dev] || DEV.ip, c = paint(mk(1, 1), dev[0]);
    return new Promise(r => c.toBlob(r, 'image/jpeg', .94));
  }
  async function downloadOne(btn) {
    btn.disabled = true;
    try { await Simpan.fail(await blobFor(), FAIL, { judul: 'Jadual kelas', ms: 4000, msg: 'Wallpaper dimuat turun. Buka Foto atau Galeri, kemudian tetapkan sebagai wallpaper.', asli: 'Buka gambar itu dalam Galeri atau app Fail, kemudian tetapkan sebagai wallpaper.' }); }
    catch (e) { toast('Gagal menyimpan: ' + e.message, 4000); }
    btn.disabled = false;
  }

  /* ---------- Antara muka ---------- */
  const q = (s, r = dlg) => r.querySelector(s);
  const save = () => store.set('kunci_cfg', cfg);
  const sw = (id, label, on) => `<label class="kc-sw"><span>${esc(label)}</span><input type="checkbox" role="switch" data-show="${id}" ${on ? 'checked' : ''}></label>`;
  const segs = (key, list) => `<div class="segmented kc-seg" role="group">${list.map(([v, n]) => `<button type="button" class="seg ${cfg[key] === v ? 'active' : ''}" data-set="${key}" data-v="${v}">${n}</button>`).join('')}</div>`;
  const rng = (key, label, min, max, unit = '') => `<label class="kc-rng"><span>${label}<b id="kcv-${key}">${cfg[key]}${unit}</b></span><input type="range" min="${min}" max="${max}" value="${cfg[key]}" data-rng="${key}"></label>`;

  function panel() {
    const P = q('#kcPanel');
    if (tab === 'bg') {
      P.innerHTML = `<div class="kc-sws">${Object.entries(BG).map(([id, [n, st]]) => `<button type="button" class="kc-bg ${cfg.bg === id ? 'on' : ''}" data-bg="${id}" aria-label="${n}" title="${n}" style="background:linear-gradient(160deg,${st.join(',')})"><span>${n}</span></button>`).join('')}</div>
        <div class="kc-row"><label class="kc-col ${cfg.bg === 'warna' ? 'on' : ''}"><span>Warna sendiri</span><input type="color" id="kcColor" value="${cfg.color}"></label>
          <label class="btn ghost sm kc-file ${cfg.bg === 'foto' ? 'on' : ''}">${icon('upload')}<span>${photo ? 'Tukar foto' : 'Gunakan foto anda'}</span><input type="file" accept="image/*" id="kcPhoto" class="sr-only"></label></div>
        ${cfg.bg === 'foto' && photo ? `${rng('blur', 'Kabur', 0, 20)}${rng('dim', 'Gelapkan', 0, 70, '%')}` : ''}
        <p class="muted small">Foto diproses dalam peranti anda dan tidak dihantar ke mana-mana.</p>`;
    } else if (tab === 'lay') {
      P.innerHTML = `<div class="kc-grp"><span>Kedudukan</span>${segs('pos', [['atas', 'Bawah jam'], ['tengah', 'Tengah'], ['bawah', 'Bawah']])}</div>
        <div class="kc-grp"><span>Saiz teks</span>${segs('size', [['k', 'Kecil'], ['m', 'Sederhana'], ['b', 'Besar']])}</div>
        <div class="kc-grp"><span>Gaya kad</span>${segs('card', [['kaca', 'Kaca'], ['gelap', 'Gelap'], ['cerah', 'Cerah'], ['tiada', 'Tiada']])}</div>
        ${rng('alpha', 'Kelegapan kad', 20, 95, '%')}${rng('radius', 'Bucu kad', 0, 36)}
        <label class="kc-sel"><span>Peranti</span><select id="kcDev">${Object.entries(DEV).map(([id, d]) => `<option value="${id}" ${cfg.dev === id ? 'selected' : ''}>${d[2]} (${d[0]}×${d[1]})</option>`).join('')}</select></label>`;
    } else {
      P.innerHTML = `<div class="kc-sws2">${SHOW.map(([id, n]) => sw(id, n, cfg.show[id])).join('')}</div>`;
    }
    $$('.kc-tabs .seg', dlg).forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
  }
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(async () => {
      if (!dlg) return;
      await fon();
      if (!dlg) return;
      const c = q('#kcPrev'), dev = DEV[cfg.dev] || DEV.ip;
      c.style.aspectRatio = `${dev[0]} / ${dev[1]}`;
      paint(c, 640, { overlay: cfg.jam });
    });
  }

  function open() {
    const J = window.Jadual && window.Jadual.kunci && window.Jadual.kunci();
    if (!J || !J.slots.length) { toast('Bina jadual anda dahulu, kemudian buka Skrin kunci.'); return; }
    if (dlg) return;
    dlg = document.createElement('dialog');
    dlg.className = 'kc-dlg'; dlg.setAttribute('aria-labelledby', 'kcT');
    dlg.innerHTML = `<header class="kc-top"><button class="icon-btn" type="button" data-close aria-label="Tutup">${icon('x')}</button><h2 id="kcT">Skrin kunci</h2>
        <button class="icon-btn" type="button" data-help aria-label="Cara menetapkan wallpaper" title="Cara menetapkan wallpaper">${icon('help')}</button></header>
      <div class="kc-main">
        <section class="kc-stage" aria-label="Pratonton">
          <div class="kc-phone"><canvas id="kcPrev" aria-label="Pratonton skrin kunci" role="img"></canvas></div>
          <div class="kc-sub"><span>Satu gambar untuk sepanjang semester</span><button type="button" class="chip kc-jam ${cfg.jam ? 'active' : ''}" data-jam aria-pressed="${cfg.jam}">Jam</button></div>
        </section>
        <section class="kc-ctl">
          <div class="segmented kc-tabs" role="tablist">${[['bg', 'Latar'], ['lay', 'Susun atur'], ['show', 'Papar']].map(([id, n]) => `<button type="button" role="tab" class="seg" data-tab="${id}">${n}</button>`).join('')}</div>
          <div class="kc-scroll"><div class="kc-panel" id="kcPanel"></div>
            <p class="kc-note muted small">Wallpaper ialah gambar tetap. Simpan sekali dan guna sepanjang semester. Muat turun semula hanya jika jadual anda berubah. <button type="button" class="link-btn" data-reset>Tetap semula reka bentuk</button></p></div>
          <div class="kc-act"><button class="btn" type="button" id="kcDl">${icon('download')}${Native ? 'Simpan jadual seminggu' : 'Muat turun jadual seminggu'}</button></div>
        </section>
      </div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; cancelAnimationFrame(raf); });
    dlg.addEventListener('click', e => {
      const t = e.target;
      if (t === dlg || t.closest('[data-close]')) { dlg.close(); return; }
      let b;
      if ((b = t.closest('[data-tab]'))) { tab = b.dataset.tab; panel(); }
      else if ((b = t.closest('[data-bg]'))) { cfg.bg = b.dataset.bg; save(); panel(); draw(); }
      else if ((b = t.closest('[data-set]'))) { cfg[b.dataset.set] = b.dataset.v; save(); panel(); draw(); }
      else if (t.closest('[data-jam]')) { cfg.jam = !cfg.jam; save(); const j = q('[data-jam]'); j.classList.toggle('active', cfg.jam); j.setAttribute('aria-pressed', cfg.jam); draw(); }
      else if (t.closest('[data-help]')) help();
      else if (t.closest('[data-reset]')) { const p = photo; cfg = { ...CFG0, show: { ...CFG0.show } }; photo = p; save(); panel(); draw(); toast('Reka bentuk ditetapkan semula.'); }
      else if (t.closest('#kcDl')) downloadOne(t.closest('#kcDl'));
    });
    dlg.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.rng) { cfg[t.dataset.rng] = +t.value; const v = q('#kcv-' + t.dataset.rng); if (v) v.textContent = t.value + (t.dataset.rng === 'alpha' || t.dataset.rng === 'dim' ? '%' : ''); save(); draw(); }
      else if (t.id === 'kcColor') { cfg.bg = 'warna'; cfg.color = t.value; save(); draw(); }
    });
    dlg.addEventListener('change', async e => {
      const t = e.target;
      if (t.dataset.show) { cfg.show[t.dataset.show] = t.checked; save(); draw(); }
      else if (t.id === 'kcDev') { cfg.dev = t.value; save(); draw(); }
      else if (t.id === 'kcPhoto' && t.files[0]) {
        try {
          const bmp = await createImageBitmap(t.files[0]), s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = mk(bmp.width * s, bmp.height * s);
          c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); photo = c; cfg.bg = 'foto'; save(); panel(); draw();
        } catch { toast('Foto tidak dapat dibaca. Cuba gambar JPG atau PNG.'); }
      }
    });
    dlg.showModal(); panel(); draw();
  }

  function help() {
    const d = document.createElement('dialog'); d.className = 'kc-help';
    d.innerHTML = `<button class="icon-btn plain km-x" type="button" data-close aria-label="Tutup">${icon('x')}</button><h2>Cara menetapkan wallpaper</h2>
      <h3>iPhone</h3><ol><li>${Native ? 'Simpan gambar (pilih <b>Simpan Imej</b>)' : 'Muat turun gambar'}, kemudian buka <b>Foto</b> dan pilih gambar itu.</li><li>Tekan <b>Kongsi</b>, kemudian <b>Gunakan sebagai Wallpaper</b>.</li><li>Pilih skrin kunci. Jangan letak widget di bawah jam supaya kad jadual tidak tertutup.</li></ol>
      <h3>Android</h3><ol><li>Buka gambar dalam <b>Galeri</b>${Native ? ' atau app <b>Fail</b> (folder Documents/Ar-Rushd)' : ''}.</li><li>Tekan menu ⋮, pilih <b>Tetapkan sebagai</b>, kemudian <b>Wallpaper skrin kunci</b>.</li></ol>
      <p class="muted small">Ruang di atas dikosongkan untuk jam dan tarikh. Kad bermula di bawahnya, jadi tidak bertindih dengan jam iPhone atau Android.</p>`;
    document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }); d.addEventListener('close', () => d.remove()); d.showModal();
  }

  window.SkrinKunci = { open, paint: (c, W, o) => paint(c, W, o), _cfg: () => cfg };
})();
