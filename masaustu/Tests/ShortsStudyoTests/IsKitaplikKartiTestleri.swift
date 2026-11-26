import Foundation
import Testing

struct IsKitaplikKartiTestleri {
    private func kaynakKodu() throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/IsKitaplikKarti.swift")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }

    @Test func karttaKisayolBirincilDugmeVeyaDiyalogYok() throws {
        let kod = try kaynakKodu()
        for yasak in ["keyboardShortcut", "defaultAction", ".dugme(.birincil", "confirmationDialog", "alert("] {
            #expect(!kod.contains(yasak), "Kartta bulundu: \(yasak)")
        }
    }

    @Test func secimIstekleriYalnizDugmeEylemlerinde() throws {
        let kod = try kaynakKodu()
        // Eylem bloğu, düğmeyi açan satırla aynı girintide biter.
        let dugmeEylemi = #"(?ms)^([ \t]*)Button(?:\([^\n]*\))? \{.*?^\1\}"#
        let dugmeDisi = kod.replacingOccurrences(of: dugmeEylemi, with: "", options: .regularExpression)
        for istek in ["stilSec(", "muzikSec("] {
            #expect(kod.contains(istek))
            #expect(!dugmeDisi.contains(istek), "Düğme dışında bulundu: \(istek)")
        }
    }
}
