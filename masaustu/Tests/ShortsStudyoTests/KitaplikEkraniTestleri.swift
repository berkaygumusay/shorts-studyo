import Foundation
import SwiftUI
import Testing
@testable import ShortsStudyo

@MainActor
struct KitaplikEkraniTestleri {
    @Test func kaynakTaramasi() throws {
        let kaynak = kaynakDizini.appendingPathComponent("Ekranlar/KitaplikEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        for yasak in ["keyboardShortcut", "ColorPicker", "NSOpenPanel", "confirmationDialog",
                      "alert(", "URLSession", "copyItem", "moveItem"] {
            #expect(!kod.contains(yasak), "\(yasak)")
        }
        #expect(kod.components(separatedBy: ".dugme(.birincil").count - 1 <= 2)
        #expect(kod.contains("calar.durdur()"))
    }

    private var kaynakDizini: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
    }

    @Test func muzikAlFormuIkiLisansAlaniOlmadanGonderilemez() throws {
        let kod = try String(contentsOf: kaynakDizini.appendingPathComponent("Ekranlar/KitaplikEkrani.swift"),
                             encoding: .utf8)
        let form = try #require(kod.components(separatedBy: "private struct MuzikAlFormu: View").dropFirst().first)
        let dugme = try #require(form.range(of: #"Button("Kitaplığa ekle")"#))
        let gonderim = String(form[dugme.lowerBound...]).components(separatedBy: "private func alan").first ?? ""
        #expect(form[..<dugme.lowerBound].contains(
            "muzikAlGecerli(dosya: dosya, ad: ad, lisansTur: lisansTur, lisansKaynak: lisansKaynak)"
        ))
        #expect(gonderim.contains("oturum.al("))
        #expect(gonderim.contains(".disabled(!gecerli || bekliyor"))
    }

    @Test func yerTutucularOrtakSolukGumusBiciminiKullanir() throws {
        let ortak = try String(contentsOf: kaynakDizini.appendingPathComponent("Kabuk/Ortak.swift"), encoding: .utf8)
        let imza = try #require(ortak.range(of: "func alan(yerTutucu: String, bos: Bool)"))
        let yardimci = ortak[imza.upperBound...]
        #expect(yardimci.contains(".foregroundStyle(Tema.solukGumus)"))
        #expect(yardimci.contains(".allowsHitTesting(false)"))
        #expect(yardimci.contains(".accessibilityHidden(true)"))

        for (ekran, adet) in [("KitaplikEkrani", 2), ("YapilacaklarEkrani", 1), ("BittiB4", 1)] {
            let dosya = kaynakDizini.appendingPathComponent("Ekranlar/\(ekran).swift")
            let kod = try String(contentsOf: dosya, encoding: .utf8)
            #expect(!kod.contains("prompt:"), "\(ekran)")
            #expect(kod.components(separatedBy: ".alan(yerTutucu:").count - 1 == adet, "\(ekran)")
        }
    }

    @Test func yerTutucuKullanilanDosyalardaTextFieldBasliklariBos() throws {
        let kaynakKoku = kaynakDizini.deletingLastPathComponent()
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynakKoku, includingPropertiesForKeys: nil))

        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            let kod = try String(contentsOf: dosya, encoding: .utf8)
            guard kod.contains("alan(yerTutucu") else { continue }

            #expect(kod.range(of: #"TextField\("[^"]"#, options: .regularExpression) == nil, "\(dosya.path)")
            #expect(!kod.contains("prompt:"), "\(dosya.path)")
        }
    }

    @Test func hexRenkGecerliRengiDonusturur() {
        #expect(Tema.hexRenk("#1aBc09") == Color(hex: 0x1ABC09))
        #expect(Tema.hexRenk("#000000") == Color(hex: 0x000000))
        for gecersiz in ["123456", "#FFF", "#12345G", "#12345678", "#123456\n", ""] {
            #expect(Tema.hexRenk(gecersiz) == nil)
        }
        #expect(Tema.hexRenk(nil) == nil)
    }
}
