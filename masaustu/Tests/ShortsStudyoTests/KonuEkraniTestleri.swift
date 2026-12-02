import Foundation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

struct KonuEkraniTestleri {
    @Test func kaynakTaramasiKapi() throws {
        let ekran = try kaynakKodu("KonuKartlariEkrani.swift")
        let kart = try kaynakKodu("KonuKarti.swift")

        for kod in [ekran, kart] {
            #expect(!kod.contains("keyboardShortcut"))
            #expect(!kod.contains("defaultAction"))
            #expect(!kod.contains("onTapGesture(count: 2"))
        }
        #expect(ekran.components(separatedBy: "devamEt()").count == 2)
        #expect(!kart.contains("devamEt()"))
        #expect(ekran.contains("devamDugmesiEtkin("))
        #expect(ekran.components(separatedBy: "\"Bu konuyla devam\"").count == 2)
        #expect(ekran.contains("ayrintiGorunur:"))
    }

    @Test func kartDugmesiDevreDisiDegil() throws {
        let kod = try kaynakKodu("KonuKarti.swift")
        #expect(!kod.contains(".disabled("))
    }

    @Test func devamDugmesiOdakAlmaz() throws {
        let ekran = try kaynakKodu("KonuKartlariEkrani.swift")
        let govde = try #require(ekran.components(separatedBy: "private func devamDugmesi(").dropFirst().first?
            .components(separatedBy: "\n    }\n}").first)
        #expect(govde.contains("\"Bu konuyla devam\""))
        #expect(govde.contains(".focusable(false)"))
    }

    @Test func konuEkraniSubmitIleDevamEtmez() throws {
        for ad in ["KonuKartlariEkrani.swift", "KonuKarti.swift"] {
            let kod = try kaynakKodu(ad)
            #expect(!kod.contains("onSubmit"), "\(ad)")
        }
    }

    private func kaynakKodu(_ ad: String) throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/\(ad)")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }
}
