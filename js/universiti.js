/* SiswaCap: data universiti awam Malaysia (dikongsi oleh Jadual dan E-mel pelajar) dan halaman #emel.
   Domain e-mel hanya disenaraikan apabila disahkan melalui panduan universiti itu sendiri (pautan "panduan").
   Universiti tanpa domain yang disahkan dipautkan ke laman rasminya. Kata laluan tidak pernah diminta di sini.
   e: domain e-mel pelajar, m: tempat log masuk (g = Gmail, o = Outlook), c: contoh atau cara, p: panduan rasmi */
(function () {
  const U = {
    UiTM: { n: 'Universiti Teknologi MARA', w: 'https://www.uitm.edu.my', e: 'student.uitm.edu.my', c: 'No. Pelajar', p: 'https://sites.google.com/uitm.edu.my/itjengka/operasi-ict/emel-uitm' },
    UM: { n: 'Universiti Malaya', w: 'https://www.um.edu.my', e: 'siswa.um.edu.my', m: 'g', p: 'https://umsitsguide.um.edu.my/applicant/pdf_app/guides_app/UM%20System%20Access.pdf' },
    UKM: { n: 'Universiti Kebangsaan Malaysia', w: 'https://www.ukm.my', e: 'siswa.ukm.edu.my', c: 'No. matrik', p: 'https://www.ukm.my/ukmshape/wp-content/uploads/2020/10/Guidelines-for-login-student-email-071020.pdf' },
    UPM: { n: 'Universiti Putra Malaysia', w: 'https://upm.edu.my', e: 'student.upm.edu.my', p: 'https://www.upm.edu.my/content/upms_official_e_mail_for_new_students_launched-25155?L=bm' },
    USM: { n: 'Universiti Sains Malaysia', w: 'https://www.usm.my', e: 'student.usm.my', m: 'o', p: 'https://www.amdi.usm.my/ppktperkhidmatan/ppktemel' },
    UTM: { n: 'Universiti Teknologi Malaysia', w: 'https://www.utm.my', e: 'graduate.utm.my', m: 'g', c: 'UTMID', p: 'https://digital.utm.my/faq-digital-care/' },
    UIAM: { n: 'Universiti Islam Antarabangsa Malaysia', w: 'https://www.iium.edu.my', e: 'live.iium.edu.my', m: 'o', c: 'lihat dalam profil i-Ma\'luum', p: 'https://istack.iium.edu.my/books/ict-services-helpdesk/chapter/for-iium-students' },
    UUM: { n: 'Universiti Utara Malaysia', w: 'https://www.uum.edu.my' },
    UNIMAS: { n: 'Universiti Malaysia Sarawak', w: 'https://www.unimas.my', e: 'siswa.unimas.my', m: 'o', c: 'No. pelajar', p: 'https://www.unimas.my/map2024' },
    UMS: { n: 'Universiti Malaysia Sabah', w: 'https://www.ums.edu.my' },
    UPSI: { n: 'Universiti Pendidikan Sultan Idris', w: 'https://www.upsi.edu.my', e: 'siswa.upsi.edu.my', c: 'ID portal MyUPSI', p: 'https://kemasukan.upsi.edu.my/wp-content/uploads/2026/02/BUKU_PANDUAN-A252_.pdf' },
    UTHM: { n: 'Universiti Tun Hussein Onn Malaysia', w: 'https://www.uthm.edu.my', e: 'student.uthm.edu.my', p: 'https://itinfo.uthm.edu.my/email-siswa/' },
    UTeM: { n: 'Universiti Teknikal Malaysia Melaka', w: 'https://www.utem.edu.my', e: 'student.utem.edu.my', m: 'o', c: 'No. matrik', p: 'https://sps.utem.edu.my/students/current-student/active-student-portal-and-e-mail.html' },
    UMPSA: { n: 'Universiti Malaysia Pahang Al-Sultan Abdullah', w: 'https://www.umpsa.edu.my', e: 'adab.umpsa.edu.my', m: 'g', p: 'https://ditec.umpsa.edu.my/info-ict/pengaktifan-emel-pelajar' },
    UniMAP: { n: 'Universiti Malaysia Perlis', w: 'https://www.unimap.edu.my', e: 'studentmail.unimap.edu.my', m: 'g' },
    UMT: { n: 'Universiti Malaysia Terengganu', w: 'https://www.umt.edu.my' },
    UniSZA: { n: 'Universiti Sultan Zainal Abidin', w: 'https://www.unisza.edu.my' },
    UMK: { n: 'Universiti Malaysia Kelantan', w: 'https://www.umk.edu.my' },
    USIM: { n: 'Universiti Sains Islam Malaysia', w: 'https://www.usim.edu.my', e: 'raudah.usim.edu.my', m: 'o', c: 'No. matrik', p: 'https://sdec.usim.edu.my/wp-content/uploads/2026/07/03-PANDUAN-LENGKAP-USIM-ID-PELAJAR-BM.EN_.pdf' },
    UPNM: { n: 'Universiti Pertahanan Nasional Malaysia', w: 'https://www.upnm.edu.my' }
  };
  window.Universiti = U;

  const root = $('#view-emel');
  if (!root) return;
  const MASUK = { g: ['https://mail.google.com/', 'Buka Gmail'], o: ['https://outlook.office.com/', 'Buka Outlook'] };
  let cari = '';
  const luar = (href, label, cls) => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;

  function senarai() {
    const q = cari.trim().toLowerCase();
    const ada = Object.entries(U).filter(([k, u]) => !q || `${k} ${u.n} ${u.e || ''}`.toLowerCase().includes(q));
    if (!ada.length) return '<p class="muted">Tiada universiti yang sepadan. Cuba singkatan, cth. UPM.</p>';
    return `<ul class="em-senarai">${ada.map(([k, u]) => `<li class="card em-uni" data-uni="${k}">
      <h2>${esc(k)}</h2><p class="muted small">${esc(u.n)}</p>
      ${u.e ? `<p class="em-domain" translate="no">@${esc(u.e)}</p>${u.c ? `<p class="small muted">Nama pengguna: ${esc(u.c)}</p>` : ''}`
        : '<p class="small muted">Domain e-mel pelajar belum dapat kami sahkan. Semak di laman rasmi.</p>'}
      <div class="actions">${u.m ? luar(MASUK[u.m][0], MASUK[u.m][1], 'btn sm') : ''}${u.p ? luar(u.p, 'Panduan rasmi', `btn sm${u.m ? ' ghost' : ''}`) : ''}${luar(u.w, 'Laman universiti', 'btn sm ghost')}</div>
    </li>`).join('')}</ul>`;
  }
  function render() {
    root.innerHTML = `<div class="page-head">
        <p class="eyebrow">Untuk pelajar</p>
        <h1 id="h-emel">E-mel pelajar</h1>
        <p class="lead">Cari universiti anda, kemudian buka e-mel pelajar di tempat log masuk yang betul.</p>
      </div>
      <div class="field"><label for="emCari">Cari universiti</label><input id="emCari" type="search" autocomplete="off" placeholder="Cth. UPM" value="${esc(cari)}"></div>
      <div id="emHasil" aria-live="polite">${senarai()}</div>
      <p class="note">${icon('shield')}<span>SiswaCap tidak meminta atau menyimpan kata laluan universiti anda. Log masuk hanya di Gmail, Outlook atau portal rasmi. Jika alamat di sini berbeza daripada surat tawaran anda, ikut surat tawaran.</span></p>`;
    $('#emCari').oninput = e => { cari = e.target.value; $('#emHasil').innerHTML = senarai(); };
  }
  document.addEventListener('viewchange', e => { if (e.detail === 'emel') render(); });
})();
