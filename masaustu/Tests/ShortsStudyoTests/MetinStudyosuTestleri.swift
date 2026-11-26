import Foundation
import Testing

struct MetinStudyosuTestleri {
    @Test func kaynakTaramasiKapiKurallari() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/MetinOnayiEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains("defaultAction"))
        #expect(kod.components(separatedBy: "o.onayla()").count == 2)
        #expect(kod.components(separatedBy: "\"Onayla ve üret\"").count == 2)
        #expect(!kod.contains("Önizleme"))
        #expect(kod.contains(".disabled(!o.onaylaEtkin)"))
    }
}
