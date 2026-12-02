import Foundation
import StudyoCekirdek

/// Yeni önizleme senaryolarının fikstürleri (kodla kurulur; `Ornekler/*.json` değişmez).
/// Video kimlikleri geçerli 11 karakterlik YouTube kimlikleridir; sentetik kare anahtarı da budur.
enum OnizlemeVerileri {
    static let kimlik = "kesif-20261123-a1"
    static let olusturma = "2026-11-23T10:00:00.000Z"

    static let bittiBaslangiclari: [String: BittiOnizlemeBaslangici] = [
        "bitti-yayin": .yayin,
        "bitti-kardes": .yayin,
        "bitti-yukle": .yayin,
        "bitti-yukleniyor": .yayin,
        "bitti-yuklendi": .yayin,
        "bitti-yukle-hata": .yayin,
        "bitti-todo": .yayin,
        "bitti-karar": .karar(duzenlenmisBaslik: "What’s That Sound in RDR2? Listen Closely"),
        "bitti-varyant": .varyant(sira: 0),
        "bitti-muzik": .muzik(kimlik: "m-ornek00003"),
        "bitti-cekim": .cekim(sira: 1, formAcik: false),
        "bitti-cekim-yeniden": .cekim(sira: 1, formAcik: true),
    ]
    static let bittiYetenekleri: Set<String> = [
        "yayin_paketi", "varyantlar", "muzik_degistir", "cekim_yeniden", "muzik_kitapligi", "cekimler", "kontrol_yapisal",
    ]

    static let kardesGrubu = "is-rdr2-gizem"
    static let ikinciKardes = "is-rdr2-gizem-2"
    static let paralelMotorIsi = "is-zelda-fener"
    static let kardesSenaryolari: Set<String> = ["bitti-kardes", "konu-karsilastir"]

    static let youtubeAyarSenaryolari: Set<String> = ["ayarlar-youtube", "ayarlar-youtube-bos"]
    static let youtubeDurumlari: [String: YuklemeDurumu] = [
        "bitti-yukle": .init(durum: "yok"),
        "bitti-yukleniyor": .init(durum: "yukleniyor", yuzde: 42),
        "bitti-yukle-hata": .init(durum: "hata", hata: .init(kod: "yetki_gerekli", ileti: "YouTube kanalını yeniden bağlayın."))
    ]

    static let ekStiller = [
        StilHazirAyari(kimlik: "neon", ad: "Neon", aciklama: "Parlak camgöbeği vurgu", hazir: true, varsayilan: false,
                      renkler: ["vurgu": "#3DF5FF"], altyazi: StilAltyazi(boy: 92, buyukHarf: true)),
        StilHazirAyari(kimlik: "sade", ad: "Sade", aciklama: "Beyaz vurgu, yalın altyazı", hazir: false, varsayilan: false,
                      renkler: ["vurgu": "#FFFFFF"], altyazi: StilAltyazi(boy: 80, buyukHarf: false)),
    ]

    static let ekMuzikParcalari = [
        MuzikParcasi(kimlik: "m-ornek00002", ad: "Gece yürüyüşü", sanatci: "Örnek Sanatçı", sureSn: 84,
                     lisans: MuzikLisansi(tur: "CC0 1.0", kaynak: "https://example.com/gece-yuruyusu", not: ""),
                     bpm: nil, kullanim: 0, eklendi: olusturma, tur: "sfx"),
        MuzikParcasi(kimlik: "m-ornek00003", ad: "Şehir ışıkları", sanatci: "Örnek İkili", sureSn: 142.5,
                     lisans: MuzikLisansi(tur: "CC BY 4.0", kaynak: "https://example.com/sehir-isiklari", not: "Sanatçı adı belirtilmeli."),
                     bpm: 96, kullanim: 2, eklendi: olusturma),
    ]

    static let ekTodolar = [
        Todo(kimlik: "t-ornek00002", metin: "Klip kredilerini kontrol et", bitti: true, is: "rdr2-ornek-konu",
             sira: 1, olusturma: olusturma, guncelleme: olusturma),
        Todo(kimlik: "t-ornek00003", metin: "Yeni video fikirlerini gözden geçir", bitti: false, is: nil,
             sira: 2, olusturma: olusturma, guncelleme: olusturma),
    ]

    static let ekTodoOnerileri = [
        TodoOnerisi(tur: "kontrol_uyari", metin: "Kontrol raporundaki uyarıyı incele", is: "rdr2-ornek-konu"),
    ]

    static let ikinciVideoTodosu = Todo(kimlik: "t-ornek00004", metin: "Helikopter klibinin kaynak kredisini yaz",
                                       bitti: false, is: "is-gta6-yeni", sira: 3, olusturma: olusturma, guncelleme: olusturma)

