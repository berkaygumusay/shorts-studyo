import Foundation
import Testing
@testable import ShortsStudyo

struct YapilacaklarKuyrukTestleri {
    private func kaynak(_ ekran: String) throws -> String {
        let dosya = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/\(ekran).swift")
        return try String(contentsOf: dosya, encoding: .utf8)
    }

    @Test func kaynakTaramasi() throws {
        let todolar = try kaynak("YapilacaklarEkrani")
        let kuyruk = try kaynak("KuyrukEkrani")

        for (ekran, kod) in [("Yapılacaklar", todolar), ("Kuyruk", kuyruk)] {
            for yasak in ["keyboardShortcut", "confirmationDialog", "alert(", "Timer", "Task.sleep"] {
                #expect(!kod.contains(yasak), "\(ekran): \(yasak)")
            }
        }
        for yasak in ["onayla", "devamEt", "konuSec", "metinOnayla", "durdur(", "iptal("] {
            #expect(!kuyruk.contains(yasak), "\(yasak)")
        }
        #expect(todolar.components(separatedBy: ".dugme(.birincil").count - 1 <= 1)
        #expect(!kuyruk.contains(".dugme(.birincil"))
    }

    @Test func kuyrukAdsizOgeyiEtiketiyleGosterirVeAcmaz() throws {
        let kod = try kaynak("KuyrukEkrani")
        #expect(kod.contains("Text(verbatim: oge.baslik ?? oge.ad ?? oge.etiket)"))
        #expect(kod.contains("if let rota = acilacakRota(oge)"))
        #expect(kod.contains("guard let ad = oge.ad else { return nil }"))
    }

    @Test func onizlemelerKayitli() {
        for ad in ["todolar", "kuyruk", "todolar-bos"] {
            #expect(Onizleme.ekranlar.contains(ad), "\(ad)")
        }
    }
}
