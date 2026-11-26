import Foundation
import Testing

struct AyarlarEkraniTestleri {
    @Test func bakimTemizligiYalnizSatirIciOnaydanSunucuyaGider() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/AyarlarEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("confirmationDialog"))
        #expect(!kod.contains("alert("))
        #expect(!kod.contains("removeItem"))
        #expect(!kod.contains("FileManager"))
        #expect(!kod.contains("FileManager.default.remove"))
        #expect(!kod.contains("POST"))
        #expect(!kod.contains("keyboardShortcut"))
        #expect(kod.contains("bakimOturumu()"))
        #expect(kod.components(separatedBy: "Kalıcı olarak sil").count == 2)
        #expect(kod.components(separatedBy: "temizle(").count == 2)
        #expect(kod.range(of: #"Button\("Kalıcı olarak sil"\)\s*\{[^}]*oturum\.temizle\("#,
                          options: .regularExpression) != nil)
    }
}