    static func bitmisVideoTodolari(liste: TodoListesi, ad: String) -> TodoListesi {
        var yeniListe = liste
        yeniListe.ogeler = [Todo(kimlik: "t-ornek00005", metin: "Kapak karesini seç", bitti: false, is: ad,
                                 sira: 0, olusturma: olusturma, guncelleme: olusturma)]
        yeniListe.oneriler = [TodoOnerisi(tur: "kontrol_uyari", metin: "Kontrol raporundaki uyarıyı incele", is: ad)]
        return yeniListe
    }

    static let ekKuyrukOgeleri = [
        KuyrukOgesi(etiket: "is:is-gta6-yeni", tur: "is", ad: "is-gta6-yeni", baslik: "GTA 6 helikopter",
                    sira: 1, asama: "uretim", tahminMs: 95_000),
        KuyrukOgesi(etiket: "kesif:kesif-c3", tur: "kesif", ad: "kesif-c3", baslik: "Hades II",
                    sira: 2, asama: nil, tahminMs: nil),
    ]

    private static let anaKuyrukTemel = KuyrukDurumu(
        calisan: KuyrukOgesi(etiket: "is:is-rdr2-gizem", tur: "is", ad: "is-rdr2-gizem", baslik: "RDR2 gizemi",
                             sira: 0, asama: "uretim", tahminMs: nil),
        bekleyenler: ekKuyrukOgeleri)

    static let anaKuyruk = KuyrukDurumu(calisan: anaKuyrukTemel.calisan, bekleyenler: anaKuyrukTemel.bekleyenler + [
        KuyrukOgesi(etiket: "varyant:is-gta6-ufo:v-2", tur: "varyant", ad: "v-2", baslik: "GTA 6 UFO varyantı",
                    sira: 3, asama: nil, tahminMs: 120_000),
        KuyrukOgesi(etiket: "bakim:temizle", tur: "bakim", ad: nil, baslik: "Geçici dosyalar",
                    sira: 4, asama: nil, tahminMs: nil),
        KuyrukOgesi(etiket: "muzik:parca", tur: "muzik", ad: nil, baslik: "Ambiyans parçası",
                    sira: 5, asama: nil, tahminMs: 14_000),
        KuyrukOgesi(etiket: "taslak:is-rdr2-kanit", tur: "taslak", ad: "is-rdr2-kanit", baslik: "RDR2 ayak izi",
                    sira: 6, asama: nil, tahminMs: nil),
    ])

    static let paralelKuyruk: KuyrukDurumu = {
        let ajan = KuyrukOgesi(etiket: "is:is-rdr2-gizem", tur: "is", ad: "is-rdr2-gizem",
                               baslik: "RDR2 gizemi", sira: 0, asama: "uretim", tahminMs: nil, serit: "ajan")
        let motor = KuyrukOgesi(etiket: "is:\(paralelMotorIsi)", tur: "is", ad: paralelMotorIsi,
                                 baslik: "Zelda fener gizemi", sira: 0, asama: "uretim", tahminMs: nil, serit: "motor")
        return KuyrukDurumu(calisan: ajan, bekleyenler: ekKuyrukOgeleri, calisanlar: [ajan, motor])
    }()

    static func anaKuyrukListesi(senaryo: String?) -> KuyrukDurumu? {
        if senaryo == "ana-paralel" { return paralelKuyruk }
        if let senaryo, anaKuyrukSenaryolari.contains(senaryo) { return anaKuyruk }
        return anaVeriSenaryosu(senaryo) == "ana" ? anaKuyrukTemel : nil
    }

    static let ekVaryant = Varyant(kimlik: "v-2", kanca: "There's a strange sound in Red Dead Redemption 2.",
                                   durum: "eski", sureSn: nil, kontrol: nil, hata: nil, medya: nil, olusturma: olusturma)

    static let ekVaryantAdaylari = [
        VaryantAdayi(sira: 1, kanca: ekVaryant.kanca, gecerli: true, neden: nil, karakter: 653),
        VaryantAdayi(sira: 2, kanca: "Listen to the cabin after midnight.", gecerli: false,
                     neden: "Oyun adı ilk cümlede yok", karakter: 639),
    ]

    static let ekKapakAdaylari = [
        KapakAdayi(zaman: 3.4, medya: "/api/is/rdr2-ornek-konu/medya/kapak-3", netlik: 149.0),
        KapakAdayi(zaman: 12.1, medya: "/api/is/rdr2-ornek-konu/medya/kapak-4", netlik: 147.6),
    ]

    static let rdr2 = Oyun(ad: "Red Dead Redemption 2", kisaAd: "RDR2", takmaAdlar: ["Red Dead 2"], yayinci: "Rockstar Games")

    private static func video(_ id: String, _ baslik: String, _ kanal: String, sure: Double?) -> Video {
        Video(id: id, url: "https://www.youtube.com/watch?v=\(id)", baslik: baslik, kanal: kanal, kanalKimligi: nil, sure: sure)
    }

