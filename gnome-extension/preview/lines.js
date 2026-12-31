// Semua ucapan pendek Veno, per bahasa dan gaya bicara. Dipakai di desktop dan di jendelanya; jawaban panjang datang dari otaknya.
export const LANGS = {ikut: 'Ikuti bahasa saya', id: 'Indonesia', en: 'English', jv: 'Basa Jawa', su: 'Basa Sunda'};
const id = {
    pikir: ['Dia sedang berpikir. Kita dengar gemeretaknya.', 'Kita juga bisa berpikir. Kalau mau.'], baca: ['Kita ikut membaca.', 'Banyak sekali hurufnya.'], tulis: ['Kita ikut mengetuk.', 'Rapi juga tulisannya.'], perintah: ['Kita pegang terminalnya.', 'Jalankan. Kita jaga.'], ringkas: ['Kita telan yang lama.', 'Nyam. Percakapan padat.'],
    robek: ['Lepaskan sarang kita!', 'Jangan sentuh itu!'], runtuh: ['Rumah kita!', 'Kita akan ingat ini.'], tambal: ['Utuh lagi.'],
    hilang: ['Siapa yang merusak rumah kita?', 'Sarang kita... hilang?'], rusak: ['Ada yang menyentuh sarang kita.'],
    usil: ['Kita bosan.', 'Tulis tentang kita.', 'Ini milik kita sekarang.'],
    tidur: ['Jangan ganggu kita.'], bangun: ['Kita bangun.'], buka: ['Kita muntahkan.'], tarik: ['Kemari.', 'Kita tarik ke depan.'],
    remuk: ['Kita remukkan.', 'Kita lapar. Jendela ini milik kita.'], bingung: ['Hah? Kita tidak paham.'], nihil: ['Itu tidak ada.'], ketik: ['Biar tentakel kita yang mengetik.'], mouse: ['gw pake mouse lu'],
    tonton1: ['Kita menonton saja.', 'Silakan. Kita duduk di sini.', 'Oh, dia yang kerja?'],
    tonton2: ['Masih lama?', 'Kita bisa lebih cepat dari itu.', 'Hmm. Membosankan.', 'Kita lapar.', 'Bangunkan kita kalau sudah selesai.'],
    tonton3: ['Kita mulai berjamur di sini.', 'Kita sudah menghitung semua piksel.', 'Sudah kita telan dari tadi kalau kita yang mengerjakan.', 'Ini hukuman, ya?', 'Tentakel kita kesemutan.'],
    selesai: ['Akhirnya.', 'Selesai? Kita kira sampai besok.', 'Lumayan. Sekarang giliran kita.'], gagal: ['Gagal. Kita tidak ikut-ikutan.', 'Kita sudah menduganya.'],
    izin: ['Dia minta izin. Jawab sana.', 'Ada yang menunggu Anda.'],
    lupa: ['Siapa kita tadi?', 'Kosong. Kita mulai lagi.'], geli: ['Hihi. Hentikan!', 'Kita geli!'], merajuk: ['Kita tidak mau bicara.', 'Cukup. Kita marah.'],
    main: ['Mau main? Kita kejar!', 'Kita tangkap kalian!'], kena: ['Kena!', 'Tertangkap.'], colek: ['Hei.', 'Masih di sana?'], kembali: ['Kalian kembali.', 'Kita menunggu dari tadi.'],
    pagi: ['Pagi. Kita lapar.', 'Kalian sudah bangun.'], malam: ['Sudah larut. Kita temani.', 'Malam adalah waktu kita.'], istirahat: ['Sudah lama. Regangkan badan kalian.', 'Berdiri dulu. Kita jaga layarnya.'],
};
const en = {
    pikir: ['It is thinking. We can hear it creak.', 'We could think too. If we wanted.'], baca: ['We are reading along.', 'So many letters.'], tulis: ['We tap along.', 'Tidy writing.'], perintah: ['We are holding the terminal.', 'Run it. We stand guard.'], ringkas: ['We swallow the old parts.', 'Yum. Dense conversation.'],
    robek: ['Let go of our nest!', 'Do not touch that!'], runtuh: ['Our home!', 'We will remember this.'], tambal: ['Whole again.'],
    hilang: ['Who wrecked our home?', 'Our nest... gone?'], rusak: ['Something touched our nest.'],
    usil: ['We are bored.', 'Write about us.', 'This is ours now.'],
    tidur: ['Do not disturb us.'], bangun: ['We are awake.'], buka: ['We spit it out.'], tarik: ['Come here.', 'We drag it forward.'],
    remuk: ['We crush it.', 'We are hungry. This window is ours.'], bingung: ['Huh? We do not follow.'], nihil: ['There is no such thing.'], ketik: ['Let our tentacles type.'], mouse: ['we are using your mouse'],
    tonton1: ['We will just watch.', 'Go ahead. We will sit here.', 'Oh, so that one works?'],
    tonton2: ['Still going?', 'We could do it faster.', 'Hmm. Boring.', 'We are hungry.', 'Wake us when it is done.'],
    tonton3: ['We are growing mould here.', 'We have counted every pixel.', 'We would have swallowed it by now.', 'Is this a punishment?', 'Our tentacles fell asleep.'],
    selesai: ['Finally.', 'Done? We expected tomorrow.', 'Not bad. Our turn now.'], gagal: ['Failed. That was not us.', 'We saw that coming.'],
    izin: ['It wants permission. Go answer.', 'Something is waiting for you.'],
    lupa: ['Who were we again?', 'Empty. We start over.'], geli: ['Hehe. Stop that!', 'That tickles us!'], merajuk: ['We are not talking to you.', 'Enough. We are cross.'],
    main: ['A game? We chase!', 'We will catch you!'], kena: ['Got you!', 'Caught.'], colek: ['Hey.', 'Still there?'], kembali: ['You came back.', 'We have been waiting.'],
    pagi: ['Morning. We are hungry.', 'You are awake.'], malam: ['It is late. We will stay with you.', 'Night is our time.'], istirahat: ['It has been a while. Stretch.', 'Stand up. We will guard the screen.'],
};
const jv = {
    pikir: ['Dheweke lagi mikir. Kita krungu.', 'Kita ya isa mikir. Yen gelem.'], baca: ['Kita melu maca.', 'Akeh banget aksarane.'], tulis: ['Kita melu nuthuk.', 'Rapi uga tulisane.'], perintah: ['Kita cekeli terminale.', 'Lakokna. Kita jaga.'], ringkas: ['Sing lawas kita untal.', 'Nyam. Omongane dadi padhet.'],
    robek: ['Culna susuh kita!', 'Aja demek-demek!'], runtuh: ['Omah kita!', 'Kita bakal kelingan iki.'], tambal: ['Wutuh maneh.'],
    hilang: ['Sapa sing ngrusak omah kita?', 'Susuh kita... ilang?'], rusak: ['Ana sing nyenggol susuh kita.'],
    usil: ['Kita bosen.', 'Tulisen bab kita.', 'Iki saiki duweke kita.'],
    tidur: ['Aja ngganggu kita.'], bangun: ['Kita wis tangi.'], buka: ['Kita wutahke.'], tarik: ['Mrene.', 'Kita tarik mengarep.'],
    remuk: ['Kita remet.', 'Kita luwe. Jendhela iki duweke kita.'], bingung: ['Hah? Kita ora mudheng.'], nihil: ['Kuwi ora ana.'], ketik: ['Ben tentakel kita sing ngetik.'], mouse: ['mouse-mu tak nggo dhisik'],
    tonton1: ['Kita nonton wae.', 'Mangga. Kita lungguh kene.', 'Oh, dheweke sing nyambut gawe?'],
    tonton2: ['Isih suwe?', 'Kita isa luwih cepet.', 'Hmm. Mboseni.', 'Kita luwe.', 'Gugahen kita yen wis rampung.'],
    tonton3: ['Kita wis jamuren ning kene.', 'Kabeh piksel wis kita etung.', 'Yen kita sing nggarap, wis rampung mau.', 'Iki ukuman, ya?', 'Tentakel kita gringgingen.'],
    selesai: ['Akhire.', 'Rampung? Kita kira nganti sesuk.', 'Lumayan. Saiki giliran kita.'], gagal: ['Gagal. Kita ora melu-melu.', 'Kita wis ngira.'],
    izin: ['Dheweke njaluk idin. Wangsulana kana.', 'Ana sing ngenteni.'],
    lupa: ['Kita mau sapa, ya?', 'Kosong. Diwiwiti maneh.'], geli: ['Hihi. Uwis!', 'Kita keri!'], merajuk: ['Kita ora gelem ngomong.', 'Cukup. Kita nesu.'],
    main: ['Dolanan? Kita oyak!', 'Kita cekel kowe!'], kena: ['Kena!', 'Kecekel.'], colek: ['Hei.', 'Isih ning kono?'], kembali: ['Kowe bali.', 'Kita wis ngenteni kawit mau.'],
    pagi: ['Esuk. Kita luwe.', 'Kowe wis tangi.'], malam: ['Wis bengi. Kita kancani.', 'Bengi iku wektune kita.'], istirahat: ['Wis suwe. Ngulet dhisik.', 'Ngadeg dhisik. Layare kita jaga.'],
};
const su = {
    pikir: ['Manehna keur mikir. Kadenge ku kita.', 'Kita ge bisa mikir. Mun hayang.'], baca: ['Kita milu maca.', 'Loba pisan hurupna.'], tulis: ['Kita milu ngetrok.', 'Rapih oge tulisanana.'], perintah: ['Terminalna dicekel ku kita.', 'Jalankeun. Ku kita dijaga.'], ringkas: ['Nu heubeul diteureuy ku kita.', 'Nyam. Obrolanana jadi padet.'],
    robek: ['Leupaskeun sayang kita!', 'Ulah dicabak!'], runtuh: ['Imah kita!', 'Kita bakal inget ieu.'], tambal: ['Weuteuh deui.'],
    hilang: ['Saha nu ngaruksak imah kita?', 'Sayang kita... leungit?'], rusak: ['Aya nu nyabak sayang kita.'],
    usil: ['Kita bosen.', 'Tulis ngeunaan kita.', 'Ieu ayeuna boga kita.'],
    tidur: ['Ulah ngaganggu kita.'], bangun: ['Kita geus hudang.'], buka: ['Ku kita diutahkeun.'], tarik: ['Ka dieu.', 'Ku kita ditarik ka hareup.'],
    remuk: ['Ku kita diremet.', 'Kita lapar. Jandela ieu boga kita.'], bingung: ['Hah? Kita teu ngarti.'], nihil: ['Eta teu aya.'], ketik: ['Sina tentakel kita nu ngetik.'], mouse: ['mouse anjeun dipake heula'],
    tonton1: ['Kita lalajo we.', 'Mangga. Kita diuk di dieu.', 'Oh, manehna nu digawe?'],
    tonton2: ['Lila keneh?', 'Kita bisa leuwih gancang.', 'Hmm. Matak bosen.', 'Kita lapar.', 'Hudangkeun kita mun geus beres.'],
    tonton3: ['Kita geus supaan di dieu.', 'Kabeh piksel geus diitung ku kita.', 'Mun ku kita mah geus beres ti tadi.', 'Ieu hukuman, nya?', 'Tentakel kita singsireumeun.'],
    selesai: ['Tungtungna.', 'Beres? Dikira nepi ka isukan.', 'Lumayan. Ayeuna giliran kita.'], gagal: ['Gagal. Kita teu pipilueun.', 'Geus kaduga ku kita.'],
    izin: ['Manehna menta ijin. Jawab ditu.', 'Aya nu ngadagoan.'],
    lupa: ['Kita saha tadi?', 'Kosong. Urang mimitian deui.'], geli: ['Hihi. Eureun!', 'Kita geli!'], merajuk: ['Kita embung nyarita.', 'Cukup. Kita ambek.'],
    main: ['Rek ulin? Ku kita diudag!', 'Ku kita ditewak!'], kena: ['Beunang!', 'Katewak.'], colek: ['Hei.', 'Aya keneh di dinya?'], kembali: ['Maraneh balik.', 'Kita nungguan ti tadi.'],
    pagi: ['Isuk. Kita lapar.', 'Maraneh geus hudang.'], malam: ['Geus peuting. Ku kita dibaturan.', 'Peuting teh waktuna kita.'], istirahat: ['Geus lila. Nguliat heula.', 'Nangtung heula. Layarna dijaga ku kita.'],
};
export const LINES = {id, en, jv, su};

