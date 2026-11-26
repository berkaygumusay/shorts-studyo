import Foundation
import StudyoCekirdek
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

    @Test func kuyrukEtiketiGosterirVeAcDugmesiIcinRotaIster() throws {
        let kod = try kaynak("KuyrukEkrani")
        #expect(kod.contains("Text(verbatim: oge.baslik ?? oge.ad ?? oge.etiket)"))
        #expect(kod.contains("if let rota = Self.acilacakRota(oge)"))
        #expect(kod.contains("guard let ad = oge.ad else { return nil }"))
    }

    @MainActor
    @Test func kuyrukBakimVeBaslangicTurleriniTurkceGosterir() {
        #expect(KuyrukEkrani.turAdi("bakim") == "Bakım temizliği")
        #expect(KuyrukEkrani.turAdi("baslangic") == "Başlangıç")
    }

    @MainActor
    @Test func kuyrukTaslakVeVaryanttanIsKaydiniAcar() {
        func rota(_ tur: String, _ etiket: String, ad: String? = nil) -> Rota? {
            let oge = KuyrukOgesi(etiket: etiket, tur: tur, ad: ad, baslik: nil, sira: 1, asama: nil, tahminMs: nil)
            return KuyrukEkrani.acilacakRota(oge)
        }
        #expect(rota("taslak", "taslak:is-1", ad: "is-1") == .isKaydi("is-1"))
        #expect(rota("taslak", "taslak:is-1") == nil)
        #expect(rota("taslak", "taslak:is-1", ad: "") == nil)
        #expect(rota("varyant", "varyant:is-1:v-1") == .isKaydi("is-1"))
        #expect(rota("varyant", "varyant:is-1:v-1", ad: "v-1") == .isKaydi("is-1"))
        #expect(rota("varyant", "varyant", ad: "is-2") == .isKaydi("is-2"))
        #expect(rota("varyant", "varyant::v-1") == nil)
        #expect(rota("varyant", "varyant:is-1:") == nil)
        #expect(rota("varyant", "varyant", ad: "") == nil)
        #expect(rota("bakim", "bakim:temizle", ad: "temizle") == nil)
        #expect(rota("baslangic", "baslangic:oksuz-seslendir", ad: "oksuz-seslendir") == nil)
    }

    @Test func onizlemelerKayitli() {
        for ad in ["todolar", "kuyruk", "todolar-bos"] {
            #expect(Onizleme.ekranlar.contains(ad), "\(ad)")
        }
    }
}
