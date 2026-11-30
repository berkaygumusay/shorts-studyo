import Foundation
import Testing

struct UretimEkraniTestleri {
    @Test func kaynakTaramasiKapiKurallariVeSureYasamDongusu() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/UretimEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains("defaultAction"))
        #expect(kod.components(separatedBy: "o.durdur()").count == 2)
        #expect(kod.components(separatedBy: "o.surdur()").count == 2)
        #expect(kod.components(separatedBy: "o.yeniKesif()").count == 2)
        #expect(!kod.contains(".dugme(.birincil"))
        #expect(kod.contains("sureler.baslat()"))
        #expect(kod.contains("sureler.durdur()"))
    }

    @Test func kaynakTaramasiGunlukCekmecede() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/UretimEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(kod.contains("DisclosureGroup(isExpanded: $gunlukAcik)"))
        #expect(kod.contains("var gunlukAcik = false"))
        #expect(kod.components(separatedBy: "OlayGunlugu(").count == 2)
    }
}
