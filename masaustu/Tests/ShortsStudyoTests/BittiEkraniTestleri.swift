import Foundation
import Testing
@testable import ShortsStudyo

@MainActor
struct BittiEkraniTestleri {
    @Test func kaynakTaramasiSaltOkunurEkran() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/BittiEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains("Yükle"))
        #expect(!kod.contains("Paylaş"))
        #expect(!kod.contains("Gönder"))
        #expect(!kod.contains("upload"))
        #expect(!kod.contains("URLSession"))
        #expect(!kod.contains("NSWorkspace.shared.open"))
        #expect(kod.contains("kontrol?.baslat()"))
        #expect(kod.contains("cekimler?.baslat()"))
        #expect(kod.components(separatedBy: ".dugme(.birincil").count == 2)
    }
}
