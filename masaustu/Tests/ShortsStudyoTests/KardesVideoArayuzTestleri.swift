import Foundation
import Testing

struct KardesVideoArayuzTestleri {
    private var kaynaklar: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources")
    }

    @Test func karsilastirma_uyarisi_ve_kullanicinin_secimi() throws {
        let kod = try String(contentsOf: kaynaklar.appendingPathComponent("ShortsStudyo/Ekranlar/KonuKarsilastirmaEkrani.swift"),
                             encoding: .utf8)
        #expect(kod.contains("Yalnız birini yükle. Aynı konudan birden çok videoyu yüklemek YouTube'da tekrarlı içerik sayılabilir."))
        for ifade in ["puan", "kazanan", "en iyi"] { #expect(!kod.lowercased().contains(ifade)) }
    }

    @Test func yukleme_uyarisi_onayi_engellemez() throws {
        let kod = try String(contentsOf: kaynaklar.appendingPathComponent("ShortsStudyo/Kabuk/YuklemeOnaySayfasi.swift"),
                             encoding: .utf8)
        #expect(kod.contains(#"Bu konudan \(ad) zaten yüklendi; ikincisini yüklemek tekrarlı içerik sayılabilir."#))
        let onay = try #require(kod.range(of: #"(?s)private var onaylandi: Bool \{.*?var body"#,
                                          options: .regularExpression))
        #expect(!kod[onay].contains("yuklenenKardes"))
    }

    @Test func ek_video_postu_yalniz_birincil_onay_dugmesinde() throws {
        let swiftui = kaynaklar.appendingPathComponent("ShortsStudyo")
        let dosyalar = try #require(FileManager.default.enumerator(at: swiftui, includingPropertiesForKeys: nil))
        var gonderenler: [String] = []
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            let kod = try String(contentsOf: dosya, encoding: .utf8)
            if kod.range(of: #"\bek:\s*true\b"#, options: .regularExpression) != nil {
                gonderenler.append(dosya.lastPathComponent)
            }
        }
        #expect(gonderenler == ["EkVideoOnaySayfasi.swift"])
        let kod = try String(contentsOf: swiftui.appendingPathComponent("Kabuk/EkVideoOnaySayfasi.swift"), encoding: .utf8)
        let dugme = try #require(kod.range(of: #"(?s)Button\("Yeni video aç"\)\s*\{.*?\.dugme\(\.birincil"#,
                                           options: .regularExpression))
        #expect(kod[dugme].contains("ek: true"))
        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains("TextField"))
    }
}
