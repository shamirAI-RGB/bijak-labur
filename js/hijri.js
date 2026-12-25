/* Tarikh Hijri Malaysia untuk seluruh laman (Hijri.of), supaya kalendar, waktu solat dan alat memaparkan tarikh yang sama.
   Pengecualian: bandar luar Malaysia di halaman Waktu Solat memaparkan tarikh daripada sumber waktu solat bandar itu.
   Awal bulan mengikut takwim JAKIM (js/hijri-data.js, dijana oleh scripts/fetch-solat.mjs daripada data waktu solat rasmi).
   Tarikh di luar jadual itu dikira mengikut Umm al-Qura, dan boleh berbeza sehari. */
(() => {
  const HARI = 864e5, T = window.HIJRI_JAKIM;
  const hariKL = t => Math.floor((t + 288e5) / HARI);   // bilangan hari sejak 1970 mengikut waktu Malaysia
  const MULA = [];                                        // [hari pertama, tahun, bulan]
  let tamat = 0;
  if (T) {
    let [y, m, iso] = T.mula, n = Math.floor(Date.parse(iso + 'T00:00:00Z') / HARI);
    for (const c of T.bulan) { MULA.push([n, y, m]); n += c === '0' ? 30 : 29; if (++m > 12) { m = 1; y++; } }
    tamat = n;
  }
  const uq = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'numeric', year: 'numeric' });

  function of(date) {
    const n = hariKL(date.getTime());
    if (MULA.length && n >= MULA[0][0] && n < tamat) {
      let i = Math.min(MULA.length - 1, Math.floor((n - MULA[0][0]) / 29.5) + 1);
      while (MULA[i][0] > n) i--;
      return { d: n - MULA[i][0] + 1, m: MULA[i][2], y: MULA[i][1] };
    }
    const p = Object.fromEntries(uq.formatToParts(date).filter(x => x.type !== 'literal').map(x => [x.type, parseInt(x.value, 10)]));
    return { d: p.day, m: p.month, y: p.year };
  }

  // Pelarasan lama dibuat terhadap Umm al-Qura; dengan takwim JAKIM ia akan tersasar sehari, jadi dikosongkan sekali sahaja
  if (store.get('hijriSrc', '') !== 'jakim') { if (store.get('hijriAdj', 0)) store.set('hijriAdj', 0); store.set('hijriSrc', 'jakim'); }

  window.Hijri = { of };
})();
