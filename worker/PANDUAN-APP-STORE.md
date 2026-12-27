# Panduan app iPhone dan langganan App Store

Panduan ini untuk pemilik. Kod app, binaan automatik dan pengesahan langganan sudah siap. Langkah di bawah hanya boleh dibuat oleh pemilik akaun Apple.

**Ikut susunan ini.** Tanpa rahsia dalam Langkah 4, app tidak akan membuka tetingkap bayaran.

Nama menu App Store Connect kadang-kadang berubah. Jika nama di sini tiada, cari nama yang paling hampir.

## Langkah 1: Akaun Apple Developer
1. Daftar **Apple Developer Program** di <https://developer.apple.com/programs/>. Yuran dibayar setiap tahun.
2. Dalam App Store Connect > **Business**, terima **Paid Apps Agreement** dan isi maklumat bank serta cukai. Langganan tidak dapat dimuatkan dalam app sebelum perjanjian ini aktif.

## Langkah 2: Cipta app
App Store Connect > **Apps > + > New App**.

| Ruang | Isi |
|---|---|
| Platform | iOS |
| Name | Ar-Rushd |
| Primary language | Malay |
| Bundle ID | `com.arrushd.app` |
| SKU | `arrushd` |

Jika Bundle ID tiada dalam senarai, daftarkan `com.arrushd.app` dan `com.arrushd.app.widget` di developer.apple.com > **Certificates, Identifiers & Profiles > Identifiers** dahulu.

## Langkah 3: Muat naik automatik ke TestFlight
1. App Store Connect > **Users and Access > Integrations > App Store Connect API > Team Keys > +**. Peranan: **App Manager**. Jika tandatangan automatik ditolak, kunci itu perlu peranan **Admin**.
2. Muat turun fail `.p8`. Fail ini hanya boleh dimuat turun **sekali**.
3. GitHub > repo `bijak-labur` > **Settings > Secrets and variables > Actions**, tambah:

| Nama rahsia | Isi |
|---|---|
| `APPSTORE_API_KEY_ID` | Key ID |
| `APPSTORE_ISSUER_ID` | Issuer ID |
| `APPSTORE_API_PRIVATE_KEY` | semua isi fail `.p8` |
| `APPLE_TEAM_ID` | Team ID (developer.apple.com > Membership) |

4. GitHub > **Actions > iOS > Run workflow**. App yang ditandatangani dihantar ke TestFlight.

## Langkah 4: Langganan RM17.90
1. App Ar-Rushd > **Monetization > Subscriptions**. Cipta kumpulan `Ar-Rushd Premium`, kemudian langganan:

| Ruang | Isi tepat seperti ini |
|---|---|
| Reference name | Ar-Rushd Premium |
| Product ID | `bl.lengkap.bulanan` |
| Duration | 1 month |
| Price | Malaysia: RM17.90 (atau titik harga paling hampir) |

2. Percubaan (pilihan): **Introductory offer > Free > 3 days**.
3. **Users and Access > Integrations > In-App Purchase > +**. Ini kunci yang **berbeza** daripada kunci Langkah 3.
4. Tambah tiga rahsia di GitHub:

| Nama rahsia | Isi |
|---|---|
| `APPLE_IAP_KEY` | semua isi fail `.p8` kunci In-App Purchase |
| `APPLE_IAP_KEY_ID` | Key ID kunci itu |
| `APPLE_IAP_ISSUER_ID` | Issuer ID pada halaman In-App Purchase |

5. GitHub > **Actions >** aliran kerja pelayan Premium (`worker.yml`) **> Run workflow**. Buka alamat pelayan; `"apple":true` bermaksud rahsia sudah dipasang.
6. Simpan fail `.p8` di tempat selamat atau padamkannya. Jangan hantar melalui chat atau e-mel.

## Langkah 5: Uji dengan TestFlight
1. Pasang app melalui TestFlight dan log masuk.
2. Beli langganan. Pembelian TestFlight tidak dicaj. Halaman Premium mesti memaparkan "Langganan App Store, sah hingga".
3. Tanya lebih daripada 5 soalan di Tanya AI Fiqh.
4. Uji notifikasi azan, widget waktu solat, jadual dan **Padam akaun**.

## Langkah 6: Hantar untuk semakan
- **App Privacy:** nama, e-mel, ID pengguna, ID peranti, lokasi tepat, gambar, kandungan pengguna dan sejarah pembelian. Semua "App Functionality", dipautkan kepada pengguna, **tiada** penjejakan. Padankan dengan `ios/App/App/PrivacyInfo.xcprivacy`.
- **Privacy Policy URL:** `https://siswacap.my/privacy.html`
- **Sign-in information:** beri Apple satu akaun ujian (e-mel dan kata laluan) yang dicipta khas untuk mereka.
- Lampirkan langganan itu pada versi pertama yang dihantar.
