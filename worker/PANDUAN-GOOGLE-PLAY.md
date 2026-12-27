# Panduan langganan Google Play (app Android)

Panduan ini untuk pemilik. Selepas semua langkah siap, orang yang melanggan dalam app Android mendapat Tanya AI Fiqh tanpa had, dan pelayan mengesahkan setiap langganan terus dengan Google.

**Ikut susunan ini.** Jangan aktifkan langganan untuk orang awam sebelum rahsia dalam Langkah 4 dipasang. Tanpa rahsia itu pelayan tidak dapat mengesahkan pembelian, jadi app versi baharu tidak akan membuka tetingkap bayaran.

Nama menu di Play Console dan Google Cloud kadang-kadang berubah. Jika nama yang ditulis di sini tiada, cari nama yang paling hampir.

## Sebelum bermula
- Akaun Google Play Console yang telah disahkan, dengan profil pembayaran (untuk menerima wang).
- App `com.arrushd.app` telah dimuat naik sekurang-kurangnya ke **Internal testing** (Ujian dalaman). Google hanya membuka halaman langganan selepas itu.

## Langkah 1: Cipta langganan
Play Console > pilih Ar-Rushd > **Monetize with Play > Products > Subscriptions > Create subscription**.

| Ruang | Isi tepat seperti ini |
|---|---|
| Product ID | `bl_lengkap` |
| Name | Ar-Rushd Premium |

ID tidak boleh ditukar atau digunakan semula selepas dicipta. Semak ejaan dahulu.

Kemudian tekan **Add base plan**:

| Ruang | Isi |
|---|---|
| Base plan ID | `bulanan` |
| Type | Auto-renewing |
| Billing period | Monthly (1 bulan) |
| Price | Malaysia: RM17.90 (laman web kekal RM15; beza menampung yuran kedai) |

Tempoh ihsan (grace period) dan tahanan akaun (account hold) boleh dibiarkan pada nilai asal. Pelayan sudah mengendalikan kedua-duanya. Simpan. Tekan **Activate** hanya apabila anda bersedia untuk menguji.

## Langkah 2: Cipta percubaan 3 hari
Dalam langganan yang sama, tekan **Add offer** dan pilih base plan `bulanan`:

| Ruang | Isi |
|---|---|
| Offer ID | `percuma-3-hari` |
| Eligibility | New customer acquisition (pelanggan baharu, belum pernah melanggan) |
| Phase | Free trial, 3 days |

Simpan dan aktifkan.

## Langkah 3: Cipta akaun perkhidmatan
Akaun perkhidmatan ialah "pekerja robot" yang digunakan pelayan untuk bertanya kepada Google sama ada seseorang benar-benar melanggan.

