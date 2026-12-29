/* Ar-Rushd: alat pelajar (PNGK, muka depan tugasan, bandingkan draf) */
(function () {
  const { numIn, field, persist } = ProTools.kit;

  /* ---------- 1. Kalkulator PNGK ---------- */
  const GRADES = [['A+', 4], ['A', 4], ['A-', 3.67], ['B+', 3.33], ['B', 3], ['B-', 2.67], ['C+', 2.33], ['C', 2], ['C-', 1.67], ['D+', 1.33], ['D', 1], ['E', 0], ['F', 0]];
  const GP = Object.fromEntries(GRADES);
  let sems = store.get('cgpa', null) || [{ name: 'Semester 1', c: [{ k: '', cr: 3, g: 'A' }] }];
  const gpaOf = cs => { const cr = cs.reduce((a, c) => a + (+c.cr || 0), 0); return cr ? cs.reduce((a, c) => a + (+c.cr || 0) * GP[c.g], 0) / cr : null; };
  ProTools.add('pngk', {
    name: 'Kalkulator PNGK', plan: 'pelajar', icon: 'cap', desc: 'PNG semester, PNGK dan sasaran',
    html: `<div class="stat-row" id="cgStats"></div><div id="cgSems"></div>
    <button class="btn ghost" type="button" id="cgAddSem">${icon('plus')}Tambah semester</button>
    <div class="card" style="margin-top:14px"><h3>PNGK sasaran</h3><form id="cgTargetForm" class="form-grid">
      ${field('cgTarget', 'PNGK sasaran', 'type="number" step="0.01" min="0" max="4" inputmode="decimal"')}${field('cgNext', 'Jam kredit semester depan', 'type="number" step="1" min="1" inputmode="numeric"')}
    </form><div id="cgNeed" aria-live="polite"></div></div>
    <p class="source">Skala 4.00 yang biasa digunakan di universiti awam Malaysia. Semak buku panduan akademik universiti anda kerana nilai gred boleh berbeza sedikit.</p>`,
    init() {
      const save = () => store.set('cgpa', sems);
      const render = () => {
        $('#cgSems').innerHTML = sems.map((s, si) => {
          const g = gpaOf(s.c);
          return `<div class="card sem" data-si="${si}"><div class="row-between"><input class="sem-name" value="${esc(s.name)}" aria-label="Nama semester" data-f="name">
            <span class="sem-gpa num">${g == null ? '–' : 'PNG ' + g.toFixed(2)}</span><button class="icon-btn plain" data-delsem="${si}" aria-label="Buang semester">${icon('x')}</button></div>
            ${s.c.map((c, ci) => `<div class="course" data-ci="${ci}"><input placeholder="Kod / nama kursus" value="${esc(c.k)}" data-f="k" aria-label="Kursus">
              <select data-f="cr" aria-label="Jam kredit">${Array.from({ length: 12 }, (_, i) => i + 1).map(n => `<option ${+c.cr === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
              <select data-f="g" aria-label="Gred">${GRADES.map(([gr]) => `<option ${c.g === gr ? 'selected' : ''}>${gr}</option>`).join('')}</select>
              <button class="icon-btn plain" data-delc="${ci}" aria-label="Buang kursus">${icon('x')}</button></div>`).join('')}
            <button class="link-btn" data-addc="${si}" type="button">+ Tambah kursus</button></div>`;
        }).join('');
        stats();
      };
      const stats = () => {
        const all = sems.flatMap(s => s.c), cg = gpaOf(all), cr = all.reduce((a, c) => a + (+c.cr || 0), 0);
        $$('#cgSems .sem').forEach((el, i) => { const g = gpaOf(sems[i].c); el.querySelector('.sem-gpa').textContent = g == null ? '–' : 'PNG ' + g.toFixed(2); });
        $('#cgStats').innerHTML = `<div class="stat"><div class="v num">${cg == null ? '–' : cg.toFixed(2)}</div><div class="k">PNGK</div></div><div class="stat"><div class="v num">${cr}</div><div class="k">Jumlah jam kredit</div></div><div class="stat"><div class="v num">${sems.length}</div><div class="k">Semester</div></div>`;
        const t = numIn($('#cgTarget')), nx = numIn($('#cgNext'));
        if (!(t > 0) || !(nx > 0) || cg == null) { $('#cgNeed').innerHTML = '<p class="muted small">Isi PNGK sasaran dan jam kredit semester depan.</p>'; return; }
        const need = (t * (cr + nx) - cg * cr) / nx;
        $('#cgNeed').innerHTML = need > 4 ? `<p class="down">Sasaran ${t.toFixed(2)} tidak dapat dicapai dalam satu semester (perlu PNG ${need.toFixed(2)}). Cuba sasaran dua semester.</p>`
          : need <= 0 ? `<p class="up">PNGK anda kekal di atas ${t.toFixed(2)} walaupun dengan PNG terendah.</p>`
          : `<div class="zk-due"><span>PNG diperlukan semester depan</span><b class="num">${need.toFixed(2)}</b></div><p class="small muted">Lebih kurang purata gred ${GRADES.slice().reverse().find(([, p]) => p >= need - 0.001)?.[0] || 'A'} untuk setiap kursus.</p>`;
      };
      $('#cgSems').addEventListener('input', e => {
        const el = e.target, sem = el.closest('.sem'); if (!sem) return;
        const s = sems[+sem.dataset.si], row = el.closest('.course');
        if (row) s.c[+row.dataset.ci][el.dataset.f] = el.value; else if (el.dataset.f === 'name') s.name = el.value;
        save(); stats();
      });
      $('#cgSems').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        const si = +b.closest('.sem').dataset.si;
        if (b.dataset.addc != null) sems[si].c.push({ k: '', cr: 3, g: 'A' });
        else if (b.dataset.delc != null) sems[si].c.splice(+b.dataset.delc, 1);
        else if (b.dataset.delsem != null) { if (!confirm(`Buang ${sems[si].name}?`)) return; sems.splice(si, 1); }
        else return;
        save(); render();
      });
      $('#cgAddSem').addEventListener('click', () => { sems.push({ name: `Semester ${sems.length + 1}`, c: [{ k: '', cr: 3, g: 'A' }] }); save(); render(); });
      persist($('#cgTargetForm'), 'pngk', () => $('#cgStats') && stats());
      render();
    }
  });

  /* ---------- 2. Muka depan tugasan ---------- */
  ProTools.add('mukadepan', {
    name: 'Muka depan tugasan', plan: 'pelajar', icon: 'cover', desc: 'Siap dicetak atau disimpan PDF',
    html: `<div class="two-col"><div class="card"><form id="cvForm">
      ${field('cvUni', 'Universiti / kolej', 'maxlength="120"', true)}${field('cvFac', 'Fakulti / jabatan', 'maxlength="120"', true)}
      <div class="form-grid">${field('cvCode', 'Kod kursus', 'maxlength="30"')}${field('cvCourse', 'Nama kursus', 'maxlength="120"')}</div>
      ${field('cvTitle', 'Tajuk tugasan', 'maxlength="200"', true)}
      <div class="field"><label for="cvStudents">Pelajar <span class="muted">(satu setiap baris: Nama, No. matrik)</span></label><textarea id="cvStudents" class="short" rows="3" placeholder="Nur Aisyah binti Ahmad, 2023123456"></textarea></div>
      <div class="form-grid">${field('cvLect', 'Pensyarah', 'maxlength="120"')}${field('cvDate', 'Tarikh hantar', 'type="date"')}</div>
      <div class="field"><label for="cvLogo">Logo (pilihan)</label><input id="cvLogo" type="file" accept="image/*" data-nosave></div>
      <button class="btn" type="button" id="cvPrint">${icon('download')}${Native ? 'Simpan PDF' : 'Cetak atau simpan PDF'}</button>
    </form></div><div class="card cover-wrap"><div class="cover-preview" id="cvPreview"></div></div></div>`,
    init() {
      let logo = store.get('coverLogo', '');
      const html = () => {
        const g = id => esc($('#' + id).value.trim());
        const studs = $('#cvStudents').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [n, ...m] = l.split(','); return `<tr><td>${esc(n.trim())}</td><td>${esc(m.join(',').trim())}</td></tr>`; }).join('');
        const d = $('#cvDate').value ? new Date($('#cvDate').value + 'T00:00:00').toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        return `<div class="cv">${/^data:image\//.test(logo || '') ? `<img class="cv-logo" src="${esc(logo)}" alt="">` : ''}<div class="cv-uni">${g('cvUni') || 'NAMA UNIVERSITI'}</div><div class="cv-fac">${g('cvFac')}</div>
          <div class="cv-course">${[g('cvCode'), g('cvCourse')].filter(Boolean).join(' · ')}</div><div class="cv-title">${g('cvTitle') || 'Tajuk tugasan'}</div>
          ${studs ? `<table class="cv-students"><tr><th>Nama</th><th>No. matrik</th></tr>${studs}</table>` : ''}
          <div class="cv-meta">${g('cvLect') ? `<div><span>Pensyarah</span>${g('cvLect')}</div>` : ''}${d ? `<div><span>Tarikh hantar</span>${esc(d)}</div>` : ''}</div></div>`;
      };
      persist($('#cvForm'), 'mukadepan', () => { $('#cvPreview').innerHTML = html(); });
      $('#cvLogo').addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        if (f.size > 1.5e6) return toast('Logo terlalu besar. Guna imej bawah 1.5 MB.');
        logo = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
        try { store.set('coverLogo', logo); } catch {}
        $('#cvPreview').innerHTML = html();
      });
      // App: WebView tidak mempunyai fungsi cetak, jadi muka depan dilukis pada kanvas A4 (susun atur sama seperti .cv) dan disimpan sebagai PDF
      const lukis = async () => {
        const g = id => $('#' + id).value.trim(), W = 1654, H = 2339, c = document.createElement('canvas'), x = c.getContext('2d');
        c.width = W; c.height = H;
        const pel = g('cvStudents').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [n, ...m] = l.split(','); return [n.trim(), m.join(',').trim()]; });
        const d = g('cvDate') ? new Date(g('cvDate') + 'T00:00:00').toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        let img = null;
        if (/^data:image\//.test(logo || '')) { img = new Image(); img.src = logo; await img.decode().catch(() => { img = null; }); }
        const baris = (t, w) => {
          const L = [''];
          for (const k of t.split(/\s+/)) (x.measureText(k).width > w ? [...k] : [k]).forEach((s, i) => {   // perkataan yang lebih lebar daripada ruang dipecah mengikut huruf
            const a = L[L.length - 1], cuba = a + (a && !i ? ' ' : '') + s;
            if (!a || x.measureText(cuba).width <= w) L[L.length - 1] = cuba; else L.push(s);
          });
          return L;
        };
        const TEPI = 175, LEBAR = W - 2 * TEPI;
        // Pulangkan true jika semua kandungan muat; e = saiz fon asas (piksel)
        const susun = e => {
          x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.textBaseline = 'top';
          let y = 200;
          const fon = (s, b) => { x.font = `${b ? '700 ' : ''}${s * e}px "Times New Roman", Times, serif`; return s * e * 1.3; };
          const teks = (t, s, b) => { if (!t) return; const lh = fon(s, b); x.textAlign = 'center'; for (const l of baris(t, LEBAR)) { x.fillText(l, W / 2, y); y += lh; } };
          if (img) { const k = Math.min(290 / img.naturalHeight, LEBAR / 2 / img.naturalWidth), w = img.naturalWidth * k, h = img.naturalHeight * k; x.drawImage(img, (W - w) / 2, y, w, h); y += h + 80; }
          teks((g('cvUni') || 'Nama universiti').toUpperCase(), 1.7, true);
          if (g('cvFac')) { y += 26; teks(g('cvFac'), 1.25); }
          y += 130; teks([g('cvCode'), g('cvCourse')].filter(Boolean).join(' · '), 1.25, true);
          y += 78; teks(g('cvTitle') || 'Tajuk tugasan', 2.1, true); y += 130;
          if (pel.length) {
            const lh = fon(1.15), w = LEBAR * .9, k = w * .62, x0 = (W - w) / 2, pad = e * .9; x.textAlign = 'left'; x.strokeStyle = '#333'; x.lineWidth = 2;
            [['Nama', 'No. matrik'], ...pel].forEach((r, i) => {
              fon(1.15, !i);
              const L = [baris(r[0], k - 2 * pad), baris(r[1], w - k - 2 * pad)], h = Math.max(L[0].length, L[1].length) * lh + e * 1.1;
              if (!i) { x.fillStyle = '#f2f2f2'; x.fillRect(x0, y, w, h); x.fillStyle = '#111'; }
              x.strokeRect(x0, y, k, h); x.strokeRect(x0 + k, y, w - k, h);
              L.forEach((q, j) => q.forEach((l, n) => x.fillText(l, x0 + (j ? k : 0) + pad, y + e * .55 + n * lh)));
              y += h;
            });
          }
          const meta = [['PENSYARAH', g('cvLect')], ['TARIKH HANTAR', d]].filter(m => m[1]), atas = y + 60;
          fon(1.2); y = H - 200 - meta.reduce((a, m) => a + e * .96 * 1.3 + baris(m[1], LEBAR).length * e * 1.2 * 1.3 + e * .7, 0);
          const muat = y >= atas; y = Math.max(y, atas);
          meta.forEach(m => { x.fillStyle = '#555'; teks(m[0], .96); x.fillStyle = '#111'; teks(m[1], 1.2); y += e * .7; });
          return muat;
        };
        let e = 29; while (!susun(e) && e > 12) e -= 1;
        return c;
      };
      $('#cvPrint').addEventListener('click', async ev => {
        if (Native) {
          const b = ev.currentTarget; b.disabled = true;
          try {
            const c = await lukis(), jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
            await Simpan.fail(Simpan.pdf(new Uint8Array(await jpg.arrayBuffer()), c.width, c.height, 'Muka depan tugasan', true), 'muka-depan-tugasan.pdf', { judul: 'Muka depan tugasan', asli: 'Buka PDF itu untuk mencetak.' });
          } catch (e) { toast('Gagal menyimpan: ' + e.message, 4000); }
          b.disabled = false; return;
        }
        $('#printArea').innerHTML = `<div class="print-cover">${html()}</div>`;
        document.body.classList.add('printing');
        setTimeout(() => window.print(), 60);
      });
    }
  });

  /* ---------- 3. Bandingkan dua draf ---------- */
  const tok = s => s.match(/[\p{L}\p{N}'’-]+|\s+|[^\s\p{L}\p{N}]/gu) || [];
  // Myers diff atas token perkataan; pulangkan [op, teks] dengan op = 0 sama, -1 dibuang, 1 ditambah
  function diff(a, b) {
    const n = a.length, m = b.length, max = n + m, off = max + 1, V = new Int32Array(2 * max + 3), trace = [];
    outer: for (let d = 0; d <= max; d++) {
      trace.push(V.slice());
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && V[off + k - 1] < V[off + k + 1]) ? V[off + k + 1] : V[off + k - 1] + 1, y = x - k;
        while (x < n && y < m && a[x] === b[y]) { x++; y++; }
        V[off + k] = x;
        if (x >= n && y >= m) { trace.push(V.slice()); break outer; }
      }
      if (d > 4000) return null;
    }
    const ops = []; let x = n, y = m;
    for (let d = trace.length - 2; d > 0; d--) {
      const Vp = trace[d], k = x - y;
      const pk = k === -d || (k !== d && Vp[off + k - 1] < Vp[off + k + 1]) ? k + 1 : k - 1;
      const px = Vp[off + pk], py = px - pk;
      while (x > px && y > py) { ops.push([0, a[--x]]); y--; }
      if (x === px) ops.push([1, b[--y]]); else ops.push([-1, a[--x]]);
    }
    while (x > 0 && y > 0) { ops.push([0, a[--x]]); y--; }
    while (x > 0) ops.push([-1, a[--x]]);
    while (y > 0) ops.push([1, b[--y]]);
    return ops.reverse();
  }
  ProTools.add('draf', {
    name: 'Bandingkan draf', plan: 'pelajar', icon: 'diff', desc: 'Lihat apa yang berubah',
    html: `<div class="two-col"><div class="card"><label for="dfA">Draf lama</label><textarea id="dfA" rows="9"></textarea></div>
      <div class="card"><label for="dfB">Draf baharu</label><textarea id="dfB" rows="9"></textarea></div></div>
      <button class="btn" type="button" id="dfGo">Bandingkan</button>
      <div id="dfOut" class="hidden" style="margin-top:14px"><div class="stat-row" id="dfStats"></div>
      <div class="card"><div class="legend"><span style="--c:var(--up)">Ditambah</span><span style="--c:var(--down)">Dibuang</span></div><div class="annotated diff-view" id="dfView"></div></div></div>`,
    init() {
      $('#dfGo').addEventListener('click', () => {
        const a = tok($('#dfA').value), b = tok($('#dfB').value);
        if (!a.length || !b.length) return toast('Tampal kedua-dua draf.');
        if (a.length + b.length > 40000) return toast('Teks terlalu panjang. Bandingkan bahagian demi bahagian.');
        const ops = diff(a, b);
        if (!ops) return toast('Draf terlalu berbeza untuk dibandingkan.');
        const isW = t => /[\p{L}\p{N}]/u.test(t), cnt = o => ops.filter(([op, t]) => op === o && isW(t)).length;
        const same = cnt(0), add = cnt(1), del = cnt(-1), wb = b.filter(isW).length;
        $('#dfOut').classList.remove('hidden');
        $('#dfStats').innerHTML = `<div class="stat"><div class="v num">${Math.round(same / Math.max(wb, 1) * 100)}%</div><div class="k">Draf baharu yang sama</div></div><div class="stat"><div class="v num up">+${add}</div><div class="k">Perkataan ditambah</div></div><div class="stat"><div class="v num down">−${del}</div><div class="k">Perkataan dibuang</div></div>`;
        $('#dfView').innerHTML = ops.map(([op, t]) => op === 0 ? esc(t) : !/\S/.test(t) ? (op > 0 ? esc(t) : '') : op > 0 ? `<ins>${esc(t)}</ins>` : `<del>${esc(t)}</del>`).join('').replace(/<\/ins>(\s*)<ins>/g, '$1').replace(/<\/del><del>/g, '').replace(/\n/g, '<br>');
      });
    }
  });
})();
