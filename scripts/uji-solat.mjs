/* Ujian data waktu solat tanpa rangkaian: node scripts/uji-solat.mjs
   Penukar e-Solat JAKIM, sandaran dalam fetch-solat.mjs (dijalankan dalam folder sementara dengan rangkaian palsu) dan ayat sumber halaman negeri. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tukarJakim, ambilJakim, SUMBER_JAKIM } from './solat-jakim.mjs';
import { bina } from './bina-solat-negeri.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), baca = f => readFileSync(join(ROOT, f), 'utf8');
const BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'], W = ['imsak', 'fajr', 'syuruk', 'dhuha', 'dhuhr', 'asr', 'maghrib', 'isha'];
const dua = n => String(n).padStart(2, '0');
/* Bentuk jawapan e-Solat yang sebenar (disemak 29 Disember 2026), dibina daripada fail data/solat */
const jawapan = j => ({ status: 'OK!', periodType: 'duration', zone: j.zone, prayerTime: j.prayers.map(p => ({ hijri: p.hijri, date: `${dua(p.day)}-${BULAN[j.month_number - 1]}-${j.year}`, day: 'Friday',
  ...Object.fromEntries(W.map(k => [k, new Date((p[k] + 28800) * 1000).toISOString().slice(11, 19)])) })) });
const contoh = readdirSync(join(ROOT, 'data/solat')).filter(f => f.startsWith('WLY01-')).sort()[0], asal = JSON.parse(baca('data/solat/' + contoh)), { year: Y, month_number: M } = asal, YM = `${Y}-${dua(M)}`;

/* 1. Penukar */
const t = tukarJakim(jawapan(asal), 'WLY01', Y, M);
assert.deepEqual(t.prayers, asal.prayers, 'sama dengan data sedia ada hingga ke saat'); assert.equal(t.month, asal.month); assert.equal(t.sumber, SUMBER_JAKIM);
for (const [nama, ubah] of Object.entries({
  'zon lain': j => { j.zone = 'JHR01'; }, 'status': j => { j.status = 'NO_RECORD!'; }, 'hari kurang': j => { j.prayerTime.pop(); }, 'tahun lain': j => { j.prayerTime[3].date = j.prayerTime[3].date.replace(/\d{4}$/, '2020'); },
  'turutan hari': j => { j.prayerTime.reverse(); }, 'masa kosong': j => { j.prayerTime[5].asr = ''; }, 'masa rosak': j => { j.prayerTime[5].asr = '25:00:00'; }, 'waktu terbalik': j => { j.prayerTime[5].maghrib = '10:00:00'; }, 'tiada senarai': j => { delete j.prayerTime; }, 'Hijri': j => { j.prayerTime[0].hijri = '<b>'; }
})) { const j = jawapan(asal); ubah(j); assert.throws(() => tukarJakim(j, 'WLY01', Y, M), /e-Solat WLY01/, nama); }
await assert.rejects(ambilJakim('WLY01', Y, M, async () => new Response('x', { status: 500 })), /HTTP 500/);

