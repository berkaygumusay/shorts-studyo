import Foundation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

@Suite("Ana sayfa görünüm metinleri")
struct AnaSayfaGorunumTestleri {
    @Test func bas_harfler() {
        #expect(AnaMetin.basHarfler("RDR2") == "RD")
        #expect(AnaMetin.basHarfler("GTA 6") == "G6")
        #expect(AnaMetin.basHarfler("Elden Ring") == "ER")
        #expect(AnaMetin.basHarfler("The Legend of Zelda") == "LZ")
        #expect(AnaMetin.basHarfler("  ") == "?")
        #expect(AnaMetin.basHarfler("ışık") == "IŞ")
    }

    @Test func yas_yazisi() {
        let s = Date(timeIntervalSince1970: 1_800_000_000)
        func f(_ saniye: Double) -> String? { AnaMetin.yas(s.addingTimeInterval(-saniye), simdi: s) }
        #expect(f(10) == "az önce")
        #expect(f(5 * 60) == "5 dakika önce")
        #expect(f(2 * 3600 + 5) == "2 saat önce")
        #expect(f(30 * 3600) == "dün")
        #expect(f(3 * 86400) == "3 gün önce")
        #expect(AnaMetin.yas(nil, simdi: s) == nil)
        #expect(AnaMetin.yas(s.addingTimeInterval(500), simdi: s) != nil)   // gelecek tarih: kaybolmaz
    }

    @Test func afis_sayisi_ve_genisligi() {
        let a = AnaMetin.afisler(genislik: 704, enAz: 128, aralik: 16)
        #expect(a.adet == 5 && a.en == 128)
        let b = AnaMetin.afisler(genislik: 1280, enAz: 128, aralik: 16)
        #expect(b.adet >= 8)
        #expect(CGFloat(b.adet) * b.en + CGFloat(b.adet - 1) * 16 <= 1280)
        #expect(AnaMetin.afisler(genislik: 0, enAz: 128, aralik: 16).adet == 2)
    }

    @Test func bekleyen_eylem_ve_suren_adlari() {
        let b = kenarBolumleri(durum: OnizlemeVerileri.anaDurum(senaryo: "ana"), paketler: [])
        let eylemler = Set(b.bekleyen.map(AnaMetin.bekleyenEylemi))
        #expect(eylemler == ["Konu seç", "Türü seç", "Metni oku"])
        let calisan = b.suren.first { $0.kayitIsareti == .suruyor }
        #expect(calisan.map { AnaMetin.surenAdi($0, ilerleme: nil) } == "Render")
        let sirada = b.suren.filter { $0.kayitIsareti == .sirada }.map(AnaMetin.sirada)
        #expect(sirada == ["1. sırada", "2. sırada"])
        let hata = b.tamamlanmayan.map(AnaMetin.tamamlanmayan)
        #expect(hata.contains("Hata") && hata.contains("Durduruldu"))
        #expect(!hata.contains { $0.contains("·") })
    }

    @Test func satir_metinlerinde_zincir_yok() {
        let b = kenarBolumleri(durum: OnizlemeVerileri.anaDurum(senaryo: "ana"), paketler: [])
        for k in b.bekleyen + b.tamamlanmayan {
            #expect(!AnaMetin.bekleyenEylemi(k).contains("·"))
            #expect(!AnaMetin.tamamlanmayan(k).contains("·"))
        }
    }
}