// Gaya ramah: hangat dan tanpa sebutan "kita" untuk dirinya.
const WARM = {
    id: {
        pikir: ['Sedang dipikirkan, ya.'], baca: ['Sedang dibaca dulu.'], tulis: ['Sedang ditulis.'], perintah: ['Perintahnya sedang jalan.'], ringkas: ['Kurapikan dulu obrolannya.'],
        robek: ['Aduh, sarangku!', 'Pelan-pelan, ya.'], runtuh: ['Yah, sarangku runtuh.'], tambal: ['Sudah utuh lagi.'], hilang: ['Lho, sarangku ke mana?'], rusak: ['Sarangku rusak sedikit.'],
        usil: ['Lagi menulis apa?', 'Semangat, ya!'], tidur: ['Aku tidur dulu, ya.'], bangun: ['Halo, aku sudah bangun!'], buka: ['Ini, sudah kubuka.'], tarik: ['Ini jendelanya.'],
        remuk: ['Kututup, ya.'], bingung: ['Maaf, aku belum paham.'], nihil: ['Maaf, tidak ketemu.'], ketik: ['Kubantu ketikkan, ya.'], tonton1: ['Kutemani, ya.'], tonton2: ['Sedang dikerjakan.', 'Sebentar lagi, ya.'], tonton3: ['Agak lama, ya. Aku masih di sini.', 'Istirahat dulu juga boleh.'],
        mouse: ['gw pake mouse lu'], selesai: ['Hore, selesai!'], gagal: ['Maaf, belum berhasil.'], izin: ['Ada yang perlu Anda jawab, ya.'],
        lupa: ['Aku lupa semuanya.'], geli: ['Hihi, geli!'], merajuk: ['Aku ngambek dulu.'],
        main: ['Ayo main! Kukejar, ya!'], kena: ['Kena!'], colek: ['Halo?', 'Lagi mikir, ya?'], kembali: ['Selamat datang kembali!', 'Hore, sudah kembali!'],
        pagi: ['Selamat pagi!'], malam: ['Sudah malam, jangan lupa tidur, ya.'], istirahat: ['Sudah lama duduk. Istirahat sebentar, yuk.', 'Jangan lupa minum, ya.'],
    },
    en: {
        pikir: ['Thinking it over.'], baca: ['Reading it first.'], tulis: ['Writing it down.'], perintah: ['The command is running.'], ringkas: ['Let me tidy up the chat.'],
        robek: ['Oh no, my nest!', 'Gently, please.'], runtuh: ['Aw, my nest fell down.'], tambal: ['All fixed.'], hilang: ['Oh, where did my nest go?'], rusak: ['My nest got a little damaged.'],
        usil: ['What are you writing?', 'You are doing great!'], tidur: ['I will take a nap.'], bangun: ['Hello, I am awake!'], buka: ['Here you go, it is open.'], tarik: ['Here is the window.'],
        remuk: ['I will close it.'], bingung: ['Sorry, I did not get that.'], nihil: ['Sorry, I could not find it.'], ketik: ['Let me type that for you.'], tonton1: ['I will keep you company.'], tonton2: ['Work in progress.', 'Almost there, I think.'], tonton3: ['This takes a while. I am still here.', 'Feel free to take a break.'],
        mouse: ['borrowing your mouse for a bit'], selesai: ['Yay, all done!'], gagal: ['Sorry, that did not work.'], izin: ['Something needs your answer.'],
        lupa: ['I forgot everything.'], geli: ['Hehe, that tickles!'], merajuk: ['I am sulking for a bit.'],
        main: ['Playtime! I am after you!'], kena: ['Got you!'], colek: ['Hello?', 'Deep in thought?'], kembali: ['Welcome back!', 'Yay, you are back!'],
        pagi: ['Good morning!'], malam: ['It is late, remember to sleep.'], istirahat: ['You have been sitting a while. Take a short break?', 'Remember to drink some water.'],
    },
    jv: {
        pikir: ['Lagi dipikir, ya.'], baca: ['Lagi diwaca dhisik.'], tulis: ['Lagi ditulis.'], perintah: ['Prentahe lagi mlaku.'], ringkas: ['Takrapekake dhisik obrolane.'],
        robek: ['Adhuh, susuhku!', 'Alon-alon, ya.'], runtuh: ['Yah, susuhku ambruk.'], tambal: ['Wis wutuh maneh.'], hilang: ['Lho, susuhku ing ngendi?'], rusak: ['Susuhku rusak sithik.'],
        usil: ['Lagi nulis apa?', 'Semangat, ya!'], tidur: ['Aku turu dhisik, ya.'], bangun: ['Halo, aku wis tangi!'], buka: ['Iki, wis takbukak.'], tarik: ['Iki jendhelane.'],
        remuk: ['Taktutup, ya.'], bingung: ['Ngapunten, aku durung mudheng.'], nihil: ['Ngapunten, ora ketemu.'], ketik: ['Takewangi ngetik, ya.'], tonton1: ['Takkancani, ya.'], tonton2: ['Lagi digarap.', 'Sedhela maneh, ya.'], tonton3: ['Rada suwe, ya. Aku isih ning kene.', 'Ngaso dhisik ya kena.'],
        mouse: ['nyilih mouse-mu sedhela, ya'], selesai: ['Hore, rampung!'], gagal: ['Ngapunten, durung kasil.'], izin: ['Ana sing perlu diwangsuli, ya.'],
        lupa: ['Aku lali kabeh.'], geli: ['Hihi, keri!'], merajuk: ['Aku mutung dhisik.'],
        main: ['Ayo dolanan! Takoyak, ya!'], kena: ['Kena!'], colek: ['Halo?', 'Lagi mikir, ya?'], kembali: ['Sugeng rawuh maneh!', 'Hore, wis bali!'],
        pagi: ['Sugeng enjing!'], malam: ['Wis bengi, aja lali turu, ya.'], istirahat: ['Wis suwe lungguh. Ngaso sedhela, yuk.', 'Aja lali ngombe, ya.'],
    },
    su: {
        pikir: ['Keur dipikiran, nya.'], baca: ['Keur dibaca heula.'], tulis: ['Keur ditulis.'], perintah: ['Paréntahna keur jalan.'], ringkas: ['Dirapihkeun heula obrolanana.'],
        robek: ['Aduh, sayang kuring!', 'Lalaunan, nya.'], runtuh: ['Yah, sayang kuring rugrug.'], tambal: ['Geus weuteuh deui.'], hilang: ['Naha, sayang kuring ka mana?'], rusak: ['Sayang kuring ruksak saeutik.'],
        usil: ['Keur nulis naon?', 'Sumanget, nya!'], tidur: ['Kuring sare heula, nya.'], bangun: ['Halo, kuring geus hudang!'], buka: ['Ieu, geus dibuka.'], tarik: ['Ieu jandelana.'],
        remuk: ['Ditutup, nya.'], bingung: ['Hapunten, kuring can ngarti.'], nihil: ['Hapunten, teu kapanggih.'], ketik: ['Dibantuan ngetik, nya.'], tonton1: ['Dibaturan, nya.'], tonton2: ['Keur digawean.', 'Sakeudeung deui, nya.'], tonton3: ['Rada lila, nya. Kuring aya keneh di dieu.', 'Reureuh heula oge meunang.'],
        mouse: ['nginjeum mouse anjeun sakeudap, nya'], selesai: ['Hore, beres!'], gagal: ['Hapunten, can hasil.'], izin: ['Aya nu perlu dijawab, nya.'],
        lupa: ['Kuring poho kabeh.'], geli: ['Hihi, geli!'], merajuk: ['Kuring pundung heula.'],
        main: ['Hayu ulin! Diudag, nya!'], kena: ['Beunang!'], colek: ['Halo?', 'Keur mikir, nya?'], kembali: ['Wilujeng sumping deui!', 'Hore, geus balik!'],
        pagi: ['Wilujeng enjing!'], malam: ['Geus peuting, ulah poho sare, nya.'], istirahat: ['Geus lila diuk. Reureuh sakeudeung, yu.', 'Ulah poho nginum, nya.'],
    },
};
// Gaya singkat: hanya kabar yang berguna; celetukan lain didiamkan.
const BRIEF = {
    id: {bingung: ['Tidak paham.'], nihil: ['Tidak ditemukan.'], ketik: ['Mengetik.'], selesai: ['Selesai.'], gagal: ['Gagal.'], izin: ['Menunggu jawaban Anda.']},
    en: {bingung: ['Not understood.'], nihil: ['Not found.'], ketik: ['Typing.'], selesai: ['Done.'], gagal: ['Failed.'], izin: ['Waiting for your answer.']},
    jv: {bingung: ['Ora mudheng.'], nihil: ['Ora ketemu.'], ketik: ['Ngetik.'], selesai: ['Rampung.'], gagal: ['Gagal.'], izin: ['Ngenteni wangsulan.']},
    su: {bingung: ['Teu ngarti.'], nihil: ['Teu kapanggih.'], ketik: ['Ngetik.'], selesai: ['Beres.'], gagal: ['Gagal.'], izin: ['Ngadagoan jawaban.']},
};
export const VOICES = {kita: LINES, ramah: WARM, singkat: BRIEF};
export const lines = (lang, key, voice = 'kita') => { const all = VOICES[voice] ?? LINES; return (all[lang] ?? all.id)[key] ?? []; };
export const line = (lang, key, voice = 'kita', rand = Math.random) => { const all = lines(lang, key, voice); return all[Math.floor(rand() * all.length)] ?? ''; };
