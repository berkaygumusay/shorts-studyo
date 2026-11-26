import Foundation
import Testing
@testable import ShortsStudyo

@MainActor
struct YeniKesifEkraniTestleri {
    @Test func turSimgesiBilinenVeBilinmeyen() {
        #expect(turSimgesi("gizem") == "questionmark.circle")
        #expect(turSimgesi("easter-egg") == "sparkles")
        #expect(turSimgesi("zzz") == "square.grid.2x2")
    }

    @Test func kaynakTaramasiKapiKurallari() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/YeniKesifEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains(".keyboardShortcut"))
        #expect(!kod.contains("defaultAction"))
        #expect(kod.components(separatedBy: "taramayiBaslat()").count == 2)
        #expect(!kod.contains(".ara("))
        #expect(!kod.contains("onTapGesture(count: 2"))
    }
}
