/* Ar-Rushd Premium (Tanya AI Fiqh 20 soalan sehari): pelan, percubaan 1 hari (web) atau 3 hari (kedai app), bayaran web (ToyyibPay) dan langganan app (Google Play / App Store).
   Premium terikat pada akaun dan peranti aktif (js/akaun.js). Tetamu tidak mendapat Premium. */
const Premium = (function () {
  // true selepas ToyyibPay disediakan pada pelayan. URL pelayan ditetapkan dalam js/akaun.js (API).
  const PAY_OPEN = true;
  const PAY_API = PAY_OPEN && Akaun.enabled;
  // Kunci awam untuk mengesahkan lesen web yang ditandatangani pelayan
  const PUBLIC_JWK = { kty: 'EC', crv: 'P-256', x: '6s-ZFD7k0HhI6JUvZIH5SXWG9NDFAq45K_ie9ueVB4c', y: 'SYqXN6XGYtwAcagE1aRH-X9LDscQkCnuaA4q8iilrJI' };
  // Percubaan web: 1 hari (pelayan akaun). Kedai app: 3 hari, tempoh percubaan paling singkat yang dibenarkan Google Play.
  const TRIAL_DAYS = 1, STORE_TRIAL_DAYS = 3;

  // Satu pelan untuk dijual: Premium (kunci 'lengkap' dikekalkan supaya ID produk kedai dan lesen lama kekal sah).
  // Pelajar dan Pelabur ialah pelan lama: masih diiktiraf jika ada lesen, tetapi tidak lagi dijual.
  const PLANS = {
    pelajar: { name: 'Pelajar', m1: 5, y1: 39, old: true, feats: [] },
    pelabur: { name: 'Pelabur', m1: 12, y1: 89, old: true, feats: [] },
    lengkap: { name: 'Premium', m1: 15, blurb: 'Untuk anda yang kerap bertanya. Bahagian lain Ar-Rushd percuma untuk semua.',
      feats: ['Tanya AI Fiqh 20 soalan sehari', 'Jawapan bersama muka surat kitab, fatwa dan hadis', 'Senarai rujukan APA 7 siap disalin'] }
  };
  const FOR_SALE = Object.keys(PLANS).filter(k => !PLANS[k].old);
  // Soalan Tanya AI percuma bagi setiap akaun, secara keseluruhan. Dikira oleh pelayan (HAD_AKAUN dalam worker-fiqh/src/kuota.js).
  const HAD_TANYA = 3;
  const rmFmt = v => 'RM' + (v % 1 ? v.toFixed(2) : v);
  // Hanya bulanan dijual (RM15, arahan pemilik 22 Dis 2026). Lesen dan langganan tahunan lama masih diiktiraf.
  const PERIOD = { m1: '30 hari' };
  const PERIOD_STORE = { m1: 'bulan' };
  const period = 'm1';

  /* Langganan app: ID produk yang perlu dicipta dalam Play Console dan App Store Connect */
  const PLATFORM = Native ? Native.getPlatform() : 'web';
  const IAP = plugin('NativePurchases');
  const IOS_ID = (p, per) => `bl.${p}.${per === 'y1' ? 'tahunan' : 'bulanan'}`;
  const ANDROID_ID = p => `bl_${p}`;
  const BASE_PLAN = { m1: 'bulanan', y1: 'tahunan' };
  const TRIAL_OFFER = 'percuma-3-hari';
  const isNative = !!Native;
  // App: hak datang daripada lesen pelayan (langganan disahkan dengan Google atau Apple), bukan daripada kata kedai pada peranti
  const IOS = PLATFORM === 'ios';
  const KEDAI = IOS ? { nama: 'App Store', syarikat: 'Apple', laluan: '/apple/sahkan', kod: 'AP-', sedia: 'appleSedia' }
    : { nama: 'Google Play', syarikat: 'Google', laluan: '/play/sahkan', kod: 'GP-', sedia: 'playSedia' };

  let lic = null;            // lesen akaun { p, x, e, b, u, d } untuk peranti ini
  let storePlans = [];       // langganan app aktif, cth. ['lengkap']
  let storeTrial = false;
  let playToken = [];        // pembelian aktif menurut kedai: token Google Play atau transactionId App Store
  let playInfo = null;       // { status, tamat, auto, percubaan } daripada pelayan
  let playMasalah = null;    // { kod, mesej, semula } apabila kedai kata melanggan tetapi pelayan belum mengesahkannya
  let products = {};         // products[plan][period] = { priceString, trial, ... }
  let bilDiproses = null;    // { code, email } bil web yang bayarannya masih diproses
  // Percuma semasa pelancaran: selagi bayaran belum dibuka (web: ToyyibPay, app: produk kedai),
  // semua alat Premium dibuka untuk semua orang tanpa akaun. Tukar ke false untuk mengunci semula.
  // Premium hanya membuka had Tanya AI Fiqh; alat dan amaran harga percuma untuk semua.
  // Tanya AI tidak termasuk dalam pelancaran percuma: pelayan memerlukan log masuk dan mengira 3 soalan bagi setiap akaun.
  const LAUNCH_FREE = true;
  const launchFree = () => LAUNCH_FREE && (isNative ? Object.keys(products).length === 0 : !PAY_API);
  const now = () => Date.now() / 1000;
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const dateMs = sec => new Intl.DateTimeFormat('ms-MY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(sec * 1000));

  async function verify(token) {
    try {
      const [body, sig] = String(token).split('.');
      const key = await crypto.subtle.importKey('jwk', PUBLIC_JWK, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64(sig), new TextEncoder().encode(body));
      if (!ok) return null;
      const p = JSON.parse(new TextDecoder().decode(unb64(body)));
      // Lesen mesti milik akaun yang log masuk dan peranti ini
      const u = Akaun.user;
      return PLANS[p.p] && p.x > now() && u && p.u === u.uid && p.d === Akaun.device ? p : null;
    } catch { return null; }
  }

  // Percubaan web kini sekali bagi setiap akaun (pelayan), bukan setiap peranti
  const validLic = () => lic && lic.x > now() && Akaun.active ? lic : null;
  const isTrialLic = () => !!(validLic() && lic.b === 'PERCUBAAN');

  // Lesen yang datang daripada langganan kedai (kod bil GP-... atau AP-...)
  const lesenPlay = () => validLic() && /^(GP|AP)-/.test(String(lic.b)) ? lic : null;

  const api = {
    available: true,
    native: isNative,
    get launch() { return launchFree(); },
    get plan() {
      if (launchFree()) return 'lengkap';
      if (!Akaun.active) return null;   // tetamu: tiada Premium
      return validLic() ? lic.p : null;
    },
    get trialing() { return launchFree() ? false : isNative && lesenPlay() ? storeTrial : isTrialLic(); },
    has(feature) { const p = this.plan; return !!p && (p === 'lengkap' || p === feature); },
    require(feature) {
      if (this.has(feature)) return true;
      toast(Akaun.active ? 'Ciri ini sebahagian daripada Ar-Rushd Premium.' : 'Premium memerlukan akaun. Log masuk atau daftar dahulu.', 3200);
      location.hash = '#premium';
      return false;
    },
    HAD_TANYA,
    PLANS
  };

  function announce() { document.dispatchEvent(new CustomEvent('premiumchange')); render(); }

  /* ---------- Paparan ---------- */
  // Web: percubaan sentiasa ada, jadi Premium dipaparkan walaupun bayaran belum dibuka
  const salesOpen = () => isNative ? Object.keys(products).length > 0 : true;

  function statusHTML() {
    const p = api.plan;
    if (bilDiproses) return `<div class="sc-body"><div class="sc-title">Pembayaran sedang diproses</div><div class="sc-sub">Jangan bayar semula. Semak semula selepas beberapa minit. Kod bil ${esc(bilDiproses.code)}</div></div><button class="btn sm" type="button" data-bil-semula>Semak semula</button>`;
    if (playMasalah && !lesenPlay()) return `<div class="sc-body"><div class="sc-title">Langganan belum disahkan</div><div class="sc-sub">${esc(playMasalah.mesej)}</div></div>${playMasalah.semula ? '<button class="btn sm" type="button" data-play-semula>Cuba lagi</button>' : ''}`;
    if (!p) return '';
    if (launchFree()) return `<span class="sc-ico">${icon('check')}</span><div class="sc-body"><div class="sc-title">Percuma semasa pelancaran</div><div class="sc-sub">Semua bahagian percuma buat masa ini. Tanya AI Fiqh memerlukan log masuk, dengan ${HAD_TANYA} soalan bagi setiap akaun.</div></div>`;
    let sub;
    if (lesenPlay()) {
      const t = dateMs(lic.e || lic.x);
      const n = String(lic.b).startsWith('AP-') ? 'App Store' : 'Google Play';
      sub = playInfo && !playInfo.auto ? `Langganan ${n} telah dibatalkan dan sah hingga ${t}.`
        : storeTrial ? `Dalam tempoh percubaan percuma. Urus atau batal dalam tetapan langganan ${n}.`
        : `Langganan ${n}, sah hingga ${t}${playInfo ? ' dan diperbaharui secara automatik' : ''}. Urus atau batal dalam ${n}.`;
    } else if (isNative && !isTrialLic()) sub = `Dibeli melalui laman web, sah hingga ${dateMs(lic.e || lic.x)}.`;
    else if (api.trialing) {
      const left = (lic.e || lic.x) - now(), d = Math.floor(left / 86400), h = Math.floor(left % 86400 / 3600);
      sub = `Percubaan percuma: tinggal ${d ? d + ' hari ' : ''}${h} jam. Langgan di bawah untuk terus bertanya, 20 soalan sehari.`;
    } else sub = `Sah hingga ${dateMs(lic.e || lic.x)}. Kod bil ${esc(lic.b || '')}`;
    return `<span class="sc-ico">${icon('check')}</span><div class="sc-body"><div class="sc-title">${api.trialing ? 'Percubaan Premium aktif' : `Pelan ${PLANS[p].name} aktif`}</div><div class="sc-sub">${sub}</div></div>`;
  }

  function priceHTML(k) {
    const pl = PLANS[k];
    if (isNative) {
      const pr = products[k] && products[k][period];
      if (!pr) return `<div class="plan-price"><span class="muted">Tidak tersedia</span></div><div class="plan-per">&nbsp;</div>`;
      return `<div class="plan-price"><span class="num">${esc(pr.priceString)}</span><span class="muted">/${PERIOD_STORE[period]}</span></div>
        <div class="plan-per">${pr.trial ? `Percuma ${STORE_TRIAL_DAYS} hari, kemudian ${esc(pr.priceString)} se${PERIOD_STORE[period]}` : 'Diperbaharui secara automatik, batal bila-bila masa'}</div>`;
    }
    const price = pl[period];
    return `<div class="plan-price"><span class="num">${rmFmt(price)}</span><span class="muted">/${PERIOD[period]}</span></div>
      <div class="plan-per">Bayar sekali untuk 30 hari, tiada caj automatik</div>`;
  }

  /* Jadual perbandingan Percuma dan Premium. Had percuma diambil daripada HAD_TANYA. */
  function bandingHTML() {
    const ya = `${icon('check')}<span class="sr-only">Ya</span>`, pr = products.lengkap && products.lengkap.m1;
    const harga = isNative ? (pr && pr.priceString ? esc(pr.priceString) : '–') : `${rmFmt(PLANS.lengkap.m1)}<small>/${PERIOD.m1}</small>`;
    const BARIS = [
      ['Tanya AI Fiqh', `${HAD_TANYA} soalan bagi setiap akaun`, '20 soalan sehari'],
      ['Waktu solat, azan, Al-Quran dan alat ibadah', ya, ya],
      ['Pasaran, amaran harga dan status Syariah', ya, ya],
      ['Portfolio, zakat, jadual kelas dan semua alat', ya, ya]
    ];
    return `<div class="card pr-banding-wrap"><h3>Percuma dan Premium</h3>
      <div class="pr-banding-skrol"><table class="pr-banding">
        <thead><tr><th scope="col">Ciri</th><th scope="col">Percuma</th><th scope="col">Premium</th></tr></thead>
        <tbody>
          <tr class="pr-harga"><th scope="row">Harga</th><td>RM0</td><td>${harga}</td></tr>
          ${BARIS.map(([c, f, p]) => `<tr><th scope="row">${c}</th><td>${f}</td><td>${p}</td></tr>`).join('')}
        </tbody>
      </table></div>
      <p class="muted small">${isNative ? 'Harga mengikut kedai app anda dan diperbaharui secara automatik.' : 'Dibayar sekali untuk 30 hari, tiada caj automatik.'}</p></div>`;
  }

  // Dalam app, harga RM15 (laman web) tidak dipaparkan: harga app ditetapkan dalam kedai dan boleh berbeza
  const LEAD = { normal: isNative ? '20 soalan Tanya AI sehari. Semua bahagian lain Ar-Rushd percuma untuk semua orang.' : '', launch: 'Semua bahagian percuma semasa pelancaran. Log masuk untuk bertanya kepada Tanya AI Fiqh.' };
  function render() {
    const p = api.plan, open = salesOpen() || !!p, free = launchFree();
    $$('[data-premium-entry]').forEach(el => el.classList.toggle('hidden', !open));
    const lead = $('#view-premium .lead'), sub = $('[data-premium-sub]');
    if (lead) { LEAD.normal = LEAD.normal || lead.textContent; lead.textContent = free ? LEAD.launch : LEAD.normal; }
    if (sub) { sub.dataset.normal = sub.dataset.normal || (isNative ? 'Tanya AI Fiqh 20 soalan sehari' : sub.textContent); sub.textContent = free ? 'Percuma semasa pelancaran' : sub.dataset.normal; }

    $('#proStatus').innerHTML = statusHTML();
    $('#proStatus').classList.toggle('hidden', !$('#proStatus').innerHTML);
    $('#plansBlock').classList.toggle('hidden', free || (p === 'lengkap' && !api.trialing && !isNative));
    $('#plansTitle').textContent = p && !api.trialing ? 'Sambung pelan' : 'Pelan';

    // Kad akaun untuk tetamu, dan kad percubaan (sekali bagi setiap akaun)
    const guest = $('#proGuest');
    if (guest) {
      guest.classList.toggle('hidden', Akaun.active || free);
      $('#proGuestText').textContent = !Akaun.enabled ? 'Log masuk akan dibuka tidak lama lagi. Premium dan percubaan percuma 1 hari memerlukan akaun.'
        : Akaun.user ? 'Lengkapkan log masuk akaun anda untuk menggunakan Premium pada peranti ini.'
        : 'Log masuk atau daftar dengan Google, Facebook atau e-mel untuk ' + HAD_TANYA + ' soalan Tanya AI Fiqh percuma. Bahagian lain boleh digunakan tanpa akaun.';
      $('#proGuestGo').classList.toggle('hidden', !Akaun.enabled);
    }
    const canTrial = !isNative && Akaun.active && Akaun.info.trialUsed === false && !validLic();
    if ($('#trialCard')) $('#trialCard').classList.toggle('hidden', !canTrial);

    $('#planGrid').innerHTML = FOR_SALE.map(k => [k, PLANS[k]]).map(([k, pl]) => {
      const cur = p === k && !api.trialing, pr = isNative && products[k] && products[k][period];
      const milik = isNative && storePlans.includes(k);   // sudah dilanggan pada kedai: jangan tawarkan pembelian kedua
      const label = milik ? (lesenPlay() ? 'Langganan aktif' : playMasalah && playMasalah.kod === 'akaun-lain' ? 'Dilanggan oleh akaun lain' : 'Menunggu pengesahan') : isNative ? (cur ? 'Langganan aktif' : pr && pr.trial ? `Cuba percuma ${STORE_TRIAL_DAYS} hari` : 'Langgan') : !PAY_API ? 'Bayaran dibuka tidak lama lagi' : !Akaun.active ? 'Log masuk untuk membeli' : (cur ? 'Sambung' : 'Langgan ' + pl.name);
      return `<article class="plan ${k === 'lengkap' ? 'featured' : ''}">
        <header><h3>${pl.name}</h3>${k === 'lengkap' ? '<span class="plan-tag">Tanya AI Fiqh</span>' : ''}</header>
        <p class="muted small">${pl.blurb}</p>
        ${priceHTML(k)}
        <ul class="plan-feats">${pl.feats.map(f => `<li>${icon('check')}<span>${f}</span></li>`).join('')}</ul>
        <button class="btn ${k === 'lengkap' ? '' : 'ghost'} block" data-buy="${k}" ${(isNative ? (!pr || milik || (cur && storePlans.includes(k))) : !PAY_API) ? 'disabled' : ''}>${label}</button>
      </article>`;
    }).join('');
    if (isNative) $('#storeTerms').innerHTML = storeTermsHTML();
    const bd = $('#proBanding'); if (bd) bd.innerHTML = bandingHTML();
  }

  function storeTermsHTML() {
    const store = PLATFORM === 'ios' ? 'Apple ID' : 'akaun Google Play';
    const eula = PLATFORM === 'ios' ? 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/' : 'terma-app.html';
    return `Bayaran dicaj kepada ${store} anda apabila pembelian disahkan, atau pada akhir tempoh percubaan percuma ${STORE_TRIAL_DAYS} hari jika ada. Langganan diperbaharui secara automatik pada harga yang sama melainkan dibatalkan sekurang-kurangnya 24 jam sebelum tempoh semasa tamat. Urus atau batal dalam tetapan langganan ${PLATFORM === 'ios' ? 'App Store' : 'Google Play'}. Percubaan percuma untuk pelanggan baharu sahaja. <a href="${eula}" target="_blank" rel="noopener">Terma penggunaan</a> · <a href="privacy.html">Dasar privasi</a>`;
  }

  /* ---------- Langganan app (Google Play / App Store) ---------- */
  async function loadProducts() {
    if (!IAP) return;
    try {
      const { isBillingSupported } = await IAP.isBillingSupported();
      if (!isBillingSupported) return;
      products = {};
      const plans = FOR_SALE;
      if (PLATFORM === 'ios') {
        const ids = plans.flatMap(p => Object.keys(PERIOD).map(per => IOS_ID(p, per)));
        const { products: list } = await IAP.getProducts({ productIdentifiers: ids, productType: 'subs' });
        list.forEach(pr => {
          const m = pr.identifier.match(/^bl\.(\w+)\.(bulanan|tahunan)$/); if (!m) return;
          const per = m[2] === 'tahunan' ? 'y1' : 'm1';
          (products[m[1]] = products[m[1]] || {})[per] = { id: pr.identifier, priceString: pr.priceString, trial: !!(pr.introductoryPrice && pr.introductoryPrice.price === 0) };
        });
      } else {
        const { products: list } = await IAP.getProducts({ productIdentifiers: plans.map(ANDROID_ID), productType: 'subs' });
        list.forEach(pr => {
          const plan = String(pr.planIdentifier || '').replace(/^bl_/, ''), per = pr.identifier === BASE_PLAN.y1 ? 'y1' : pr.identifier === BASE_PLAN.m1 ? 'm1' : null;
          if (!PLANS[plan] || !per) return;
          const slot = (products[plan] = products[plan] || {}), cur = slot[per] || {};
          const isTrial = pr.offerId === TRIAL_OFFER;
          // Harga asas datang daripada tawaran asas; percubaan guna token tawaran percuma jika layak
          slot[per] = Object.assign(cur, { id: ANDROID_ID(plan), basePlan: pr.identifier },
            isTrial ? { trial: true, offerToken: pr.offerToken } : { priceString: pr.priceString, baseToken: pr.offerToken });
        });
        Object.values(products).forEach(s => Object.values(s).forEach(v => { if (!v.priceString) v.priceString = ''; }));
      }
    } catch (e) { console.warn('Produk kedai tidak dapat dimuatkan', e); }
  }

  const PRODUK_KEDAI = IOS ? IOS_ID('lengkap', 'm1') : ANDROID_ID('lengkap');
  const tokenBeli = t => IOS ? String(t.transactionId || '') : t.purchaseToken;

  async function refreshEntitlements() {
    if (!IAP) return;
    try {
      const { purchases } = await IAP.getPurchases({ productType: 'subs', onlyCurrentEntitlements: true });
      const active = purchases.filter(t => PLATFORM === 'ios'
        ? (t.isActive === true || (t.expirationDate && Date.parse(t.expirationDate) > Date.now())) && !t.revocationDate
        : String(t.purchaseState) === '1');
      storePlans = [...new Set(active.map(t => (String(t.productIdentifier).match(/(pelajar|pelabur|lengkap)/) || [])[1]).filter(Boolean))];
      playToken = active.filter(t => t.productIdentifier === PRODUK_KEDAI).map(tokenBeli).filter(Boolean);
    } catch (e) { console.warn('Langganan tidak dapat disemak', e); }
  }

  /* ---------- Sahkan langganan dengan pelayan ----------
     Token pembelian dihantar ke /play/sahkan (Android) atau /apple/sahkan (iOS); pelayan bertanya kepada kedai, mengikat langganan pada akaun ini dan
     memulangkan lesen yang digunakan oleh Tanya AI. Pembaharuan disemak oleh pelayan apabila app dibuka. */
  // ID akaun kabur, sama seperti idKabur() dalam worker/src/google-play.js dan uuidAkaun() dalam worker/src/app-store.js. Jangan hantar e-mel.
  async function idKabur(uid) {
    const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${IOS ? 'arrushd-apple' : 'arrushd-play'}:${uid}`)));
    if (IOS) { b[6] = (b[6] & 0x0f) | 0x80; b[8] = (b[8] & 0x3f) | 0x80; }
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return IOS ? h.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : h;   // Apple mewajibkan UUID
  }
  const JEDA_CUBA = [15, 60, 300];   // saat antara cubaan automatik apabila pelayan atau kedai gagal seketika
  let playAkhir = null, playJalan = null, playCuba = 0, playMasa = 0;

  // Pulangkan true jika pelayan ditanya
  function sahkanPlay(paksa = false) {
    if (!isNative) return Promise.resolve(false);
    if (!Akaun.active || !playToken.length) { playMasalah = null; return Promise.resolve(false); }
    if (playJalan) return paksa ? playJalan.then(() => sahkanPlay(true)) : playJalan;
    const kunci = [Akaun.user.uid, ...playToken].join('|');
    if (!paksa && playAkhir && playAkhir.kunci === kunci && Date.now() - playAkhir.masa < 10 * 60 * 1000) return Promise.resolve(false);
    playAkhir = { kunci, masa: Date.now() };
    clearTimeout(playMasa);
    playJalan = hantarPlay(Akaun.user.uid, [...playToken]).finally(() => { playJalan = null; });
    return playJalan;
  }

  async function hantarPlay(uid, senarai) {
    let masalah = null, info = null;
    for (const token of senarai) {
      try {
        const d = await Akaun.call(KEDAI.laluan, { token });
        if (['aktif', 'ihsan', 'batal'].includes(d.play.status)) { info = d.play; break; }
        masalah = masalah || { kod: d.play.status, semula: true, mesej: d.play.status === 'tertunda' ? `Pembayaran anda masih diproses oleh ${KEDAI.nama}. Premium dibuka selepas pembayaran selesai.`
          : d.play.status === 'tahan' ? `${KEDAI.nama} tidak dapat mengecaj pembayaran anda. Kemas kini kaedah pembayaran dalam ${KEDAI.nama} untuk meneruskan Premium.`
          : d.play.status === 'jeda' ? 'Langganan anda sedang dijeda dalam Google Play. Sambung semula langganan untuk menggunakan Premium.'
          : `${KEDAI.nama} memaklumkan bahawa langganan ini telah tamat.` };
      } catch (e) {
        const kod = (e.data && e.data.code) || (e.status ? 'ralat' : 'talian');
        masalah = kod === 'akaun-lain' ? { kod, mesej: `Langganan ${KEDAI.nama} pada peranti ini milik akaun Ar-Rushd lain. Log masuk dengan akaun yang membelinya.`, semula: false }
          : { kod, semula: true, auto: !e.status || e.status === 429 || e.status >= 500, mesej: kod === 'belum' || kod === 'tiada-akaun' || kod === 'token' || kod === 'produk' || kod === 'device' || kod === 'tamat' ? e.message
            : `${KEDAI.nama} menunjukkan anda melanggan, tetapi pelayan kami belum dapat mengesahkannya. Kami akan mencuba lagi; anda tidak perlu membeli semula.` };
      }
    }
    if (!Akaun.user || Akaun.user.uid !== uid) return true;   // akaun ditukar semasa menunggu
    if (info) { masalah = null; playInfo = info; storeTrial = !!info.percubaan; }
    playMasalah = masalah;
    if (masalah && masalah.auto) playAkhir = null;   // jangan tunggu 10 minit untuk cubaan seterusnya
    await loadLicence();
    // Kegagalan sementara dicuba semula sendiri beberapa kali
    if (masalah && masalah.auto && playCuba < JEDA_CUBA.length) playMasa = setTimeout(() => sahkanPlay(true).then(r => r && announce()), JEDA_CUBA[playCuba++] * 1000);
    else if (!masalah) playCuba = 0;
    return true;
  }
  const segarPlay = paksa => sahkanPlay(paksa).then(r => { if (r) announce(); });

  async function buyNative(plan) {
    if (!Akaun.active) { Akaun.open(); return; }
    // Tanpa kunci kedai pada pelayan, langganan tidak dapat disahkan: jangan benarkan pengguna membayar dahulu
    if (Akaun.info[KEDAI.sedia] === false) { toast(`Langganan melalui ${KEDAI.nama} belum dibuka. Sila cuba lagi kemudian.`, 4500); return; }
    const pr = products[plan] && products[plan][period]; if (!pr) return;
    const btn = $(`[data-buy="${plan}"]`); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Membuka';
    try {
      // Android: pelayan mengakui pembelian selepas merekodkannya (autoAcknowledgePurchases: false).
      // iOS: StoreKit mengekalkan hak dalam currentEntitlements walaupun transaksi sudah ditamatkan.
      const appAccountToken = await idKabur(Akaun.user.uid);
      const beli = await IAP.purchaseProduct(IOS ? { productIdentifier: pr.id, productType: 'subs', appAccountToken }
        : { productIdentifier: pr.id, planIdentifier: pr.basePlan, offerToken: pr.offerToken || pr.baseToken, productType: 'subs', appAccountToken, autoAcknowledgePurchases: false });
      await refreshEntitlements();
      const tok = beli && tokenBeli(beli);
      if (tok && !playToken.includes(tok)) { playToken.unshift(tok); if (!storePlans.includes(plan)) storePlans.push(plan); }
      playCuba = 0;
      await sahkanPlay(true);
      announce();
      if (playMasalah && !lesenPlay()) { toast(playMasalah.mesej, 6000); return; }
      if (api.plan) toast(`Pelan ${PLANS[api.plan].name} aktif. Terima kasih!`, 4000);
    } catch (e) {
      const m = String(e && (e.message || e.code));
      if (/pending/i.test(m)) toast(`Pembayaran anda sedang diproses oleh ${KEDAI.nama}. Premium dibuka selepas pembayaran selesai.`, 6000);
      else if (!/cancel/i.test(m)) {
        // Mungkin sudah melanggan (cth. dibeli dari kedai app): semak semula sebelum menyatakan pembelian gagal
        await refreshEntitlements(); await sahkanPlay(true); announce();
        if (!storePlans.includes(plan)) toast('Pembelian tidak selesai. Tiada caj dikenakan.', 4000);
      }
      render();
    }
  }

  /* ---------- Pembayaran web ---------- */
  // Semua panggilan pembayaran membawa token akaun dan ID peranti
  const post = (path, body) => Akaun.call(path, body);

  function openCheckout(plan) {
    if (!PAY_API) return toast('Pembayaran belum dibuka. Sila cuba lagi kemudian.');
    if (!Akaun.active) { Akaun.open(); return; }
    const pl = PLANS[plan], dlg = $('#payDlg'), saved = store.get('payer', {});
    dlg.dataset.plan = plan;
    $('#payTitle').textContent = `Ar-Rushd ${pl.name}, ${PERIOD[period]}`;
    $('#payAmount').textContent = `RM${pl[period].toFixed(2)}`;
    $('#payName').value = saved.name || ''; $('#payEmail').value = saved.email || ''; $('#payPhone').value = saved.phone || '';
    $('#payErr').textContent = '';
    dlg.showModal();
  }

  /* Bil yang belum diaktifkan disimpan dalam peranti ({ code, email, at }) dan disemak semula sekali bagi setiap muatan halaman,
     supaya pembeli yang menutup tab selepas membayar tidak perlu memasukkan kod bil. Pelayan tetap mengesahkan bil itu dengan ToyyibPay. */
  const BIL_HARI = 7;   // bil ToyyibPay tamat selepas 3 hari; selebihnya kelonggaran untuk bayaran yang lambat disahkan
  const MESEJ_DIPROSES = 'Pembayaran anda masih diproses. Jangan bayar semula. Semak semula selepas beberapa minit.';
  let bilSedia = false, bilDisemak = false;

  // Ralat rangkaian daripada pelayar (cth. "Failed to fetch") dan ralat pelayan tidak difahami oleh pembeli
  const mesejTuntut = err => err instanceof TypeError ? 'Tiada sambungan ke pelayan. Semak internet anda dan cuba lagi. Jika anda sudah membayar, jangan bayar semula.'
    : err.status >= 500 ? 'Pembayaran tidak dapat disemak buat masa ini. Jika anda sudah membayar, jangan bayar semula; cuba lagi sebentar.' : err.message;

  function tandaDiproses(code, email) {
    const lama = store.get('pendingBill', null);
    store.set('pendingBill', { code, email, at: lama && lama.code === code && lama.at || Date.now() });
    bilDiproses = { code, email };
    announce();
    toast(MESEJ_DIPROSES, 7000);
  }

  async function semakBil() {
    if (isNative || !PAY_API || !bilSedia || bilDisemak || !Akaun.active) return;
    const pend = store.get('pendingBill', null);
    if (!pend || !pend.code || !pend.email) return;
    // Rekod lama tiada tarikh: dikira mulai sekarang
    if (!pend.at) store.set('pendingBill', Object.assign(pend, { at: Date.now() }));
    if (Date.now() - pend.at > BIL_HARI * 864e5) { store.set('pendingBill', null); return; }
    bilDisemak = true;
    // Senyap jika belum dibayar: pembeli mungkin hanya membatalkan bayaran
    try { await claim(pend.code, pend.email); }
    catch (err) {
      if (err.data && err.data.pending) tandaDiproses(pend.code, pend.email);
      else if (err.status === 404 || err.status === 410) store.set('pendingBill', null);
    }
  }

  async function semakSemula(btn) {
    const { code, email } = bilDiproses;
    btn.disabled = true;
    try { await claim(code, email); }
    catch (err) {
      if (err.data && err.data.pending) toast(MESEJ_DIPROSES, 7000);
      else {
        if (err.status === 410) { bilDiproses = null; announce(); }
        // ToyyibPay mungkin belum merekodkan bayaran: kad dikekalkan dan pembeli tidak digalakkan membayar dua kali
        toast(err.status === 402 ? `${err.message} Jika wang sudah ditolak daripada akaun anda, jangan bayar semula.` : mesejTuntut(err), 7000);
      }
    }
    btn.disabled = false;
  }

  async function submitCheckout(e) {
    e.preventDefault();
    const dlg = $('#payDlg'), btn = $('#payGo');
    const body = { plan: dlg.dataset.plan, period, name: $('#payName').value.trim(), email: $('#payEmail').value.trim(), phone: $('#payPhone').value.trim() };
    store.set('payer', { name: body.name, email: body.email, phone: body.phone });
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Menyediakan bil';
    try {
      const d = await post('/checkout', body);
      store.set('pendingBill', { code: d.billcode, email: body.email, at: Date.now() });
      // Hanya halaman bayaran ToyyibPay yang sah
      if (!/^https:\/\/(dev\.)?toyyibpay\.com\//.test(d.url)) throw new Error('Alamat pembayaran tidak sah. Sila cuba lagi.');
      location.href = d.url;
    } catch (err) {
      // Ralat gerbang (502) mengandungi butiran teknikal ToyyibPay yang tidak bermakna kepada pembeli
      $('#payErr').textContent = err instanceof TypeError ? 'Tiada sambungan ke pelayan. Semak internet anda dan cuba lagi. Tiada caj dikenakan.'
        : err.status === 502 ? 'Gerbang pembayaran tidak dapat menyediakan bil buat masa ini. Tiada caj dikenakan. Sila cuba lagi sebentar.' : err.message;
      btn.disabled = false; btn.textContent = 'Teruskan ke pembayaran';
    }
  }

  async function claim(code, email, quiet) {
    if (!Akaun.active) { Akaun.open(); throw new Error('Log masuk dahulu untuk mengaktifkan Premium.'); }
    const d = await post('/claim', { billcode: code, email });
    const v = await verify(d.licence);
    if (!v) throw new Error('Lesen tidak dapat disahkan.');
    lic = v;
    // Buang hanya rekod bil ini: bil lain yang belum diaktifkan masih perlu disemak
    const pend = store.get('pendingBill', null), kod = String(code).trim().replace(/\/$/, '');
    if (pend && kod.endsWith(pend.code)) store.set('pendingBill', null);
    bilDiproses = null;
    announce();
    // v.x ialah had lesen pada peranti (beberapa hari); tarikh tamat Premium ialah e atau exp daripada pelayan
    const tamat = v.e || d.exp;
    if (!quiet) toast(`Pelan ${PLANS[v.p].name} aktif${tamat ? ` hingga ${dateMs(tamat)}` : ''}.`, 4500);
    return v;
  }

  // Pembeli kembali dari ToyyibPay: ?bill=KOD&status=1#premium
  async function handleReturn() {
    const q = new URLSearchParams(location.search), code = q.get('bill');
    if (!code) return;
    history.replaceState(null, '', location.pathname + location.hash);
    const pend = store.get('pendingBill', null), email = pend && pend.code === code ? pend.email : (store.get('payer', {}).email || '');
    // status_id ToyyibPay: 1 berjaya, 2 belum selesai (masih diproses), 3 gagal
    const status = q.get('status'), belum = status === '2';
    if (status !== '1' && !belum) { bilDisemak = true; toast('Pembayaran tidak selesai. Tiada caj dikenakan.', 4500); return; }
    bilDisemak = !!email;
    if (!Akaun.active) { await Akaun.ready; }
    // Belum log masuk: semakBil() mencuba lagi sebaik sahaja akaun aktif
    if (!Akaun.active) bilDisemak = false;
    if (!email) { $('#restoreCode').value = code; $('#restore').open = true; toast(`Masukkan e-mel pembayaran untuk mengaktifkan Premium.${belum ? ' Jangan bayar semula.' : ''}`, 4500); return; }
    toast('Mengesahkan pembayaran…', 8000);
    for (let i = 0; i < 4; i++) {
      try { await claim(code, email); return; }
      catch (err) {
        const pending = !!(err.data && err.data.pending);
        if (pending && i < 3) { await new Promise(r => setTimeout(r, 4000)); continue; }
        $('#restoreCode').value = code; $('#restoreEmail').value = email; $('#restore').open = true;
        // Bil berstatus 2 yang belum direkodkan oleh ToyyibPay juga dianggap masih diproses
        if (pending || (belum && err.status === 402)) tandaDiproses(code, email);
        else toast(mesejTuntut(err) + (belum ? ' Jangan bayar semula.' : ''), 6000);
        return;
      }
    }
  }

  async function submitRestore(e) {
    e.preventDefault();
    if (!PAY_API) return toast('Pembayaran belum dibuka.');
    const btn = $('#restoreGo'); btn.disabled = true;
    try { await claim($('#restoreCode').value, $('#restoreEmail').value.trim()); $('#restore').open = false; }
    catch (err) {
      if (err.data && err.data.pending) tandaDiproses($('#restoreCode').value.trim(), $('#restoreEmail').value.trim());
      else toast(mesejTuntut(err), 5000);
    }
    btn.disabled = false;
  }

  /* ---------- Peristiwa ---------- */
  $('#planGrid').addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if (b) isNative ? buyNative(b.dataset.buy) : openCheckout(b.dataset.buy); });
  $('#trialGo').addEventListener('click', async () => {
    if (!Akaun.active) { Akaun.open(); return; }
    const b = $('#trialGo'); b.disabled = true;
    try {
      const d = await Akaun.call('/akaun/percubaan');
      lic = await verify(d.licence);
      Akaun.info.trialUsed = true;
      announce();
      toast('Percubaan aktif selama 1 hari (24 jam). Tanya AI Fiqh kini 20 soalan sehari.', 4500);
      location.hash = '#ibadah/fiqh/tanya';
    } catch (e) { toast(e.message, 4500); if (e.data && e.data.code === 'used') { Akaun.info.trialUsed = true; render(); } }
    b.disabled = false;
  });
  $('#proGuestGo').addEventListener('click', () => Akaun.open());
  if (isNative) {
    // Peraturan kedai app: tiada sebutan bayaran luar dalam app
    $$('[data-web-only]').forEach(el => el.remove());
    $('#storeRestore').addEventListener('click', async () => {
      if (!Akaun.active) { Akaun.open(); return; }
      // Android: restorePurchases() plugin mengakui setiap pembelian sebelum pelayan merekodkannya; getPurchases sudah memadai
      if (IOS) try { await IAP.restorePurchases(); } catch {}
      await refreshEntitlements(); playCuba = 0; await sahkanPlay(true); announce();
      if (playMasalah && !lesenPlay()) { toast(playMasalah.mesej, 6000); return; }
      toast(api.plan ? `Pelan ${PLANS[api.plan].name} dipulihkan.` : 'Tiada langganan aktif ditemui untuk akaun ini.', 4000);
    });
    $('#proStatus').addEventListener('click', async e => {
      const b = e.target.closest('[data-play-semula]'); if (!b) return;
      b.disabled = true; playCuba = 0;
      await refreshEntitlements(); await sahkanPlay(true); announce();
      if (lesenPlay()) toast('Langganan disahkan. Tanya AI Fiqh kini 20 soalan sehari.', 4000);
    });
    $('#storeManage').addEventListener('click', () => IAP && IAP.manageSubscriptions().catch(() => toast('Buka tetapan langganan dalam kedai app.')));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshEntitlements().then(() => sahkanPlay()).then(announce); });
  } else {
    $$('[data-native-only]').forEach(el => el.remove());
    $('#payForm').addEventListener('submit', submitCheckout);
    $('#payCancel').addEventListener('click', () => $('#payDlg').close());
    $('#restoreForm').addEventListener('submit', submitRestore);
    $('#proStatus').addEventListener('click', e => { const b = e.target.closest('[data-bil-semula]'); if (b && bilDiproses) semakSemula(b); });
    window.addEventListener('pageshow', () => { const b = $('#payGo'); b.disabled = false; b.textContent = 'Teruskan ke pembayaran'; });
  }
  // Kemas kini kiraan masa percubaan
  setInterval(() => { if (lic && !isNative) { if (!validLic()) { lic = null; announce(); } else $('#proStatus').innerHTML = statusHTML(); } }, 60000);

  // Lesen datang daripada pelayan akaun; sahkan semula setiap kali akaun berubah
  async function loadLicence() { lic = Akaun.licence ? await verify(Akaun.licence) : null; }
  document.addEventListener('akaunchange', () => {
    if (!Akaun.user) { playMasalah = playInfo = playAkhir = bilDiproses = null; clearTimeout(playMasa); storeTrial = false; }
    loadLicence().then(announce).then(() => segarPlay()).then(semakBil);
  });

  async function load() {
    // Lesen dan percubaan lama yang tidak terikat pada akaun tidak lagi digunakan
    store.set('trial', null); store.set('license', null);
    await Promise.all([isNative ? loadProducts() : null, isNative ? refreshEntitlements() : null, Akaun.ready.catch(() => {}).then(loadLicence)]);
  }
  // handleReturn dipanggil dahulu supaya bil dalam pautan kembali tidak disemak dua kali
  api.ready = load().then(() => { announce(); if (isNative) { segarPlay(); return; } handleReturn(); bilSedia = true; semakBil(); });
  return api;
})();
