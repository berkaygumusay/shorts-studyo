import Foundation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

@MainActor
struct BittiEkraniTestleri {
    private func kaynakKodu(_ dosya: String = "BittiEkrani") throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/\(dosya).swift")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }

    @Test func sonKararTopluKopyalamaVeGizliYuklemeSunar() throws {
        let ekran = try kaynakKodu()
        let kod = try [ekran, kaynakKodu("BittiB4"), kaynakKodu("YayinKararPaneli")].joined(separator: "\n")
        for yasak in ["/yukle", "Yolu kopyala", "SRT'yi kopyala", #""Kopyala""#] {
            #expect(!kod.localizedCaseInsensitiveContains(yasak), "\(yasak)")
        }
        #expect(kod.components(separatedBy: "BittiKopyalamaDugmesi(").count - 1 == 1)
        #expect(kod.contains("Hepsini kopyala"))
        #expect(ekran.contains("Finder'da göster"))
        #expect(!ekran.contains("Paket yolu bilinmiyor"))
        #expect(!ekran.contains("Text(verbatim: o.paket"))
        #expect(ekran.contains("Ayrıntılar"))
        #expect(kod.contains("YouTube'a yüklendi (Gizli)"))
        let youtube = try kaynakKodu("YayinYoutubeBolumu")
        #expect(youtube.contains("YouTube'da yayınla (Gizli)"))
        #expect(youtube.contains("Bağlantıyı kopyala"))
    }

    @Test func sonKararKapagiSunucudakiKayitlaKarsilastirir() {
        let durumlar: [(kayitli: Int?, adaylar: [Int], secilen: Int?, beklenen: Int?)] = [
            (5, [1, 2, 3], 1, 1),
            (2, [1, 2, 3], 2, nil),
            (2, [1, 2, 3], 1, 1),
            (nil, [1, 2, 3], 1, 1),
            (5, [1, 2, 3], nil, nil),
        ]
        for durum in durumlar {
            let ilkKapak = durum.adaylar.first { $0 == durum.kayitli } ?? durum.adaylar.first
            let ilkDegerler = YayinSecimGovdesi(kapak: ilkKapak)
            let degisen = yayinKarariDegisiklikleri(.init(kapak: durum.secilen),
                                                    ilkDegerler: ilkDegerler, kayitliKapak: durum.kayitli)
            #expect(degisen.kapak == durum.beklenen)
        }
    }

    @Test func kaynakTaramasiBitmisEkrandaDogrudanYazimYok() throws {
        let kod = try kaynakKodu()
        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains(".yukle(onay:"))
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

    @Test func cekimSeridiGenislikleriOranSinirVeAlan() {
        let durumlar: [(sureler: [Double], alan: CGFloat, beklenen: [CGFloat])] = [
            ([], 300, []),
            ([1, 2, 3], 312, [50, 100, 150]),
            ([1, 2, 3], 252, [40, 80, 120]),
            ([0.001, 10], 300, [40, 160]),
            ([0.001, 4, 10], 290, [40, 64, 160]),
            ([0.001, 4, 10], 262, [40, 60, 150]),
            ([1, 2, 3], 20, [40, 40, 40]),
            ([.nan, 0, -1], 162, [50, 50, 50]),
        ]
        let aralik: CGFloat = 6
        let enAz: CGFloat = 40
        let enCok: CGFloat = 160
        for durum in durumlar {
            let enler = cekimSeridiGenislikleri(sureler: durum.sureler, alan: durum.alan,
                                                aralik: aralik, enAz: enAz, enCok: enCok)
            #expect(enler.count == durum.beklenen.count)
            for (en, beklenen) in zip(enler, durum.beklenen) {
                #expect(abs(en - beklenen) < 0.001)
                #expect((enAz...enCok).contains(en))
            }
            let araliklar = CGFloat(max(0, enler.count - 1)) * aralik
            #expect(enler.reduce(0, +) + araliklar <= max(durum.alan, CGFloat(enler.count) * enAz + araliklar))
        }
    }
}