**Di Google Cloud** (<https://console.cloud.google.com>):
1. Cipta projek baharu, contohnya `arrushd-play`. Projek yang berasingan lebih selamat daripada menggunakan projek lain.
2. Cari **Google Play Android Developer API** dan tekan **Enable**.
3. Pergi ke **IAM & Admin > Service Accounts > Create service account**. Nama: `pengesah-langganan`.
4. Apabila ditanya tentang peranan (role) projek, **biarkan kosong** dan teruskan. Ia tidak memerlukan apa-apa kuasa dalam Google Cloud.
5. Buka akaun itu > **Keys > Add key > Create new key > JSON**. Satu fail dimuat turun. **Fail ini rahsia seperti kata laluan bank.**
6. Salin alamat e-mel akaun itu (berakhir dengan `.iam.gserviceaccount.com`).

**Di Play Console:**
1. Halaman utama > **Users and permissions > Invite new users**. Tampal alamat e-mel tadi.
2. Di bawah **App permissions**, tambah **Ar-Rushd sahaja**.
3. Tandakan dua kebenaran ini sahaja:
   - **View financial data, orders, and cancellation survey responses** (untuk membaca status langganan);
   - **Manage orders and subscriptions** (untuk mengakui pembelian).
4. Jangan beri Admin, Release atau kebenaran lain. Tekan **Invite user**.

Kebenaran baharu kadang-kadang mengambil masa sehingga sehari dua untuk berfungsi.

## Langkah 4: Simpan rahsia di GitHub
1. GitHub > repo `bijak-labur` > **Settings > Secrets and variables > Actions > New repository secret**.
2. Name: `GOOGLE_PLAY_SA`
3. Secret: buka fail JSON dengan Notepad atau TextEdit, salin **semua** kandungannya daripada `{` hingga `}`, dan tampal.
4. Tekan **Add secret**, kemudian **padam fail JSON** daripada komputer dan tong sampah.
5. **Actions > Pelayan pembayaran > Run workflow** pada cawangan `main`.

Rahsia ini hanya disimpan di GitHub Secrets. Jangan hantar melalui WhatsApp, e-mel, issue atau sembang AI, dan jangan masukkan dalam mana-mana fail repo.

Untuk menyemak, buka <https://bijak-labur-premium.khanz-amir.workers.dev/>. Anda patut melihat `"play":true`. Ini bermaksud rahsia sudah ada; ujian dalam Langkah 5 pula memastikan kebenarannya betul.

## Langkah 5: Uji tanpa membayar
1. Play Console > **Settings > License testing**. Tambah alamat Gmail telefon ujian anda, dan simpan.
2. Tambah Gmail yang sama sebagai penguji dalam **Internal testing**, buka pautan jemputan, dan pasang app dari Google Play.
3. Buka app, **log masuk akaun Ar-Rushd**, pergi ke Premium dan tekan butang langgan.
4. Tetingkap Google mesti menyatakan bahawa ini pembelian ujian. Pilih **Test card, always approves**.

Apa yang patut berlaku:

| Ujian | Keputusan yang betul |
|---|---|
| Selepas membeli | "Pelan Premium aktif" dan Tanya AI menunjukkan tanpa had |
| Play Console > Order management | Pesanan **tidak** dibayar balik selepas kira-kira 5 minit. Jika dibayar balik, pengakuan gagal: semak kebenaran "Manage orders and subscriptions" |
| Tunggu 5 minit, buka semula app | Masih aktif. Dalam ujian, "sebulan" ialah 5 minit |
| Kad "always declines" semasa pembaharuan | Masih aktif semasa tempoh ihsan (5 minit), kemudian Premium terkunci |
| Batalkan dalam Google Play | Masih aktif sehingga tarikh tamat, kemudian terkunci |
| Log masuk akaun Ar-Rushd kedua pada telefon yang sama | "Langganan ini milik akaun Ar-Rushd lain" |

Langganan ujian diperbaharui paling banyak 6 kali, kemudian tamat sendiri. App percuma **Play Billing Lab** daripada Google boleh mempercepatkan ujian dan mengulang percubaan percuma.

## Selepas dilancarkan
- **Bayaran balik:** buat dalam Play Console > Order management. Pilih juga pilihan untuk menarik balik hak (revoke / remove entitlement); jika tidak, Google membiarkan langganan itu aktif. Pelayan mengesannya dalam masa kira-kira 12 jam apabila app dibuka, dan lesen lama tamat dalam 24 jam.
- **Pembeli tersalah akaun Ar-Rushd:** minta dia log masuk dengan akaun yang digunakan semasa membeli. Satu langganan hanya untuk satu akaun.
- **Rahsia terdedah atau hilang:** Google Cloud > akaun perkhidmatan > Keys > padam kunci lama, cipta kunci baharu, dan ulang Langkah 4.

## Jika ada masalah

| Mesej | Sebab yang biasa |
|---|---|
| "Langganan melalui Google Play belum dibuka" | Rahsia `GOOGLE_PLAY_SA` belum ada, atau aliran kerja belum dijalankan |
| "pelayan kami belum dapat mengesahkannya" | Kebenaran dalam Play Console belum berkuat kuasa, API belum di-Enable, atau JSON tidak disalin sepenuhnya. Cuba lagi kemudian |
| "Google Play tidak mengenali pembelian ini" | App dibina dengan ID pakej lain, atau akaun perkhidmatan tidak diberi akses kepada Ar-Rushd |
| Butang langgan tiada harga | Produk atau base plan belum diaktifkan, atau ID tersalah eja |

App iPhone belum disambungkan kepada pengesahan ini.
