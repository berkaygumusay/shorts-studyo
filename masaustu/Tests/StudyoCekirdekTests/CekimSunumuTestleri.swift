import Testing
import StudyoCekirdek

struct CekimSunumuTestleri {
    @Test func ortaZamanVeSure() {
        let ornekler: [(bas: Double?, son: Double?, orta: Double?, sure: String)] = [
            (0, 2, 1, "2,0 sn"),
            (2, 4.5, 3.25, "2,5 sn"),
            (2, 2, nil, "0,0 sn"),
            (nil, 4, nil, "Süre bilinmiyor"),
            (2, nil, nil, "Süre bilinmiyor"),
            (-1, 4, nil, "Süre bilinmiyor"),
            (4, 2, nil, "Süre bilinmiyor"),
            (.nan, 4, nil, "Süre bilinmiyor"),
            (2, .infinity, nil, "Süre bilinmiyor"),
        ]
        for ornek in ornekler {
            var c = cekim
            c.bas = ornek.bas
            c.son = ornek.son
            #expect(cekimOrtaZamani(c) == ornek.orta)
            #expect(cekimSureYazisi(c) == ornek.sure)
        }
    }

    @Test func teknikAlanlarInsanDiliyleYazilir() {
        var ayrintili = cekim
        ayrintili.kt = 85
        ayrintili.hiz = 1.2
        ayrintili.altyazi = true
        ayrintili.katmanlar = ["panel", "ok"]
        ayrintili.kadraj = [.init(u: 0, x: 0.5, y: 0.5, z: 1)]
        var eski = cekim
        eski.hiz = .infinity
        eski.katmanlar = ["isaret", "bulanik", "tanimsiz"]
        let ornekler: [(Cekim, [String])] = [
            (ayrintili, ["Kaynak videosunda başlangıç 85,0 sn", "Altyazı var", "Hız 1,2x",
                         "Katmanlar: panel, ok", "Kadraj için 1 ayar noktası var"]),
            (cekim, ["Kaynak videosunda başlangıç bilinmiyor", "Altyazı yok", "Normal hız",
                     "Katman yok", "Kadraj bilgisi yok"]),
            (eski, ["Kaynak videosunda başlangıç bilinmiyor", "Altyazı yok", "Hız bilinmiyor",
                   "Katmanlar: işaret, bulanıklaştırma, bilinmeyen katman", "Kadraj bilgisi yok"]),
        ]
        for (c, beklenen) in ornekler {
            #expect(teknikAyrintilar(c) == beklenen)
        }
    }

    private var cekim: Cekim {
        Cekim(sira: 0, bas: 0, son: 2, kaynak: nil, kt: nil, hiz: 1, altyazi: false,
              katmanlar: [], kadraj: [], oneriler: [])
    }
}
