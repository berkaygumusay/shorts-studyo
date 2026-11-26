import Foundation
import Testing

struct ErisilebilirlikTestleri {
    @Test func kabukOdakKapsami() throws {
        let kod = try kaynakKodu("Kabuk/AnaPencere.swift")
        #expect(kod.contains("focusScope"))
        #expect(kod.contains("resetFocus"))
    }

    @Test func kilitPerdesiDuyurusu() throws {
        let kod = try kaynakKodu("Kabuk/KilitPerdesi.swift")
        #expect(kod.contains("accessibilityHidden(true)"))
        #expect(kod.contains("Announcement(\"Sunucu kilitli\")"))
    }

    @Test func hataKutusuDuyurusu() throws {
        let kod = try kaynakKodu("Tasarim/Kutular.swift")
        #expect(kod.contains("Announcement"))
    }

    @Test func tehlikeDugmesiYaziRengi() throws {
        let kod = try kaynakKodu("Tasarim/DugmeStili.swift")
        let satir = try #require(kod.split(separator: "\n").first { $0.contains("case .tehlike:") })
        #expect(satir.contains("h.hover"))
        #expect(satir.contains("Tema.hataMetin"))
    }

    @Test func acilirBolumHareketTercihi() throws {
        let kod = try kaynakKodu("Ekranlar/Parcalar.swift")
        #expect(kod.contains("accessibilityReduceMotion"))
    }

    @Test func galeriVeAyarlarMetinleriVerbatim() throws {
        for dosya in ["Ekranlar/GaleriEkrani.swift", "Ekranlar/AyarlarEkrani.swift"] {
            let kod = try kaynakKodu(dosya)
            #expect(!kod.contains("Text(\""), "\(dosya)")
        }
    }

    private func kaynakKodu(_ dosya: String) throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/\(dosya)")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }
}
