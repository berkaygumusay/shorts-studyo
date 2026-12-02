import Foundation
import Testing

struct UretimEkraniTestleri {
    private func uretimKaynagi() throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/UretimEkrani.swift")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }

    @Test func kaynakTaramasiKapiKurallariVeSureYasamDongusu() throws {
        let kod = try uretimKaynagi()
        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains("defaultAction"))
        #expect(kod.components(separatedBy: "o.durdur()").count == 2)
        let bas = try #require(kod.range(of: "private func hataSahnesi(")?.lowerBound)
        let son = try #require(kod.range(of: "private func sahne(")?.lowerBound)
        let normal = String(kod[..<bas]) + String(kod[son...])
        #expect(normal.components(separatedBy: "o.surdur()").count == 2)
        #expect(normal.components(separatedBy: "o.yeniKesif()").count == 2)
        #expect(!normal.contains(".dugme(.birincil"))
        #expect(kod.contains("sureler.baslat()"))
        #expect(kod.contains("sureler.durdur()"))
    }

    @Test func kaynakTaramasiGunlukCekmecede() throws {
        let kod = try uretimKaynagi()
        #expect(kod.contains("DisclosureGroup(isExpanded: acik)"))
        #expect(kod.contains("var gunlukAcik = false"))
        #expect(kod.contains("acik: $gunlukAcik"))
        #expect(kod.contains("var hataGunluguAcik = false"))
        #expect(kod.contains("acik: $hataGunluguAcik"))
        #expect(kod.components(separatedBy: "hataGunluguAcik = true").count == 2)
        #expect(kod.components(separatedBy: "OlayGunlugu(").count == 2)
    }

    @Test func kaynakTaramasiDusulenMaddeSimgesiOpakKirmizi() throws {
        let kod = try uretimKaynagi()
        let simge = try #require(kod.range(of: #"Image(systemName: "xmark.circle.fill")"#))
        let gorunum = kod[simge.upperBound...].prefix(while: { $0 != "}" })
        #expect(gorunum.contains(".foregroundStyle(Tema.hata)"))
        #expect(!gorunum.contains(".opacity("))
    }

    @Test func hataEylemleriMevcutOturumCagrilariylaSinirli() throws {
        let kod = try uretimKaynagi()
        for yasak in ["URLSession", "URLRequest", "Istemci", "api.", "/api/", "POST",
                      "metinOnayla", "konuSec", "cekimYeniden", "confirmationDialog(", ".alert(", ".sheet("] {
            #expect(!kod.contains(yasak), "\(yasak)")
        }
        let bas = try #require(kod.range(of: "private func hataSahnesi(")?.lowerBound)
        let son = try #require(kod.range(of: "private func sahne(")?.lowerBound)
        let hataKodu = String(kod[bas..<son])
        let desen = try NSRegularExpression(pattern: #"\bo\.(\w+)\s*\("#)
        let cagrilar = desen.matches(in: hataKodu, range: NSRange(hataKodu.startIndex..<hataKodu.endIndex, in: hataKodu)).compactMap {
            Range($0.range(at: 1), in: hataKodu).map { String(hataKodu[$0]) }
        }
        #expect(Set(cagrilar) == ["raporuAc", "yeniKesif"])
        #expect(hataKodu.contains("o.surdurEtkin, surdurTiklandi"))
        #expect(hataKodu.contains(".birincil"))
    }

    @Test func ucretli_surdur_cagrisi_yalniz_onay_sayfasinin_birincil_eyleminde() throws {
        let kod = try uretimKaynagi()
        let dugme = try #require(kod.range(of: #"birincil: "Onayla ve sürdür""#))
        let eylem = try #require(kod.range(of: "onayla: { o.surdur(metinSha: onay.metinSha) }"))
        let sayfa = try #require(kod.range(of: "AnimasyonOnaySayfasi("))
        #expect(sayfa.lowerBound < dugme.lowerBound && dugme.lowerBound < eylem.lowerBound)

        let kaynaklar = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynaklar, includingPropertiesForKeys: nil))
        let desen = try NSRegularExpression(pattern: #"\.surdur\s*\(\s*metinSha\s*:"#)
        var cagrilar: [String] = []
        for case let yol as URL in dosyalar where yol.pathExtension == "swift" {
            let kaynak = try String(contentsOf: yol, encoding: .utf8)
            let sayi = desen.numberOfMatches(in: kaynak, range: NSRange(kaynak.startIndex..<kaynak.endIndex, in: kaynak))
            cagrilar.append(contentsOf: Array(repeating: yol.lastPathComponent, count: sayi))
        }
        #expect(cagrilar == ["UretimEkrani.swift"])
    }
}
