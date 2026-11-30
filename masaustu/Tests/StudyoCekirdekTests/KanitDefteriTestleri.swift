import Foundation
import Testing
@testable import StudyoCekirdek

struct KanitDefteriTestleri {
    private struct AralikOrnegi: Sendable {
        let metin: String
        let cumleler: [String]
        let beklenen: [Int: NSRange]
    }

    @Test(arguments: [
        AralikOrnegi(metin: "İlk. Son.", cumleler: ["İlk.", "Son."],
                     beklenen: [0: NSRange(location: 0, length: 4), 1: NSRange(location: 5, length: 4)]),
        AralikOrnegi(metin: "Son. İlk. Son.", cumleler: ["İlk.", "Son."],
                     beklenen: [0: NSRange(location: 5, length: 4), 1: NSRange(location: 10, length: 4)]),
        AralikOrnegi(metin: "Aynı. Aynı.", cumleler: ["Aynı.", "Yok.", "", "Aynı.", "Aynı."],
                     beklenen: [0: NSRange(location: 0, length: 5), 3: NSRange(location: 6, length: 5)]),
        AralikOrnegi(metin: "🎮 Şaşırtıcı!\nÜç.", cumleler: ["🎮 Şaşırtıcı!", "Üç."],
                     beklenen: [0: NSRange(location: 0, length: 13), 1: NSRange(location: 14, length: 3)]),
        AralikOrnegi(metin: "Oyun 1998'de çıktı.", cumleler: ["1998'de çıktı.", "Oyun 1998'de çıktı."],
                     beklenen: [1: NSRange(location: 0, length: 19)]),
        AralikOrnegi(metin: "1998'de çıktı. Oyun 1998'de çıktı.", cumleler: ["1998'de çıktı.", "Oyun 1998'de çıktı."],
                     beklenen: [0: NSRange(location: 0, length: 14), 1: NSRange(location: 15, length: 19)]),
        AralikOrnegi(metin: "ÖnSon. Son.Ek\tSon.\nSon.", cumleler: ["Son.", "Son.", "Son."],
                     beklenen: [0: NSRange(location: 14, length: 4), 1: NSRange(location: 19, length: 4)]),
    ])
    private func araliklar(_ ornek: AralikOrnegi) {
        #expect(cumleAraliklari(metin: ornek.metin, cumleler: ornek.cumleler) == ornek.beklenen)
    }

    @Test func eksik_ve_null_alanlar_cumle_dizinlerini_kaydirmiyor() throws {
        let json = #"{"iddialar":[null,{"iddia":null},{"iddia":"İlk","durum":"kanit","kaynak":"abc","zaman":12.5,"url":"https://example.com","cumleler":[2]},{"iddia":"Son","durum":null,"kaynak":null,"zaman":null,"url":null,"cumleler":null},{"iddia":"Diğer"}],"cumleler":["A.",null,"B."]}"#
        let defter = try JSONDecoder().decode(KanitDefteri.self, from: Data(json.utf8))
        #expect(defter.cumleler == ["A.", "", "B."])
        #expect(defter.iddialar.map(\.iddia) == ["İlk", "Son", "Diğer"])
        #expect(defter.iddialar.map(\.durum) == [.kanit, .bilinmiyor, .bilinmiyor])
        #expect(defter.iddialar.map(\.cumleler) == [[2], [], []])
        let ilk = try #require(defter.iddialar.first)
        #expect(ilk.kaynak == "abc" && ilk.zaman == 12.5 && ilk.url == "https://example.com")
        let son = try #require(defter.iddialar.dropFirst().first)
        #expect(son.kaynak == nil && son.zaman == nil && son.url == nil)
    }

    @Test(arguments: ["{}", #"{"iddialar":null,"cumleler":null}"#])
    func bos_defter(_ json: String) throws {
        let defter = try JSONDecoder().decode(KanitDefteri.self, from: Data(json.utf8))
        #expect(defter.iddialar.isEmpty && defter.cumleler.isEmpty)
    }
}
