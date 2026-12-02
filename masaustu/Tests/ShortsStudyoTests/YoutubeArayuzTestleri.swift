import Foundation
import Testing
@testable import ShortsStudyo

struct YoutubeArayuzTestleri {
    @Test func gizliYuklemeYalnizAdOnaySayfasindanBaslar() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynak, includingPropertiesForKeys: nil))
        var baslatanlar: [String] = []
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            let metin = try String(contentsOf: dosya, encoding: .utf8)
            #expect(!metin.contains("privacyStatus"))
            #expect(!metin.contains("\"public\""))
            #expect(!metin.contains("\"unlisted\""))
            #expect(!metin.contains("Picker(\"Görünürlük"))
            if metin.contains(".yukle(onay:") { baslatanlar.append(dosya.lastPathComponent) }
            if ["YuklemeOnaySayfasi.swift", "YayinYoutubeBolumu.swift"].contains(dosya.lastPathComponent) {
                #expect(!metin.contains("keyboardShortcut"))
            }
        }
        #expect(baslatanlar == ["YuklemeOnaySayfasi.swift"])
        let ayarlar = try String(contentsOf: kaynak.appendingPathComponent("Ekranlar/AyarlarEkrani.swift"), encoding: .utf8)
        let bitti = try String(contentsOf: kaynak.appendingPathComponent("Ekranlar/BittiEkrani.swift"), encoding: .utf8)
        #expect(ayarlar.contains("yetenek(\"uygulamadan_yukle\")"))
        #expect(bitti.contains("yetenek(\"uygulamadan_yukle\")"))
    }

    @Test func vazgecSunucuIptaliniBaslatir() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources")
        let sayfa = try String(contentsOf: kaynak.appendingPathComponent("ShortsStudyo/Ekranlar/YoutubeAyarSayfasi.swift"), encoding: .utf8)
        let oturum = try String(contentsOf: kaynak.appendingPathComponent("StudyoCekirdek/YoutubeAyarOturumu.swift"), encoding: .utf8)
        #expect(sayfa.contains(#"Button("Vazgeç") { oturum.vazgec() }"#))
        let vazgec = try #require(oturum.components(separatedBy: "public func vazgec()").last?.components(separatedBy: "private func yoklamayiDurdur").first)
        #expect(vazgec.contains("api.youtubeBaglaIptal()"))
    }

    @Test(arguments: ["ayarlar-youtube", "ayarlar-youtube-bos", "bitti-yukle", "bitti-yukle-onay",
                      "bitti-yukleniyor", "bitti-yuklendi", "bitti-yukle-hata"])
    func youtubeSenaryolariKayitli(ad: String) {
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }
}
