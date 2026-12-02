import Foundation
import Testing
@testable import StudyoCekirdek

struct KonuListesiTestleri {
    @Test func suzgec_secilebilir_yalniz_tiklanabilir() {
        let konular = [konu("a"), konu("b", tiklanabilir: false), konu("c")]
        let sonuc = konuListesi(konular, suzgec: .secilebilir, siralama: .onerilen)
        #expect(sonuc.map(\.aday) == ["a", "c"])
    }

    @Test func onerilen_sunucu_sirasi() {
        let konular = [konu("c"), konu("a", tiklanabilir: false), konu("b", onerilen: true)]
        #expect(konuListesi(konular, suzgec: .hepsi, siralama: .onerilen) == konular)
    }

    @Test func kaynak_siralamasi_kararli() {
        let konular = [konu("a", videoKaynak: 1), konu("b", videoKaynak: 3),
                       konu("c", videoKaynak: 3, ekKaynak: 1), konu("d", videoKaynak: 2, ekKaynak: 5)]
        let sonuc = konuListesi(konular, suzgec: .hepsi, siralama: .kaynak)
        #expect(sonuc.map(\.aday) == ["c", "b", "d", "a"])

        let esitKaynakli = konuListesi(konular + [konu("e", videoKaynak: 3, ekKaynak: 1)], suzgec: .hepsi, siralama: .kaynak)
        #expect(esitKaynakli.map(\.aday) == ["c", "e", "b", "d", "a"])
    }

    @Test func sure_siralamasi_bilinmeyen_sonda() {
        let konular = [konu("a", videolar: [video(100)]), konu("b", videolar: [video(nil)]),
                       konu("c", videolar: [video(50), video(70)]), konu("d", videolar: [video(nil)])]
        let sonuc = konuListesi(konular, suzgec: .hepsi, siralama: .sure)
        #expect(sonuc.map(\.aday) == ["c", "a", "b", "d"])

        let esitSureli = konuListesi(konular + [konu("e", videolar: [video(100)])], suzgec: .hepsi, siralama: .sure)
        #expect(esitSureli.map(\.aday) == ["c", "a", "e", "b", "d"])
    }

    @Test func toplam_saniye_kurallari() {
        #expect(toplamSaniye([]) == nil)
        #expect(toplamSaniye([video(nil)]) == nil)
        #expect(toplamSaniye([video(-5), video(10)]) == 10)
        #expect(toplamSaniye([video(.infinity)]) == nil)
        #expect(toplamSaniye([video(1e12)]) == nil)
        #expect(toplamSaniye([video(0)]) == 0)
        #expect(toplamSaniye([video(5e11), video(5e11)]) == nil)
    }

    @Test func kanit_metni() {
        let ikiVideo = konu("a", videolar: [video(10), video(20)], videoKaynak: 2, ekKaynak: 1)
        let tekVideo = konu("b", videolar: [video(10)], videoKaynak: 1)
        #expect(kanitMetni(konuKaniti(ikiVideo)) == "2 video, 2 kanal, 1 ek kaynak")
        #expect(kanitMetni(konuKaniti(tekVideo)) == "1 video, 1 kanal")
    }

    @Test func konu_kareleri() {
        let kimlikler = ["kQ3vN8xTz1A", "kotu", "kQ3vN8xTz1A", "w7Hd2LpR_9c", "Bn4yE6sUo0M", "Zz9yE6sUo0M"]
        let beklenen = ["kQ3vN8xTz1A", "w7Hd2LpR_9c", "Bn4yE6sUo0M"]
        let k = konu("a", videolar: kimlikler.map { video(nil, id: $0) })
        let kareler = konuKareleri(k)
        let adresler = beklenen.map { "https://i.ytimg.com/vi/\($0)/mqdefault.jpg" }
        #expect(kareler.map(\.id) == beklenen)
        #expect(kareler.map { $0.url.absoluteString } == adresler)
        #expect(konuKareleri(k, enCok: 1).map(\.id) == ["kQ3vN8xTz1A"])
        #expect(konuKareleri(k, enCok: 0).isEmpty)
    }