/* 2. fetch-solat.mjs: 404 di api.waktusolat.app -> e-Solat; fail sedia ada kekal; data rosak tidak disimpan; berhenti selepas 3 kegagalan */
const kini = new Date(Date.now() + 288e5), ym = i => new Date(Date.UTC(kini.getUTCFullYear(), kini.getUTCMonth() + i, 1)).toISOString().slice(0, 7);
function jalan(kes, zon, sediaAda = {}) {
  const d = mkdtempSync(join(tmpdir(), 'uji-solat-'));
  try {
    mkdirSync(join(d, 'data/solat'), { recursive: true }); mkdirSync(join(d, 'js'));
    writeFileSync(join(d, 'js/solat.js'), baca('js/solat.js')); writeFileSync(join(d, 'data/solat/zones.json'), JSON.stringify(zon.map(z => ({ jakimCode: z }))));
    for (const [f, v] of Object.entries(sediaAda)) writeFileSync(join(d, 'data/solat', f), v);
    // Bulan palsu: waktu hari yang sama setiap hari (sah bagi semakZon di Kuala Lumpur), Zohor mengikut istiwa kira-kira 1:20 tengah hari
    writeFileSync(join(d, 'palsu.mjs'), `
      import { appendFileSync } from 'node:fs';
      const kes = ${JSON.stringify(kes)}, B = ${JSON.stringify(BULAN)}, asalTunggu = globalThis.setTimeout;
      globalThis.setTimeout = (f, ms, ...a) => asalTunggu(f, ms > 10000 ? ms : 0, ...a);
      const had = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
      globalThis.fetch = async (u, o = {}) => {
        appendFileSync('log.txt', u + '\\n');
        if (u.endsWith('/zones')) return kes.zones === false ? new Response('x', { status: 404 }) : Response.json(${JSON.stringify(zon.map(z => ({ jakimCode: z })))});
        if (u.includes('waktusolat.app')) return new Response('{}', { status: 404 });
        if (!u.startsWith('https://www.e-solat.gov.my/')) throw new Error('hos luar ' + u);
        if (kes.jakim === 500) return new Response('x', { status: 500 });
        const z = u.slice(-5), [y, m] = o.body.get('datestart').split('-').map(Number);
        const n = Math.round((Date.UTC(y, m - 1, 15) - Date.UTC(y, 0, 1)) / 864e5) + 1, b = 2 * Math.PI * (n - 81) / 364, z0 = Math.round(720 + 4 * (120 - 101.7) - (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)) + 5) + (kes.geser || 0);
        const j = mnt => String(Math.floor(mnt / 60)).padStart(2, '0') + ':' + String(mnt % 60).padStart(2, '0') + ':00';
        return Response.json({ status: 'OK!', zone: z, prayerTime: Array.from({ length: had(y, m) }, (_, i) => ({ hijri: '1448-07-' + String(i % 29 + 1).padStart(2, '0'), date: String(i + 1).padStart(2, '0') + '-' + B[m - 1] + '-' + y,
          imsak: j(z0 - 445), fajr: j(z0 - 435), syuruk: j(z0 - 363), dhuha: j(z0 - 338), dhuhr: j(z0), asr: j(z0 + 200), maghrib: j(z0 + 358), isha: j(z0 + 432) })) });
      };`);
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(join(d, 'palsu.mjs')).href, join(ROOT, 'scripts/fetch-solat.mjs')], { cwd: d, encoding: 'utf8', env: { ...process.env, HIJRI: '' }, timeout: 60000 });
    const ada = readdirSync(join(d, 'data/solat')).filter(f => f !== 'zones.json').sort();
    return { kod: r.status, out: r.stdout + r.stderr, log: existsSync(join(d, 'log.txt')) ? readFileSync(join(d, 'log.txt'), 'utf8').trim().split('\n').filter(u => u.includes('e-solat')) : [], ada, isi: f => readFileSync(join(d, 'data/solat', f), 'utf8') };
  } finally { rmSync(d, { recursive: true, force: true }); }
}
let r = jalan({}, ['WLY01', 'SGR01'], { [`SGR01-${ym(0)}.json`]: '"lama"', 'SGR01-2020-01.json': '{}' });
assert.equal(r.kod, 0, r.out); assert.deepEqual(r.ada, [`SGR01-${ym(0)}.json`, `SGR01-${ym(1)}.json`, `WLY01-${ym(0)}.json`, `WLY01-${ym(1)}.json`]);
assert.equal(r.log.length, 3, 'hanya fail yang tiada diminta daripada e-Solat'); assert.match(r.out, /3 daripada e-Solat JAKIM, 1 fail lama dikekalkan, 0 tiada/);
r = jalan({ zones: false }, ['WLY01']); assert.equal(r.kod, 0, 'senarai zon sedia ada digunakan'); assert.equal(r.ada.length, 2);
r = jalan({ jakim: 500 }, ['WLY01', 'SGR01', 'SGR02', 'SGR03']); assert.equal(r.kod, 1); assert.deepEqual(r.ada, []); assert.equal(r.log.length, 3, 'berhenti selepas 3 kegagalan berturut-turut'); assert.match(r.out, /8 tiada: /);
r = jalan({ geser: 30 }, ['WLY01']); assert.equal(r.kod, 1); assert.deepEqual(r.ada, [], 'data yang tersasar setengah jam tidak disimpan');

/* 3. Halaman negeri menyatakan sumber sebenar */
const kl = 'waktu-solat/wilayah-persekutuan.html', hal = tapis => bina({ tarikh: `${YM}-01`, baca: f => { const s = baca(f), m = f.match(/data\/solat\/([A-Z]{3}\d\d)-/); if (!m) return s; const j = JSON.parse(s); delete j.sumber; if (tapis(m[1])) j.sumber = SUMBER_JAKIM; return JSON.stringify(j); } });
let h = hal(() => false); assert.deepEqual(h.ralat, []); assert.match(h.fail.get(kl), /diambil melalui api\.waktusolat\.app dan ditukar/);
h = hal(() => true); assert.match(h.fail.get(kl), /diambil terus daripada portal e-Solat JAKIM dan ditukar/); assert.match(h.fail.get('waktu-solat/index.html'), /mengikut zon, terus daripada portal e-Solat JAKIM\. Untuk/);
h = hal(z => z === 'WLY02'); assert.match(h.fail.get(kl), /melalui api\.waktusolat\.app dan terus daripada portal e-Solat JAKIM \(sesetengah zon, [A-Z][a-z]+ \d{4}\), kemudian ditukar/); assert.match(h.fail.get('waktu-solat/johor.html'), /melalui api\.waktusolat\.app dan ditukar/);
assert.match(h.fail.get('waktu-solat/index.html'), /melalui api\.waktusolat\.app dan terus daripada portal e-Solat JAKIM \(sesetengah zon, [A-Z][a-z]+ \d{4}\)\. Untuk/);
console.log('uji-solat: semua ujian lulus');
