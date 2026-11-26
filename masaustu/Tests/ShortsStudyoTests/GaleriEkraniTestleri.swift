import Foundation
import Testing

struct GaleriEkraniTestleri {
    @Test func kaynakTaramasiSaltOkunurGaleri() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/GaleriEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        let yasaklar = ["keyboardShortcut", "Yükle", "Paylaş", "Sil", "upload", "NSWorkspace.shared.open", "URLSession"]
        for yasak in yasaklar {
            #expect(!kod.contains(yasak), "\(yasak)")
        }
        #expect(kod.components(separatedBy: ".dugme(.birincil").count <= 2)
        #expect(kod.contains("video.kapat()"))
    }
}