    @Test(arguments: [
        ([true, false, true, false], ["1", "3"], ["2", "4"]),
        ([true, true], ["1", "2"], []),
        ([false, false], [], ["1", "2"]),
        ([], [], []),
    ])
    func konu_gruplari_sunucu_sirasini_korur(
        secilebilirlik: [Bool], beklenenSecilebilir: [String], beklenenSecilemez: [String]
    ) {
        let konular = secilebilirlik.enumerated().map { sira, tiklanabilir in
            konu("\(sira + 1)", tiklanabilir: tiklanabilir)
        }
        let gruplar = konuGruplari(konular)
        #expect(gruplar.secilebilir.map(\.aday) == beklenenSecilebilir)
        #expect(gruplar.secilemez.map(\.aday) == beklenenSecilemez)
    }

    @Test(arguments: [
        (KonuSiralamasi.onerilen, ["a", "b", "c"]),
        (.kaynak, ["b", "c", "a"]),
        (.sure, ["c", "a", "b"]),
    ])
    func siralama_yalniz_secilebilir_gruba_uygulanir(siralama: KonuSiralamasi, beklenen: [String]) {
        let konular = [
            konu("a", videolar: [video(20)], videoKaynak: 2),
            konu("x", videolar: [video(1)], videoKaynak: 1, tiklanabilir: false),
            konu("b", videolar: [video(10)], videoKaynak: 4),
            konu("y", videolar: [video(60)], videoKaynak: 3, tiklanabilir: false),
            konu("c", videolar: [video(30)], videoKaynak: 3),
        ]
        let gruplar = konuGruplari(konular)
        let secilebilir = konuListesi(gruplar.secilebilir, suzgec: .hepsi, siralama: siralama)
        #expect(secilebilir.map(\.aday) == beklenen)
        #expect(gruplar.secilemez.map(\.aday) == ["x", "y"])
    }

    @Test func devam_dugmesi_yalniz_incelenen_secili_ise() {
        #expect(!devamDugmesiEtkin(incelenen: nil, secili: nil, devamEtkin: true, ayrintiGorunur: true))
        #expect(devamDugmesiEtkin(incelenen: "a", secili: "a", devamEtkin: true, ayrintiGorunur: true))
        #expect(!devamDugmesiEtkin(incelenen: "b", secili: "a", devamEtkin: true, ayrintiGorunur: true))
        #expect(!devamDugmesiEtkin(incelenen: "a", secili: "a", devamEtkin: false, ayrintiGorunur: true))
        #expect(!devamDugmesiEtkin(incelenen: "a", secili: nil, devamEtkin: true, ayrintiGorunur: true))
        #expect(!devamDugmesiEtkin(incelenen: "a", secili: "a", devamEtkin: true, ayrintiGorunur: false))
    }

    private func konu(_ aday: String, videolar: [Video] = [], videoKaynak: Int = 0, ekKaynak: Int = 0,
                      tiklanabilir: Bool = true, onerilen: Bool = false) -> Konu {
        Konu(aday: aday, baslik: aday, aciklama: "", videolar: videolar,
             ekKaynaklar: (0..<ekKaynak).map { "https://example.com/\($0)" }, videoKaynak: videoKaynak,
             tiklanabilir: tiklanabilir, nedenTiklanamaz: tiklanabilir ? nil : "tek kaynak",
             surprizbozan: false, onerilen: onerilen)
    }

    private func video(_ sure: Double?, id: String = "kQ3vN8xTz1A") -> Video {
        Video(id: id, url: "https://www.youtube.com/watch?v=\(id)", baslik: "Video",
              kanal: "Kanal", kanalKimligi: nil, sure: sure)
    }
}
