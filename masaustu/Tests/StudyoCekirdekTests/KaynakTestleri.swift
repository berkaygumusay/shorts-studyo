import Foundation
import Testing

/// Kaynak taraması: ajan metni markdown/yerelleştirme anahtarı olarak yorumlanmaz; kalıcı depo yalnız ayar hattında.
@Suite struct KaynakTestleri {
    static let kaynaklar = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("Sources")

    static func dosyalar() throws -> [(ad: String, metin: String)] {
        let sayac = try #require(FileManager.default.enumerator(at: kaynaklar, includingPropertiesForKeys: nil))
        var cikti: [(String, String)] = []
        for case let url as URL in sayac where url.pathExtension == "swift" {
            cikti.append((url.lastPathComponent, try String(contentsOf: url, encoding: .utf8)))
        }
        return cikti
    }

    /// `UserDefaults`'a dokunan dosyalar yalnız ayar hattıdır (StudyoAyarlari + onu taşıyan Ayarlar modeli ve kurucuları).
    /// Belirteç ve çerez bu dosyalara hiç girmez (bkz. `BelirtecSatiriTestleri`, `IstemciTestleri`).
    static let ayarHatti: Set<String> = ["StudyoAyarlari.swift", "Kabuk.swift", "AcilisModeli.swift", "Onizleme.swift"]

    @Test func kaynakta_markdown_yorumu_yok() throws {
        let d = try Self.dosyalar()
        #expect(d.count > 10)
        for (ad, metin) in d {
            #expect(!metin.contains("AttributedString(markdown"), "\(ad): markdown yorumu")
            #expect(!metin.contains("LocalizedStringKey("), "\(ad): LocalizedStringKey")
            let kod = metin.split(separator: "\n", omittingEmptySubsequences: false).filter { !$0.drop(while: { $0 == " " }).hasPrefix("//") }.joined(separator: "\n")
            if kod.contains("UserDefaults") { #expect(Self.ayarHatti.contains(ad), "\(ad): UserDefaults ayar hattı dışında") }
        }
        #expect(d.contains { $0.ad == "StudyoAyarlari.swift" && $0.metin.contains("UserDefaults") })
        #expect(d.contains { $0.ad == "TaslakDeposu.swift" })   // yalnız yorumunda geçer; kod taramasına girmez
    }
}
