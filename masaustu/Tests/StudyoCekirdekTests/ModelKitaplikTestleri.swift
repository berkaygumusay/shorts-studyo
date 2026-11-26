import Foundation
import Testing
@testable import StudyoCekirdek

struct ModelKitaplikTestleri {
    @Test func stiller_ornegi() throws {
        let liste = try StudyoJSON.coz(StilListesi.self, ornek("v3/stiller.json"))
        let stil = try #require(liste.ogeler.first)
        #expect(stil.vurgu == "#FFD400")
        #expect(stil.altyazi.boy == 92)
        #expect(stil.altyazi.buyukHarf == true)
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

    @Test func acik_kumelerde_bozuk_degerler_yok_sayilir() throws {
        let veri = Data(#"""
        {"ogeler":[{"kimlik":"klasik","ad":"Klasik","aciklama":"","hazir":true,"varsayilan":true,
          "renkler":{"vurgu":"#000000","golge":3},
          "altyazi":{"boy":"x","yazi_tipi":"Inter","kalin":true,"aralik":1.5,"liste":[1],"bos":null}}]}
        """#.utf8)
        let liste = try StudyoJSON.coz(StilListesi.self, veri)
        let stil = try #require(liste.ogeler.first)
        #expect(stil.renkler == ["vurgu": "#000000"])
        #expect(stil.altyazi.boy == nil)
        #expect(stil.altyazi.ek == ["yazi_tipi": "Inter", "kalin": "true", "aralik": "1.5"])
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
}
