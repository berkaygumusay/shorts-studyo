import Foundation
import Testing
@testable import ShortsStudyo

struct AnimasyonArayuzTestleri {
    @Test func kapilarYalnizOnaySayfalarindaVeKaynaklarDuzMetin() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynak, includingPropertiesForKeys: nil))
        var kapilar: [String] = []
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            let metin = try String(contentsOf: dosya, encoding: .utf8)
            if [".seriOnayiniGonder()", ".stilOnayiniGonder()", ".metinOnayiniGonder()", ".muzikTekrarOnayiniGonder()"].contains(where: { metin.contains($0) }) {
                kapilar.append(dosya.lastPathComponent)
                #expect(!metin.contains("keyboardShortcut"))
            }
            if dosya.lastPathComponent.hasPrefix("Animasyon") {
                for yasak in ["openURL", "Link(", "NSWorkspace.shared.open(", "LocalizedStringKey(", "before-it-drops", "plak-arkasi", "Easter Egg Lab"] {
                    #expect(!metin.contains(yasak))
                }
            }
        }
        #expect(kapilar == ["AnimasyonOnaySayfalari.swift"])
    }

    @Test(arguments: ["anim-ana", "anim-kapsam", "anim-seri", "anim-seri-onay", "anim-stil", "anim-metin",
                      "anim-metin-ucretsiz", "anim-paket"])
    func senaryolarKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }
}