    static func konuCok() -> Kesif {
        let konular = [
            Konu(aday: "aday-1", baslik: "Gizemli dağ sesi",
                 aciklama: "Dağın tepesinde duyulan tuhaf ses yıllardır çözülemedi; oyuncular farklı saatlerde farklı tonlar duyduğunu söylüyor.",
                 videolar: [video("kQ3vN8xTz1A", "Mountain sound explained", "Kanal A", sure: 312.5),
                            video("w7Hd2LpR_9c", "The humming peak", "Kanal B", sure: 188),
                            video("Bn4yE6sUo0M", "Ghost sound compilation", "Kanal C", sure: 241)],
                 ekKaynaklar: ["https://example.com/makale", "https://example.com/forum"], videoKaynak: 3, tiklanabilir: true,
                 nedenTiklanamaz: nil, surprizbozan: false, onerilen: true),
            Konu(aday: "aday-2", baslik: "Frozen Pass'in ötesindeki terk edilmiş kabinde bulunan notların, haritadaki gizli işaretlerle ve eski görev günlükleriyle bağlantısı",
                 aciklama: "Kabinin içindeki notlar yan görevlerde hiç anılmayan bir hikâyeyi anlatıyor olabilir. Notlardaki tarihler, oyunun ilk sürümünde kaldırılmış bir görev zincirinin tarihleriyle örtüşüyor ve harita üzerindeki kırmızı işaretler aynı bölgeyi gösteriyor; topluluk bunun bilinçli bir gönderme mi yoksa yarım kalmış bir içerik mi olduğunu hâlâ tartışıyor.",
                 videolar: [video("Fp2gJ5tYq8D", "Cabin notes and the map", "Kanal D", sure: 402),
                            video("Zc9aV1mKx3R", "Cut quest evidence", "Kanal E", sure: 275.5)],
                 ekKaynaklar: [], videoKaynak: 2, tiklanabilir: true, nedenTiklanamaz: nil, surprizbozan: false, onerilen: false),
            Konu(aday: "aday-3", baslik: "Final sahnesindeki saklı karakter",
                 aciklama: "Son görevin kapanışında arka planda duran figür, hikâyenin sonunu baştan açık ediyor.",
                 videolar: [video("hT6uS0bWe4N", "Final scene background", "Kanal F", sure: 154),
                            video("Dr8kP3nLj7X", "Who is standing there", "Kanal G", sure: 96)],
                 ekKaynaklar: ["https://example.com/analiz"], videoKaynak: 2, tiklanabilir: true, nedenTiklanamaz: nil, surprizbozan: true, onerilen: false),
            Konu(aday: "aday-4", baslik: "Gece yarısı değişen radyo yayını",
                 aciklama: "Bazı bölgelerde radyo gece yarısından sonra başka bir kanala kayıyor; süre bilgisi kaynaklarda verilmemiş.",
                 videolar: [video("Ym1eC5vGa2Q", "Radio switches at midnight", "Kanal H", sure: nil),
                            video("Ut3oI9fHs6Z", "Strange radio signal", "Kanal I", sure: nil)],
                 ekKaynaklar: [], videoKaynak: 2, tiklanabilir: true, nedenTiklanamaz: nil, surprizbozan: false, onerilen: false),
            Konu(aday: "aday-5", baslik: "Nehir kıyısındaki ayak izleri",
                 aciklama: "Yalnız tek bir videoda gösterilen izlerin gerçek olup olmadığı doğrulanamadı.",
                 videolar: [video("Lv0xB4dNk8E", "Footprints by the river", "Kanal J", sure: 63)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "tek kaynak", surprizbozan: false, onerilen: false),
            Konu(aday: "aday-6", baslik: "Madenin içindeki ses kaydı",
                 aciklama: "Kaynaklar sesin nerede başladığı konusunda birbiriyle çelişiyor.",
                 videolar: [video("Gj5nR2wXc9N", "Mine audio log", "Kanal K", sure: 121),
                            video("Pa7sT1yMh3V", "Audio log location", "Kanal K", sure: 87)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "doğrulanamadı", surprizbozan: false, onerilen: false),
            Konu(aday: "aday-7", baslik: "Silinmiş görev diyalogları",
                 aciklama: "Oyun dosyalarında kalan diyalogların hangi göreve ait olduğu bilinmiyor.",
                 videolar: [video("Ef4lQ8oZb6U", "Deleted dialogue files", "Kanal L", sure: nil)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "tek kaynak", surprizbozan: false, onerilen: false),
        ]
        return kesif(durum: .konuBekliyor, konular: konular,
                     reddedilen: [Reddedilen(baslik: "Eski konu", neden: "zaten işlendi"), Reddedilen(baslik: "Kayıp kamp", neden: "kaynaklar güvenilir değil")])
    }

    static func konuBos() -> Kesif {
        let konular = [
            Konu(aday: "aday-1", baslik: "Köprü altındaki işaret",
                 aciklama: "Tek videoda geçen işaretin ne anlama geldiği bilinmiyor.",
                 videolar: [video("Rd2hY7kNs5T", "Sign under the bridge", "Kanal A", sure: 74)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "tek kaynak", surprizbozan: false, onerilen: false),
            Konu(aday: "aday-2", baslik: "Harita kenarındaki görünmez duvar",
                 aciklama: "Birkaç oyuncu aynı noktada engellendiğini söylüyor ama kayıt yok.",
                 videolar: [], ekKaynaklar: ["https://example.com/forum"], videoKaynak: 0, tiklanabilir: false,
                 nedenTiklanamaz: "kara liste: yeniden yükleme", surprizbozan: false, onerilen: false),
        ]
        return kesif(durum: .konuBekliyor, konular: konular,
                     reddedilen: [Reddedilen(baslik: "Eski konu", neden: "zaten işlendi")])
    }

    static func oyunSecimi() -> Kesif {
        Kesif(kimlik: kimlik, girdi: "gta", durum: .oyunBekliyor, oyun: nil,
              belirsiz: [Belirsiz(ad: "Grand Theft Auto V", aciklama: "2013, Rockstar North"),
                         Belirsiz(ad: "Grand Theft Auto VI", aciklama: "çıkış bekleniyor, Rockstar Games"),
                         Belirsiz(ad: "Grand Theft Auto: San Andreas", aciklama: "2004, Rockstar North")],
              olusturma: olusturma)
    }

    static func turUzun() -> Kesif {
        let oyun = Oyun(ad: "The Legend of Zelda: Tears of the Kingdom", kisaAd: "TotK", takmaAdlar: [], yayinci: "Nintendo")
        let turler = [
            KesifTuru(anahtar: "easter-egg", ad: "Easter egg", aciklama: "Gizli göndermeler ve saklı ayrıntılar", kilitli: false),
            KesifTuru(anahtar: "gizem", ad: "Gizem ve çözülmemiş sırlar", aciklama: "Topluluğun yıllardır çözemediği, oyun içinde kanıtı olan ama açıklaması bulunmayan olaylar ve yerler", kilitli: false),
            KesifTuru(anahtar: "hata", ad: "Hata ve glitch", aciklama: "Oyunun beklenmedik davrandığı anlar", kilitli: true),
            KesifTuru(anahtar: "kesilen", ad: "Kesilmiş içerik", aciklama: "Dosyalarda kalan ama oyuna girmeyen görevler, sesler ve modeller", kilitli: true),
            KesifTuru(anahtar: "hizli", ad: "Hız koşusu ve kestirmeler", aciklama: "Oyunu olması gerekenden çok daha kısa sürede bitiren yöntemler", kilitli: true),
            KesifTuru(anahtar: "kurgu", ad: "Hikâye kuramları", aciklama: "Oyuncuların hikâye hakkındaki kanıta dayalı yorumları", kilitli: true),
        ]
        return Kesif(kimlik: kimlik, girdi: "zelda totk", durum: .turBekliyor, oyun: oyun, turler: turler, olusturma: olusturma)
    }

    private static func kesif(durum: KesifDurumu, konular: [Konu], reddedilen: [Reddedilen]) -> Kesif {
        Kesif(kimlik: kimlik, girdi: "rdr2", durum: durum, oyun: rdr2,
              turler: [KesifTuru(anahtar: "gizem", ad: "Gizem", aciklama: "Çözülmemiş gizemler", kilitli: false)],
              secilenTur: "gizem", konular: konular, reddedilen: reddedilen, oturum: "oturum-1", olusturma: olusturma)
    }

    // MARK: Ana sayfa ve kenar listesi senaryoları (kodla kurulur; ağ ve fikstür dosyası yok)

    enum KenarBaslangici: String, CaseIterable {
        case menu = "kenar-menu"
        case ad = "kenar-ad"
        case silOnay = "sil-onay"
        case silOnayHazir = "sil-onay-hazir"
        case silPaket = "sil-paket"
        case silHata = "sil-hata"
        case silKismi = "sil-kismi"
    }
    static let kenarSenaryolari = KenarBaslangici.allCases.map(\.rawValue)
    static let kenarGorunumleri: [String: KenarGorunumu] = ["kenar-gizli": .gizli, "kenar-ustte": .ustte]
    static let kenarYetenekleri: Set<String> = ["is_sil", "is_yeniden_adlandir", "paket_sil"]
    static let anaEtkilesimSenaryolari = ["kabuk", "ana-hover", "ana-oynatma"]
    static let anaKuyrukSenaryolari = ["ana-kuyruk", "ana-kuyruk-surukle", "ana-paralel"]
    static let oyunResmiSenaryolari: [String: String] = ["ana-oyun-resmi": "yalniz-bekleyen", "yeni-kesif-oyun-resmi": "yeni-kesif"]
    static let anaSenaryolari = ["ana", "ana-bos", "ana-yukleniyor", "ana-hata", "ana-uzun", "ana-oyun-resmi", "yalniz-bekleyen", "yalniz-suren",
                                 "palet-sonuc", "palet-bos", "kenar-uzun"] + anaKuyrukSenaryolari + anaEtkilesimSenaryolari + kenarSenaryolari + kenarGorunumleri.keys.sorted()
    static let galeriSenaryolari = ["galeri", "galeri-hover", "galeri-bos", "galeri-secim", "karsilastir"]
    static let kitaplikSenaryolari = ["stiller", "marka", "muzik", "muzik-bos", "muzik-surukle"]
    static let metinKitaplikSenaryolari = ["metin", "metin-muzik-onay"]
    static let planlamaRotalari: [String: Rota] = ["todolar": .yapilacaklar, "todolar-bos": .yapilacaklar]

    static func isKitaplikOnizlemeMuzigi(senaryo: String) -> String? {
        senaryo == "metin-muzik-onay" ? "m-ornek00001" : nil
    }

    static func kitaplikBaslangici(senaryo: String) -> KitaplikOnizlemeBaslangici? {
        switch senaryo {
        case "stiller":
            KitaplikOnizlemeBaslangici(
                sekme: .stiller,
                stilKaresi: OnizlemeGorselleri.resim(anahtar: "kitaplik-stilleri", oran: Tema.Boy.afisOrani)?
                    .cgImage(forProposedRect: nil, context: nil, hints: nil)
            )
        case "marka": KitaplikOnizlemeBaslangici(sekme: .marka)
        case "muzik":
            KitaplikOnizlemeBaslangici(sekme: .muzik, gelenFormuAc: true, dalgalar: kitaplikDalgalari,
                                      calanParca: "m-ornek00001")
        case "muzik-bos": KitaplikOnizlemeBaslangici(sekme: .muzik)
        case "muzik-surukle": KitaplikOnizlemeBaslangici(sekme: .muzik, birakmaKatmani: true)
        default: nil
        }
    }

    // PNG örnekleri için deterministik tepe değerleri; canlı kitaplık medyadan hesaplar.
    private static let kitaplikDalgalari: [String: [Float]] = {
        let kimlikler = ["m-ornek00001", "m-ornek00002", "m-ornek00003"]
        let kova = 120
        return Dictionary(uniqueKeysWithValues: kimlikler.enumerated().map { sira, kimlik in
            let tepeler = (0..<kova).map { adim -> Float in
                let x = Double(adim) / Double(kova)
                let girisCikis = sin(.pi * x)
                let ritim = abs(sin(Double(adim) * (1.17 + 0.14 * Double(sira))))
                return Float(0.08 + 0.9 * girisCikis * (0.26 + 0.74 * ritim))
            }
            return (kimlik, tepeler)
        })
    }()

    static func galeriBaslangici(senaryo: String) -> GaleriOnizlemeBaslangici? {
        let secilenler: [Rota] = [.isKaydi("is-gta6-ufo"), .isKaydi("is-rdr2-kabin")]
        switch senaryo {
        case "galeri-secim":
            return GaleriOnizlemeBaslangici(rotalar: secilenler)
        case "karsilastir":
            return GaleriOnizlemeBaslangici(rotalar: secilenler + [.paket("2026-11-21-bigfoot")], karsilastir: true)
        default:
            return nil
        }
    }

    private static func oyun(_ ad: String, _ kisa: String) -> Oyun { Oyun(ad: ad, kisaAd: kisa, takmaAdlar: [], yayinci: nil) }

    private static func kesifOzeti(_ kimlik: String, _ durum: KesifDurumu, _ oyun: Oyun?, _ zaman: String, girdi: String = "oyun") -> KesifOzeti {
        KesifOzeti(kimlik: kimlik, girdi: girdi, durum: durum, oyun: oyun, olusturma: zaman)
    }

    private static func isOzeti(_ ad: String, _ baslik: String, _ oyun: Oyun, _ durum: IsDurumu, _ asama: Asama, _ zaman: String,
                                adim: Adim? = nil, kesif: String = "kesif-x") -> IsOzeti {
        IsOzeti(ad: ad, aday: "aday-1", baslik: baslik, tur: "gizem", oyun: oyun, kesif: kesif, asama: asama, durum: durum,
                guncelleme: zaman, adim: adim, paketli: durum == .bitti ? true : nil)
    }

    static let kesifOyunKaresi = isOzeti("is-rdr2-kabin", "RDR2 kabin sesi", rdr2, .bitti, .bitti, "2026-11-24T09:00:00.000Z")

    /// Önizleme senaryosuna göre `/api/durum` gövdesi; senaryonun özel verileri yoksa fikstür dosyası kullanılır.
    static func anaDurum(senaryo: String?) -> DurumYaniti? {
        if let senaryo, let taban = oyunResmiSenaryolari[senaryo], var durum = anaDurum(senaryo: taban) {
            let gorselsiz = senaryo == "ana-oyun-resmi" ? "TotK" : "Hades II"
            func resimli(_ oyun: Oyun) -> Oyun {
                var oyun = oyun
                let yol = oyunKucukResimYolu(oyun: nil, kisaAd: "onizleme-\(oyun.kisaAd)", yetenek: true)
                oyun.kucukResim = oyun.kisaAd == gorselsiz ? nil : yol
                return oyun
            }
            for sira in durum.kesifler.indices { durum.kesifler[sira].oyun = durum.kesifler[sira].oyun.map(resimli) }
            for sira in durum.isler.indices { durum.isler[sira].oyun = resimli(durum.isler[sira].oyun) }
            return durum
        }
        let rdr2 = Self.rdr2, gta = oyun("Grand Theft Auto VI", "GTA 6"), zelda = oyun("The Legend of Zelda: Tears of the Kingdom", "TotK")
        let elden = oyun("Elden Ring", "Elden Ring"), hades = oyun("Hades II", "Hades II")
        switch anaVeriSenaryosu(senaryo) {
        case "ana-paralel":
            guard var d = anaDurum(senaryo: "ana") else { return nil }
            d.isler.append(isOzeti(paralelMotorIsi, "Zelda fener gizemi", zelda, .calisiyor, .uretim,
                                   "2026-11-25T10:25:00.000Z", adim: .kur))
            if let i = d.isler.firstIndex(where: { $0.ad == kardesGrubu }) { d.isler[i].adim = .kurgu }
            d.sira = Sira(calisan: paralelKuyruk.calisan?.etiket, bekleyenler: paralelKuyruk.siralamaEtiketleri,
                          calisanlar: paralelKuyruk.etkinCalisanlar.compactMap { oge in
                oge.serit.map { SiraCalisani(etiket: oge.etiket, serit: $0) }
            })
            return d
        case "bitti-kardes", "konu-karsilastir":
            var ilk = isOzeti(kardesGrubu, "RDR2 kabin sesi", rdr2, .bitti, .bitti, olusturma, kesif: kimlik)
            var ikinci = isOzeti(ikinciKardes, "RDR2 kabinindeki işaretler", rdr2, .bekliyor, .metinOnayi, olusturma, kesif: kimlik)
            ilk.kardes = .init(grup: kardesGrubu, sira: 1)
            ikinci.kardes = .init(grup: kardesGrubu, sira: 2)
            return DurumYaniti(kesifler: [], isler: [ilk, ikinci], sira: Sira(calisan: nil, bekleyenler: []),
                               diskBosGb: 42.5, kilitli: false)
        case "yeni-kesif":
            return DurumYaniti(
                kesifler: [kesifOzeti("kesif-a1", .konuBekliyor, rdr2, "2026-11-25T09:00:00.000Z"),
                           kesifOzeti("kesif-b2", .turBekliyor, gta, "2026-11-25T08:00:00.000Z"),
                           kesifOzeti("kesif-c3", .turBekliyor, hades, "2026-11-24T09:30:00.000Z"),
                           kesifOzeti("kesif-d4", .turBekliyor, elden, "2026-11-22T11:00:00.000Z")],
                isler: [kesifOyunKaresi, isOzeti("is-gta6-ufo", "GTA 6 UFO", gta, .bitti, .bitti, "2026-11-24T18:00:00.000Z")],
                sira: Sira(calisan: nil, bekleyenler: []), diskBosGb: 42.5, kilitli: false)
        case "ana", "ana-kuyruk", "ana-kuyruk-surukle", "palet-sonuc", "palet-bos", "galeri", "galeri-secim", "karsilastir":
            let kuyruk = anaKuyrukListesi(senaryo: senaryo) ?? anaKuyrukTemel
            return DurumYaniti(
                kesifler: [kesifOzeti("kesif-a1", .konuBekliyor, rdr2, "2026-11-25T09:00:00.000Z"),
                           kesifOzeti("kesif-b2", .turBekliyor, gta, "2026-11-25T08:00:00.000Z"),
                           kesifOzeti("kesif-c3", .taraniyor, hades, "2026-11-25T09:30:00.000Z"),
                           kesifOzeti("kesif-d4", .konuBekliyor, elden, "2026-11-22T11:00:00.000Z")],   // işi başlamış: geçmiş keşif
                isler: [isOzeti("is-rdr2-gizem", "RDR2 gizemi", rdr2, .calisiyor, .uretim, "2026-11-25T10:30:00.000Z", adim: .kur),
                        isOzeti("is-gta6-yeni", "GTA 6 helikopter", gta, .sirada, .uretim, "2026-11-25T10:00:00.000Z"),
                        isOzeti("is-zelda-kule", "Zelda kule gizemi", zelda, .bekliyor, .metinOnayi, "2026-11-25T07:00:00.000Z"),
                        isOzeti("is-gta6-ufo", "GTA 6 UFO", gta, .bitti, .bitti, "2026-11-24T18:00:00.000Z"),
                        kesifOyunKaresi,
                        isOzeti("is-ufo-2", "GTA 6 UFO görüntüsü", gta, .bitti, .bitti, "2026-11-23T15:00:00.000Z"),
                        isOzeti("is-rdr2-kanit", "RDR2 ayak izi", rdr2, .hata, .uretim, "2026-11-23T10:10:00.000Z", adim: .kontrol),
                        isOzeti("is-elden-golge", "Elden Ring gölge", elden, .durduruldu, .uretim, "2026-11-22T12:00:00.000Z", kesif: "kesif-d4")],
                sira: Sira(calisan: kuyruk.calisan?.etiket, bekleyenler: kuyruk.bekleyenler.map(\.etiket)),
                diskBosGb: 42.5, kilitli: false)
        case "yalniz-bekleyen":
            return DurumYaniti(
                kesifler: [kesifOzeti("kesif-a1", .konuBekliyor, rdr2, "2026-11-26T08:00:00.000Z"),
                           kesifOzeti("kesif-b2", .turBekliyor, gta, "2026-11-25T08:00:00.000Z")],
                isler: [isOzeti("is-zelda-kule", "Zelda kule gizemi", zelda, .bekliyor, .metinOnayi, "2026-11-24T07:00:00.000Z")],
                sira: Sira(calisan: nil, bekleyenler: []), diskBosGb: 42.5, kilitli: false)
        case "todolar", "todolar-bos":
            return DurumYaniti(
                kesifler: [kesifOzeti("kesif-c3", .taraniyor, hades, olusturma)],
                isler: [isOzeti("rdr2-ornek-konu", "RDR2 gece yarısı gizemi", rdr2, .bitti, .bitti, "2026-11-25T18:00:00.000Z"),
                        isOzeti("is-gta6-yeni", "GTA 6 helikopter", gta, .sirada, .uretim, olusturma)],
                sira: Sira(calisan: nil, bekleyenler: ekKuyrukOgeleri.map(\.etiket)),
                diskBosGb: 42.5, kilitli: false)
        case "yalniz-suren":
            return DurumYaniti(
                kesifler: [kesifOzeti("kesif-c3", .taraniyor, hades, "2026-11-26T09:30:00.000Z")],
                isler: [isOzeti("is-rdr2-gizem", "RDR2 gizemi", rdr2, .calisiyor, .uretim, "2026-11-26T10:30:00.000Z", adim: .kur),
                        isOzeti("is-gta6-yeni", "GTA 6 helikopter", gta, .sirada, .uretim, "2026-11-26T10:00:00.000Z")],
                sira: Sira(calisan: "is:is-rdr2-gizem", bekleyenler: ["is:is-gta6-yeni", "kesif:kesif-c3"]), diskBosGb: 42.5, kilitli: false)
        case "ana-bos", "galeri-bos":
            return DurumYaniti(kesifler: [], isler: [], sira: Sira(calisan: nil, bekleyenler: []), diskBosGb: 42.5, kilitli: false)
        case "ana-uzun":
            let uzun = oyun("The Legend of Zelda: Tears of the Kingdom — Collector's Edition", "TotK")
            return DurumYaniti(
                kesifler: [kesifOzeti("kesif-u1", .konuBekliyor, uzun, "2026-11-25T09:00:00.000Z")],
                isler: [isOzeti("is-uzun-1", "Frozen Pass'in ötesindeki terk edilmiş kabinde bulunan notların haritadaki gizli işaretlerle bağlantısı", rdr2,
                                .calisiyor, .uretim, "2026-11-25T10:30:00.000Z", adim: .seslendir),
                        isOzeti("is-uzun-2", "Gökyüzü adalarının altında saklanan ve yıllardır kimsenin açıklayamadığı yer altı ses kaydı", uzun,
                                .bekliyor, .metinOnayi, "2026-11-25T07:00:00.000Z"),
                        isOzeti("is-uzun-3", "Çok uzun bir iş başlığı: kaynaklar çelişiyor, kontrol üç turda geçmedi ve render yarıda kaldı", uzun,
                                .hata, .uretim, "2026-11-24T10:00:00.000Z", adim: .kontrol),
                        isOzeti("is-uzun-4", "Bitmiş ama oldukça uzun adlı bir video başlığı, kartta kesilmeli", uzun, .bitti, .bitti, "2026-11-23T10:00:00.000Z")],
                sira: Sira(calisan: "is:is-uzun-1", bekleyenler: []), diskBosGb: 42.5, kilitli: false)
        case "kenar-uzun":
            let oyunlar = [rdr2, gta, zelda, elden, hades, oyun("Cyberpunk 2077", "Cyberpunk"), oyun("Starfield", "Starfield")]
            var kesifler: [KesifOzeti] = []
            let kd: [KesifDurumu] = [.konuBekliyor, .turBekliyor, .taraniyor, .calisiyor, .oyunBekliyor, .hata]
            for (n, d) in kd.enumerated() {
                kesifler.append(kesifOzeti("kesif-\(n)", d, d == .oyunBekliyor ? nil : oyunlar[n % oyunlar.count], "2026-11-25T0\(n + 1):00:00.000Z"))
            }
            var isler: [IsOzeti] = []
            let id: [(IsDurumu, Asama)] = [(.calisiyor, .uretim), (.sirada, .uretim), (.sirada, .hazirlik), (.bekliyor, .metinOnayi), (.bekliyor, .metinOnayi),
                                           (.hata, .uretim), (.durduruldu, .uretim), (.yarida, .hazirlik), (.goruntuYetersiz, .hazirlik),
                                           (.bitti, .bitti), (.bitti, .bitti), (.bitti, .bitti), (.bitti, .bitti), (.bitti, .bitti)]
            for (n, (d, a)) in id.enumerated() {
                let o = oyunlar[n % oyunlar.count]
                isler.append(isOzeti("is-\(n)", "\(o.kisaAd) konu \(n + 1)", o, d, a, "2026-11-\(String(format: "%02d", 10 + n))T10:00:00.000Z", kesif: n < 2 ? "kesif-\(n)" : "kesif-x"))
            }
            return DurumYaniti(kesifler: kesifler, isler: isler, sira: Sira(calisan: "is:is-0", bekleyenler: ["is:is-1", "is:is-2", "kesif:kesif-3"]),
                               diskBosGb: 42.5, kilitli: false)
        default:
            return nil
        }
    }

    /// Önizleme senaryosuna göre önceki videolar; nil ise fikstür (`paketler.json`).
    static func anaPaketler(senaryo: String?) -> PaketListesi? {
        switch anaVeriSenaryosu(senaryo) {
        case "ana", "ana-kuyruk", "ana-kuyruk-surukle", "palet-sonuc", "palet-bos", "galeri", "galeri-secim", "karsilastir":
            // Kare anahtarı = paket kimliği; kimlikler sentetik karelerde farklı sahnelere düşecek biçimde seçildi.
            return PaketListesi(paketler: [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21"),
                                           PaketOzeti(kimlik: "2026-11-20-yeti", ad: "yeti", tarih: "2026-11-20"),
                                           PaketOzeti(kimlik: "2026-11-18-ufo-gta", ad: "ufo-gta", tarih: "2026-11-18"),
                                           PaketOzeti(kimlik: "2026-11-14-ufo-ornek", ad: "ufo-ornek", tarih: "2026-11-14")])
        case "ana-bos", "galeri-bos": return PaketListesi(paketler: [])
        case "yalniz-bekleyen":
            return PaketListesi(paketler: [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21"),
                                           PaketOzeti(kimlik: "2026-11-20-yeti", ad: "yeti", tarih: "2026-11-20")])
        case "yalniz-suren":
            return PaketListesi(paketler: ["2026-11-21-bigfoot", "2026-11-20-yeti", "2026-11-18-ufo-gta", "2026-11-14-ufo-ornek", "2026-11-12-kabin", "2026-11-10-mine", "2026-11-08-radyo", "2026-11-05-kule", "2026-11-03-nehir", "2026-10-30-dag"].map {
                PaketOzeti(kimlik: $0, ad: String($0.dropFirst(11)), tarih: String($0.prefix(10)))
            })
        case "ana-uzun":
            return PaketListesi(paketler: [PaketOzeti(kimlik: "2026-11-21-yirmi-yedi-ayri-kaynaktan-derlenmis-cok-uzun-adli-onceki-video", ad: "yirmi-yedi-ayri-kaynaktan-derlenmis-cok-uzun-adli-onceki-video", tarih: "2026-11-21"),
                                           PaketOzeti(kimlik: "2026-11-14-ufo-ornek", ad: "ufo-ornek", tarih: "2026-11-14")])
        case "kenar-uzun":
            return PaketListesi(paketler: (1...6).map { PaketOzeti(kimlik: "2026-10-\(String(format: "%02d", $0 + 10))-video-\($0)", ad: "video-\($0)", tarih: "2026-10-\(String(format: "%02d", $0 + 10))") })
        default: return nil
        }
    }

    private static func anaVeriSenaryosu(_ senaryo: String?) -> String? {
        guard let senaryo else { return nil }
        if senaryo == "galeri-hover" { return "galeri" }
        if anaEtkilesimSenaryolari.contains(senaryo) || kenarSenaryolari.contains(senaryo) || kenarGorunumleri[senaryo] != nil {
            return "ana"
        }
        return senaryo
    }
}
