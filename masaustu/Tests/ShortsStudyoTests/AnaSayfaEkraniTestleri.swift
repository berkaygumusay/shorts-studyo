import Foundation
import Testing

struct AnaSayfaEkraniTestleri {
    @Test func tamamlanmayan_bolumu_ana_sayfada_yok() throws {
        let kod = try kaynakKodu("AnaSayfaEkrani.swift")
        #expect(!kod.contains("tamamlanmayanBolumu"))
        #expect(!kod.contains("\"Tamamlanmayan\""))
    }

    @Test func devam_ettir_yalniz_kayda_gider() throws {
        let kod = try kaynakKodu("AnaSayfaSatirlari.swift")
        let desen = #"Button\("Devam ettir"\)\s*\{\s*([^{}]*)\}"#
        let ifade = try NSRegularExpression(pattern: desen)
        let metin = kod as NSString
        let eslesmeler = ifade.matches(in: kod, range: NSRange(location: 0, length: metin.length))
        #expect(!eslesmeler.isEmpty)
        #expect(eslesmeler.count == kod.components(separatedBy: "\"Devam ettir\"").count - 1)
        for eslesme in eslesmeler {
            let eylem = metin.substring(with: eslesme.range(at: 1)).trimmingCharacters(in: .whitespacesAndNewlines)
            #expect(eylem.contains("git("))
            #expect(eylem == "git(kayit.rota)")
            for yasak in ["surdur(", "uret", "onayla"] { #expect(!eylem.contains(yasak)) }
        }
    }

    @Test func satirlar_uretim_ve_silme_istegi_gondermez() throws {
        let kod = try kaynakKodu("AnaSayfaSatirlari.swift")
        for yasak in ["surdur(", "isSil("] { #expect(!kod.contains(yasak)) }
    }

    private func kaynakKodu(_ dosya: String) throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/\(dosya)")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }
}
