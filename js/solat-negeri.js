/* Ar-Rushd: halaman waktu-solat/<negeri>.html. Waktu sebulan sudah ada dalam HTML (scripts/bina-solat-negeri.mjs);
   skrip ini hanya menandakan hari ini, memaparkan waktu hari ini bagi setiap zon dan membuka zon yang dipautkan.
   Tarikh dikira mengikut waktu Malaysia walaupun jam peranti di zon waktu lain. */
(() => {
  const kini = new Date(Date.now() + 288e5), bulan = kini.toISOString().slice(0, 7), hari = kini.getUTCDate();
  const jadual = [...document.querySelectorAll(`table.ws[data-bulan="${bulan}"]`)];
  const luput = document.getElementById('wsLuput');
  if (!jadual.length) { if (luput) luput.hidden = false; }
  for (const t of jadual) {
    const tr = t.tBodies[0].rows[hari - 1];
    if (!tr) continue;
    tr.classList.add('hari-ini');
    tr.setAttribute('aria-current', 'date');
    const li = document.querySelector(`.ws-zon li[data-zon="${t.dataset.zon}"]`);
    if (li) li.querySelectorAll('dd').forEach((dd, i) => { dd.textContent = tr.querySelectorAll('td:not(.hj)')[i].textContent; });
  }
  const tajuk = document.getElementById('wsHari');
  if (tajuk && jadual.length) {
    const nama = new Intl.DateTimeFormat('ms-MY', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(kini);
    tajuk.textContent = `Hari ini, ${nama}`;
  }
  const buka = () => {
    const d = /^#[a-z]{3}\d\d$/.test(location.hash) && document.getElementById(location.hash.slice(1));
    if (d) { d.open = true; d.scrollIntoView(); }
  };
  addEventListener('hashchange', buka);
  buka();
})();
