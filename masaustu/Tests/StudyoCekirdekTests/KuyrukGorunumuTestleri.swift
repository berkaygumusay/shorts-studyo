import Foundation
import Testing
@testable import StudyoCekirdek

struct KuyrukGorunumuTestleri {
    @Test func surukleme_sirasi() {
        let etiketler = ["a", "b", "c", "d"]
        let ornekler: [(tasinan: String, hedef: String, sonrasina: Bool, sonuc: [String]?)] = [
            ("c", "a", false, ["c", "a", "b", "d"]),
            ("a", "d", true, ["b", "c", "d", "a"]),
            ("d", "b", false, ["a", "d", "b", "c"]),
            ("d", "b", true, ["a", "b", "d", "c"]),
            ("b", "c", true, ["a", "c", "b", "d"]),
            ("c", "b", false, ["a", "c", "b", "d"]),
            ("b", "b", true, nil),
            ("b", "c", false, nil),
            ("c", "b", true, nil),
            ("x", "b", false, nil),
            ("b", "x", true, nil),
        ]
        for o in ornekler {
            #expect(suruklenmisSira(etiketler, tasinan: o.tasinan, hedef: o.hedef, sonrasina: o.sonrasina) == o.sonuc)
        }
    }

    @Test func tur_adlari_acik_kumedir() {
        let adlar = ["is": "Video", "kesif": "Keşif", "taslak": "Taslak", "muzik": "Müzik",
                    "muzik-degisim": "Müzik değişimi", "cekim-yeniden": "Çekim yeniden",
                    "varyant": "Varyant", "bakim": "Bakım temizliği", "baslangic": "Başlangıç",
                    "gelecekteki-tur": "gelecekteki-tur"]
        for (tur, ad) in adlar { #expect(kuyrukTurAdi(tur) == ad) }
    }

    @Test func kuyruk_rotalari() {
        let ornekler: [(tur: String, etiket: String, ad: String?, rota: Rota?)] = [
            ("is", "is:x", "x", .isKaydi("x")),
            ("is", "is:x", nil, nil),
            ("is", "is:x", "", .isKaydi("")),
            ("muzik-degisim", "muzik-degisim:x", "x", .isKaydi("x")),
            ("cekim-yeniden", "cekim-yeniden:x:2", "x", .isKaydi("x")),
            ("kesif", "kesif:k", "k", .kesif("k")),
            ("kesif", "kesif:k", "", .kesif("")),
            ("taslak", "taslak:x", "x", .isKaydi("x")),
            ("taslak", "taslak:x", nil, nil),
            ("taslak", "taslak:x", "", nil),
            ("varyant", "varyant:x:v-1", nil, .isKaydi("x")),
            ("varyant", "varyant:x:v-1", "v-1", .isKaydi("x")),
            ("varyant", "varyant", "y", .isKaydi("y")),
            ("varyant", "varyant", "", nil),
            ("varyant", "varyant::v-1", nil, nil),
            ("varyant", "varyant:x:", nil, nil),
            ("varyant", "varyant:x:v-1:ek", "y", .isKaydi("y")),
            ("varyant", "diger:x:v-1", nil, nil),
            ("muzik", "muzik:x", "x", nil),
            ("bakim", "bakim:temizle", "temizle", nil),
            ("baslangic", "baslangic:seslendir", "seslendir", nil),
            ("gelecekteki-tur", "gelecekteki-tur:x", "x", nil),
        ]
        for o in ornekler {
            let oge = KuyrukOgesi(etiket: o.etiket, tur: o.tur, ad: o.ad, baslik: nil, sira: 1, asama: nil, tahminMs: nil)
            #expect(kuyrukRotasi(oge) == o.rota)
        }
    }

    @Test func kuyruk_seridi_istege_bagli() throws {
        let veri = Data(#"""
        {"calisan":{"etiket":"a","tur":"is","sira":0,"serit":"yeni"},
         "bekleyenler":[{"etiket":"b","tur":"kesif","sira":1},{"etiket":"c","tur":"is","sira":2,"serit":null}]}
        """#.utf8)
        let liste = try StudyoJSON.coz(KuyrukDurumu.self, veri)
        #expect(liste.calisan?.serit == "yeni")
        #expect(liste.bekleyenler.map(\.serit) == [nil, nil])
    }
}
