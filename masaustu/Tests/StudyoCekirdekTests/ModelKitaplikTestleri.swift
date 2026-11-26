import Foundation
import Testing
@testable import StudyoCekirdek

struct ModelKitaplikTestleri {
    @Test func stiller_ornegi() throws {
        let liste = try StudyoJSON.coz(StilListesi.self, ornek("v3/stiller.json"))
        let stil = try #require(liste.ogeler.first)
        #expect(stil.vurgu == "#FFD400")
        #expect(stil.altyazi.boyut == 92)
        #expect(stil.altyazi.buyukHarf == true)
        #expect(stil.altyazi.agirlik == "Black")
        #expect(stil.altyazi.etkinRenk == "vurgu")
        #expect(stil.altyazi.ek.isEmpty)
    }

    @Test func marka_ornegi() throws {
        let marka = try StudyoJSON.coz(MarkaSeti.self, ornek("v3/marka.json"))
        #expect(marka.stil == "klasik")
        #expect(marka.acilis == nil)
        #expect(marka.not == "")

        let eksik = try StudyoJSON.coz(MarkaSeti.self, Data(#"{"stil":"klasik"}"#.utf8))
        #expect(eksik.not == "")
    }

    @Test func muzik_ornegi() throws {
        let kitaplik = try StudyoJSON.coz(MuzikKitapligi.self, ornek("v3/muzik.json"))
        #expect(kitaplik.gelenDizin == "/ornek/studyo/muzik/gelen")
        #expect(kitaplik.ogeler.first?.lisans.tur == "CC BY 4.0")
        #expect(kitaplik.gelen.first?.boyut == 3_145_728)
    }

    @Test func muzik_turu_acik_kumedir_ve_eksikse_muziktir() throws {
        let veri = Data(#"{"ogeler":[{}, {"tur":"muzik"}, {"tur":"sfx"}, {"tur":"yeni"}]}"#.utf8)
        let kitaplik = try StudyoJSON.coz(MuzikKitapligi.self, veri)

        #expect(kitaplik.ogeler.map(\.tur) == ["muzik", "muzik", "sfx", "yeni"])
        #expect(kitaplik.ogeler.map(\.isteSecilebilir) == [true, true, false, false])
    }

    @Test func acik_kumelerde_bozuk_degerler_yok_sayilir() throws {
        let veri = Data(#"""
        {"ogeler":[{"kimlik":"klasik","ad":"Klasik","aciklama":"","hazir":true,"varsayilan":true,
          "renkler":{"vurgu":"#000000","beyaz":3,"gri":"bozuk","golge":"#112233"},
          "altyazi":{"boyut":"x","boy":92,"agirlik":"YeniAgirlik","etkin_renk":"yeni_renk",
            "yazi_tipi":"Inter","kalin":true,"aralik":1.5,"liste":[1],"bos":null}}]}
        """#.utf8)
        let liste = try StudyoJSON.coz(StilListesi.self, veri)
        let stil = try #require(liste.ogeler.first)
        #expect(stil.renkler == ["vurgu": "#000000"])
        #expect(stil.altyazi.boyut == nil)
        #expect(stil.altyazi.agirlik == "YeniAgirlik")
        #expect(stil.altyazi.etkinRenk == "yeni_renk")
        #expect(stil.altyazi.ek == ["boy": "92", "yazi_tipi": "Inter", "kalin": "true", "aralik": "1.5"])
        let geri = try StudyoJSON.coz(StilListesi.self, StudyoJSON.kodla(liste))
        #expect(geri == liste)
    }

    @Test func renk_bicimi() {
        #expect(renkGecerli("#FFD400"))
        #expect(renkGecerli("#aB01fF"))
        #expect(!renkGecerli("FFD400"))
        #expect(!renkGecerli("#FFF"))
        #expect(!renkGecerli("#FFD400\n"))
        #expect(!renkGecerli(nil))
    }

    @Test func degistirme_kurallari() {
        let kurguBitti = isOrnegi(adimlar: [.kurgu: .bitti])
        #expect(!stilDegistirilebilir(kurguBitti))
        #expect(muzikDegistirilebilir(kurguBitti))

        let kurBitti = isOrnegi(adimlar: [.kur: .bitti])
        #expect(stilDegistirilebilir(kurBitti))
        #expect(!muzikDegistirilebilir(kurBitti))

        let bitti = isOrnegi(asama: .bitti, adimlar: [:])
        #expect(!stilDegistirilebilir(bitti))
        #expect(!muzikDegistirilebilir(bitti))

        let erken = isOrnegi(adimlar: [.kurgu: .suruyor, .muzik: .bitti])
        #expect(stilDegistirilebilir(erken))
        #expect(muzikDegistirilebilir(erken))
    }

    @Test func muzik_al_dosya_ad_ve_lisans_ister() {
        #expect(muzikAlGecerli(dosya: "parca.wav", ad: "Parça", lisansTur: " CC BY ", lisansKaynak: " kaynak "))
        #expect(!muzikAlGecerli(dosya: "", ad: "Parça", lisansTur: "CC BY", lisansKaynak: "kaynak"))
        #expect(!muzikAlGecerli(dosya: "parca.wav", ad: "", lisansTur: "CC BY", lisansKaynak: "kaynak"))
        #expect(!muzikAlGecerli(dosya: "parca.wav", ad: "Parça", lisansTur: " \t", lisansKaynak: "kaynak"))
        #expect(!muzikAlGecerli(dosya: "parca.wav", ad: "Parça", lisansTur: "CC BY", lisansKaynak: "\n "))
    }
}
