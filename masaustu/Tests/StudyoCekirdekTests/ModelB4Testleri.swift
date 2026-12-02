import Foundation
import Testing
@testable import StudyoCekirdek

struct ModelB4Testleri {
    @Test func yayinVaryasyonlariVeSecimBagimsizCozulur() throws {
        let paket = try StudyoJSON.coz(YayinPaketi.self, ornek("v3/yayin.json"))
        let varyasyonlar = try #require(paket.varyasyonlar)
        #expect((3...5).contains(varyasyonlar.basliklar.count))
        #expect((2...3).contains(varyasyonlar.aciklamalar.count))
        #expect(varyasyonlar.hashtag.contains { $0.etiket == "#RDR2" && $0.kaynak == .konu })
        #expect(paket.secim?.hashtag == ["#RDR2"])
        #expect(paket.secim?.kapak == 1)

        let eski = try StudyoJSON.coz(YayinPaketi.self, Data(#"{"basliklar":["Eski başlık"]}"#.utf8))
        #expect(eski.varyasyonlar == nil && eski.secim == nil)
        let bozuk = try StudyoJSON.coz(YayinPaketi.self, Data(#"""
        {"basliklar":["Eski başlık"],"varyasyonlar":{"basliklar":42},"secim":{"kapak":"1"}}
        """#.utf8))
        #expect(bozuk.varyasyonlar == nil && bozuk.secim == nil)
        #expect(bozuk.basliklar == ["Eski başlık"])

        let kismi = try StudyoJSON.coz(YayinPaketi.self, Data(#"""
        {"varyasyonlar":null,"secim":{"baslik":"Başlık","aciklama":"","hashtag":[],"kapak":2}}
        """#.utf8))
        #expect(kismi.varyasyonlar == nil && kismi.secim?.kapak == 2)
    }

    @Test func yayinSecimiSinirTablosu() {
        let durumlar: [(YayinSecimGovdesi, Bool)] = [
            (.init(), true),
            (.init(baslik: String(repeating: "a", count: 100)), true),
            (.init(baslik: String(repeating: "a", count: 101)), false),
            (.init(baslik: String(repeating: "🎮", count: 50)), true),
            (.init(baslik: String(repeating: "🎮", count: 51)), false),
            (.init(aciklama: String(repeating: "a", count: 5000)), true),
            (.init(aciklama: String(repeating: "a", count: 5001)), false),
            (.init(hashtag: (1...15).map { "#Etiket\($0)" }), true),
            (.init(hashtag: (1...16).map { "#Etiket\($0)" }), false),
            (.init(hashtag: ["#RDR2", "#Türkçe1", "#" + String(repeating: "a", count: 39)]), true),
            (.init(hashtag: ["#" + String(repeating: "a", count: 40)]), false),
            (.init(hashtag: ["#"]), false),
            (.init(hashtag: ["RDR2"]), false),
            (.init(hashtag: ["#iki kelime"]), false),
            (.init(hashtag: ["#alt_cizgi"]), false),
            (.init(hashtag: ["#RDR2🎮"]), false),
        ]
        for (govde, gecerli) in durumlar {
            #expect((yayinSecimHatasi(govde) == nil) == gecerli)
        }
    }

    @Test func kapakNumarasiDiziKonumundanDegilMedyaYolundanGelir() {
        let yollar: [(String?, Int?)] = [
            ("/api/is/x-1/medya/kapak-2", 2),
            ("/api/is/x-1/medya/kapak-6", 6),
            ("/api/is/x-1/medya/kapak-7", nil),
            ("/api/is/x-1/medya/kanca", nil),
            (nil, nil),
        ]
        for (medya, beklenen) in yollar {
            #expect(KapakAdayi(zaman: nil, medya: medya, netlik: nil).sira == beklenen)
        }
    }

    @Test func yuklemeKaydiIsVePaketYanitindaOkunur() throws {
        let yukleme = ["gorunurluk": "gizli", "zaman": "2026-12-02T10:00:00Z", "url": "https://youtu.be/aaaaaaaaaaa"]
        for (ad, isKaydi) in [("is-bitti.json", true), ("paket.json", false)] {
            var veri = try #require(JSONSerialization.jsonObject(with: ornek(ad)) as? [String: Any])
            veri["yukleme"] = yukleme
            let json = try JSONSerialization.data(withJSONObject: veri)
            let kayit = isKaydi ? try StudyoJSON.coz(IsYaniti.self, json).yukleme
                : try StudyoJSON.coz(PaketAyrintisi.self, json).yukleme
            #expect(kayit?.gorunurluk == "gizli")
            #expect(kayit?.zaman == "2026-12-02T10:00:00Z")
            #expect(kayit?.url == "https://youtu.be/aaaaaaaaaaa")
        }
    }

    @Test func kanca_tek_cumle_ve_tek_satir_olmali() {
        #expect(kancaTekCumleMi("There's a strange sound in RDR2."))
        #expect(!kancaTekCumleMi("One. Two."))
        #expect(!kancaTekCumleMi("Line\nbreak"))
        #expect(kancaTekCumleMi("Version 3.5 is out."))
        #expect(!kancaTekCumleMi(""))
        #expect(!kancaTekCumleMi("   "))
        #expect(!kancaTekCumleMi("Line\r\nbreak"))
        #expect(!kancaTekCumleMi("Line\n"))
        #expect(kancaTekCumleMi("  Did you hear that?!  "))
        #expect(!kancaTekCumleMi("One. !"))
        #expect(!kancaTekCumleMi("One… Two."))
    }

    @Test func eskiyecek_varyant_sayisi_yalniz_bitmisleri_sayar() throws {
        let bosListe = try varyantListesi(durumlar: [])
        let liste = try varyantListesi(durumlar: ["bitti", "eski", "bitti", "calisiyor", "hata", "sirada"])

        #expect(eskiyecekVaryantSayisi(liste: nil) == nil)
        #expect(eskiyecekVaryantSayisi(liste: bosListe) == 0)
        #expect(eskiyecekVaryantSayisi(liste: liste) == 2)
        #expect(eskiyecekVaryantSayisi(sunucu: 5, liste: liste) == 5)
        #expect(eskiyecekVaryantSayisi(sunucu: -1, liste: liste) == 0)
    }

    @Test func varyant_eskime_uyarisi_yalniz_pozitif_sayida_gosterilir() {
        #expect(varyantEskimeUyarisi(nil) == nil)
        #expect(varyantEskimeUyarisi(0) == nil)
        #expect(varyantEskimeUyarisi(2) == """
        Bu işlem 2 bitmiş kanca varyantını geçersiz yapar; videoları silinir ve kullanılan haklar geri gelmez. Ücretli sesler korunur ama şimdilik yeniden kullanılamaz.
        """)
    }

    @Test func sunucu_sifir_bildirdiginde_bitmis_varyant_uyarisi_gosterilmez() throws {
        let liste = try varyantListesi(durumlar: ["bitti"])
        #expect(varyantEskimeUyarisi(eskiyecekVaryantSayisi(sunucu: 0, liste: liste)) == nil)
    }

    @Test func varyant_eskime_uyarisi_iki_onayda_gosterilir() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/BittiB4.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(kod.components(separatedBy: "varyantEskimeUyarisi(").count - 1 == 2)
        #expect(kod.components(separatedBy: "eskiyecekVaryantSayisi(sunucu:").count - 1 == 2)
        #expect(!kod.contains("HataKutusu(ileti: varyantEskimeUyarisi"))
    }

    private func varyantListesi(durumlar: [String]) throws -> VaryantListesi {
        let ogeler = durumlar.enumerated().map { sira, durum in
            ["kimlik": "v-\(sira)", "kanca": "Kanca \(sira)", "durum": durum, "olusturma": ""]
        }
        let veri = try JSONSerialization.data(withJSONObject: ["ogeler": ogeler])
        return try StudyoJSON.coz(VaryantListesi.self, veri)
    }

    @Test func varyant_karakter_sayisi_adaya_ve_duzenlenen_kancaya_bagli() throws {
        let veri = Data(#"""
        {"adaylar":[{"sira":0,"kanca":"İzle","gecerli":true,"karakter":24},
                    {"sira":1,"kanca":"Buraya bak","gecerli":true,"karakter":30}],
         "ucret":{"saglayici":"cartesia","karakter":24,"govde_karakter":19}}
        """#.utf8)
        let liste = try StudyoJSON.coz(VaryantListesi.self, veri)
        let aday = try #require(liste.adaylar.last)
        #expect(varyantKarakterSayisi(kanca: aday.kanca, aday: aday, ucret: liste.ucret) == 30)
        #expect(varyantKarakterSayisi(kanca: "\u{FEFF}İş😀 \n", aday: aday, ucret: liste.ucret) == 23)
        #expect(varyantKarakterSayisi(kanca: "\u{0085}İş😀", aday: aday, ucret: liste.ucret) == 24)
        let ilkAday = try #require(liste.adaylar.first)
        #expect(varyantKarakterSayisi(kanca: "I\u{0307}zle", aday: ilkAday, ucret: liste.ucret) == 25)
        #expect(varyantKarakterSayisi(kanca: "A", aday: ilkAday,
                                     ucret: VaryantUcreti(saglayici: "cartesia", karakter: 2, govdeKarakter: 0)) == 2)
    }

    @Test func varyant_karakter_alanlari_yokken_eski_ucret_kullanilmaz() throws {
        let veri = Data(#"""
        {"adaylar":[{"sira":0,"kanca":"İzle","gecerli":true}],
         "ucret":{"saglayici":"cartesia","karakter":24}}
        """#.utf8)
        let liste = try StudyoJSON.coz(VaryantListesi.self, veri)
        let aday = try #require(liste.adaylar.first)
        #expect(varyantKarakterSayisi(kanca: aday.kanca, aday: aday, ucret: liste.ucret) == nil)
        #expect(varyantKarakterSayisi(kanca: "Yeni", aday: aday, ucret: liste.ucret) == nil)
    }

    @Test func dort_sozlesme_ornegi() throws {
        let yayin = try StudyoJSON.coz(YayinPaketi.self, ornek("v3/yayin.json"))
        #expect(yayin.basliklar.count == 3 && yayin.hashtag == ["#RDR2"])
        #expect(yayin.kapakAdaylari.first?.netlik == 183.2)
        #expect(yayin.kapakAdaylari.map(\.medya) == [
            "/api/is/rdr2-ornek-konu/medya/kapak-1",
            "/api/is/rdr2-ornek-konu/medya/kapak-2",
        ])
        #expect(yayin.izinler.first?.durum == "istenmedi")

        let todolar = try StudyoJSON.coz(TodoListesi.self, ornek("v3/todolar.json"))
        #expect(todolar.ogeler.first?.kimlik == "t-ornek00001")
        #expect(todolar.oneriler.first?.tur == "gecici_muzik")
        #expect(todolar.oneriler.map(\.tur) == ["gecici_muzik", "izin_istenmedi"])

        let kuyruk = try StudyoJSON.coz(KuyrukDurumu.self, ornek("v3/kuyruk.json"))
        #expect(kuyruk.calisan?.etiket == "is:rdr2-ornek-konu")
        #expect(kuyruk.calisan?.tahminMs == nil && kuyruk.bekleyenler.isEmpty)

        let varyantlar = try StudyoJSON.coz(VaryantListesi.self, ornek("v3/varyantlar.json"))
        #expect(varyantlar.ogeler.first?.kontrol?.gecti == true)
        #expect(varyantlar.adaylar.first?.gecerli == true)
        #expect(varyantlar.ucret.karakter == 612 && varyantlar.kaynaklarVar)
    }

    @Test func degisim_durumu_ornekleri_ve_acik_kume() throws {
        let muzik = try StudyoJSON.coz(DegisimDurumu.self, ornek("v3/muzik-degisim.json"))
        #expect(muzik.durum == "bitti" && !muzik.suruyor && muzik.hata == nil)
        #expect(muzik.muzik == IsMuzigi(kimlik: "m-ornek00001", ad: "Örnek parça", gecici: false))
        #expect(muzik.sira == nil)

        let cekim = try StudyoJSON.coz(DegisimDurumu.self, ornek("v3/cekim-yeniden.json"))
        #expect(cekim.durum == "yok" && !cekim.suruyor)
        #expect(cekim.sira == nil && cekim.hata == nil && cekim.muzik == nil)

        let yeni = try StudyoJSON.coz(DegisimDurumu.self, Data(#"{"durum":"yeni_durum","sira":2}"#.utf8))
        #expect(yeni.durum == "yeni_durum" && !yeni.suruyor && yeni.sira == 2)
        #expect(DegisimDurumu(durum: "sirada").suruyor)
        #expect(DegisimDurumu(durum: "calisiyor").suruyor)
    }

    @Test func degisim_durumu_eskiyecek_varyant_alanini_hosgorulu_cozer() throws {
        let gecerli = Data(#"{"durum":"yok","sira":null,"hata":null,"eskiyecek_varyant":2}"#.utf8)
        let eksik = Data(#"{"durum":"yok","sira":null,"hata":null}"#.utf8)
        let bozuk = Data(#"{"durum":"hata","sira":1,"hata":"örnek","eskiyecek_varyant":"x"}"#.utf8)

        #expect(try StudyoJSON.coz(DegisimDurumu.self, gecerli).eskiyecekVaryant == 2)
        #expect(try StudyoJSON.coz(DegisimDurumu.self, eksik).eskiyecekVaryant == nil)
        let cozulmus = try StudyoJSON.coz(DegisimDurumu.self, bozuk)
        #expect(cozulmus.eskiyecekVaryant == nil)
        #expect(cozulmus.durum == "hata" && cozulmus.sira == 1 && cozulmus.hata == "örnek")
    }

    @Test func yayin_null_alanlari_ve_bozuk_dizi_ogeleri() throws {
        let veri = Data(#"""
        {"basliklar":["Başlık",7],"hashtag":null,"aciklama":null,"sabit_yorum":null,"altyazi_srt":null,
         "kapak_adaylari":[null,{"zaman":"bozuk"},7,{"zaman":null,"medya":null,"netlik":null},{"zaman":2.5}],
         "izinler":[false,{"kanal":null,"url":null,"durum":"yeni_durum","istek_tarihi":null,"cevap":null}]}
        """#.utf8)
        let yayin = try StudyoJSON.coz(YayinPaketi.self, veri)
        #expect(yayin.basliklar == ["Başlık"] && yayin.hashtag.isEmpty)
        #expect(yayin.aciklama == nil && yayin.sabitYorum == nil && yayin.altyaziSrt == nil)
        try #require(yayin.kapakAdaylari.count == 2)
        let kapak = yayin.kapakAdaylari[0]
        #expect(kapak.zaman == nil && kapak.medya == nil && kapak.netlik == nil)
        #expect(yayin.kapakAdaylari[1].zaman == 2.5)
        let izin = try #require(yayin.izinler.first)
        #expect(izin.kanal == nil && izin.url == nil && izin.durum == "yeni_durum")
        #expect(izin.istekTarihi == nil && izin.cevap == nil)
    }

    @Test func todo_ve_kuyruk_null_alanlari() throws {
        let todoVerisi = Data(#"""
        {"ogeler":[{"kimlik":"t-1","metin":"Not","bitti":false,"is":null,"sira":0,"olusturma":"","guncelleme":""}],
         "oneriler":[{"tur":"yeni_tur","metin":"Öneri","is":null}]}
        """#.utf8)
        let todo = try StudyoJSON.coz(TodoListesi.self, todoVerisi)
        let oge = try #require(todo.ogeler.first)
        let oneri = try #require(todo.oneriler.first)
        #expect(oge.is == nil && oneri.is == nil)
        #expect(oneri.tur == "yeni_tur")

        let kuyrukVerisi = Data(#"""
        {"calisan":null,"bekleyenler":[{"etiket":"kesif:k-1","tur":"kesif","ad":"k-1","baslik":null,
                                        "sira":1,"asama":null,"tahmin_ms":null},
                                       {"etiket":"is:x-1","tur":"is","ad":null,"sira":2}]}
        """#.utf8)
        let kuyruk = try StudyoJSON.coz(KuyrukDurumu.self, kuyrukVerisi)
        #expect(kuyruk.calisan == nil)
        let bekleyen = try #require(kuyruk.bekleyenler.first)
        #expect(bekleyen.baslik == nil && bekleyen.asama == nil && bekleyen.tahminMs == nil)
        #expect(kuyruk.bekleyenler.map(\.etiket) == ["kesif:k-1", "is:x-1"])
        #expect(kuyruk.bekleyenler.last?.ad == nil)
    }

    @Test func varyant_null_alanlari() throws {
        let veri = Data(#"""
        {"ogeler":[{"kimlik":"v-1","kanca":"Kanca","durum":"calisiyor","sure_sn":null,"kontrol":null,
                    "hata":null,"medya":null,"olusturma":""},
                   {"kimlik":"v-2","kanca":"Kanca 2","durum":"yeni_durum","olusturma":"",
                    "kontrol":{"gecti":null,"dusen":0,"uyari":1}}],
         "adaylar":[{"sira":0,"kanca":"Kanca","gecerli":true,"neden":null},
                    {"sira":1,"kanca":"Başka bir kanca","gecerli":true,"karakter":623}],
         "ucret":{"saglayici":"cartesia","karakter":null},"kaynaklar_var":false}
        """#.utf8)
        let varyantlar = try StudyoJSON.coz(VaryantListesi.self, veri)
        try #require(varyantlar.ogeler.count == 2)
        let varyant = varyantlar.ogeler[0]
        #expect(varyant.sureSn == nil && varyant.kontrol == nil && varyant.hata == nil && varyant.medya == nil)
        let kontrol = try #require(varyantlar.ogeler[1].kontrol)
        #expect(kontrol.gecti == nil && kontrol.dusen == 0 && kontrol.uyari == 1)
        #expect(varyantlar.ogeler[1].durum == "yeni_durum")
        let aday = try #require(varyantlar.adaylar.first)
        #expect(aday.neden == nil && varyantlar.ucret.karakter == nil)
        #expect(aday.karakter == nil)
        #expect(varyantlar.adaylar.last?.karakter == 623)
        #expect(!varyantlar.kaynaklarVar)
    }

    @Test(arguments: [#"{"ucret":null,"kaynaklar_var":true}"#, #"{"kaynaklar_var":true}"#])
    func varyant_ucreti_null_veya_eksikse_liste_cozulur(json: String) throws {
        let varyantlar = try StudyoJSON.coz(VaryantListesi.self, Data(json.utf8))
        #expect(varyantlar.ucret == VaryantUcreti(saglayici: nil, karakter: nil))
        #expect(varyantlar.kaynaklarVar)
    }

    @Test func varyant_ucretinde_saglayici_null_olabilir() throws {
        let veri = Data(#"{"ucret":{"saglayici":null,"karakter":612}}"#.utf8)
        let varyantlar = try StudyoJSON.coz(VaryantListesi.self, veri)
        #expect(varyantlar.ucret.saglayici == nil)
        #expect(varyantlar.ucret.karakter == 612)
    }

    @Test func eksik_diziler_bostur() throws {
        let bos = Data("{}".utf8)
        let yayin = try StudyoJSON.coz(YayinPaketi.self, bos)
        #expect(yayin.basliklar.isEmpty && yayin.hashtag.isEmpty && yayin.kapakAdaylari.isEmpty && yayin.izinler.isEmpty)
        let todolar = try StudyoJSON.coz(TodoListesi.self, bos)
        #expect(todolar.ogeler.isEmpty && todolar.oneriler.isEmpty)
        let kuyruk = try StudyoJSON.coz(KuyrukDurumu.self, bos)
        #expect(kuyruk.calisan == nil && kuyruk.bekleyenler.isEmpty)
        let varyantlar = try StudyoJSON.coz(VaryantListesi.self, Data(#"{"ucret":{"saglayici":"cartesia"}}"#.utf8))
        #expect(varyantlar.ogeler.isEmpty && varyantlar.adaylar.isEmpty)
    }
}
