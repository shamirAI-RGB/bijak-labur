/* Ar-Rushd: Jadual kelas universiti. UiTM (iCress: kampus, kursus, kumpulan) dan UIAM (Course Schedule: kuliyyah, kursus, seksyen)
   dibaca daripada data awam melalui pelayan jadual Ar-Rushd; pelajar universiti lain memasukkan kelas sendiri.
   Jadual disimpan dalam peranti supaya boleh dibuka tanpa talian. Tiada log masuk dan tiada data peribadi dihantar. */
(function () {
  const root = $('#view-jadual');
  if (!root) return;
  const API = (store.get('jadual_api', '') || 'https://jadual.siswacap.my').replace(/\/$/, '');
  const DAY = ['', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];
  const DAY3 = ['', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'];
  const HUES = 8;
  const RE_COURSE = /^[A-Z]{2,4}\d{3}[A-Z]?$/;
  const RE_GROUP = /^[A-Z0-9]*[A-Z]{1,4}\d{3,4}[A-Z]\d?$/;

  const blank = () => ({ uni: 'UiTM', campus: '', campusName: '', faculty: '', picks: [], items: [], session: '', label: '', updated: 0, lama: false, demo: false });
  let S = Object.assign(blank(), store.get('jadual', {}));
  let ui = { mode: store.get('jadual_mode', innerWidth < 760 ? 'hari' : 'minggu'), day: 0, editing: !S.items.length, campuses: null, faculties: null, courses: {}, groups: {}, down: null, gagal: {}, jenis: {} };
  const save = () => store.set('jadual', S);
  const UNI = window.Universiti || {};
  const UNI_LAIN = 'Lain-lain';
  const fail = () => 'jadual-kelas-' + S.uni.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  /** Sesi UIAM yang sedang berjalan: Semester 1 bermula sekitar September/Oktober, Semester 2 sekitar Februari/Mac */
  function sesiUiam() {
    const [y, m] = new Date(Date.now() + 8 * 3600e3).toISOString().split('-').map(Number);
    const mula = m >= 9 ? y : y - 1;
    return { ses: `${mula}/${mula + 1}`, sem: m >= 9 || m === 1 ? '1' : m <= 7 ? '2' : '3' };
  }
  const uiam = () => S.uiam || (S.uiam = { ...sesiUiam(), kuly: '', tahap: 'UG' });

  /* ---------- Masa ---------- */
  const fmt = m => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'pg' : h < 14 ? 'tgh' : h < 19 ? 'ptg' : 'mlm'}`; };
  const fmtShort = m => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''}`; };
  const until = m => m >= 1440 ? `${Math.floor(m / 1440)} hari${m % 1440 ? ' ' + dur(m % 1440) : ''}` : dur(m);
  const dur = m => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h} j ${r} min` : h ? `${h} jam` : `${r} min`; };
  function nowMY() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { d: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1, m: (+p.hour % 24) * 60 + +p.minute };
  }

  /* ---------- Data ---------- */
  const slotsAll = () => S.items.flatMap((it, i) => it.slots.map(s => ({ ...s, it, hue: i % HUES, key: `${i}:${s.d}:${s.s}` })));
  /** Set kunci slot yang bertindih dengan kursus lain; .has(slot) membandingkan mengikut kunci */
  function clashes() {
    const all = slotsAll(), keys = new Set(), courses = new Set();
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a.d === b.d && a.s < b.e && b.s < a.e && a.it !== b.it) { keys.add(a.key); keys.add(b.key); courses.add(a.it.course); courses.add(b.it.course); }
    }
    return { size: keys.size, has: s => keys.has(s.key), courses: [...courses] };
  }
  // Nama kursus iCress dalam huruf besar: "DATA MINING" -> "Data Mining"
  const SMALL = new Set(['and', 'of', 'for', 'in', 'the', 'to', 'dan', 'untuk', 'dalam', 'di', 'ke']);
  const nice = t => /[a-z]/.test(t || '') ? t : String(t || '').toLowerCase().replace(/[^\s]+/g, (w, i) => (i && SMALL.has(w)) ? w : /^(i|ii|iii|iv|v|vi)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));
  function nextClass() {
    const n = nowMY(), all = slotsAll();
    if (!all.length) return null;
    const now = all.find(s => s.d === n.d && s.s <= n.m && n.m < s.e);
    if (now) return { s: now, live: true, left: now.e - n.m };
    let best = null, bestIn = Infinity;
    for (const s of all) {
      let delta = ((s.d - n.d + 7) % 7) * 1440 + s.s - n.m;
      if (delta <= 0) delta += 7 * 1440;
      if (delta < bestIn) { best = s; bestIn = delta; }
    }
    return { s: best, live: false, in: bestIn };
  }
  const days = () => {
    const used = new Set(slotsAll().map(s => s.d));
    // Kampus Kelantan dan Terengganu: minggu Ahad hingga Khamis
    const kel = used.has(7) && !used.has(5);
    const order = kel ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7];
    const base = kel ? [7, 1, 2, 3, 4] : [1, 2, 3, 4, 5];
    return order.filter(d => base.includes(d) || used.has(d));
  };

  // Pelayan menghantar x-jadual-lama (tarikh ISO) apabila UiTM lambat dan salinan terakhir digunakan
  const lamaOf = r => { const t = Date.parse(r.headers.get('x-jadual-lama') || ''); return Number.isFinite(t) ? t : 0; };
  // UiTM mempunyai dua sumber berasingan (iCress dan jadual pelajar); UIAM tidak terlibat dengan notis gangguan
  const sumberOf = p => p.startsWith('/uiam/') ? '' : p.startsWith('/pelajar') ? 'pelajar' : 'icress';
  const JEDA = 60000;
  const RALAT_GANGGUAN = 'Jadual UiTM tidak dapat dimuatkan. Lihat notis di bahagian atas halaman.';
  async function api(path, info) {
    const src = sumberOf(path);
    // Sumber yang baru sahaja gagal tidak ditunggu sekali lagi; "Cuba lagi" mengosongkan rekod ini
    if (src && Date.now() - (ui.gagal[src] || 0) < JEDA) { lapor(path, ui.jenis[src]); throw new Error(RALAT_GANGGUAN); }
    let r;
    try { r = await fetch(API + path, { headers: { accept: 'application/json' } }); }
    catch {
      const offline = navigator.onLine === false;
      if (src) lapor(path, offline ? 'offline' : 'rangkaian');
      throw new Error(offline ? 'Tiada sambungan internet.' : 'Pelayan jadual belum dapat dihubungi. Cuba lagi sebentar.');
    }
    const j = await r.json().catch(() => ({}));
    if (src && (r.status === 502 || r.status === 504)) {
      ui.gagal[src] = Date.now(); ui.jenis[src] = 'uitm'; lapor(path, 'uitm');
      throw new Error(RALAT_GANGGUAN);
    }
    if (!r.ok) throw new Error(j.error || 'Pelayan jadual tidak dapat dihubungi.');
    if (src) { delete ui.gagal[src]; if (ui.down && ui.down.src === src) { ui.down = null; paintDown(); } }
    if (info) info.lama = lamaOf(r);
    return j;
  }
  function lapor(path, jenis) {
    ui.down = { path, jenis, src: sumberOf(path) };
    paintDown();
  }

  /* Notis gangguan: dilukis di dalam bekas sendiri supaya teks yang sedang ditaip dalam borang tidak hilang */
  function paintDown() {
    const el = $('#jdDown');
    if (!el) return;
    const d = ui.down;
    if (!d || S.uni !== 'UiTM') { el.innerHTML = ''; return; }
    const [tajuk, teks] = d.jenis === 'offline'
      ? ['Tiada sambungan internet', 'Jadual baharu tidak dapat dimuatkan tanpa internet. Cuba lagi apabila sambungan pulih.']
      : d.jenis === 'rangkaian'
        ? ['Pelayan jadual tidak dapat dihubungi', 'Ini bukan salah anda. Semak sambungan internet anda, atau cuba lagi sebentar.']
        : ['Jadual UiTM tidak dapat dicapai sekarang', `${d.src === 'pelajar' ? 'Sumber jadual pelajar UiTM' : 'Laman jadual UiTM (iCress)'} buat masa ini tidak dapat dicapai dari luar rangkaian UiTM. Ini bukan salah anda, dan nombor pelajar atau kod kursus anda tidak perlu diubah.`];
    el.innerHTML = `<div class="card">
        <h3>${tajuk}</h3>
        <p>${teks}${S.items.length && !S.demo ? ' Jadual yang sudah disimpan dalam peranti ini masih boleh digunakan.' : ''} Anda juga boleh menambah kelas sendiri.</p>
        <div class="jd-build">
          <button class="btn" type="button" data-down="cuba">${icon('refresh')}Cuba lagi</button>
          <button class="btn ghost" type="button" data-down="manual">${icon('plus')}Tambah kelas sendiri</button>
          ${ui.editing && S.items.length ? `<button class="btn ghost" type="button" data-down="simpan">${icon('calendar')}Lihat jadual tersimpan</button>` : ''}
        </div>
      </div>`;
  }
  function klikDown(e) {
    const b = e.target.closest('[data-down]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.down === 'simpan') { ui.editing = false; render(); }
    else if (b.dataset.down === 'manual') bukaManual();
    else cubaLagi();
  }
  function bukaManual() {
    if (!ui.editing) mulaUrus();
    const d = $('.jd-manual');
    if (!d) return;
    d.open = true; d.scrollIntoView({ block: 'start', behavior: 'smooth' }); $('#jmKod').focus({ preventScroll: true });
  }
  function cubaLagi() {
    const path = ui.down.path;
    ui.gagal = {}; ui.down = null; paintDown();
    const segar = !ui.editing && path.startsWith('/timetable') && $('.jd-acts [data-act="refresh"]');
    if (segar) act('refresh', segar);
    else if (!ui.editing) mulaUrus();
    else if (path.startsWith('/pelajar')) $('#jdStu').requestSubmit();
    else if (path.startsWith('/timetable')) $('#jdBuild').click();
    else {
      render();
      loadCampuses().then(() => { const c = $('#jdCourse'); if (c && c.value) c.dispatchEvent(new Event('input')); });
    }
  }
  const q = o => '?' + new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();

  /** Teks slip pendaftaran / halaman MyStudent -> [{ course, group }] */
  function parsePaste(t) {
    const tok = String(t).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    const out = [];
    for (let i = 0; i < tok.length; i++) {
      if (!RE_COURSE.test(tok[i]) || /^\d/.test(tok[i])) continue;
      let group = '';
      for (let j = i + 1; j < Math.min(tok.length, i + 12); j++) {
        if (RE_COURSE.test(tok[j]) && !RE_GROUP.test(tok[j])) break;
        if (RE_GROUP.test(tok[j])) { group = tok[j]; break; }
      }
      if (!out.some(p => p.course === tok[i])) out.push({ course: tok[i], group });
    }
    return out;
  }

  /* ---------- Paparan ---------- */
  function render() {
    root.innerHTML = `
      <div class="page-head with-aside">
        <div>
          <p class="eyebrow">Untuk pelajar universiti</p>
          <h1 id="h-jadual">Jadual kelas</h1>
          <p class="lead">${S.items.length ? esc(`${S.campusName || 'Kampus ' + S.campus}${S.label ? ' · ' + S.label : ''}`) : 'Pilih universiti anda, masukkan kelas, dan jadual mingguan anda tersusun sendiri. Simpan sebagai gambar, kalendar atau skrin kunci.'}</p>
        </div>
        ${S.items.length && !ui.editing ? `<div class="jd-head-acts">
          <button class="btn sm ghost" data-act="edit">${icon('sliders')}Urus kursus</button>
        </div>` : ''}
      </div>
      ${S.demo && S.items.length ? `<p class="jd-demo">${icon('alert')}<span>Ini jadual contoh. Tekan <b>Urus kursus</b> untuk membina jadual anda sendiri.</span></p>` : ''}
      <div id="jdDown" role="status"></div>
      ${ui.editing ? setupHTML() : ''}
      ${S.items.length && !ui.editing ? viewHTML() : ''}
      <p class="note">${icon('alert')}<span>${S.uni === 'UiTM' ? 'Data jadual dibaca daripada sumber jadual awam UiTM dan boleh berubah. Sahkan dengan jadual rasmi di MyStudent. Ar-Rushd tidak bergabung dengan UiTM.'
        : S.uni === 'UIAM' ? 'Data jadual dibaca daripada halaman Course Schedule awam UIAM dan boleh berubah. Sahkan dengan jadual rasmi di i-Ma\'luum. Ar-Rushd tidak bergabung dengan UIAM.'
          : 'Jadual ini dimasukkan oleh anda sendiri dan disimpan dalam peranti ini sahaja. Sahkan dengan jadual rasmi universiti anda.'}</span></p>`;
    paintDown(); $('#jdDown').onclick = klikDown;
    if (ui.editing) bindSetup(); else bindView();
  }

  const uniHTML = () => `<div class="card jd-uni">
      <div class="field"><label for="jdUni">Universiti anda</label><select id="jdUni">${[...Object.keys(UNI), UNI_LAIN].map(k => `<option value="${esc(k)}"${k === S.uni ? ' selected' : ''}>${esc(UNI[k] ? `${k} · ${UNI[k].n}` : 'Universiti, politeknik atau kolej lain')}</option>`).join('')}</select></div>
      <p class="muted small">${S.uni === 'UiTM' || S.uni === 'UIAM' ? `Jadual ${S.uni} boleh dimuatkan terus daripada data awam universiti.` : 'Universiti ini tidak membuka data jadualnya kepada umum. Masukkan kelas anda sekali sahaja, dan semua ciri jadual tetap boleh digunakan.'}</p>
    </div>`;

  /* UIAM: kuliyyah + semester + kod kursus -> seksyen */
  function uiamHTML() {
    const u = uiam(), y = +sesiUiam().ses.slice(0, 4);
    const sesi = [y + 1, y, y - 1].flatMap(t => ['3', '2', '1'].map(n => [`${t}/${t + 1}`, n]));
    return `<form class="card" id="jdUiam" novalidate>
        <h3>Cari kursus UIAM</h3>
        <div class="form-grid">
          <div class="field"><label for="jdKuly">Kuliyyah yang menawarkan kursus</label><select id="jdKuly"><option value="">${ui.kuliyyah ? 'Pilih kuliyyah' : 'Memuatkan senarai kuliyyah'}</option>${(ui.kuliyyah || []).map(k => `<option value="${esc(k.id)}"${k.id === u.kuly ? ' selected' : ''}>${esc(k.text)}</option>`).join('')}</select></div>
          <div class="field"><label for="jdSesi">Semester</label><select id="jdSesi">${sesi.map(([s, n]) => `<option value="${s}|${n}"${s === u.ses && n === u.sem ? ' selected' : ''}>Semester ${n}, ${s}</option>`).join('')}</select></div>
          <div class="field"><label for="jdTahap">Peringkat</label><select id="jdTahap"><option value="UG">Ijazah pertama</option><option value="PG"${u.tahap === 'PG' ? ' selected' : ''}>Pascasiswazah</option></select></div>
          <div class="field"><label for="jdKod">Kod kursus</label><input id="jdKod" autocomplete="off" autocapitalize="characters" maxlength="10" placeholder="Cth. BICS 1301"></div>
          <button class="btn" type="submit" id="jdUiamGo">${icon('search')}Cari seksyen</button>
        </div>
        <p class="err" id="jdUiamErr" role="alert"></p>
        <ul class="jd-seksyen" id="jdSeksyen" aria-live="polite"></ul>
      </form>`;
  }

  /* Kemasukan sendiri: sah untuk mana-mana universiti */
  const manualHTML = buka => `<details class="card jd-manual"${buka ? ' open' : ''}>
      <summary>${buka ? 'Tambah kelas' : 'Tambah kelas sendiri'}</summary>
      <form id="jdManual" class="form-grid" novalidate autocomplete="off">
        <div class="field"><label for="jmKod">Kod atau nama subjek</label><input id="jmKod" maxlength="14" placeholder="Cth. SKF3013"></div>
        <div class="field"><label for="jmNama">Nama penuh (pilihan)</label><input id="jmNama" maxlength="60"></div>
        <div class="field"><label for="jmHari">Hari</label><select id="jmHari">${DAY.slice(1).map((d, i) => `<option value="${i + 1}">${d}</option>`).join('')}</select></div>
        <div class="field"><label for="jmMula">Mula</label><input id="jmMula" type="time" value="08:00"></div>
        <div class="field"><label for="jmTamat">Tamat</label><input id="jmTamat" type="time" value="10:00"></div>
        <div class="field"><label for="jmBilik">Bilik (pilihan)</label><input id="jmBilik" maxlength="40"></div>
        <button class="btn" type="submit">${icon('plus')}Tambah kelas</button>
      </form>
      <p class="err" id="jdManualErr" role="alert"></p>
    </details>`;
  const itemsHTML = () => `<div class="card">
      <h3>Kelas dalam jadual anda</h3>
      ${S.items.length ? `<ul class="jd-picks" id="jdItems">${S.items.map((it, i) => `<li class="jd-pick" style="--h:var(--jd${i % HUES})"><span class="jd-dot"></span><b>${esc(it.course)}</b><span class="jd-grp">${esc([it.group, it.slots.map(s => `${DAY3[s.d]} ${fmtShort(s.s)}-${fmtShort(s.e)}`).join(', ')].filter(Boolean).join(' · '))}</span><button class="icon-btn plain" data-${S.uni === 'UiTM' ? 'delitem' : 'del'}="${i}" aria-label="Buang ${esc(it.course)}">${icon('x')}</button></li>`).join('')}</ul>` : '<p class="muted small">Belum ada kelas. Tambah kelas pertama anda di atas.</p>'}
    </div>
    <div class="jd-build">
      <button class="btn" id="jdSiap"${S.items.length ? '' : ' disabled'}>${icon('calendar')}Lihat jadual saya</button>
      ${S.items.length ? '' : '<button class="link-btn" data-act="demo">Lihat contoh jadual dahulu</button>'}
    </div>`;

  function setupHTML() {
    const picks = S.picks;
    if (S.uni !== 'UiTM') return `<div class="jd-setup">${uniHTML()}${S.uni === 'UIAM' ? uiamHTML() : ''}${manualHTML(S.uni !== 'UIAM')}${itemsHTML()}</div>`;
    return `<div class="jd-setup">${uniHTML()}
      <form class="card jd-stu" id="jdStu" novalidate>
        <h3 aria-level="2">Cara paling cepat: No. Pelajar</h3>
        <p class="muted small">Masukkan No. Pelajar UiTM anda (10 digit). Jadual kelas anda dimuatkan terus daripada data jadual pelajar UiTM. Tiada kata laluan diperlukan.</p>
        <div class="inline-form">
          <input id="jdStuId" inputmode="numeric" autocomplete="off" maxlength="10" pattern="\\d{10}" placeholder="Cth. 2023123456" aria-label="No. Pelajar" value="${esc(S.student || '')}">
          <button class="btn" type="submit" id="jdStuGo">${icon('search')}Dapatkan jadual</button>
        </div>
        <p class="err" id="jdStuErr"></p>
      </form>
      <div class="jd-or"><span>atau bina sendiri ikut kampus, kursus dan kumpulan</span></div>
      <div class="card jd-step">
        <div class="jd-step-n">1</div>
        <div class="jd-step-b">
          <h3>Kampus anda</h3>
          <div class="form-grid jd-cf">
            <div class="field"><label for="jdCampus">Kampus</label><select id="jdCampus"><option value="">${ui.campuses ? 'Pilih kampus' : ui.down ? 'Senarai kampus tidak dapat dimuatkan' : 'Memuatkan senarai kampus'}</option>${(ui.campuses || []).map(c => `<option value="${esc(c.id)}"${c.id === S.campus ? ' selected' : ''}>${esc(c.text)}</option>`).join('')}</select></div>
            <div class="field${S.campus === 'B' ? '' : ' hidden'}" id="jdFacWrap"><label for="jdFac">Fakulti (Shah Alam)</label><select id="jdFac"><option value="">Pilih fakulti</option>${(ui.faculties || []).map(f => `<option value="${esc(f.id)}"${f.id === S.faculty ? ' selected' : ''}>${esc(f.id + ' · ' + f.text)}</option>`).join('')}</select></div>
          </div>
          <p class="err" id="jdCampErr"></p>
        </div>
      </div>

      <div class="card jd-step">
        <div class="jd-step-n">2</div>
        <div class="jd-step-b">
          <h3>Kursus dan kumpulan</h3>
          <p class="muted small">Salin teks jadual atau senarai kursus anda dari MyStudent, kemudian tampal di bawah. Kod kursus dan kumpulan dikesan sendiri.</p>
          <textarea id="jdPaste" rows="3" placeholder="Contoh: CSC584 ENTERPRISE PROGRAMMING CS2305A  ITS662 DATA MINING CS2305A"></textarea>
          <button class="btn sm ghost jd-mt" id="jdDetect">${icon('search')}Kesan kursus</button>
          <div class="jd-or"><span>atau tambah satu per satu</span></div>
          <form class="inline-form jd-add" id="jdAdd">
            <input id="jdCourse" list="jdCourseList" placeholder="Kod kursus" autocomplete="off" autocapitalize="characters" maxlength="8" aria-label="Kod kursus">
            <datalist id="jdCourseList"></datalist>
            <select id="jdGroup" aria-label="Kumpulan"><option value="">Kumpulan</option></select>
            <button class="btn ghost" type="submit">${icon('plus')}Tambah</button>
          </form>
          <p class="err" id="jdAddErr"></p>
          <ul class="jd-picks" id="jdPicks">${picks.map((p, i) => pickHTML(p, i)).join('')}</ul>
        </div>
      </div>

      <div class="jd-build">
        <button class="btn" id="jdBuild"${picks.length ? '' : ' disabled'}>${icon('calendar')}Bina jadual saya</button>
        ${S.items.length ? `<button class="btn ghost" data-act="cancel">Batal</button>` : `<button class="link-btn" data-act="demo">Lihat contoh jadual dahulu</button>`}
      </div>
      <p class="err" id="jdBuildErr"></p>

      ${manualHTML(false)}${S.items.some(it => it.manual) ? itemsHTML() : ''}
    </div>`;
  }
  const pickHTML = (p, i) => `<li class="jd-pick" style="--h:var(--jd${i % HUES})">
      <span class="jd-dot"></span><b>${esc(p.course)}</b>
      ${p.group ? `<span class="jd-grp">${esc(p.group)}</span>` : `<select class="jd-pick-g" data-i="${i}" aria-label="Pilih kumpulan ${esc(p.course)}"><option value="">Pilih kumpulan</option></select>`}
      <button class="icon-btn plain" data-del="${i}" aria-label="Buang ${esc(p.course)}">${icon('x')}</button>
    </li>`;

  function viewHTML() {
    const nx = nextClass(), cl = clashes(), all = slotsAll();
    const mins = all.reduce((a, s) => a + s.e - s.s, 0);
    const perDay = days().map(d => all.filter(s => s.d === d).reduce((a, s) => a + s.e - s.s, 0));
    const busiest = days()[perDay.indexOf(Math.max(...perDay))];
    return `
      <div class="jd-top">
        ${nx ? `<div class="jd-next" style="--h:var(--jd${nx.s.hue})">
          <div class="jd-next-k">${nx.live ? '<span class="jd-live"></span>Sedang berlangsung' : 'Kelas seterusnya'}</div>
          <div class="jd-next-c">${esc(nx.s.it.course)}</div>
          <div class="jd-next-n">${esc(nice(nx.s.it.name) || nx.s.it.group)}</div>
          <div class="jd-next-row">
            <span>${icon('clock')}${DAY[nx.s.d]}, ${fmt(nx.s.s)} hingga ${fmt(nx.s.e)}</span>
            ${nx.s.room ? `<span>${icon('pin')}${esc(nx.s.room)}</span>` : ''}
          </div>
          <div class="jd-next-t num">${nx.live ? `Tamat dalam ${dur(nx.left)}` : `Bermula dalam ${until(nx.in)}`}</div>
        </div>` : ''}
        <div class="stat-row jd-stats">
          <div class="stat"><div class="v">${S.items.length}</div><div class="k">kursus</div></div>
          <div class="stat"><div class="v">${Math.round(mins / 6) / 10}</div><div class="k">jam kelas seminggu</div></div>
          <div class="stat"><div class="v">${busiest ? DAY3[busiest] : '-'}</div><div class="k">hari paling padat</div></div>
        </div>
      </div>
      ${cl.size ? `<div class="jd-clash">${icon('alert')}<span><b>Kelas bertindih.</b> ${cl.courses.map(esc).join(', ')} bertembung masa. Tukar kumpulan dalam Urus kursus.</span></div>` : ''}
      <div class="row-between jd-bar">
        <div class="segmented" role="tablist" aria-label="Paparan jadual">
          <button class="seg${ui.mode === 'minggu' ? ' active' : ''}" data-mode="minggu" role="tab" aria-selected="${ui.mode === 'minggu'}">Minggu</button>
          <button class="seg${ui.mode === 'hari' ? ' active' : ''}" data-mode="hari" role="tab" aria-selected="${ui.mode === 'hari'}">Hari</button>
        </div>
        <div class="jd-acts">
          ${(S.uni === 'UiTM' && S.picks.length) || S.uni === 'UIAM' ? `<button class="icon-btn" data-act="refresh" aria-label="Kemas kini jadual" title="Kemas kini jadual">${icon('refresh')}</button>` : ''}
          <button class="icon-btn" data-act="ics" aria-label="Simpan ke kalendar telefon" title="Simpan ke kalendar">${icon('calendar')}</button>
        </div>
      </div>
      ${ui.mode === 'minggu' ? weekHTML(cl) : dayHTML(cl)}
      <div class="jd-legend">${S.items.map((it, i) => `<div class="jd-lg" style="--h:var(--jd${i % HUES})">
        <span class="jd-dot"></span>
        <div><b>${esc(it.course)}</b> <span class="muted">${esc(it.group)}</span><div class="small muted">${esc(nice(it.name))}</div></div>
        <span class="small muted num">${dur(it.slots.reduce((a, s) => a + s.e - s.s, 0))}</span>
      </div>`).join('')}</div>
      ${S.updated && !S.demo ? `<p class="source">${S.lama ? 'Laman jadual UiTM lambat menjawab. Ini salinan yang disimpan pada' : 'Dikemas kini'} ${new Date(S.updated).toLocaleString('ms-MY', { dateStyle: 'medium', timeStyle: 'short' })}${S.lama ? '. Muat semula kemudian untuk jadual terkini.' : ''}</p>` : ''}
      <div class="card jd-save">
        <h3>Simpan dan kongsi jadual</h3>
        <div class="jd-save-g">
          <button data-act="jpg"><span class="sc-ico">${icon('download')}</span><b>Gambar JPG</b><small>Seminggu penuh, guna satu semester</small></button>
          <button data-act="pdf"><span class="sc-ico">${icon('file')}</span><b>PDF</b><small>Seminggu dalam A4 melintang</small></button>
          <button data-act="wall"><span class="sc-ico">${icon('phone')}</span><b>Skrin kunci</b><small>Satu wallpaper untuk seminggu</small></button>
          <button data-act="home"><span class="sc-ico">${icon('home')}</span><b>Skrin utama</b><small>Ikon terus ke jadual</small></button>
          <button data-act="ics"><span class="sc-ico">${icon('calendar')}</span><b>Kalendar</b><small>Dengan peringatan kelas</small></button>
          <button data-act="print"><span class="sc-ico">${icon('printer')}</span><b>Cetak</b><small>Grid minggu</small></button>
        </div>
      </div>`;
  }

  function weekHTML(cl) {
    const ds = days(), all = slotsAll(), n = nowMY();
    const lo = Math.min(8 * 60, ...all.map(s => Math.floor(s.s / 60) * 60));
    const hi = Math.max(17 * 60, ...all.map(s => Math.ceil(s.e / 60) * 60));
    const H = 56, px = m => (m - lo) / 60 * H;
    const hours = []; for (let m = lo; m < hi; m += 60) hours.push(m);
    const col = d => {
      const ss = all.filter(s => s.d === d).sort((a, b) => a.s - b.s);
      // Lorong untuk kelas bertindih supaya kedua-duanya kelihatan; lebar dikira bagi setiap kelompok bertindih sahaja
      let cluster = [], lanes = [], end = -1;
      const close = () => { for (const c of cluster) c.n = lanes.length; cluster = []; lanes = []; };
      for (const s of ss) {
        if (s.s >= end) close();
        let l = lanes.findIndex(e => e <= s.s); if (l < 0) { l = lanes.length; lanes.push(0); }
        lanes[l] = s.e; s.lane = l; cluster.push(s); end = Math.max(end, s.e);
      }
      close();
      return ss.map(s => { const w = 100 / s.n; return `<button class="jd-blk${cl.has(s) ? ' clash' : ''}${s.e - s.s < 75 ? ' short' : ''}" style="--h:var(--jd${s.hue});top:${px(s.s)}px;height:${px(s.e) - px(s.s) - 3}px;left:calc(${s.lane * w}% + 3px);width:calc(${w}% - 6px)" data-slot="${S.items.indexOf(s.it)}:${s.d}:${s.s}">
        <b>${esc(s.it.course)}</b><span class="num">${fmtShort(s.s)} - ${fmtShort(s.e)}</span>${s.room ? `<span class="rm">${esc(s.room)}</span>` : ''}
      </button>`; }).join('');
    };
    return `<div class="jd-week card flush" style="--cols:${ds.length}">
      <div class="jd-wh"><span></span>${ds.map(d => `<span class="${d === n.d ? 'today' : ''}">${DAY3[d]}<i>${DAY[d]}</i></span>`).join('')}</div>
      <div class="jd-wb" style="height:${px(hi)}px">
        <div class="jd-hours">${hours.map(m => `<span style="top:${px(m)}px">${fmtShort(m)} ${m < 720 ? 'pg' : m < 840 ? 'tgh' : m < 1140 ? 'ptg' : 'mlm'}</span>`).join('')}</div>
        ${ds.map(d => `<div class="jd-col${d === n.d ? ' today' : ''}">${hours.map(m => `<i style="top:${px(m)}px"></i>`).join('')}${d === n.d && n.m > lo && n.m < hi ? `<div class="jd-now" style="top:${px(n.m)}px"></div>` : ''}${col(d)}</div>`).join('')}
      </div>
    </div>`;
  }

  function dayHTML(cl) {
    const ds = days(), all = slotsAll(), n = nowMY();
    if (!ds.includes(ui.day)) ui.day = ds.includes(n.d) ? n.d : ds[0];
    const ss = all.filter(s => s.d === ui.day).sort((a, b) => a.s - b.s);
    let html = '', prev = null;
    for (const s of ss) {
      if (prev && s.s - prev.e >= 30) html += `<li class="jd-gap"><span>Rehat ${dur(s.s - prev.e)}</span></li>`;
      const live = ui.day === n.d && s.s <= n.m && n.m < s.e, done = ui.day === n.d && n.m >= s.e;
      html += `<li class="jd-item${cl.has(s) ? ' clash' : ''}${live ? ' live' : ''}${done ? ' done' : ''}" style="--h:var(--jd${s.hue})">
        <div class="jd-it-t num"><b>${fmtShort(s.s)}</b><span>${fmtShort(s.e)}</span></div>
        <div class="jd-it-c">
          <div class="jd-it-top"><b>${esc(s.it.course)}</b>${s.it.group ? `<span class="jd-grp">${esc(s.it.group)}</span>` : ''}${live ? '<span class="jd-tag">Sekarang</span>' : ''}${cl.has(s) ? '<span class="jd-tag bad">Bertindih</span>' : ''}</div>
          ${s.it.name ? `<div class="jd-it-n">${esc(nice(s.it.name))}</div>` : ''}
          <div class="jd-it-m">${icon('clock')}${fmt(s.s)} hingga ${fmt(s.e)} · ${dur(s.e - s.s)}${s.room ? `<span>${icon('pin')}${esc(s.room)}</span>` : ''}</div>
        </div>
      </li>`;
      prev = s;
    }
    return `<div class="chips jd-days" role="tablist" aria-label="Hari">${ds.map(d => {
      const c = all.filter(s => s.d === d).length;
      return `<button class="chip${d === ui.day ? ' active' : ''}${d === n.d ? ' today' : ''}" data-day="${d}" role="tab" aria-selected="${d === ui.day}">${DAY[d]}<span class="done-n">${c || ''}</span></button>`;
    }).join('')}</div>
    ${ss.length ? `<ol class="jd-list">${html}</ol>` : `<div class="card jd-free">${icon('sun')}<div><b>Tiada kelas pada hari ${DAY[ui.day]}</b><div class="muted small">Masa untuk ulang kaji atau rehat.</div></div></div>`}`;
  }

  /* ---------- Tindakan ---------- */
  function bindView() {
    root.onclick = e => {
      const b = e.target.closest('[data-mode],[data-day],[data-act],[data-slot]');
      if (!b) return;
      if (b.dataset.mode) { ui.mode = b.dataset.mode; store.set('jadual_mode', ui.mode); render(); }
      else if (b.dataset.day) { ui.day = +b.dataset.day; render(); }
      else if (b.dataset.slot) {
        const [i, d, st] = b.dataset.slot.split(':').map(Number), it = S.items[i], sl = it.slots.find(x => x.d === d && x.s === st);
        toast(`${it.course}${it.name ? ' ' + nice(it.name) : ''} · ${DAY[d]} ${fmt(sl.s)} hingga ${fmt(sl.e)}${sl.room ? ' · ' + sl.room : ''}`, 4000);
      }
      else act(b.dataset.act, b);
    };
  }
  async function act(a, b) {
    if (a === 'edit') { mulaUrus(); }
    else if (a === 'refresh') {
      if (S.demo) { toast('Jadual contoh tidak dikemas kini.'); return; }
      b.disabled = true; b.innerHTML = '<span class="spinner"></span>';
      try { await (S.uni === 'UIAM' ? segarUiam() : build()); toast(S.lama ? 'UiTM lambat menjawab. Salinan terakhir dipaparkan.' : 'Jadual dikemas kini'); } catch (err) { toast(err.message, 4000); render(); }
    }
    else if (a === 'ics') ics();
    else if (a === 'print') printTable();
    else if (a === 'jpg' || a === 'pdf') exportImage(a, b);
    else if (a === 'wall') { if (window.SkrinKunci) SkrinKunci.open(); }
    else if (a === 'home') addHome();
  }

  /** Buka borang urus; jadual contoh tidak dibawa masuk sebagai kelas sendiri */
  function mulaUrus() {
    if (S.demo) S = Object.assign(blank(), { uni: S.uni });
    ui.editing = true; render(); loadCampuses();
  }
  async function loadCampuses() {
    if (S.uni === 'UIAM') {
      try { if (!ui.kuliyyah) { ui.kuliyyah = await api('/uiam/kuliyyah'); if (ui.editing && S.uni === 'UIAM') render(); } }
      catch (err) { const el = $('#jdUiamErr'); if (el) { el.textContent = ''; el.append(err.message, ' Anda masih boleh menambah kelas sendiri di bawah.'); } }
      return;
    }
    if (S.uni !== 'UiTM') return;
    try {
      if (!ui.campuses) { ui.campuses = await api('/campuses'); refreshSelects(); }
      if (S.campus === 'B' && !ui.faculties) { ui.faculties = await api('/faculties'); refreshSelects(); }
      if (S.campus) loadCourses();
    } catch (err) {
      const el = $('#jdCampErr'); if (el) { el.textContent = ''; el.append(err.message, ui.down ? '' : ' Anda masih boleh melihat jadual contoh di bawah.'); }
      const o = $('#jdCampus option[value=""]'); if (o && !ui.campuses) o.textContent = 'Senarai kampus tidak dapat dimuatkan';
    }
  }
  function refreshSelects() {
    if (!ui.editing) return;
    const keep = { paste: $('#jdPaste')?.value || '', course: $('#jdCourse')?.value || '' };
    render();
    $('#jdPaste').value = keep.paste; $('#jdCourse').value = keep.course;
  }
  const ckey = () => S.campus + ':' + (S.faculty || '');
  async function loadCourses() {
    if (!S.campus || (S.campus === 'B' && !S.faculty)) return;
    const k = ckey();
    try {
      if (!ui.courses[k]) ui.courses[k] = await api('/courses' + q({ campus: S.campus, faculty: S.faculty }));
      const dl = $('#jdCourseList');
      if (dl && k === ckey()) dl.innerHTML = ui.courses[k].map(c => `<option value="${esc(c.code)}">${esc(c.name)}</option>`).join('');
      S.picks.forEach((p, i) => { if (!p.group) fillGroupSelect($(`.jd-pick-g[data-i="${i}"]`), p.course); });
    } catch (err) { const el = $('#jdAddErr'); if (el) el.textContent = err.message; }
  }
  async function groupsOf(course) {
    const k = ckey() + ':' + course;
    if (!ui.groups[k]) ui.groups[k] = await api('/groups' + q({ campus: S.campus, faculty: S.faculty, course }));
    return ui.groups[k];
  }
  const groupLabel = g => `${g.group} · ${g.slots.map(s => `${DAY3[s.d]} ${fmtShort(s.s)}-${fmtShort(s.e)}`).join(', ') || 'tiada masa'}`;
  async function fillGroupSelect(sel, course) {
    if (!sel) return;
    sel.innerHTML = '<option value="">Memuatkan kumpulan</option>';
    try {
      const gs = await groupsOf(course);
      sel.innerHTML = `<option value="">${gs.length ? 'Pilih kumpulan' : 'Tiada kumpulan dijumpai'}</option>` + gs.map(g => `<option value="${esc(g.group)}">${esc(groupLabel(g))}</option>`).join('');
    } catch (err) { sel.innerHTML = `<option value="">${esc(err.message)}</option>`; }
  }

  /* Setiap kali kelas berubah: nama universiti dan sesi dipaparkan pada jadual dan eksport */
  function simpanItems() {
    // UiTM: kelas yang ditambah sendiri tidak mengubah kampus, sesi atau tarikh kemas kini data UiTM
    if (S.uni === 'UiTM') { S.campusName = S.campusName || 'Jadual saya'; S.demo = false; save(); return; }
    const u = S.uni === 'UIAM' ? uiam() : null;
    Object.assign(S, { campusName: S.uni === UNI_LAIN ? 'Jadual saya' : S.uni, label: u ? `Semester ${u.sem}, ${u.ses}` : '', session: '', updated: Date.now(), lama: false, demo: false });
    save();
  }
  const cariUiam = (u, course) => api('/uiam/kumpulan' + q({ kuly: u.kuly, course: course.replace(/\s/g, ''), sem: u.sem, ses: u.ses, tahap: u.tahap }));
  async function segarUiam() {
    const u = uiam(), hilang = [];
    await Promise.all(S.items.filter(it => it.kuly).map(async it => {
      const g = (await cariUiam({ ...u, kuly: it.kuly, tahap: it.tahap }, it.course)).find(x => x.group === it.group);
      if (g && g.slots.length) Object.assign(it, { name: g.name, slots: g.slots }); else hilang.push(it.course);
    }));
    simpanItems(); render();
    if (hilang.length) toast(`Seksyen tidak lagi dijumpai: ${hilang.join(', ')}`, 5000);
  }
  function bindLain() {
    root.onchange = null;
    root.onclick = e => {
      const del = e.target.closest('[data-del]');
      if (del) { S.items.splice(+del.dataset.del, 1); simpanItems(); render(); return; }
      const sek = e.target.closest('[data-seksyen]');
      if (sek) {
        const g = ui.seksyen.list[+sek.dataset.seksyen], u = uiam();
        S.items = S.items.filter(it => it.course !== ui.seksyen.course);
        S.items.push({ course: ui.seksyen.course, name: g.name, group: g.group, slots: g.slots, kuly: u.kuly, tahap: u.tahap });
        simpanItems(); render(); toast(`${ui.seksyen.course} ditambah`);
        return;
      }
      if (e.target.closest('#jdSiap')) { ui.editing = false; render(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
      const b = e.target.closest('[data-act="demo"]');
      if (b) demo();
    };
    bindManual();
    if (S.uni !== 'UIAM') return;
    const u = uiam(), baca = () => { [u.ses, u.sem] = $('#jdSesi').value.split('|'); u.kuly = $('#jdKuly').value; u.tahap = $('#jdTahap').value; save(); };
    ['jdKuly', 'jdSesi', 'jdTahap'].forEach(id => { $('#' + id).onchange = baca; });
    $('#jdUiam').onsubmit = async e => {
      e.preventDefault(); baca();
      const kod = $('#jdKod').value.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^([A-Z]+)/, '$1 '), err = $('#jdUiamErr'), out = $('#jdSeksyen'), go = $('#jdUiamGo');
      err.textContent = ''; out.innerHTML = '';
      if (!u.kuly) { err.textContent = 'Pilih kuliyyah dahulu.'; return; }
      if (!/^[A-Z]{2,5} \d{3,4}[A-Z]?$/.test(kod)) { err.textContent = 'Masukkan kod kursus yang sah, cth. BICS 1301.'; return; }
      go.disabled = true;
      try {
        const list = await cariUiam(u, kod);
        ui.seksyen = { course: kod, list };
        if (out.isConnected) out.innerHTML = list.map((g, i) => `<li><button type="button" class="jd-sek" data-seksyen="${i}"${g.slots.length ? '' : ' disabled'}><b>${esc(g.group)}</b><span>${esc(g.slots.map(s => `${DAY3[s.d]} ${fmtShort(s.s)}-${fmtShort(s.e)}`).join(', ') || 'Masa belum ditetapkan')}</span><small>${esc(g.slots[0] ? g.slots[0].room : '')}</small></button></li>`).join('');
      } catch (x) { err.textContent = x.message; }
      go.disabled = false;
    };
  }

  function bindManual() {
    $('#jdManual').onsubmit = e => {
      e.preventDefault();
      const v = id => $('#' + id).value.trim(), min = t => { const m = t.match(/^(\d\d):(\d\d)$/); return m ? +m[1] * 60 + +m[2] : null; };
      const course = v('jmKod'), s = min(v('jmMula')), en = min(v('jmTamat')), d = +v('jmHari'), err = $('#jdManualErr');
      if (!course) { err.textContent = 'Masukkan kod atau nama subjek.'; return; }
      if (s == null || en == null || en <= s) { err.textContent = 'Masa tamat mesti selepas masa mula.'; return; }
      let it = S.items.find(x => x.course.toLowerCase() === course.toLowerCase());
      if (it && it.slots.some(x => x.d === d && x.s === s)) { err.textContent = 'Kelas ini sudah ada dalam jadual.'; return; }
      if (!it) { it = { course, name: '', group: '', slots: [], manual: true }; S.items.push(it); }
      if (v('jmNama')) it.name = v('jmNama');
      it.slots.push({ d, s, e: en, room: v('jmBilik'), mode: '' });
      it.slots.sort((a, b) => a.d - b.d || a.s - b.s);
      const buka = $('.jd-manual').open;
      simpanItems(); render(); $('.jd-manual').open = buka; $('#jmKod').focus();
      toast(`${course} ditambah pada hari ${DAY[d]}`);
    };
  }

  function bindSetup() {
    $('#jdUni').onchange = e => {
      const baru = e.target.value;
      if (S.items.length && !S.demo && !confirm('Tukar universiti akan mengosongkan jadual sekarang. Teruskan?')) { e.target.value = S.uni; return; }
      S = Object.assign(blank(), { uni: baru }); save(); render(); loadCampuses();
    };
    if (S.uni !== 'UiTM') return bindLain();
    bindManual();
    $('#jdStu').onsubmit = async e => {
      e.preventDefault();
      const id = $('#jdStuId').value.replace(/\D/g, ''), err = $('#jdStuErr'), go = $('#jdStuGo');
      err.textContent = '';
      if (!/^\d{10}$/.test(id)) { err.textContent = 'No. Pelajar UiTM mempunyai 10 digit, cth. 2023123456.'; return; }
      go.disabled = true; go.innerHTML = '<span class="spinner"></span> Memuatkan';
      try {
        const d = await api('/pelajar' + q({ id }));
        const sendiri = S.demo ? [] : S.items.filter(it => it.manual && !d.items.some(x => x.course === it.course.toUpperCase()));
        Object.assign(S, { student: id, items: d.items.concat(sendiri), picks: d.items.map(i => ({ course: i.course, group: i.group })), campusName: 'Jadual peribadi', label: 'Mengikut No. Pelajar', session: '', updated: Date.now(), lama: false, demo: false });
        save(); ui.editing = false; render();
        toast(`${d.items.length} kursus dimuatkan`);
      } catch (x) { err.textContent = x.message; go.disabled = false; go.innerHTML = `${icon('search')}Dapatkan jadual`; }
    };
    root.onclick = e => {
      const del = e.target.closest('[data-del]');
      if (del) { S.picks.splice(+del.dataset.del, 1); save(); refreshSelects(); return; }
      const buang = e.target.closest('[data-delitem]');
      if (buang) {
        const [it] = S.items.splice(+buang.dataset.delitem, 1);
        S.picks = S.picks.filter(p => p.course !== it.course); save(); refreshSelects(); return;
      }
      if (e.target.closest('#jdSiap')) { ui.editing = false; render(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'cancel') { ui.editing = false; render(); }
      if (b.dataset.act === 'demo') demo();
    };
    $('#jdCampus').onchange = e => {
      S.campus = e.target.value; S.campusName = e.target.selectedOptions[0]?.textContent || ''; S.faculty = '';
      save(); $('#jdFacWrap').classList.toggle('hidden', S.campus !== 'B');
      if (S.campus === 'B' && !ui.faculties) loadCampuses(); else loadCourses();
    };
    $('#jdFac').onchange = e => { S.faculty = e.target.value; save(); loadCourses(); };
    $('#jdDetect').onclick = () => {
      const found = parsePaste($('#jdPaste').value);
      if (!found.length) { $('#jdAddErr').textContent = 'Tiada kod kursus dikesan. Kod kursus UiTM berbentuk tiga huruf dan tiga nombor, cth. CSC584.'; return; }
      for (const f of found) { const i = S.picks.findIndex(p => p.course === f.course); if (i < 0) S.picks.push(f); else if (f.group) S.picks[i].group = f.group; }
      save(); $('#jdPaste').value = ''; refreshSelects(); loadCourses();
      toast(`${found.length} kursus dikesan`);
    };
    const courseIn = $('#jdCourse'), groupSel = $('#jdGroup');
    let t;
    courseIn.oninput = () => {
      courseIn.value = courseIn.value.toUpperCase().replace(/\s/g, '');
      clearTimeout(t);
      if (RE_COURSE.test(courseIn.value) && S.campus) t = setTimeout(() => fillGroupSelect(groupSel, courseIn.value), 250);
    };
    $('#jdAdd').onsubmit = e => {
      e.preventDefault();
      const course = courseIn.value.trim().toUpperCase(), group = groupSel.value;
      const err = $('#jdAddErr');
      if (!RE_COURSE.test(course)) { err.textContent = 'Masukkan kod kursus yang sah, cth. CSC584.'; return; }
      if (S.picks.some(p => p.course === course)) { err.textContent = `${course} sudah ada dalam senarai.`; return; }
      S.picks.push({ course, group }); save(); refreshSelects(); loadCourses();
    };
    root.onchange = e => {
      const sel = e.target.closest('.jd-pick-g');
      if (sel && sel.value) { S.picks[+sel.dataset.i].group = sel.value; save(); refreshSelects(); }
    };
    $('#jdBuild').onclick = async () => {
      const err = $('#jdBuildErr'), btn = $('#jdBuild');
      if (!S.campus) { err.textContent = 'Pilih kampus dahulu.'; return; }
      if (S.campus === 'B' && !S.faculty) { err.textContent = 'Pilih fakulti untuk kampus Shah Alam.'; return; }
      const noGroup = S.picks.filter(p => !p.group).map(p => p.course);
      if (noGroup.length) { err.textContent = `Pilih kumpulan untuk ${noGroup.join(', ')}.`; return; }
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Membina jadual';
      try { await build(); ui.editing = false; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      catch (e2) { err.textContent = e2.message; btn.disabled = false; btn.innerHTML = icon('calendar') + 'Bina jadual saya'; }
    };
  }

  async function build() {
    const info = {}, d = await api('/timetable' + q({ campus: S.campus, faculty: S.faculty, pick: S.picks.map(p => p.course + '.' + p.group).join(',') }), info);
    if (!d.items.length) throw new Error('Tiada kelas dijumpai untuk kursus dan kumpulan ini. Semak semula kod kumpulan.');
    // Kelas yang ditambah sendiri dikekalkan apabila data UiTM dimuatkan semula
    const sendiri = S.demo ? [] : S.items.filter(it => it.manual && !d.items.some(x => x.course === it.course.toUpperCase()));
    Object.assign(S, { items: d.items.concat(sendiri), session: d.session || '', label: d.label ? 'Sesi ' + d.label : '', updated: info.lama || Date.now(), lama: !!info.lama, demo: false });
    save(); render();
    if (d.missing && d.missing.length) toast(`Tidak dijumpai: ${d.missing.map(m => m.course + ' ' + m.group).join(', ')}`, 5000);
  }

  function demo() {
    const uni = S.uni;
    const sl = (d, s, e, room) => ({ d, s: s * 60, e: e * 60, room });
    S = Object.assign(blank(), {
      uni, campusName: 'Contoh jadual', label: '', demo: true,
      items: [
        { course: 'CSC584', name: 'Enterprise Programming', group: 'CS2305A', slots: [sl(1, 8, 10, 'BK 1'), sl(3, 14, 16, 'Makmal Komputer 6')] },
        { course: 'ITS662', name: 'Data Mining', group: 'CS2305A', slots: [sl(1, 11, 13, 'DK 3'), sl(4, 9, 11, 'Makmal Komputer 2')] },
        { course: 'CSC577', name: 'Software Engineering Project', group: 'CS2305A', slots: [sl(2, 10, 12, 'BK 4'), sl(5, 8.5, 10.5, 'BK 4')] },
        { course: 'ISP550', name: 'Information Systems Security', group: 'CS2305A', slots: [sl(2, 14, 16, 'DK 1')] },
        { course: 'CTU554', name: 'Values and Civilisation', group: 'CS2305A', slots: [sl(3, 8, 10, 'DKP 2')] },
        { course: 'ELC650', name: 'English for Professional Interaction', group: 'CS2305A', slots: [sl(4, 14, 16, 'BK 7')] }
      ]
    });
    S.picks = S.items.map(i => ({ course: i.course, group: i.group }));
    ui.editing = false; render();
  }

  /* Fail kalendar .ics: setiap kelas berulang mingguan selama 14 minggu */
  function ics() {
    const pad = n => String(n).padStart(2, '0');
    // Tarikh hari ini mengikut waktu Malaysia (UTC+8); tarikh UTC masih semalam antara 12:00 tengah malam dan 8:00 pagi
    const n = nowMY(), today = new Date(Date.now() + 8 * 3600e3);
    const stamp = d => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
    const escI = s => String(s).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ar-Rushd//Jadual Kelas//MS', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:Jadual kelas${S.uni === UNI_LAIN ? '' : ' ' + S.uni}`];
    slotsAll().forEach((s, i) => {
      // Tarikh kejadian pertama: minggu ini (atau minggu depan jika sudah lepas), waktu Malaysia UTC+8
      let add = (s.d - n.d + 7) % 7; if (add === 0 && s.e <= n.m) add = 7;
      const base = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + add));
      const start = new Date(base.getTime() + (s.s - 480) * 60000), end = new Date(base.getTime() + (s.e - 480) * 60000);
      lines.push('BEGIN:VEVENT', `UID:bl-${S.session || 'jadual'}-${i}-${s.it.course}@bijaklabur.my`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
        'RRULE:FREQ=WEEKLY;COUNT=14', `SUMMARY:${escI(s.it.course + (s.it.name ? ' ' + nice(s.it.name) : ''))}`, `LOCATION:${escI(s.room || '')}`,
        `DESCRIPTION:${escI((s.it.group ? (/^Seksyen/.test(s.it.group) ? '' : 'Kumpulan ') + s.it.group + '. ' : '') + 'Daripada Ar-Rushd.')}`, 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', `DESCRIPTION:${escI(s.it.course)}`, 'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const file = new File([blob], fail() + '.ics', { type: 'text/calendar' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Jadual kelas' }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Fail kalendar dimuat turun. Buka untuk menambah ke kalendar telefon.', 4000);
  }

  function printTable() {
    const prevMode = ui.mode; ui.mode = 'minggu'; render();
    document.body.classList.add('jd-printing');
    const done = () => { document.body.classList.remove('jd-printing'); ui.mode = prevMode; render(); removeEventListener('afterprint', done); };
    addEventListener('afterprint', done);
    setTimeout(() => print(), 60);
  }

  /* ---------- Eksport gambar dan PDF seminggu (dilukis oleh js/jadual-poster.js) ---------- */
  const PAL = {
    light: ['#0b7a5c', '#2f62d1', '#b4581f', '#7a4bd0', '#b8326a', '#0d7fa0', '#8a6a00', '#4f6b2a'],
    dark: ['#4fcfa4', '#7ea6ff', '#f0a066', '#b597ff', '#f586b4', '#5ccbea', '#e3c45a', '#a7cf72']
  };

  /** PDF satu halaman A4 melintang yang membungkus gambar JPEG (DCTDecode) */
  function jpegToPdf(bytes, iw, ih) {
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0;
    const put = p => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
    const PW = 842, PH = 595, sc = Math.min(PW / iw, PH / ih), dw = iw * sc, dh = ih * sc;
    const content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${((PW - dw) / 2).toFixed(2)} ${((PH - dh) / 2).toFixed(2)} cm /Im0 Do Q`;
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => put('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
    obj(4, () => { put(`<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); put(bytes); put('\nendstream'); });
    obj(5, () => put(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(6, () => put(`<< /Title (Jadual kelas${S.uni === UNI_LAIN ? '' : ' ' + S.uni}) /Producer (Ar-Rushd) >>`));
    const xref = len;
    put(`xref\n0 7\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function saveBlob(blob, name, msg) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Jadual kelas' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(msg, 4000);
  }

  async function exportImage(kind, btn) {
    btn.disabled = true;
    try {
      await JadualPoster.fon();
      const c = JadualPoster.a4(Jadual.kunci());
      const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
      if (kind === 'pdf') await saveBlob(jpegToPdf(new Uint8Array(await jpg.arrayBuffer()), c.width, c.height), fail() + '.pdf', 'PDF dimuat turun.');
      else await saveBlob(jpg, fail() + '.jpg', 'Gambar jadual dimuat turun.');
    } catch (e) { toast('Gagal menyimpan: ' + e.message, 4000); }
    btn.disabled = false;
  }

  async function addHome() {
    if (Native) { toast('Dalam app, tekan lama ikon Ar-Rushd di skrin utama dan pilih Jadual kelas.', 5000); return; }
    if (window.installApp && await window.installApp()) return;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    toast(matchMedia('(display-mode: standalone)').matches || navigator.standalone
      ? 'Ar-Rushd sudah ada di skrin utama. Tekan lama ikonnya dan pilih Jadual kelas untuk terus ke jadual.'
      : ios ? 'Di Safari, tekan butang Kongsi, kemudian Add to Home Screen. Jadual anda terbuka tanpa talian.'
        : 'Di Chrome, tekan menu ⋮, kemudian Add to Home screen atau Install app.', 6000);
  }

  /* Kad di halaman utama */
  function homeCard() {
    const el = $('#homeJadual');
    if (!el) return;
    const nx = S.items.length ? nextClass() : null;
    el.textContent = nx ? `${nx.live ? 'Sekarang' : DAY3[nx.s.d] + ' ' + fmt(nx.s.s)}: ${nx.s.it.course}${nx.s.room ? ' di ' + nx.s.room : ''}` : 'UiTM, UIAM dan universiti lain';
  }

  let tick;
  document.addEventListener('viewchange', e => {
    clearInterval(tick);
    if (e.detail === 'jadual') {
      render(); if (ui.editing) loadCampuses();
      tick = setInterval(() => { if (!ui.editing && !document.hidden) render(); }, 60000);
    } else homeCard();
  });
  homeCard();
  // Data jadual untuk Studio Skrin Kunci (js/skrin-kunci.js)
  window.Jadual = {
    parsePaste, render,
    kunci: () => ({ S, slots: slotsAll(), days: days(), clash: clashes(), nice, fmt, fmtShort, DAY, DAY3, PAL, saveBlob })
  };
})();
