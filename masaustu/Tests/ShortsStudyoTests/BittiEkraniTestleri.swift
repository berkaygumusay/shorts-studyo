import Foundation
import Testing
@testable import ShortsStudyo

@MainActor
struct BittiEkraniTestleri {
    private func kaynakKodu(_ dosya: String = "BittiEkrani") throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/\(dosya).swift")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }

    @Test func sonKararTopluKopyalarVeYuklemeYoluSunmaz() throws {
        let ekran = try kaynakKodu()
        let kod = try [ekran, kaynakKodu("BittiB4"), kaynakKodu("YayinKararPaneli")].joined(separator: "\n")
        for yasak in ["YouTube'da yayınla", "/yukle", "Yolu kopyala", "SRT'yi kopyala", #""Kopyala""#] {
            #expect(!kod.localizedCaseInsensitiveContains(yasak), "\(yasak)")
        }
        #expect(kod.components(separatedBy: "BittiKopyalamaDugmesi(").count - 1 == 1)
        #expect(kod.contains("Hepsini kopyala"))
        #expect(ekran.contains("Finder'da göster"))
        #expect(!ekran.contains("Paket yolu bilinmiyor"))
        #expect(!ekran.contains("Text(verbatim: o.paket"))
        #expect(ekran.contains("Ayrıntılar"))
        #expect(kod.contains("YouTube'a yüklendi (Gizli)"))
    }

    @Test func kaynakTaramasiSaltOkunurEkran() throws {
        let kod = try kaynakKodu()
        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains("Yükle"))
        #expect(!kod.contains("Paylaş"))
        #expect(!kod.contains("Gönder"))
        #expect(!kod.contains("upload"))
        #expect(!kod.contains("URLSession"))
        #expect(!kod.contains("NSWorkspace.shared.open"))
        #expect(kod.contains("kontrol?.baslat()"))
        #expect(kod.contains("cekimler?.baslat()"))
        #expect(kod.components(separatedBy: ".dugme(.birincil").count == 2)
    }

    @Test func ustEylemlerYatayDuzendenIkiSatiraIner() throws {
        let kod = try kaynakKodu()
        let kalip = #"(?s)ViewThatFits\(in: \.horizontal\) \{.*?\.layoutPriority\(1\)"#
        let aralik = try #require(kod.range(of: kalip, options: .regularExpression))
        let duzenler = String(kod[aralik]).components(separatedBy: "VStack(")
        try #require(duzenler.count == 2)
        #expect(duzenler[0].components(separatedBy: "HStack(").count - 1 == 1)
        #expect(duzenler[0].contains("paketEylemleri") && duzenler[0].contains("incelemeEylemleri"))
        #expect(duzenler[1].contains("HStack(spacing: Tema.Bosluk.s) { paketEylemleri }"))
        #expect(duzenler[1].contains("HStack(spacing: Tema.Bosluk.s) { incelemeEylemleri }"))
    }

    @Test func cekimlerAyrintilardaKendiSecimVeFormunuGosterir() throws {
        let kod = try kaynakKodu()
        for ad in ["private var studyoGovdesi", "private var ustBolum", "private var yanPanel",
                   "private var ayrintilar", "private var paketEylemleri", "YayinKararPaneli("] {
            #expect(kod.contains(ad), "\(ad)")
        }
        let bas = try #require(kod.range(of: "private struct CekimIcerigi: View"))
        let cekimler = String(kod[bas.lowerBound...])
        #expect(cekimler.contains(#"DisclosureGroup("Teknik ayrıntılar")"#))
        #expect(cekimler.contains("teknikAyrintilar("))
        #expect(cekimler.contains(#"Button("Bu çekimi yeniden üret")"#))
        #expect(cekimler.contains("CekimYenidenFormu("))
        #expect(!cekimler.contains(".uret(sira:"))
        #expect(!cekimler.localizedCaseInsensitiveContains("ucretli"))
    }
}
