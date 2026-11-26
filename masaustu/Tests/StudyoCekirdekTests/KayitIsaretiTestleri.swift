import Foundation
import Testing
@testable import StudyoCekirdek

struct KayitIsaretiTestleri {
    private func kayit(_ d: DurumYaniti, _ rota: Rota) -> KenarKaydi? { kenarBolumleri(durum: d, paketler: []).tumu.first { $0.rota == rota } }

    @Test func isDurumlariIsaretleri() {
        let d = durumOrnegi(isler: [
            isOzetiOrnegi(ad: "bek", durum: .bekliyor, asama: .metinOnayi),
            isOzetiOrnegi(ad: "bek2", durum: .bekliyor, asama: .uretim),
            isOzetiOrnegi(ad: "sir", durum: .sirada), isOzetiOrnegi(ad: "cal", durum: .calisiyor),
            isOzetiOrnegi(ad: "dur", durum: .durduruldu), isOzetiOrnegi(ad: "yar", durum: .yarida),
            isOzetiOrnegi(ad: "bit", durum: .bitti, asama: .bitti), isOzetiOrnegi(ad: "hat", durum: .hata), isOzetiOrnegi(ad: "gor", durum: .goruntuYetersiz),
        ])
        let beklenen: [(String, KayitIsareti)] = [("bek", .bekleyen), ("bek2", .suruyor), ("sir", .sirada), ("cal", .suruyor), ("dur", .durmus),
                                                    ("yar", .durmus), ("bit", .biten), ("hat", .hata), ("gor", .hata)]
        for (ad, i) in beklenen { #expect(kayit(d, .isKaydi(ad))?.kayitIsareti == i, "\(ad)") }
    }

    @Test func siradaOlanHerKayitAyniIsareti() {
        // Çalışan olmayan, kuyrukta bekleyen hem iş hem keşif: ikisi de `sirada`; çalışan `suruyor`.
        let k = KesifOzeti(kimlik: "kq", girdi: "x", durum: .taraniyor, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z")
        let d = durumOrnegi(kesifler: [k], isler: [isOzetiOrnegi(ad: "iq", kesif: "k0", durum: .calisiyor), isOzetiOrnegi(ad: "ic", kesif: "k0", durum: .calisiyor)],
                            calisan: "is:ic", bekleyenler: ["kesif:kq", "is:iq"])
        #expect(kayit(d, .kesif("kq"))?.kayitIsareti == .sirada)
        #expect(kayit(d, .isKaydi("iq"))?.kayitIsareti == .sirada)
        #expect(kayit(d, .isKaydi("ic"))?.kayitIsareti == .suruyor)
    }

    @Test func kesifVePaketIsaretleri() {
        for (durum, beklenen) in [(KesifDurumu.oyunBekliyor, KayitIsareti.bekleyen), (.turBekliyor, .bekleyen), (.konuBekliyor, .bekleyen),
                                   (.calisiyor, .suruyor), (.taraniyor, .suruyor), (.hata, .hata)] {
            let k = KesifOzeti(kimlik: "k", girdi: "x", durum: durum, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z")
            #expect(kayit(durumOrnegi(kesifler: [k]), .kesif("k"))?.kayitIsareti == beklenen, "\(durum)")
        }
        let p = kenarBolumleri(durum: nil, paketler: [PaketOzeti(kimlik: "2026-11-21-a", ad: "a", tarih: "2026-11-21")]).videolar
        #expect(p.first?.kayitIsareti == .biten)
    }

    @Test func erisilebilirEtiketlerBenzersizVeKirmiziYalnizHata() {
        let e = KayitIsareti.allCases.map(\.erisilebilirlik)
        #expect(Set(e).count == e.count && !e.contains(""))
        #expect(KayitIsareti.allCases.filter(\.kirmizi) == [.hata])
    }

    @Test func diskBicimiTek() {
        #expect(diskBicimi(1.2) == "1,2 GB" && diskBicimi(42.5) == "42,5 GB" && diskBicimi(120) == "120,0 GB")
    }

    @Test func paletSatiriAdVeDurum() {
        let d = durumOrnegi(kesifler: [KesifOzeti(kimlik: "k1", girdi: "rdr2", durum: .konuBekliyor, oyun: ornekOyun, olusturma: "x")],
                            isler: [isOzetiOrnegi(ad: "is-a", durum: .bitti, asama: .bitti)])
        let k = paletKayitlari(durum: d, isPaketi: nil, paketler: [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")])
        for r in k { #expect(!r.baslik.contains(" · ") && !["İş", "Keşif", "Video"].contains(r.sag), "\(r.baslik)") }
        let kesif = k.first { $0.eylem == .git(.kesif("k1")) }
        #expect(kesif?.simge == "sparkle.magnifyingglass" && kesif?.sag == "konu seçildi")   // işi başlamış keşif: geçmiş (bilinçli değişti)
        #expect(k.first { $0.eylem == .git(.paket("2026-11-21-bigfoot")) }?.sag == "21.11.2026")
        // Durum yazısı aranır; kısayol aranmaz.
        #expect(paletSuz(k, sorgu: "konu seçildi").map(\.baslik) == [kesif!.baslik])
        #expect(paletSuz(k, sorgu: "⌘").isEmpty)
    }
}
