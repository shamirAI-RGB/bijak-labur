/* Ar-Rushd: soalan fiqh yang kerap ditanya dengan jawapan yang sudah disediakan (tanpa AI, tanpa log masuk, tidak dikira dalam 5 soalan percuma).
   Setiap jawapan diterbitkan hanya daripada satu masalah dalam js/fiqh-data.js, dan dalil masalah itu dipaparkan bersamanya.
   Apabila menambah soalan: [masalah, soalan, jawapan, kata carian tambahan, fatwa tambahan]. Masalah atau hukum yang tiada dalam
   js/fiqh-data.js mesti ditambah di sana dahulu bersama rujukan yang telah dibuka. Jangan tulis maksud ayat dengan perkataan sendiri. */
const FiqhSoalan = (function () {
  const S = [
    /* Taharah */
    ['wuduk', 'Apakah rukun wuduk?', 'Rukun wuduk dalam mazhab Syafie ada enam: niat, membasuh muka, membasuh kedua-dua tangan hingga siku, menyapu sebahagian kepala, membasuh kedua-dua kaki hingga buku lali, dan tertib.', 'cara ambil wudhu air sembahyang fardu'],
    ['wuduk', 'Adakah niat wajib ketika berwuduk?', 'Ya. Niat ialah rukun pertama wuduk dalam mazhab Syafie, bersandarkan hadis bahawa setiap amalan dinilai berdasarkan niat.', 'wudhu lupa'],
    ['wuduk', 'Perlukah menyapu seluruh kepala ketika berwuduk?', 'Tidak. Dalam mazhab Syafie, rukunnya ialah menyapu sebahagian kepala sahaja.', 'wudhu rambut'],
    ['wuduk', 'Wajibkah berkumur dan memasukkan air ke hidung ketika berwuduk?', 'Tidak wajib dalam mazhab Syafie, kerana kedua-duanya tidak termasuk dalam enam rukun wuduk.', 'wudhu mulut'],
    ['wuduk', 'Sahkah wuduk yang tidak mengikut tertib?', 'Tidak sah dalam mazhab Syafie, kerana tertib (mengikut susunan) ialah salah satu daripada enam rukun wuduk.', 'wudhu urutan turutan'],
    ['wuduk', 'Sahkah solat tanpa wuduk?', 'Tidak sah. Hadis Abu Hurairah menyebut solat orang yang berhadas tidak diterima sehingga dia berwuduk. Jika tiada air atau tidak boleh menggunakan air kerana sakit, tayammum menggantikannya.', 'wudhu lupa sembahyang'],
    ['batal-wuduk', 'Apakah perkara yang membatalkan wuduk?', 'Matan Abi Syuja\' menyebut enam: keluar sesuatu dari qubul atau dubur, tidur yang tidak tetap punggungnya, hilang akal kerana mabuk atau sakit, bersentuh kulit lelaki dan perempuan ajnabi tanpa lapik, menyentuh kemaluan dengan tapak tangan, dan menyentuh lingkaran dubur.', 'wudhu batal sebab'],
    ['batal-wuduk', 'Adakah bersentuh kulit suami isteri membatalkan wuduk?', 'Ya, dalam mazhab Syafie, jika bersentuh tanpa lapik. Suami dan isteri bukan mahram antara satu sama lain, jadi hukumnya sama dengan bersentuh ajnabi. Mazhab lain mempunyai pandangan yang berbeza.', 'wudhu sentuh pegang tangan pasangan'],
    ['batal-wuduk', 'Adakah tidur membatalkan wuduk?', 'Ya, jika punggung tidak tetap di tempat duduk, contohnya tidur berbaring. Tidur dalam keadaan duduk dengan punggung yang tetap tidak membatalkannya menurut Matan Abi Syuja\'.', 'wudhu tertidur'],
    ['batal-wuduk', 'Adakah kentut membatalkan wuduk?', 'Ya. Apa-apa yang keluar dari qubul atau dubur membatalkan wuduk, termasuk angin.', 'wudhu buang angin kencing'],
    ['batal-wuduk', 'Adakah menyentuh kemaluan membatalkan wuduk?', 'Ya, dalam mazhab Syafie, jika disentuh dengan tapak tangan tanpa lapik.', 'wudhu sentuh'],
    ['batal-wuduk', 'Adakah pengsan membatalkan wuduk?', 'Ya. Hilang akal, sama ada kerana sakit atau mabuk, membatalkan wuduk.', 'wudhu pitam mabuk'],
    ['mandi-wajib', 'Apakah sebab yang mewajibkan mandi?', 'Enam sebab: bersetubuh, keluar mani, mati, haid, nifas dan melahirkan anak.', 'mandi junub hadas besar'],
    ['mandi-wajib', 'Bagaimana cara mandi wajib?', 'Berniat, menghilangkan najis pada badan jika ada, dan meratakan air ke seluruh rambut dan kulit. Matan Abi Syuja\' mengira ketiga-tiganya sebagai fardu, manakala Jabatan Mufti Wilayah Persekutuan menyebut dua rukun: niat dan meratakan air.', 'mandi junub hadas besar niat rukun'],
    ['mandi-wajib', 'Perlukah air sampai ke semua rambut ketika mandi wajib?', 'Ya. Air wajib diratakan ke seluruh rambut dan kulit.', 'mandi junub kepala'],
    ['mandi-wajib', 'Adakah wanita wajib mandi selepas haid dan nifas?', 'Ya. Haid, nifas dan melahirkan anak ialah antara sebab yang mewajibkan mandi.', 'perempuan period bersalin junub'],
    ['tayammum', 'Bilakah boleh bertayammum?', 'Apabila tiada air, atau tidak boleh menggunakan air kerana sakit. Tayammum ialah keringanan (rukhsah) yang disebut dalam Al-Quran.', 'tayamum syarat'],
    ['tayammum', 'Bolehkah tayammum menggantikan mandi wajib?', 'Boleh. Tayammum menggantikan wuduk dan juga mandi wajib apabila tiada air atau tidak boleh menggunakan air kerana sakit.', 'tayamum junub'],
    ['tayammum', 'Apakah bahan yang digunakan untuk tayammum?', 'Debu tanah yang suci.', 'tayamum pasir'],
    ['air', 'Apakah air yang sah untuk bersuci?', 'Matan Abi Syuja\' menyebut tujuh: air hujan, air laut, air sungai, air perigi, air mata air, air salji dan air embun beku.', 'mutlak wuduk wudhu'],
    ['air', 'Sahkah berwuduk dengan air laut?', 'Sah, walaupun airnya masin. Hadis Abu Hurairah menyebut air laut suci lagi menyucikan.', 'wudhu masin pantai'],

    /* Solat */
    ['fardu-solat', 'Siapakah yang wajib menunaikan solat lima waktu?', 'Setiap Muslim yang baligh dan berakal. Solat ialah rukun Islam yang kedua dan mesti ditunaikan dalam waktunya.', 'sembahyang fardu'],
    ['waktu', 'Bolehkah solat sebelum masuk waktu?', 'Tidak sah. Solat fardu ialah kewajipan yang telah ditentukan waktunya.', 'sembahyang awal azan'],
    ['waktu', 'Apakah hukum melewatkan solat sehingga habis waktu?', 'Berdosa jika dilakukan tanpa uzur, kerana solat mesti ditunaikan dalam waktunya.', 'sembahyang lambat tangguh tinggal qada'],
    ['fatihah', 'Adakah makmum wajib membaca al-Fatihah?', 'Ya, dalam mazhab Syafie. Al-Fatihah ialah rukun dalam setiap rakaat bagi imam, makmum dan orang yang solat bersendirian. Makmum yang masuk lewat ketika imam sudah rukuk mempunyai huraian khusus dalam kitab.', 'sembahyang imam jemaah'],
    ['fatihah', 'Sahkah solat tanpa membaca al-Fatihah?', 'Tidak sah dalam mazhab Syafie, kerana al-Fatihah ialah rukun solat dalam setiap rakaat.', 'sembahyang lupa'],
    ['jemaah', 'Apakah hukum solat berjemaah?', 'Menurut pendapat yang lebih sahih (al-asah) dalam Minhaj al-Talibin, solat berjemaah bagi fardu lima waktu ialah fardu kifayah bagi lelaki. Ada ulama Syafie yang menganggapnya sunat muakkad.', 'sembahyang masjid surau wajib'],
    ['jemaah', 'Berapakah pahala solat berjemaah?', 'Hadis Ibn Umar menyebut solat berjemaah 27 darjat lebih utama daripada solat bersendirian.', 'sembahyang ganda kelebihan'],
    ['jumaat', 'Siapakah yang wajib solat Jumaat?', 'Lelaki Muslim yang baligh, berakal, merdeka, sihat dan bermukim.', 'sembahyang syarat'],
    ['jumaat', 'Adakah wanita wajib solat Jumaat?', 'Tidak. Solat Jumaat diwajibkan ke atas lelaki yang cukup syarat.', 'sembahyang perempuan'],
    ['jumaat', 'Adakah musafir wajib solat Jumaat?', 'Tidak. Bermukim ialah salah satu syarat wajib solat Jumaat.', 'sembahyang perjalanan jalan jauh'],
    ['jumaat', 'Bolehkah berniaga ketika azan Jumaat?', 'Apabila azan Jumaat dilaungkan, urusan jual beli hendaklah ditinggalkan oleh orang yang wajib menunaikan solat Jumaat.', 'jual beli kedai kerja'],
    ['jamak-qasar', 'Berapakah jarak yang membolehkan solat jamak dan qasar?', 'Di Malaysia, jarak yang diguna pakai ialah 2 marhalah, kira-kira 81 km.', 'sembahyang musafir kilometer perjalanan jauh'],
    ['jamak-qasar', 'Bolehkah jamak dan qasar jika pulang pada hari yang sama?', 'Boleh. Pejabat Mufti Wilayah Persekutuan menyatakan musafir melebihi 2 marhalah (kira-kira 81 km) boleh jamak dan qasar walaupun pulang hari dan tidak bermalam, jika destinasinya jelas dan perjalanan itu bukan untuk maksiat.', 'solat sembahyang musafir balik hari'],
    ['jamak-qasar', 'Apakah beza solat jamak dengan solat qasar?', 'Qasar ialah memendekkan solat empat rakaat menjadi dua rakaat. Jamak ialah menghimpunkan dua solat dalam satu waktu. Musafir yang memenuhi syarat boleh melakukan kedua-duanya.', 'sembahyang musafir maksud'],
    ['jamak-qasar', 'Bolehkah solat Subuh dan Maghrib diqasarkan?', 'Tidak. Qasar hanya untuk solat empat rakaat, iaitu Zohor, Asar dan Isyak.', 'sembahyang musafir pendek'],

    /* Puasa */
    ['ramadan', 'Siapakah yang wajib berpuasa pada bulan Ramadan?', 'Setiap Muslim yang baligh, berakal dan mampu.', 'syarat wajib puasa'],
    ['niat', 'Bilakah waktu niat puasa Ramadan?', 'Pada waktu malam sebelum terbit fajar. Mazhab Syafie mensyaratkan niat pada waktu malam bagi puasa wajib seperti Ramadan, qada dan nazar.', 'sahur subuh'],
    ['niat', 'Perlukah berniat puasa setiap malam pada bulan Ramadan?', 'Ya. Dalam mazhab Syafie, niat puasa wajib diperbaharui bagi setiap hari.', 'sebulan sekali'],
    ['niat', 'Bagaimana jika terlupa berniat puasa pada waktu malam?', 'Dalam mazhab Syafie, puasa wajib tidak sah tanpa niat pada waktu malam sebelum fajar. Rujuk Jabatan Mufti negeri anda untuk tindakan bagi hari tersebut.', 'lupa ramadan qada'],
    ['niat', 'Bolehkah berniat puasa sunat pada waktu pagi?', 'Boleh, sebelum gelincir matahari dan dengan syarat belum makan atau minum.', 'isnin khamis syawal enam'],
    ['terlupa', 'Batalkah puasa jika makan atau minum kerana terlupa?', 'Tidak batal. Berhenti sebaik sahaja teringat dan teruskan puasa seperti dalam hadis Abu Hurairah.', 'lupa termakan terminum'],
    ['sahur', 'Apakah hukum bersahur?', 'Sunat. Hadis Anas bin Malik menyebut pada sahur ada keberkatan. Puasa tetap sah tanpa sahur jika niatnya telah dibuat.', 'tak sahur puasa sah'],
    ['sahur', 'Bilakah waktu akhir untuk bersahur?', 'Makan dan minum dibolehkan sehingga terbit fajar sadiq, iaitu masuknya waktu Subuh.', 'imsak subuh'],
    ['qada-fidyah', 'Bolehkah musafir berbuka puasa?', 'Boleh. Musafir diharuskan berbuka dan wajib menggantikan (qada) puasa itu pada hari lain.', 'ramadan perjalanan jauh'],
    ['qada-fidyah', 'Bolehkah orang sakit tidak berpuasa?', 'Boleh. Orang sakit diharuskan berbuka dan wajib menggantikan (qada) pada hari lain selepas sembuh.', 'ramadan demam ubat'],
    ['qada-fidyah', 'Siapakah yang membayar fidyah puasa?', 'Fidyah, iaitu memberi makan orang miskin, dikenakan ke atas orang yang tidak mampu berpuasa. Kadar dan golongan lain yang berkaitan dirujuk kepada majlis agama negeri anda.', 'warga tua ganti ramadan'],

    /* Zakat */
    ['wajib-zakat', 'Bilakah harta wajib dizakatkan?', 'Apabila harta itu cukup nisab (kadar minimum) dan cukup haul (genap setahun) bagi jenis harta yang mensyaratkannya.', 'syarat zakat simpanan wang gaji pendapatan'],
    ['wajib-zakat', 'Apakah maksud nisab dan haul?', 'Nisab ialah kadar minimum harta yang mewajibkan zakat. Haul ialah tempoh genap setahun harta itu dimiliki.', 'zakat setahun'],
    ['asnaf', 'Siapakah yang layak menerima zakat?', 'Lapan asnaf sahaja: fakir, miskin, amil, muallaf, riqab (hamba), gharimin (orang berhutang), fisabilillah dan ibnu sabil (musafir).', 'golongan penerima bantuan'],
    ['asnaf', 'Bolehkah orang yang berhutang menerima zakat?', 'Boleh, di bawah asnaf gharimin. Kelayakan setiap permohonan dinilai oleh pusat zakat negeri.', 'hutang bantuan ptptn'],
    ['fitrah', 'Siapakah yang wajib membayar zakat fitrah?', 'Setiap Muslim yang hidup pada akhir Ramadan dan mempunyai lebihan makanan pada hari raya.', 'anak bayi keluarga'],
    ['fitrah', 'Berapakah kadar zakat fitrah?', 'Satu gantang makanan asasi bagi setiap orang. Di Malaysia, kadarnya dalam ringgit ditetapkan oleh majlis agama negeri masing-masing.', 'beras bayar wang duit'],
    ['fitrah', 'Bilakah waktu akhir membayar zakat fitrah?', 'Sebaik-baiknya sebelum solat hari raya, seperti dalam hadis Ibn Umar. Menurut Jabatan Mufti Wilayah Persekutuan, bayaran selepas solat hari raya adalah makruh, dan melewatkannya sehingga terbenam matahari 1 Syawal adalah haram serta wajib diqada.', 'tarikh akhir raya lewat'],
    ['zakat-saham', 'Adakah saham wajib dizakatkan?', 'Ya, jika cukup syaratnya. Jabatan Mufti Negeri Selangor memutuskan saham yang dilaburkan di pasaran modal dizakatkan seperti barang perniagaan. Kaedah kiraannya mengikut pusat zakat negeri masing-masing.', 'zakat pelaburan bursa kira'],
    ['zakat-saham', 'Adakah saham simpanan jangka panjang perlu dizakatkan?', 'Ya. Keputusan Jabatan Mufti Negeri Selangor merangkumi saham yang dibeli untuk dagangan dan juga saham pegangan, jika cukup syaratnya.', 'zakat pelaburan hold'],

    /* Muamalat dan pelaburan */
    ['jual-beli', 'Apakah rukun jual beli?', 'Penjual, pembeli, barang, harga dan sighah (ijab dan kabul). Jual beli juga mesti dibuat dengan saling reda dan tanpa penipuan.', 'syarat sah berniaga akad'],
    ['jual-beli', 'Apakah hukum berniaga?', 'Asalnya harus, selagi cukup rukun jual beli dan tiada penipuan, riba, judi atau gharar.', 'perniagaan jual beli bisnes'],
    ['riba', 'Apakah hukum riba?', 'Haram secara qat\'i. Riba termasuk faedah ke atas pinjaman dan lebihan dalam tukaran barang ribawi.', 'interest bunga dosa'],
    ['riba', 'Adakah faedah pinjaman bank termasuk riba?', 'Ya. Faedah yang dikenakan ke atas pinjaman wang ialah riba, dan ia haram. Pembiayaan Islam menggunakan akad yang berbeza, jadi semak akadnya sebelum menandatangani.', 'interest bunga loan hutang kad kredit konvensional'],
    ['riba', 'Adakah orang yang membayar riba turut berdosa?', 'Hadis riwayat Jabir menyebut laknat ke atas pemakan riba, pemberinya, penulisnya dan dua saksinya. Bagi yang sudah terikat dengan pinjaman konvensional atau terpaksa, rujuk Jabatan Mufti negeri anda.', 'pemberi interest bunga loan pinjaman'],
    ['sarf', 'Bolehkah menukar emas lama dengan emas baharu?', 'Boleh jika emas ditukar dengan emas pada berat yang sama dan diserahkan secara tunai pada masa itu juga. Lebihan berat atau bayaran tambahan bagi emas yang ditukar dengan emas termasuk riba.', 'trade in kedai emas barang kemas'],
    ['forex', 'Bolehkah menukar mata wang di pengurup wang?', 'Boleh. Tukaran mata wang sebenar untuk keperluan, secara tunai dan serta-merta, adalah harus. Ia berbeza daripada dagangan forex runcit di platform elektronik.', 'money changer duit asing melancong tukar'],
    ['gharar', 'Apakah maksud gharar?', 'Ketidakpastian yang ketara pada barang, harga atau penyerahan dalam jual beli. Jual beli seperti ini dilarang. Gharar yang sedikit dan tidak dapat dielakkan dimaafkan.', 'jual beli tidak pasti'],
    ['judi', 'Apakah hukum judi?', 'Haram. Judi berlaku apabila wang dipertaruhkan atas sesuatu yang bergantung kepada nasib, dan satu pihak untung atas kerugian pihak lain.', 'maisir taruh bet'],
    ['judi', 'Apakah hukum loteri, nombor ekor dan judi dalam talian?', 'Haram. Wang dipertaruhkan atas nasib, dan pemenang mendapat untung daripada kerugian peserta lain, iaitu ciri judi (maisir).', 'slot online casino kasino 4d toto magnum bet'],
    ['milik', 'Bolehkah menjual barang yang belum dimiliki?', 'Tidak boleh. Hadis Hakim bin Hizam menyebut larangan menjual apa yang tiada dalam milik penjual. Tempahan boleh dibuat melalui akad salam jika syaratnya dipenuhi, termasuk spesifikasi dan tarikh serahan yang jelas serta bayaran penuh semasa akad.', 'dropship stok preorder tempahan'],
    ['milik', 'Apakah hukum dropship?', 'Jika penjual menjual barang sebagai miliknya sendiri sebelum memilikinya, ia termasuk dalam larangan hadis Hakim bin Hizam. Hukum bagi susunan lain, seperti menjadi wakil pembekal, bergantung pada akadnya. Rujuk Jabatan Mufti untuk model perniagaan anda.', 'jual online shopee tiktok stok ejen affiliate'],
    ['milik', 'Apakah hukum short selling saham?', 'Akademi Fiqh Islam Antarabangsa memutuskan tidak harus menjual saham yang tidak dimiliki oleh penjual. Ini selari dengan hadis yang melarang menjual apa yang tiada dalam milik.', 'jual singkat bursa', ['iifa63']],
    ['saham-syariah', 'Adakah melabur dalam saham halal?', 'Harus, jika aktiviti syarikat itu halal dan sahamnya lulus saringan Syariah. Bagi saham Bursa, semak senarai Majlis Penasihat Syariah Suruhanjaya Sekuriti, yang dikemas kini dua kali setahun.', 'beli bursa hukum pelaburan'],
    ['saham-syariah', 'Bagaimana cara mengetahui saham patuh Syariah?', 'Suruhanjaya Sekuriti menyaring aktiviti perniagaan (penanda aras 5% dan 20%) dan nisbah kewangan (tunai konvensional dan hutang berfaedah masing-masing kurang daripada 33% jumlah aset). Anda boleh menyemak statusnya di halaman Pasaran.', 'semak halal shariah compliant bursa'],
    ['saham-syariah', 'Bolehkah membeli saham bank konvensional?', 'Tidak lulus saringan. Perbankan konvensional tertakluk pada penanda aras 5%, sedangkan ia aktiviti teras bank tersebut.', 'halal maybank cimb syariah interest'],
    ['saham-syariah', 'Bolehkah membeli saham Amerika?', 'Harus jika aktiviti syarikat itu halal dan nisbah kewangannya lulus saringan Syariah. Senarai Suruhanjaya Sekuriti hanya meliputi saham di Bursa Malaysia, jadi saham luar negara perlu disemak satu demi satu.', 'us stock apple tesla moomoo luar negara halal'],
    ['kripto', 'Adakah kripto halal?', 'Majlis Penasihat Syariah Suruhanjaya Sekuriti membenarkan pelaburan dan dagangan aset digital yang memenuhi syarat Syariah dan didagangkan di bursa aset digital (DAX) yang berdaftar dengan Suruhanjaya Sekuriti. Unsur judi, gharar dan riba tetap perlu dielakkan.', 'bitcoin crypto hukum ethereum haram labur'],
    ['kripto', 'Adakah Bitcoin dianggap wang dari sudut Syariah?', 'Tidak. Majlis Penasihat Syariah Suruhanjaya Sekuriti mengiktiraf mata wang digital sebagai harta (mal) dan \'urudh, bukan mata wang.', 'crypto kripto duit mata wang'],
    ['kripto', 'Bolehkah membeli kripto di platform yang tidak berdaftar?', 'Keputusan yang membenarkan dagangan kripto hanya meliputi aset yang memenuhi syarat di DAX yang berdaftar dengan Suruhanjaya Sekuriti. Platform yang tidak berdaftar tidak diliputi oleh keputusan itu.', 'crypto bitcoin luar negara exchange'],
    ['forex', 'Apakah hukum trading forex?', 'Haram bagi individu yang berdagang secara lani di platform elektronik, menurut Muzakarah Jawatankuasa Fatwa Majlis Kebangsaan kali ke-98 (2012).', 'halal fx mt4 mt5 runcit online'],
    ['forex', 'Kenapa forex runcit diharamkan?', 'Muzakarah kali ke-98 menyebut lima sebab: riba melalui rollover interest, jual beli yang disyaratkan dalam pemberian hutang melalui leverage, qabd (penerimaan) yang tidak jelas, menjual mata wang yang tiada dalam pegangan, dan spekulasi yang melibatkan perjudian.', 'trading haram sebab alasan'],
    ['forex', 'Adakah forex halal jika menggunakan akaun Islamik tanpa swap?', 'Akaun tanpa swap hanya menghilangkan satu sebab, iaitu rollover interest. Sebab lain dalam fatwa masih wujud: leverage, qabd yang tidak jelas, menjual mata wang yang tiada dalam pegangan, dan spekulasi.', 'islamic account swap free trading haram'],
    ['cfd', 'Apakah hukum CFD?', 'Haram berdasarkan sebab yang sama dengan forex runcit: aset tidak pernah dimiliki, ada leverage dan caj semalaman, dan yang didagang hanyalah beza harga. Fatwa rasmi Malaysia yang menyebut CFD secara khusus belum ditemui, jadi hukum ini disimpulkan daripada fatwa forex.', 'contract for difference trading halal indeks'],
    ['cfd', 'Apakah hukum trading XAUUSD?', 'Dagangan emas XAU/USD melalui CFD atau platform forex tidak memenuhi syarat jual beli emas, kerana emasnya tidak dimiliki dan tiada serah terima. Unsurnya sama dengan sebab forex runcit diharamkan.', 'gold emas trading halal mt4 mt5', ['mkiEmas']],
    ['leverage', 'Apakah hukum menggunakan leverage?', 'Haram jika leverage itu pinjaman berfaedah atau pinjaman yang mensyaratkan jual beli dengan broker. Kedua-duanya disebut sebagai sebab pengharaman forex runcit.', 'trading saham gearing pinjam broker'],
    ['leverage', 'Bolehkah membeli saham dengan akaun margin?', 'Tidak boleh jika margin itu konvensional, kerana faedahnya riba. Pembiayaan margin Islam yang menggunakan akad Syariah ialah pilihan lain, tetapi semak akadnya dahulu.', 'pinjam broker margin call'],
    ['opsyen', 'Apakah hukum options trading?', 'Tidak harus. Akademi Fiqh Islam Antarabangsa (Resolusi 63) memutuskan kontrak opsyen dan dagangannya tidak harus, kerana yang dijual bukan harta, manfaat atau hak kewangan yang sah.', 'opsyen call put halal haram'],
    ['niaga-hadapan', 'Apakah hukum trading FCPO dan FKLI?', 'Ulama berbeza pendapat. Majlis Penasihat Syariah Suruhanjaya Sekuriti mengharuskan niaga hadapan minyak sawit mentah (FCPO) dan indeks KLCI di Bursa Malaysia Derivatives. Akademi Fiqh Islam Antarabangsa pula berpandangan kontrak niaga hadapan komoditi pada asasnya tidak harus.', 'futures sawit bursa halal haram'],
    ['niaga-hadapan', 'Adakah futures kripto dan perpetual halal?', 'Keputusan Majlis Penasihat Syariah Suruhanjaya Sekuriti yang mengharuskan niaga hadapan hanya melibatkan FCPO dan indeks KLCI. Ia tidak meliputi futures luar negara, futures emas, futures mata wang atau perpetual kripto.', 'crypto bitcoin niaga hadapan haram'],
    ['emas', 'Apakah syarat jual beli emas?', 'Jual beli serta-merta tanpa tangguh, tiada hutang atau ansuran, emas wujud dan dimiliki sepenuhnya oleh penjual, dan serah terima berlaku sebelum kedua-dua pihak berpisah.', 'pelaburan emas gold hukum halal'],
    ['emas', 'Bolehkah membeli emas secara ansuran?', 'Tidak boleh. Parameter Pelaburan Emas (Muzakarah kali ke-96) menyatakan pembelian emas secara hutang penuh atau ansuran tidak dibenarkan.', 'bayar bulan hutang gold easy payment'],
    ['emas', 'Bolehkah membeli emas dalam talian atau melalui akaun emas?', 'Boleh jika syarat emas dipenuhi: emas benar-benar wujud, dimiliki sepenuhnya oleh penjual, dibayar tanpa hutang, dan serah terima berlaku serta-merta. Semak dengan penyedia sama ada produknya diluluskan oleh jawatankuasa Syariah.', 'online gold app digital simpan']
  ].map(([m, q, j, k = '', f = []]) => ({ m, q, j, k, f }));

  /* ---------- Carian: kata yang jarang muncul diberi berat lebih, supaya "hukum" atau "boleh" sahaja tidak dikira padanan ---------- */
  const HENTI = new Set('apa apakah ada adakah boleh bolehkah hukum bagaimana macam mana kenapa bila bilakah siapa siapakah yang di ke dari daripada pada dengan untuk dan atau ini itu saya kita kami nak kalau jika tak tidak secara dalam oleh ialah adalah perlu perlukah guna menggunakan melalui sahkah wajibkah berapa berapakah ketika waktu malaysia islam menurut'.split(' '));
  const SAMA = { wudhu: 'wuduk', wudu: 'wuduk', sembahyang: 'solat', shalat: 'solat', crypto: 'kripto', gold: 'emas', stock: 'saham', option: 'opsyen', options: 'opsyen', tayamum: 'tayammum', bunga: 'riba', interest: 'riba', faedah: 'riba', shariah: 'syariah', perempuan: 'wanita', dagangan: 'trading', futures: 'futures', btc: 'bitcoin' };
  const norma = s => String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const kata = s => [...new Set(norma(s).split(' ').filter(w => w.length > 1 && !HENTI.has(w)).map(w => Object.hasOwn(SAMA, w) ? SAMA[w] : w))];
  const INDEKS = S.map(s => ({ s, q: new Set(kata(s.q)), semua: new Set(kata(`${s.q} ${s.k}`)) }));
  const df = {};
  INDEKS.forEach(x => x.semua.forEach(w => { df['_' + w] = (df['_' + w] || 0) + 1; }));
  const berat = w => Math.log(1 + S.length / (df['_' + w] || 0.5));

  /* Soalan sedia ada yang hampir sama. Sekurang-kurangnya separuh berat kata soalan pengguna mesti sepadan. */
  function cari(teks, had = 4) {
    const w = kata(teks); if (!w.length) return [];
    const jumlah = w.reduce((n, x) => n + berat(x), 0);
    return INDEKS.map(x => ({ s: x.s, n: w.reduce((n, k) => n + (x.q.has(k) ? 1.15 : x.semua.has(k) ? 1 : 0) * berat(k), 0) / jumlah }))
      .filter(x => x.n >= 0.5).sort((a, b) => b.n - a.n).slice(0, had).map(x => x.s);
  }
  const tepat = teks => { const n = norma(teks); return S.find(s => norma(s.q) === n) || null; };

  return { S, cari, tepat, kata };
})();

