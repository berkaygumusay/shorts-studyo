import Foundation
import SwiftUI
import Testing
@testable import ShortsStudyo

@MainActor
struct KitaplikEkraniTestleri {
    @Test func kaynakTaramasi() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/KitaplikEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        for yasak in ["keyboardShortcut", "ColorPicker", "NSOpenPanel", "confirmationDialog",
                      "alert(", "URLSession", "copyItem", "moveItem"] {
            #expect(!kod.contains(yasak), "\(yasak)")
        }
        #expect(kod.components(separatedBy: ".dugme(.birincil").count - 1 <= 2)
        #expect(kod.contains("calar.durdur()"))

        for yerTutucu in kod.components(separatedBy: "prompt: Text(").dropFirst() {
            #expect(yerTutucu.prefix(120).contains("foregroundStyle(Tema.solukGumus)"))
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
