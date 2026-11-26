import Foundation
import Testing

struct AyarlarEkraniTestleri {
    @Test func bakimKaynagiSaltOkunur() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/AyarlarEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("Sil"))
        #expect(!kod.contains("Temizle"))
        #expect(!kod.contains("temizle("))
        #expect(!kod.contains("removeItem"))
        #expect(!kod.contains("POST"))
        #expect(!kod.contains("keyboardShortcut"))
        #expect(kod.contains("bakimOkuma()"))
    }
}
