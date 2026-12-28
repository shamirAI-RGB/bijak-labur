/*
 * Bab kitab bagi topik sesuatu soalan dalam bank soalan (src/soalan.js), untuk soal jawab yang tidak memetik teks kitab secara langsung.
 * Ini BUKAN sumber jawapan mufti: ia menunjukkan tempat topik itu dibincangkan dalam kitab, dan klien melabelkannya begitu.
 * Tiada AI: topik dikenal pasti daripada perkataan dalam soalan, dan setiap halaman dipilih dengan melihat tajuk babnya di Shamela.
 * Semasa pemasangan, halaman yang tidak lagi mengandungi tajuk itu ditolak (babKitab), jadi pautan yang tersasar tidak akan dipaparkan.
 *
 * [nama topik, perkataan dalam soalan, [kitab, halaman Shamela, tajuk dalam halaman], ...]. Topik khusus didahulukan daripada topik umum.
 */
import { normText } from './rujukan.js';

export const TOPIK = [
  // Taharah
  ['Siwak', /\b(siwak|bersugi|berus gigi|memberus gigi)\b/, ['kifayah', 13, 'باب السواك'], ['fathqarib', 11, 'السواك']],
  ['Menyapu khuf', /\b(khuf|khuff)\b/, ['kifayah', 41, 'باب المسح على الخفين'], ['fathqarib', 28, 'المسح على الخفين']],
  ['Menyapu balutan luka', /\b(jabirah|balutan|berbalut|simen)\b/, ['fathqarib', 36, 'المسح على الجبيرة'], ['manhaji', 66, 'الجبائر والعصائب']],
  ['Tayamum', /\b(tayamm?um|bertayamm?um)\b/, ['manhaji', 91, 'أسباب التيمم'], ['kifayah', 45, 'باب التيمم']],
  ['Istihadah', /\b(istihadh?ah?|istihadoh)\b/, ['manhaji', 77, 'والاستحاضة'], ['fathqarib', 42, 'الحيض والنفاس والاستحاضة']],
  ['Nifas', /\b(nifas|wiladah|keguguran)\b/, ['manhaji', 80, 'ما يحرم بالنفاس'], ['kifayah', 66, 'باب الحيض والنفاس']],
  ['Haid', /\b(haid|haidh|kedatangan haid|datang bulan|uzur syar\W?i[ey]?)\b/, ['manhaji', 75, 'الحيض'], ['kifayah', 66, 'باب الحيض والنفاس']],
  ['Istinjak', /\b(istinja[k']?|beristinja[k']?|qada hajat|buang air besar)\b/, ['manhaji', 46, 'آداب الاستنجاء وقضاء الحاجة'], ['kifayah', 23, 'باب الاستنجاء وآداب التخلي']],
  ['Mandi wajib', /\b(mandi (?:wajib|junub|hadas|janabah|haid)|junub|berjunub|janabah|air mani|mimpi basah|hadas besar)\b/, ['manhaji', 71, 'أقسام الغسل'], ['fathqarib', 24, 'فرائض الغسل']],
  ['Perkara yang membatalkan wuduk', /\b(?:batal\w*|membatalkan) (?:\w+ ){0,3}(?:wuduk|wudhu|wudu)|\b(?:wuduk|wudhu|wudu)\b.{0,40}\b(?:batal|terbatal|kentut|sentuh|bersentuh)/, ['manhaji', 60, 'نواقص الوضوء'], ['fathqarib', 21, 'نواقض الوضوء']],
  ['Wuduk', /\b(wuduk|wudhu\w?|wudu|berwuduk|air sembahyang)\b/, ['manhaji', 51, 'فروض الوضوء'], ['fathqarib', 13, 'فروض الوضوء']],
  ['Samak kulit bangkai', /\b(samak|disamak|kulit (?:bangkai|babi|khinzir|haiwan|lembu))\b/, ['kifayah', 10, 'باب جلود الميتة وعظمها'], ['fathqarib', 10, 'تطهير جلود الميتة']],
  ['Najis dan cara menyucikannya', /\b(najis\w*|bernajis|sertu|disertu|mutanajjis|mughallazah|mutawassitah|mukhaffafah|kencing|air kencing|mazi|madzi|wadi(?!')|tahi|anjing|babi|khinzir|darah|nanah|muntah|bersuci|menyucikan|penyucian|samak)\b/, ['manhaji', 40, 'التطير من النجاسات'], ['kifayah', 57, 'باب إزالة النجاسة']],
  ['Air untuk bersuci', /\b(air (?:mutlak|musta\W?mal|suci|dua kolah|hujan|paip|laut)|dua kolah|kolah)\b/, ['manhaji', 29, 'أقسام المياه'], ['kifayah', 4, 'باب أقسام المياه']],
  ['Berkhatan', /\b(khatan|berkhatan|khitan|sunat perempuan)\b/, ['manhaji', 501, 'حكم الختان']],
  // Solat
  ['Azan dan iqamah', /\b(azan|muazin|muadzin|bilal|iqamah|iqamat)\b/, ['manhaji', 111, 'الأذان'], ['mughni', 232, 'الأذان']],
  ['Qunut', /\b(qunut|kunut)\b/, ['zuhaili', 957, 'القنوت في الصلاة']],
  ['Sujud sahwi', /\b(sujud sahwi|sahwi|lupa (?:\w+ ){0,3}(?:rakaat|tahiyat|rukun))\b/, ['manhaji', 170, 'أسباب سجود السهو'], ['mughni', 343, 'باب سجود السهو']],
  ['Sujud tilawah', /\b(sujud tilawah|sujud sajdah|sajdah|sujud syukur)\b/, ['manhaji', 173, 'عدد سجدات التلاوة'], ['zuhaili', 1091, 'سجود التلاوة']],
  ['Solat jamak dan qasar', /\b(jamak|jama['’]?|dijamak|menjamak|qasar|qasr|musafir|bermusafir)\b/, ['manhaji', 182, 'صلاة المسافر'], ['kifayah', 128, 'باب قصر الصلاة وجمعها']],
  ['Solat Jumaat', /\b((?:solat|sembahyang|khutbah|mandi sunat|jemaah|imam) juma\W?at|khutbah|khatib|jumaat (?:dan|di|dengan|jika|kerana|ketika|bagi|untuk|secara))\b/, ['manhaji', 203, 'فرائض الجمعة'], ['kifayah', 133, 'باب صلاة الجمعة']],
  ['Solat hari raya', /\b((?:solat|sembahyang) (?:sunat )?(?:hari raya|aidil\s?fitri|aidil\s?adha|raya|eid)|takbir raya)\b/, ['manhaji', 220, 'حكم صلاة العيد'], ['kifayah', 140, 'باب صلاة العيدين']],
  ['Solat gerhana', /\b(gerhana|kusuf|khusuf)\b/, ['kifayah', 143, 'باب صلاة الكسوف والخسوف'], ['fathqarib', 86, 'صلاة الكسوف والخسوف']],
  ['Solat minta hujan', /\b(istisqa\w*|minta hujan)\b/, ['kifayah', 144, 'باب صلاة الاستسقاء'], ['fathqarib', 87, 'صلاة الاستسقاء']],
  ['Solat istikharah', /\b(istikharah?)\b/, ['manhaji', 217, 'صلاة الاستخارة']],
  ['Solat duha', /\b(dhuha|duha)\b/, ['manhaji', 216, 'صلاة الضحى']],
  ['Solat witir', /\b(witir)\b/, ['manhaji', 213, 'الوتر'], ['kifayah', 79, 'باب الصلوات المسنونة']],
  ['Solat sunat', /\b(terawih|tarawih|tahajud|tahajjud|rawatib|(?:solat|sembahyang) sunat|tahiyatul masjid|tahiyyat al masjid|solat hajat|solat taubat|solat tasbih)\b/, ['manhaji', 213, 'النوافل المسماة ذات الأوقات المعينة'], ['kifayah', 79, 'باب الصلوات المسنونة']],
  ['Qada solat', /\b((?:qada\w?|qadha\w?|ganti|menggantikan|menqada\w*|mengqada\w*) (?:semula )?(?:solat|sembahyang)|solat (?:qada\w?|qadha\w?|yang tertinggal|tertinggal))\b/, ['zuhaili', 1103, 'قضاء الفوائت'], ['kifayah', 75, 'باب الصلوات المفروضة وأوقاتها']],
  ['Meninggalkan solat', /\b((?:tinggal\w*|meninggalkan|tidak|tak) (?:solat|sembahyang|menunaikan solat))\b/, ['manhaji', 101, 'حكم تارك الصلاة'], ['fathqarib', 271, 'وتارك الصلاة']],
  ['Solat berjemaah', /\b(berjemaah|berjamaah|berimam|makmum|masbuk|masbuq|muafik|muwafiq|solat jemaah|imam (?:solat|masjid|surau|jemaah|yang)|menjadi imam|jadi imam|saf)\b/, ['manhaji', 178, 'كيفية الاقتداء'], ['kifayah', 121, 'باب صلاة الجماعة']],
  ['Arah kiblat', /\b(kiblat)\b/, ['manhaji', 125, 'استقبال القبلة'], ['mughni', 246, 'استقبال القبلة']],
  ['Perkara yang membatalkan solat', /\b(?:batal\w*|membatalkan) (?:\w+ ){0,3}solat|\bsolat\b.{0,40}\b(?:batal|terbatal|membatalkan)\b/, ['kifayah', 111, 'باب مبطلات الصلاة'], ['fathqarib', 70, 'والمتروك من الصلاة']],
  ['Waktu solat', /\b(waktu (?:solat|sembahyang|subuh|zohor|asar|maghrib|isyak|syuruk|tahrim|dilarang solat))\b/, ['kifayah', 75, 'باب الصلوات المفروضة وأوقاتها'], ['kifayah', 118, 'باب الأوقات التي يكره فيها الصلاة']],
  ['Aurat dalam solat', /\b(aurat|telekung|kain telekung)\b.{0,60}\b(solat|sembahyang)\b|\b(solat|sembahyang)\b.{0,60}\b(aurat|telekung)\b/, ['manhaji', 122, 'ستر العورة'], ['kifayah', 82, 'باب شرائط صحة الصلاة']],
  // Jenazah
  ['Ziarah kubur', /\b(ziarah (?:kubur|pusara)|menziarahi (?:kubur|pusara))\b/, ['manhaji', 263, 'زيارة القبور']],
  ['Takziah', /\b(takziah|tahlil|kenduri arwah)\b.{0,50}\b(kenduri|tahlil|hari|majlis|keluarga)\b|\b(takziah|tahlil|kenduri arwah)\b/, ['fathqarib', 99, 'والتعزية'], ['manhaji', 259, 'بدع الجنائز']],
  ['Pengurusan jenazah', /\b(jenazah|mayat|kafan|dikafankan|dikebumikan|pengebumian|menanam mayat|kubur|perkuburan|kuburan|pusara|talkin|solat jenazah|solat ghaib)\b/, ['manhaji', 247, 'غسل الميت'], ['kifayah', 151, 'باب ما يلزم الميت']],
  // Puasa
  ['Iktikaf', /\b(iktikaf|i\W?tikaf|beriktikaf)\b/, ['manhaji', 364, 'الاعتكاف'], ['kifayah', 200, 'باب الاعتكاف']],
  ['Fidyah dan kafarah puasa', /\b(fidyah|kafarah puasa|kaffarah puasa|(?:bersetubuh|jimak|bersama|hubungan) .{0,40}(?:puasa|ramadh?an))\b/, ['kifayah', 196, 'باب كفارة الإفطار'], ['manhaji', 354, 'موجب الكفارة']],
  ['Puasa sunat', /\b(puasa (?:sunat|enam|6|isnin|khamis|arafah|asyura\w?|syawal|rejab|syaaban|nisfu|daud|putih)|puasa sunat)\b/, ['manhaji', 356, 'صوم التطوع'], ['kifayah', 199, 'باب صوم التطوع']],
  ['Perkara yang membatalkan puasa', /\b(?:batal\w*|membatalkan) (?:\w+ ){0,3}puasa|\b(?:puasa|berpuasa)\b.{0,60}\b(?:batal|terbatal|membatalkan|onani|muntah|suntikan|inhaler|gosok gigi|ubat|telan)\b/, ['manhaji', 342, 'الإمساك عن المفطرات'], ['kifayah', 191, 'باب مفسدات الصوم']],
  ['Anak bulan Ramadan', /\b(anak bulan|rukyah|hilal)\b/, ['manhaji', 336, 'ثبوت شهر رمضان'], ['zuhaili', 1586, 'كيفية إثبات هلال رمضان']],
  ['Puasa', /\b(puasa|berpuasa|sahur|imsak|berbuka)\b/, ['manhaji', 341, 'أركان الصوم'], ['kifayah', 190, 'باب فرائض الصوم']],
  // Zakat dan sedekah
  ['Zakat fitrah', /\b(zakat fitrah|fitrah)\b/, ['manhaji', 227, 'زكاة الفطر'], ['kifayah', 178, 'باب زكاة الفطر']],
  ['Asnaf zakat', /\b(asnaf|fakir|miskin|muallaf|agihan zakat|penerima zakat|(?:terima|menerima|beri|memberi|bayar) zakat (?:kepada|daripada))\b/, ['manhaji', 320, 'المستحقون للزكاة'], ['kifayah', 182, 'باب أهل الزكاة']],
  ['Zakat perniagaan', /\b(zakat (?:perniagaan|saham|syarikat|bisnes))\b/, ['manhaji', 286, 'عروض التجارة'], ['zuhaili', 1798, 'زكاة عروض التجارة']],
  ['Zakat emas, perak dan wang', /\b(zakat (?:emas|perak|wang|simpanan|pendapatan|gaji|harta|kwsp|asb))\b/, ['manhaji', 289, 'نصاب النقدين'], ['fathqarib', 109, 'نصاب الذهب والفضة']],
  ['Zakat', /\b(zakat|nisab|haul)\b/, ['manhaji', 281, 'الأموال التي تجب فيها الزكاة'], ['kifayah', 160, 'باب ما تجب فيه الزكاة']],
  // Haji, umrah, korban
  ['Akikah', /\b(akikah|aqiqah|a\W?qiqah|cukur jambul)\b/, ['manhaji', 494, 'حكم العقيقة'], ['kifayah', 524, 'باب العقيقة']],
  ['Korban', /\b((?:ibadah|daging|haiwan|lembu|kambing|bahagian|niat|hukum|menyembelih|sembelihan|sunat) (?:\w+ )?(?:korban|qurban)|berkorban|(?<!mangsa )korban|qurban)\b/, ['manhaji', 230, 'حكم الأضحية'], ['kifayah', 517, 'باب الأضحية']],
  ['Larangan ihram dan dam', /\b(ihram|berihram|dam|larangan ihram|tahallul|miqat)\b/, ['kifayah', 213, 'باب محرمات الاحرام'], ['manhaji', 421, 'الدماء الواجبة في الحج']],
  ['Tawaf dan saie', /\b(tawaf|bertawaf|saie|sa\W?[iy]e?|wada)\b.{0,60}\b(tawaf|saie|umrah|haji|kaabah|wada\W?)\b|\b(tawaf|bertawaf)\b/, ['manhaji', 403, 'سنن الطواف'], ['mughni', 771, 'الطواف من واجبات وسنن']],
  ['Haji dan umrah', /\b(umrah|(?:menunaikan|mengerjakan|ibadah|pergi|badal|upah|kerja|rukun|wajib|buat|tunai) haji|haji (?:dan|badal|wajib|ifrad|tamattu\w?|qiran|mabrur|akbar|kali)|badal|wukuf|jamrah|kaabah)\b/, ['manhaji', 379, 'من يجب عليه الحج والعمرة'], ['kifayah', 205, 'باب أركان الحج']],
  // Sumpah dan nazar
  ['Nazar', /\b(nazar\w?|bernazar|nadzar)\b/, ['manhaji', 463, 'حكم النذر'], ['mughni', 2959, 'كتاب النذر']],
  ['Sumpah', /\b(sumpah|bersumpah|kafarah|kaffarah|demi allah|wallahi)\b/, ['manhaji', 458, 'كفارة اليمين'], ['kifayah', 529, 'باب اليمين']],
  // Nikah dan keluarga
  ['Khuluk (tebus talak)', /\b(khulu\w*|tebus talak)\b/, ['manhaji', 684, 'أحكام الخلع'], ['kifayah', 373, 'باب الخلع']],
  ['Taklik', /\b(taklik|ta\W?liq|bertaklik)\b/, ['manhaji', 690, 'تعليق الطلاق بصفة أو شرط'], ['mughni', 2175, 'تعليق الطلاق']],
  ['Zihar', /\b(zihar)\b/, ['manhaji', 702, 'ألفاظ الظهار'], ['kifayah', 403, 'باب الظهار']],
  ['Lian', /\b(li\W?an)\b/, ['manhaji', 706, 'تعريف اللعان'], ['kifayah', 409, 'باب اللعان']],
  ['Fasakh', /\b(fasakh|difasakhkan)\b/, ['manhaji', 671, 'العيوب في الزوج'], ['kifayah', 356, 'باب عيوب المرأة والرجل']],
  ['Rujuk', /\b(rujuk (?:semula|kembali|isteri|dengan)|(?:nak|ingin|hendak|cara|lafaz|sah|telah|mahu|boleh|untuk) (?:me)?rujuk|merujuk isteri|ruju['’]k?)\b/, ['manhaji', 696, 'كيفية الرجعة'], ['mughni', 2199, 'كتاب الرجعة']],
  ['Idah', /\b(iddah|idah|eddah|edah|beriddah)\b/, ['manhaji', 715, 'أنواع العدة'], ['fathqarib', 231, 'أحكام العدة']],
  ['Lafaz talak', /\b(?:lafaz|sebut|kata|cakap|ungkapan|ucap)\w*\b.{0,80}\b(?:talak|cerai|ceraikan)|\b(?:talak|cerai)\b.{0,60}\b(?:lafaz|kinayah|sorih|sarih|niat)/, ['kifayah', 378, 'باب صريح الطلاق وكنايته'], ['manhaji', 680, 'ألفاظ الكناية في الطلاق']],
  ['Talak', /\b(talak|tala[qk]|cerai|bercerai|diceraikan|menceraikan|perceraian|ceraikan|penceraian)\b/, ['manhaji', 678, 'أنواع الطلاق'], ['kifayah', 378, 'باب صريح الطلاق وكنايته']],
  ['Hak penjagaan anak', /\b(hadh?anah|hak (?:penjagaan|jagaan) anak|(?:penjagaan|jagaan) anak)\b/, ['manhaji', 750, 'شروط الحضانة'], ['mughni', 2387, 'الحضانة حفظ من لا يستقل']],
  ['Anak susuan', /\b(susuan|menyusu\w*|penyusuan|bank susu)\b/, ['manhaji', 755, 'الرضاع'], ['kifayah', 424, 'باب الرضاع']],
  ['Anak angkat', /\b(anak angkat|dibinkan|berbinkan|berbin\w*)\b/, ['manhaji', 777, 'التبني']],
  ['Nafkah', /\b(nafkah|menafkahi|menyara|tanggung(?:an)? (?:isteri|ibu bapa|keluarga))\b/, ['manhaji', 736, 'شروط وجوب نفقة الزوجة'], ['fathqarib', 239, 'نفقة الأقارب']],
  ['Poligami dan giliran isteri', /\b(poligami|berpoligami|isteri kedua|isteri (?:pertama|muda)|dimadukan|bermadu|giliran|dua isteri|kahwin (?:dua|lagi satu))\b/, ['manhaji', 593, 'حكم تعدد الزوجات'], ['kifayah', 367, 'باب التسوية بين الزوجات']],
  ['Nusyuz', /\b(nusyuz\w?|nushuz|derhaka (?:kepada|pada|terhadap) suami|taat (?:kepada |pada )?suami|izin suami|kebenaran suami)\b/, ['manhaji', 664, 'حكم النشوز'], ['mughni', 2074, 'كتاب القسم والنشوز']],
  ['Bertunang dan meminang', /\b(tunang|bertunang|pertunangan|tunangan|pinang|meminang|merisik|khitbah)\b/, ['manhaji', 607, 'الخطبة'], ['mughni', 1880, 'الخطبة']],
  ['Wali nikah', /\b(wali (?:nikah|hakim|mujbir|aqrab|ab\W?ad|kepada|bagi|untuk|perempuan)|berwali\w*|mewalikan|diwalikan|susunan wali|jadi wali|menjadi wali|tanpa wali|layak .{0,20}wali|wali(?! allah| kota| negeri))\b/, ['manhaji', 618, 'معنى الولاية'], ['fathqarib', 207, 'ترتيب الولاية']],
  ['Mas kahwin', /\b(mas kahwin|mahar|(?:wang|duit|hadiah|barang|dulang|nilai) hantaran)\b/, ['manhaji', 633, 'أحكام الصداق'], ['fathqarib', 213, 'تسمية المهر']],
  ['Mahram', /\b(mahram|muhrim|haram (?:di)?(?:nikahi|kahwini|berkahwin)|sepupu|ipar|(?:ibu|bapa|anak|adik|kakak|abang|ayah|mak|emak) (?:mertua|tiri|ipar)|menantu)\b/, ['manhaji', 583, 'النساء اللاتي يحرم نكاحهن'], ['kifayah', 352, 'باب المحرمات']],
  ['Walimah', /\b(walimah|walimatul|kenduri (?:kahwin|perkahwinan)|majlis (?:kahwin|perkahwinan)|persandingan|bersanding)\b/, ['kifayah', 363, 'باب الوليمة على العرس'], ['fathqarib', 215, 'الوليمة']],
  ['Berkahwin dengan bukan Islam', /\b(?:kahwin|berkahwin|nikah|pasangan|isteri|suami)\b.{0,50}\b(?:bukan islam|non[- ]muslim|kristian|ahli kitab|hindu|buddha)\b/, ['mughni', 1980, 'باب نكاح المشرك'], ['manhaji', 590, 'المشركة الوثنية']],
  ['Akad nikah', /\b(akad nikah|ijab|ijab ?kabul|kabul|saksi nikah|nikah (?:sindiket|online|dalam talian|batin|misyar)|(?:sah|syarat|rukun) (?:\w+ )?(?:nikah|perkahwinan|pernikahan)|menikah|bernikah|nikah|pernikahan)\b/, ['manhaji', 570, 'مشروعية النكاح'], ['kifayah', 345, 'باب شروط عقد النكاح']],
  ['Pandangan dan batas pergaulan', /\b(ajnabi|ikhtilat|khalwat|berkhalwat|berdua-duaan|bersentuhan|melihat aurat|aurat|bertudung|tudung|menutup aurat|pandang\w* (?:perempuan|wanita|lelaki)|bersalam\w*)\b/, ['manhaji', 605, 'حدود النظر']],
  ['Perkahwinan', /\b(kahwin|berkahwin|perkahwinan|mengahwini|jodoh|kufu|sekufu|suami isteri|suami|isteri)\b/, ['manhaji', 575, 'حكم النكاح'], ['kifayah', 335, 'كتاب النكاح']],
  // Pusaka
  ['Wasiat', /\b(wasiat|berwasiat|mewasiatkan)\b/, ['manhaji', 817, 'حكم الوصية'], ['kifayah', 330, 'باب الوصية']],
  ['Pusaka dan faraid', /\b(faraidh?|faraid|pusaka|waris\w*|pewaris|warisan|harta (?:peninggalan|si mati|arwah)|mewarisi)\b/, ['manhaji', 845, 'أسباب الميراث'], ['kifayah', 322, 'باب الفروض المقدرة وأصحابها']],
  // Muamalat
  ['Riba', /\b(riba\w?|faedah (?:bank|pinjaman|simpanan|bulanan|lewat|konvensional|hutang)|kadar faedah|interest|bunga bank|kad kredit)\b/, ['manhaji', 1099, 'علة الربا'], ['kifayah', 231, 'باب الربا']],
  ['Pertukaran emas dan mata wang', /\b((?:jual ?beli|beli|jual|tukar|trade ?in|pelaburan|melabur|simpan) (?:\w+ )?emas|emas .{0,30}(?:ansuran|hutang|online|dalam talian)|tukaran (?:mata )?wang|mata ?wang|forex|duit raya|tukar duit)\b/, ['manhaji', 1124, 'الصرف'], ['fathqarib', 143, 'الربا في الذهب والفضة']],
  ['Takaful dan insurans', /\b(takaful|insurans|insuran|insurance)\b/, ['zuhaili', 3311, 'أنواع التأمين']],
  ['Judi dan pertandingan', /\b(judi|berjudi|perjudian|loteri|cabutan (?:bertuah|nombor)|pertaruhan|bertaruh|pertandingan|hadiah pertandingan)\b/, ['manhaji', 1571, 'شروط المسابقة'], ['mughni', 2894, 'كتاب المسابقة']],
  ['Hibah', /\b(hibah|menghibahkan|dihibahkan|pemberian harta|hadiahkan)\b/, ['manhaji', 1157, 'حكم الهبة'], ['kifayah', 299, 'باب الهبة']],
  ['Wakaf', /\b(wakaf|waqaf|mewakafkan|diwakafkan|berwakaf|(?:tabung|harta|duit|wang|barang|tanah|peralatan|quran) (?:masjid|surau))\b/, ['manhaji', 785, 'أركان الوقف'], ['kifayah', 295, 'باب الوقف']],
  ['Barang jumpaan', /\b(luqatah|barang (?:jumpaan|tercicir|hilang)|(?:jumpa|terjumpa|menjumpai|menemui) (?:\w+ )?(?:duit|wang|barang|dompet|emas))\b/, ['manhaji', 1313, 'أنواع ما يلتقط'], ['kifayah', 303, 'فصل في اللقطة']],
  ['Mengambil hak orang', /\b(curi|mencuri|dicuri|kecurian|rampas|merampas|ambil (?:hak|barang) orang|tanpa (?:izin|kebenaran|pengetahuan) (?:tuan|pemilik)|harta haram|hak orang|ghasab)\b/, ['manhaji', 1415, 'أحكام الغصب'], ['kifayah', 273, 'باب الغصب']],
  ['Gadaian', /\b(gadai\w*|pajak gadai|ar-?rahnu|cagaran)\b/, ['manhaji', 1318, 'حكم الرهن'], ['kifayah', 245, 'باب الرهن']],
  ['Penjamin', /\b(penjamin|menjamin|jaminan|kafalah)\b/, ['manhaji', 1348, 'أنواع الكفالة'], ['fathqarib', 158, 'الضمان']],
  ['Hutang dan pinjaman', /\b(hutang|berhutang|penghutang|pemiutang|pinjam\w*|meminjam|pinjaman|ptptn|qard)\b/, ['manhaji', 1134, 'أركان القرض'], ['mughni', 1071, 'القرض']],
  ['Perkongsian dan pelaburan', /\b(mudh?arabah|musyarakah|perkongsian|rakan kongsi|berkongsi modal|labur|melabur|pelaburan|dilaburkan|saham|dividen|unit amanah|asb|asnb|tabung haji)\b/, ['manhaji', 1283, 'شروط عقد المضاربة'], ['fathqarib', 160, 'الشركة']],
  ['Upah dan sewa', /\b(sewa|menyewa|penyewa|sewaan|sewakan|menyewakan|upah|gaji|majikan|pekerja|komisen|elaun)\b/, ['manhaji', 1175, 'حكم الإجارة'], ['kifayah', 286, 'باب الإجارة']],
  ['Pilihan pembeli (khiyar)', /\b(khiyar|barang (?:rosak|cacat)|pulangkan barang|memulangkan barang|refund|deposit)\b/, ['manhaji', 1057, 'الخيارات في البيع'], ['kifayah', 234, 'باب الخيار']],
  ['Tempahan dan salam', /\b(jual beli salam|istisna\w?|pre-?order|tempahan|tempah|dropship\w*)\b/, ['manhaji', 1094, 'عقد الاستصناع'], ['kifayah', 239, 'باب السلم']],
  ['Wakil', /\b(wakalah|wakilkan|mewakilkan|wakil|ejen)\b/, ['manhaji', 1367, 'مشروعية الوكالة'], ['kifayah', 263, 'باب الوكالة']],
  ['Jual beli', /\b(jual ?beli|jual|beli|membeli|menjual|dijual|penjual|pembeli|peniaga|jualan|berniaga|perniagaan|bisnes|ansuran)\b/, ['manhaji', 1067, 'البيوع الخاصة'], ['kifayah', 224, 'باب أنواع البيوع']],
  // Makanan, minuman, haiwan
  ['Dadah dan bahan memabukkan', /\b(dadah|ganja|ketum|syabu|candu|marijuana|cannabis|magic mushroom)\b/, ['manhaji', 521, 'المخدرات'], ['manhaji', 1491, 'المخدرات']],
  ['Arak', /\b(arak|alkohol|alcohol|wain|wine|bir|memabukkan|mabuk|tuak|tapai)\b/, ['manhaji', 511, 'ما يحرم من الأشربة'], ['kifayah', 471, 'باب حد الخمر']],
  ['Sembelihan', /\b(sembelih\w*|penyembelihan|menyembelih|disembelih|stunning|memburu|buruan|berburu)\b/, ['manhaji', 481, 'تعريف الذبائح'], ['kifayah', 505, 'كتاب الصيد والذبائح']],
  ['Makanan halal dan haram', /\b(makan|dimakan|memakan|makanan|daging|halal|minuman|minum|restoran|gelatin|ikan|ketam|katak|buaya|landak|biawak|belangkas|siput|cacing|haiwan .{0,30}(?:makan|halal)|masakan|kfc|ayam)\b/, ['kifayah', 512, 'باب ما يحل وما يحرم من الأطعمة'], ['fathqarib', 288, 'أحكام الأطعمة']],
  // Pakaian dan perhiasan
  ['Tatu, alis dan pengubahan rupa', /\b(tatu|bertatu|alis|kening|cukur kening|sulam|pendakap gigi|botox|filler|pembedahan plastik|bulu mata|eyelash)\b/, ['manhaji', 538, 'تحريم الوشم']],
  ['Menyambung rambut', /\b(sambung rambut|menyambung rambut|rambut palsu|wig|extension)\b/, ['manhaji', 536, 'تحريم مواصلة الشعر']],
  ['Gambar dan patung', /\b(patung|arca|melukis|lukisan|gambar (?:haiwan|manusia|bernyawa|makhluk)|anak patung|kartun)\b/, ['manhaji', 541, 'تحريم التصوير'], ['zuhaili', 2594, 'التصوير']],
  ['Sutera dan emas bagi lelaki', /\b(sutera|(?:cincin|rantai|jam|gelang|perhiasan) (?:emas|perak)|emas putih|lelaki .{0,30}emas|suasa|platinum|cincin)\b/, ['manhaji', 532, 'تحريم لبس الحرير للرجال'], ['kifayah', 148, 'باب ما يحرم على الرجال من لباس']],
  ['Pakaian dan perhiasan', /\b(pakaian|berpakaian|baju|seluar|perhiasan|berhias|bersolek|solekan|mekap|makeup|inai|pewarna rambut|mewarna rambut|isbal)\b/, ['manhaji', 525, 'أحكام اللباس والزينة'], ['fathqarib', 93, 'اللباس']],
  // Jenayah dan kehakiman
  ['Zina', /\b(zina|berzina|penzinaan|terlanjur|anak (?:luar nikah|tak sah taraf|tidak sah taraf|zina)|liwat|homoseksual|lesbian|gay|lgbt)\b/, ['manhaji', 1473, 'حد الزنى'], ['kifayah', 463, 'باب حد الزنا']],
  ['Murtad', /\b(murtad|riddah|keluar islam|keluar (?:dari|daripada) (?:agama )?islam)\b/, ['manhaji', 1522, 'معنى الردة'], ['fathqarib', 270, 'الردة']],
  ['Diat dan pembunuhan', /\b(diat|diyat|qisas|membunuh|pembunuhan|bunuh|bunuh diri|euthanasia|eutanasia)\b/, ['manhaji', 1431, 'أنواع القتل'], ['kifayah', 450, 'باب الديات']],
  ['Pengguguran kandungan', /\b(gugur\w*|menggugurkan|pengguguran) (?:\w+ ){0,2}(?:kandungan|anak|janin|bayi)|\bpengguguran\b|\baborsi\b/, ['zuhaili', 2568, 'الإجهاض']],
  ['Perancang keluarga', /\b(perancang keluarga|mencegah kehamilan|pencegah kehamilan|azal|kontraseptif|ikat rahim|mandulkan|vasektomi)\b/, ['zuhaili', 2566, 'العزل']],
  ['Mempertahankan diri', /\b(mempertahankan diri|pertahankan diri|perompak)\b/, ['manhaji', 1507, 'الصيال'], ['kifayah', 479, 'باب حكم الصائل']],
  ['Kesaksian', /\b(saksi|kesaksian|bersaksi|penyaksian)\b/, ['manhaji', 1619, 'الشهادات'], ['kifayah', 555, 'باب الشهادة']],
  ['Jihad', /\b(jihad|berjihad|peperangan)\b/, ['manhaji', 1534, 'حكم الجهاد'], ['kifayah', 488, 'كتاب الجهاد']],
  // Umum
  ['Sedekah', /\b(sedekah|bersedekah|derma|menderma|infaq|infak)\b/, ['kifayah', 188, 'باب صدقة التطوع'], ['mughni', 1855, 'صدقة التطوع']],
  ['Was-was dan keyakinan', /\b(was[- ]?was|waswas|ragu\w*|syak|tidak pasti|tak pasti)\b/, ['asybah', 48, 'اليقين لا يزال بالشك']],
  ['Darurat', /\b(darurat|terpaksa|kemudaratan|mudarat|dharurat)\b/, ['asybah', 81, 'الضرر يزال'], ['manhaji', 508, 'حالة الضرورة']],
  ['Niat', /\b(niat|berniat)\b/, ['asybah', 6, 'الأمور بمقاصدها']],
  ['Mazhab dan taklid', /\b(mazhab|bermazhab|taqlid|taklid|talfiq)\b/, ['zuhaili', 116, 'التقليد']],
  ['Adat', /\b(uruf|urf|adat (?:melayu|resam|istiadat|perkahwinan|kebiasaan))\b/, ['asybah', 87, 'العادة محكمة']],
  ['Solat', /\b(solat|bersolat|sembahyang|rakaat|rukuk|sujud|tahiyat|tasyahud|takbiratul ihram|al-?fatihah|bacaan dalam solat|sejadah)\b/, ['kifayah', 93, 'باب أركان الصلاة'], ['fathqarib', 57, 'أركان الصلاة']]
];

// Topik yang perkataannya terlalu umum: diterima daripada tajuk, atau jika perkataan itu berulang dalam soalan penuh
const UMUM = new Set(['Perkahwinan', 'Upah dan sewa', 'Jual beli', 'Makanan halal dan haram', 'Pakaian dan perhiasan', 'Niat', 'Was-was dan keyakinan', 'Sedekah', 'Solat', 'Mahram', 'Darurat', 'Pandangan dan batas pergaulan',
  'Najis dan cara menyucikannya', 'Hutang dan pinjaman', 'Mengambil hak orang', 'Diat dan pembunuhan', 'Asnaf zakat', 'Akad nikah', 'Talak', 'Azan dan iqamah', 'Mazhab dan taklid', 'Perkongsian dan pelaburan', 'Gambar dan patung', 'Arak', 'Pengurusan jenazah']);
const bersih = t => ' ' + String(t || '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ') + ' ';
/** Topik soalan: tajuk dahulu, kemudian soalan penuh yang diajukan. Tiada topik yang jelas -> null. */
export function topikSoalan(q, tanya = '') {
  const t = bersih(q), p = TOPIK.find(x => x[1].test(t));
  if (p) return p;
  const s = bersih(tanya).slice(0, 700);
  return TOPIK.find(x => { const n = (s.match(new RegExp(x[1].source, 'g')) || []).length; return n >= (UMUM.has(x[0]) ? 2 : 1); }) || null;
}
const rapat = t => normText(t).replace(/\s+/g, ' ').trim();
/** Halaman bab yang disahkan: tajuknya masih ada dalam teks halaman itu */
export function babKitab(kitab) {
  const sah = new Map(), tolak = [];
  for (const [nama, , ...L] of TOPIK) sah.set(nama, L.filter(([k, n, tajuk]) => {
    const ok = rapat((kitab[k] || [])[n - 1] || '').includes(rapat(tajuk));
    if (!ok) tolak.push(`${nama}: ${k} ${n} ${tajuk}`);
    return ok;
  }).map(([k, n, tajuk]) => ({ k, n, tajuk })));
  return { sah, tolak };
}