/* Ar-Rushd: padanan soalan untuk bank soalan Jabatan Mufti (js/fiqh-bank.js). Peraturan tetap sahaja, tanpa AI.
   Dua tahap: carian (disusun mengikut kesamaan, bertolak ansur dengan ejaan) dan tawaran kuat (sangat ketat).
   Perkataan yang mengubah hukum (tidak, tanpa, sengaja, lupa, sebelum, selepas, haid, nifas, istihadah, sunat, qada, imam, suami dan
   lain-lain) tidak pernah digugurkan atau disamakan: soalan yang berbeza pada perkataan itu tidak ditawarkan. */
const FiqhPadan = (function () {
  const peta = t => { const o = new Map(); t.trim().split('\n').forEach(b => { const [k, v] = b.split(':'); v.trim().split(/\s+/).forEach(w => o.set(w, k.trim())); }); return o; };
  const set = t => new Set(t.trim().split(/\s+/));
  // Ejaan, singkatan, loghat dan istilah Inggeris bagi perkataan yang SAMA maksudnya sahaja
  const SAMA = peta(`tidak: x tak tk tdk xde takde takda takdak tiada tanpa bukan bkn dak
    boleh: blh bleh leh bole buleh
    solat: solah salat shalat sholat sembahyang smbhyg semayang pray prayer
    wuduk: wudhu wudhuk wudu wuduq wudlu udhu
    tayammum: tayamum
    puasa: posa pose puase fasting shaum
    ramadan: ramadhan romadhon
    quran: alquran
    haid: haidh haidz period menstruasi menses
    istihadah: istihadhah istihadoh
    qada: qadha qadho qodho kada
    zohor: zuhur zuhr zohr dzuhur dhuhr
    asar: ashar asr
    isyak: isya isha
    jumaat: jumat jummah friday
    dhuha: duha
    tarawih: terawih tarawikh terawikh traweh teraweh
    takbir: takbiratul
    fatihah: fatiha
    tahiyat: tahiyyat
    jemaah: jamaah jemah berjemaah berjamaah
    masbuk: masbuq
    akikah: aqiqah aqiqoh
    saie: sai sae
    umrah: umroh
    talak: talaq
    nikah: menikah menikahi mengahwini dikahwini kahwin kawin berkahwin perkahwinan pernikahan kawen married marry
    wanita: perempuan pompuan ppuan pmpuan prempuan muslimah cewek
    lelaki: llaki
    isteri: istri wife bini
    suami: husband
    jenazah: mayat mayit
    kubur: kubor perkuburan pusara
    babi: khinzir
    anak: ank
    bayi: baby
    ibu: mak emak ummi
    bapa: ayah abah
    datuk: atok atuk tok
    hamil: mengandung pregnant bersarat
    gugur: keguguran miscarriage
    jimak: bersetubuh persetubuhan berjimak setubuh jimaq
    onani: beronani masturbasi melancap
    mani: sperma
    halal: hlal
    haram: hrm harom
    wajib: wajb
    sunat: sunnat
    sebelum: sblm sebelom before
    selepas: lepas lps slps selps setelah sesudah after
    lupa: terlupa lupe kelupaan melupakan
    silap: tersilap tersalahnya
    sengaja: sgja kesengajaan
    ragu: keraguan meragui
    mati: kematian meninggal
    marah: kemarahan
    lapik: berlapik melapik
    pelihara: memelihara peliharaan
    darurat: dharurat
    syak: syakki
    zina: berzina penzinaan
    kentut: berkentut
    kencing: kencingnya
    bukanislam: nonmuslim
    zakat: zkt
    duit: wang cash
    hutang: utang htg
    pinjam: loan pinjaman meminjam
    kripto: crypto cryptocurrency kriptowang
    bitcoin: btc
    saham: stock stocks
    labur: invest melabur pelaburan investment
    insurans: insuran insurance
    kwsp: epf
    masak: memasak dimasak
    minta: meminta
    bawa: bwk bwak bawak
    masuk: memasukkan dimasukkan kemasukan
    bersih: membersihkan dibersihkan pembersihan
    suntik: suntikan menyuntik
    mekah: makkah makah
    tertidur: tertido
    hormat: menghormati
    syariah: shariah syarie
    fidyah: fidiah
    kaffarah: kafarah kifarat kaffarat
    gelatin: gelatine
    emas: gold
    online: dalamtalian
    telefon: phone handphone fon hp telepon smartphone
    gambar: foto photo bergambar
    peperiksaan: exam
    tiru: meniru
    pegang: memegang
    sijil: cert certificate
    tugasan: assignment
    kumpulan: group berkumpulan
    pejabat: office ofis opis
    student: pelajar
    bekerja: kerja keje pekerjaan
    tandas: toilet
    kawan: rakan
    krismas: christmas xmas
    ucap: wish ucapan mengucapkan
    kapalterbang: flight pesawat aeroplane
    keretapi: lrt mrt tren train komuter
    ubat: ubatan medicine
    mata: eye
    titis: titik
    doktor: doctor
    stokin: sokin sarungkaki
    sentuh: sentuhan bersentuhan bersentuh menyentuh tersentuh
    tidur: tido tdo tidor tidurnya
    makan: mkn memakan
    minum: meminum
    baca: membaca bacaan
    ambil: ambik amik mengambil
    bayar: byr membayar pembayaran dibayarkan byrkan bayaran
    ganti: gnti mengganti menggantikan
    lewat: lambat
    tangguh: menangguhkan
    satu: 1
    dua: 2
    tiga: 3
    empat: 4
    lima: 5
    enam: 6
    tujuh: 7
    lapan: 8
    sembilan: 9
    sepuluh: 10
    kesal: menyesal
    rumah: umah
    orang: org
    sikit: sedikit skit
    banyak: byk bnyk
    barang: brg
    budak: kanakkanak
    keluar: kluar
    masuk: msuk
    tukar: tuka
    kongsi: berkongsi
    gabung: gabungkan menggabungkan digabungkan serentak
    sengaja: disengajakan
    iktikaf: beriktikaf itikaf
    menikahkan: dinikahkan mengahwinkan dikahwinkan nikahkan
    menggugurkan: digugurkan gugurkan pengguguran abortion
    meminjamkan: dipinjamkan pinjamkan
    berhutang: penghutang
    memandikan: dimandikan mandikan
    melewatkan: dilewatkan lewatkan`);
  // Rangkai kata yang membawa satu maksud
  const FRASA = [[/\bgrace period\b/g, 'tempoh tangguh'], [/\blaki (?=(?:dan |dgn |dengan |n )?(?:perempuan|pompuan|ppuan|pmpuan|prempuan|wanita)\b)/g, 'lelaki '],
    [/\bair sembahyang\b/g, 'wuduk'], [/\b(?:datang|dtg) bulan\b/g, 'haid'], [/\b(?:bukan|x|tak) islam\b|\bnon muslim\b|\bbukan muslim\b/g, 'bukanislam'],
    [/\b(?:buy now pay later|beli (?:dulu|sekarang) bayar (?:kemudian|nanti))\b/g, 'bnpl'], [/\b(?:shopee pay ?later|spay ?later(?: shopee)?|shopee paylater)\b/g, 'spaylater'],
    [/\bkapal terbang\b/g, 'kapalterbang'], [/\bkanak kanak\b/g, 'kanakkanak'], [/\bdalam talian\b/g, 'online'], [/\bmata wang\b/g, 'matawang'], [/\b(?:credit card|kad kredit)\b/g, 'kadkredit'],
    [/\b(?:anak )?(?:luar nikah|(?:tidak|tak|x) sah taraf)\b/g, 'anak luarnikah'], [/\bmandi (?:junub|janabah|hadas besar)\b/g, 'mandi wajibmandi'], [/\bmandi (?:yang )?wajib\b/g, 'mandi wajibmandi'],
    [/\bmenyembahyangkan\b/g, 'solat'], [/\btahun depan\b/g, 'tahun seterusnya'], [/\b(?:puasa|posa) (?:ganti|gnti)\b|\b(?:ganti|gnti) (?:puasa|posa)\b/g, 'qada puasa'], [/\b(?:solat|sembahyang) (?:ganti|gnti)\b|\b(?:ganti|gnti) (?:solat|sembahyang)\b/g, 'qada solat'],
    [/\b(?:x|tak|tidak|tanpa) (?:di)?sengaja(?:kan)?\b/g, 'takdisengajakan'], [/\bmain (?:main|2)\b|\bmain2\b/g, 'gurau'], [/\b(solat|sembahyang|puasa|haji) (?:wajib|fardhu|fardu)\b/g, '$1 fardu'], [/\bfardhu\b/g, 'fardu'], [/\bx ray\b/g, 'xray'], [/(\d) ?x\b/g, '$1 kali'], [/\btrade in\b/g, 'tradein'], [/\bhari (?:raya|jadi)\b/g, m => m.replace(' ', '')],
    [/\bbilik air\b/g, 'bilikair'], [/\bmak ayah|ibu ?bapa(?:nya)?|mak ?bapa?k?|parents\b/g, 'ibu bapa'], [/\bkerja (?:rumah|kursus)\b/g, 'tugasan'], [/\b(?:handphone|telefon) bimbit\b/g, 'telefon'], [/\bpay ?later\b/g, 'bnpl'],
    [/\b(wang|duit|harta|hasil|pendapatan|gaji|sumber) (?:yang )?(?:haram|(?:tidak|tak|x) halal)\b/g, '$1 sumberharam'],
    [/\bboleh ke tidak\b/g, 'boleh ke']];
  // Tidak membezakan soalan: kata tanya, kata ganti, kata hubung dan kata hukum umum yang ditanya. Kata yang mengubah hukum TIDAK boleh berada di sini.
  const HENTI = set(`saya sy aku i kita kami anda dia mereka seseorang seorang si sang orang tu itu ini ni yang yg dan n atau ataupun di ke dari dr daripada pada kepada kat kt dekat dengan dgn untuk utk bagi oleh dalam dlm atas sebab sbb kerana kerna
    apa ape apakah apkah apatah ada adakah bagaimana bagaimanakah macam mcm mana mane camne cmne cmna camna mcmana siapa sapa siapakah bila bilakah berapa brp brapa berapakah kenapa knp mengapa mengapakah nape ape kah eh ek erk la lah je jer sahaja saja shj pun jugak juga kan tau tahu nk nak hendak mahu ingin mau
    boleh bolehkah dibolehkan hukum hukumnya hukuman haruskah harus sah sahkah halal haram haramkah halalkah wajib wajibkah diwajibkan kena dikenakan perlu perlukah mesti patut dikira dianggap merupakan ialah adalah iaitu jatuh jatuhkah salah berdosa dosa
    kalau klu klau kalu jika sekiranya apabila bila kala ketika masa semasa waktu sewaktu tengah tgh sedang tgah sampai smpi sehingga hingga supaya agar tetapi tapi tp sebagai seperti secara tentang pasal mengenai berkenaan berkaitan terhadap antara lagi lg masih akan telah sudah dah pernah sangat
    guna pakai menggunakan memakai penggunaan gunakan buat membuat dibuat lakukan melakukan dilakukan melaksanakan mengerjakan menunaikan ditunaikan mendirikan dapat dpt terdapat mempunyai bulan hari cara tatacara kaedah isu persoalan soalan penjelasan status perbuatan malaysia ustaz ustazah tuan hai salam assalamualaikum pls tolong tq
    al the is a an of to in it can siri edisi khas kemas kini kemaskini tahqiq masail masa il mufti jabatan jadi jd tanya tnya tny bertanya tiba nya mu benarkah betulkah betul batas garis panduan`);
  ['salam', 'salah', 'tidak'].forEach(w => HENTI.delete(w));
  const GELAR = set('boleh sah batal halal haram jatuh kena perlu wajib ada betul benar berdosa harus');   // "sah tak ...", "halal x": penanda soalan, bukan nafi
  const TANYA = set('ke kah kan eh ek la'), SYARAT = set('kalau klu klau kalu jika bila apabila sekiranya ketika masa semasa sebab sbb');
  /* Perkataan yang mengubah hukum. Jika tajuk mempunyainya tetapi soalan pengguna tidak (atau sebaliknya), soalan itu tidak ditawarkan. */
  const PENENTU = set(`wanita lelaki suami isteri ibu bapa anak bayi budak datuk luarnikah hamil susu gugur bersalin haid nifas istihadah junub hadas mani mazi wadi
    sebelum selepas awal akhir sengaja takdisengajakan lupa silap terpaksa tertidur tertinggal jahil ragu syak marah gurau mabuk gila sakit darurat mati arwah
    sunat fardu wajibmandi qada qasar jamak tamam jumaat witir tarawih dhuha subuh zohor asar maghrib isyak musafir imam makmum masbuk jenazah nazar kaffarah fidyah enam fitrah
    lebih kurang sikit banyak lapik nipis bukanislam satu dua tiga empat lima iddah nusyuz taklik kinayah konvensional takaful online belum kecuali malam murtad bujang sumberharam`);
  // Berkait rapat tetapi tidak sama hukumnya: membantu carian sahaja, tidak pernah membenarkan tawaran
  const HAMPIR = [['tahiyat', 'tasyahud'], ['nikah', 'menikahkan'], ['gugur', 'menggugurkan'], ['pinjam', 'meminjamkan'], ['pinjam', 'pinjaman'], ['hutang', 'berhutang'], ['masak', 'masakan'], ['mandi', 'memandikan'], ['minta', 'diminta'], ['suntik', 'disuntik'], ['pegang', 'dipegang'], ['lewat', 'melewatkan'], ['makan', 'makanan'], ['minum', 'minuman'], ['ubat', 'berubat'], ['ubat', 'perubatan'], ['tandas', 'bilikair'], ['silap', 'salah'], ['silap', 'tersalah'],
    ['cerai', 'talak'], ['riba', 'faedah'], ['vape', 'rokok'], ['vape', 'elektronik'], ['kripto', 'bitcoin'], ['kripto', 'matawang'], ['ganti', 'qada'], ['bayi', 'kandung'], ['student', 'kelas'], ['kelas', 'kuliah'], ['kelas', 'ajar'], ['arwah', 'mati'], ['sentuh', 'pegang'], ['sentuh', 'salam'], ['sentuh', 'salaman'], ['tiru', 'tipu'], ['pinjam', 'hutang'], ['lewat', 'tangguh'], ['lama', 'tempoh'], ['sekali', 'satu'], ['sekali', 'gabung'], ['seterusnya', 'depan'], ['harta', 'pusaka'], ['ragu', 'syak'],
    ['bnpl', 'spaylater'], ['suntik', 'cucuk'], ['inhaler', 'asma'], ['telekung', 'tudung'], ['flight', 'kapalterbang'], ['bot', 'perahu'], ['kapal', 'perahu'], ['mimpi', 'mani'], ['couple', 'gaul'], ['rakam', 'gambar'], ['mati', 'jenazah'], ['anjing', 'sertu'], ['jimak', 'mesra'], ['pusaka', 'faraid'], ['pusaka', 'waris'], ['pusaka', 'tinggal'], ['budak', 'anak'], ['pil', 'ubat'], ['tahan', 'cegah'], ['cerai', 'fasakh'], ['duit', 'gaji'], ['hutang', 'riba'], ['bersalin', 'nifas'], ['jumaat', 'khutbah'], ['drip', 'suntik'], ['musafir', 'jamak'], ['musafir', 'qasar'], ['imsak', 'sahur'], ['mandi', 'hadas'], ['berlakon', 'lakon'], ['pelihara', 'bela'], ['main', 'permainan'], ['jual', 'niaga'], ['bisnes', 'niaga'], ['untung', 'laba']];
  const jiran = new Map(); HAMPIR.forEach(([a, b]) => { for (const [x, y] of [[a, b], [b, a]]) { if (!jiran.has(x)) jiran.set(x, []); jiran.get(x).push(y); } });
  const K = /^meng(?=andung|orek|ejut|ira|ongsi|enal|umpul|irim|eluar|afan|urang|uat|awal|unci|eji|ejar)/;
  const TETAP = set('diminta disuntik dipegang makanan minuman berubat perubatan tasyahud bilikair salah tersalah periksa makkah mekah bersih pelihara masakan perempuan berapa beberapa isteri sendiri ibu bapa imam makmum pakaian perak mengapa kemaluan semula berita kerusi hari raya sunat selepas sebelum pinggan dakwaan tangan jalan ikan bukan belikan lelaki peninggalan terawih bersalin beruban berat beras belangkas besar benar kesan medan badan rakaat wanita talian lapan haiwan hutan makanan mandi kopi nabi babi kaki gigi janji judi besi hati mati pagi tinggi bumi ganti kunci lagi tahi mani mazi wadi haji azan insan rawatan');
  SAMA.forEach(v => TETAP.add(v)); PENENTU.forEach(v => TETAP.add(v));   // bentuk piawai tidak dipendekkan lagi
  /* Kata dasar yang ringkas. Imbuhan "ter-" tidak dibuang: "tertinggal" (tidak sengaja) berbeza daripada "meninggalkan". */
  function akar(w) {
    if (SAMA.has(w)) return SAMA.get(w);
    if (TETAP.has(w) || w.length < 5 || /^\d/.test(w)) return w;
    let t = w.replace(/(?:kah|lah|nya)$/, ''); if (t.length < 3) t = w;
    if (SAMA.has(t)) return SAMA.get(t);
    if (TETAP.has(t)) return t;
    const a = t.replace(K, 'k').replace(/^(?:men|pen)y(?=[aeiou])/, 's').replace(/^(?:men|pen)g(?=[aeioughk])/, '').replace(/^(?:me|pe)m(?=[aeiou])/, 'p').replace(/^(?:me|pe)m(?=[bfp])/, '').replace(/^(?:me|pe)n(?=[aeiou])/, 't').replace(/^(?:me|pe)n(?=[cdjzst])/, '').replace(/^(?:me|pe)(?=[lrwy][aeiou])/, '').replace(/^ber(?=[^aeiou]|[aeiou].{3})/, '').replace(/^di(?=.{4})/, '');
    let d = a.length >= 3 ? a : t;
    if (SAMA.has(d)) return SAMA.get(d);
    if (!TETAP.has(d)) { const s = d.replace(/(?:kan|an)$/, ''); if (s.length >= 4 && s !== d) d = s; else if (/[^aeiou]i$/.test(d) && d.length >= 7) d = d.slice(0, -1); }
    return SAMA.has(d) ? SAMA.get(d) : d;
  }
  const bersih = s => { let t = String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’‘`´ʿʾ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); FRASA.forEach(([re, g]) => { t = t.replace(re, g); }); return t.replace(/\b([a-z]{3,})2\b/g, '$1').replace(/\b(\d+)(?=[a-z])/g, '$1 '); };
  /** Teks -> { kata: [kata unik mengikut susunan], nafi: Set perkataan yang dinafikan, kabur } */
  function huraikan(s) {
    const L = bersih(s).split(' ').filter(Boolean), kata = [], nafi = new Set(); let kabur = false;
    L.forEach((w, i) => {
      const d = akar(w);
      if (d === 'tidak') {
        const lepas = L.slice(i + 1).filter(x => !TANYA.has(x)), dahulu = i ? akar(L[i - 1]) : '', pendek = /^(?:x|tak|tk|dak|tidak)$/.test(w);
        if (pendek && (!lepas.length || SYARAT.has(lepas[0]))) return;               // "... batal tak?", "... batal tak kalau ..."
        if (pendek && (dahulu === 'atau' || L[i - 1] === 'atau')) return;           // "sah atau tidak"
        if (lepas.length && GELAR.has(akar(lepas[0]))) return;                      // "tidak sah ...": jawapan, bukan keadaan yang ditanya
        if (pendek && GELAR.has(dahulu)) { if (/^(?:boleh|kena|perlu|wajib|ada)$/.test(dahulu)) kabur = true; return; }   // "sah tak ..."; "boleh x puasa" boleh bermaksud dua perkara
        const isi = lepas.map(akar).filter(x => !HENTI.has(x) && x !== 'tidak').slice(0, 2); (isi.length ? isi : ['*']).forEach(x => nafi.add(x)); return;
      }
      if ((d.length < 2 && !/\d/.test(d)) || HENTI.has(w) || HENTI.has(d)) return;
      if (!kata.includes(d)) kata.push(d);
    });
    // "wanita haid", "wanita hamil": jantina sudah terkandung dalam perkataan itu
    return { kata: kata.some(w => /^(?:haid|nifas|istihadah|hamil|iddah|telekung|susu)$/.test(w)) ? kata.filter(w => w !== 'wanita') : kata, nafi, kabur };
  }
  // Jarak ejaan satu huruf (tambah, buang, ganti atau dua huruf bersebelahan bertukar)
  function satuHuruf(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  const RANGKAI = set('jamak qasar');
  /** Dua soalan dengan perkataan penentu yang sama, tetapi nafi atau susunannya bercanggah (cth. "isteri kepada suami" dan "suami kepada isteri") */
  function canggah(a, b) {
    if (a.kabur || (a.nafi.size > 0) !== (b.nafi.size > 0) || (a.nafi.size && ![...a.nafi].some(w => b.nafi.has(w)))) return true;
    const p = a.kata.filter(w => PENENTU.has(w) && !RANGKAI.has(w) && b.kata.includes(w)), q = b.kata.filter(w => p.includes(w));
    return p.some((w, i) => w !== q[i]);
  }

  /** baris = [{ q: tajuk, kata: kata daripada soalan penuh, konteks }] */
  function indeks(baris) {
    const D = baris.map(b => ({ ...huraikan(b.konteks ? `${b.q} ${b.konteks}` : b.q), n: 0 })), peta = new Map(), ejaan = new Map();
    const isi = (w, i, b) => { let L = peta.get(w); if (!L) { peta.set(w, L = []); const k = w[0]; if (!ejaan.has(k)) ejaan.set(k, []); ejaan.get(k).push(w); } L.push(i, b); };
    D.forEach((d, i) => { d.kata.forEach(w => isi(w, i, 1)); if (baris[i].kata) huraikan(baris[i].kata).kata.forEach(w => { if (!d.kata.includes(w)) isi(w, i, 0.6); }); });
    const N = D.length || 1, berat = w => Math.log(1 + N / ((peta.get(w) || [0, 0]).length / 2));
    D.forEach(d => { d.n = d.kata.reduce((n, w) => n + berat(w), 0); });
    const dekat = w => w.length < 5 || !/^[a-z]+$/.test(w) ? [] : (ejaan.get(w[0]) || []).filter(x => x.length >= 5 && satuHuruf(w, x)).sort((a, b) => peta.get(b).length - peta.get(a).length).slice(0, 2);
    /** -> [{ i, n: 0..1, kuat }] tersusun. kuat = tajuk tidak terpotong, semua perkataan soalan ada dalamnya dan tiada perkataan penentu yang berbeza. */
    function cari(teks) {
      const s = huraikan(teks); if (!s.kata.length) return [];
      const skor = new Map(), tepat = new Map(); let jumlah = 0;
      for (const w of s.kata) {
        const ada = peta.has(w), calon = [[w, 1], ...(jiran.get(w) || []).map(x => [x, 0.6]), ...(ada ? [] : dekat(w).map(x => [x, 0.85]))].filter(x => peta.has(x[0]));
        const b = calon.length ? berat(calon[0][0]) : Math.log(1 + N); jumlah += b;
        const terbaik = new Map();
        for (const [x, f] of calon) { const L = peta.get(x); for (let j = 0; j < L.length; j += 2) { const v = f * L[j + 1]; if (v > (terbaik.get(L[j]) || 0)) terbaik.set(L[j], v); if (x === w && L[j + 1] === 1) tepat.set(L[j], (tepat.get(L[j]) || 0) + 1); } }
        terbaik.forEach((v, i) => skor.set(i, (skor.get(i) || 0) + v * b));
      }
      const out = [];
      skor.forEach((v, i) => {
        const liput = v / jumlah; if (liput < 0.3) return;
        const d = D[i], c = canggah(s, d), tutup = Math.min(1, v / (d.n || 1));
        const kuat = !c && !baris[i].q.endsWith('…') && s.kata.length > 1 && tepat.get(i) === s.kata.length && tutup >= 0.5 && d.kata.every(w => !PENENTU.has(w) || s.kata.includes(w));
        out.push({ i, n: liput * (0.85 + 0.15 * tutup) * (c ? 0.9 : 1), kuat, canggah: c });
      });
      return out.sort((a, b) => b.n - a.n || a.i - b.i);
    }
    return { cari, saiz: peta.size };
  }
  return { indeks, huraikan, akar, SAMA };
})();

if (typeof module === 'object' && module.exports) module.exports = FiqhSoalan;
