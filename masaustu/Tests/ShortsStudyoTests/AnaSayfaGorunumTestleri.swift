import Foundation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

@Suite("Ana sayfa görünüm metinleri")
struct AnaSayfaGorunumTestleri {
    @Test func harfRozetininTekGorunumuOyunKaresi() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources")
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynak, includingPropertiesForKeys: nil))
        var kullanildigiDosyalar: [String] = []
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            let kod = try String(contentsOf: dosya, encoding: .utf8)
            for satir in kod.split(separator: "\n") where satir.contains("kutuYazisi(") && !satir.contains("func kutuYazisi(") {
                kullanildigiDosyalar.append(dosya.lastPathComponent)
            }
        }
        #expect(kullanildigiDosyalar == ["OyunKaresi.swift"])
    }

    @Test func bas_harfler_ve_kutu_yazisi() {
        #expect(AnaMetin.basHarfler("RDR2") == "RD")
        #expect(AnaMetin.basHarfler("GTA 6") == "G6")
        #expect(AnaMetin.basHarfler("Elden Ring") == "ER")
        #expect(AnaMetin.basHarfler("The Legend of Zelda") == "LZ")
        #expect(AnaMetin.basHarfler("  ") == "?")
        #expect(AnaMetin.kutuYazisi("TotK") == "TotK")
        #expect(AnaMetin.kutuYazisi("RDR2") == "RDR2")
        #expect(AnaMetin.kutuYazisi("The Legend of Zelda: Tears of the Kingdom") == "LZ")
        #expect(AnaMetin.kutuYazisi(" ") == "?")
    }

    /// Yaş takvim gününe göre: saat verilerek (UTC takvimi) gece yarısı sınırları.
    @Test func yas_takvim_gunuyle() {
        var t = Calendar(identifier: .gregorian)
        t.timeZone = TimeZone(identifier: "UTC")!
        func an(_ g: Int, _ s: Int, _ d: Int = 0) -> Date { t.date(from: DateComponents(year: 2026, month: 11, day: g, hour: s, minute: d))! }
        let simdi = an(26, 0, 30)   // 26 Kasım 00:30
        #expect(AnaMetin.yas(an(26, 0, 10), simdi: simdi, takvim: t) == "20 dakika önce")
        #expect(AnaMetin.yas(an(26, 0, 30).addingTimeInterval(-10), simdi: simdi, takvim: t) == "az önce")
        #expect(AnaMetin.yas(an(25, 23, 50), simdi: simdi, takvim: t) == "dün")        // 40 dk önce ama takvim günü dün
        #expect(AnaMetin.yas(an(25, 1), simdi: simdi, takvim: t) == "dün")
        #expect(AnaMetin.yas(an(24, 23), simdi: simdi, takvim: t) == "2 gün önce")
        #expect(AnaMetin.yas(an(20, 12), simdi: simdi, takvim: t) == "6 gün önce")
        #expect(AnaMetin.yas(an(19, 12), simdi: simdi, takvim: t) == "19 Kasım")
        #expect(AnaMetin.yas(an(26, 0, 0), simdi: an(26, 14), takvim: t) == "14 saat önce")
        #expect(AnaMetin.yas(nil, simdi: simdi, takvim: t) == nil)
        #expect(AnaMetin.yas(simdi.addingTimeInterval(500), simdi: simdi, takvim: t) != nil)   // gelecek tarih kaybolmaz
    }

    @Test func afis_sayisi_ve_genisligi() {
        let a = AnaMetin.afisler(genislik: 704, adet: 12, enAz: 128, enCok: 200, aralik: 16)
        #expect(a.sigan == 5 && a.en == 128)
        let b = AnaMetin.afisler(genislik: 1280, adet: 12, enAz: 128, enCok: 200, aralik: 16)
        #expect(b.sigan >= 8 && b.en >= 128 && b.en <= 200)
        #expect(CGFloat(b.sigan) * b.en + CGFloat(b.sigan - 1) * 16 <= 1280)
        #expect(AnaMetin.afisler(genislik: 1280, adet: 2, enAz: 128, enCok: 200, aralik: 16).en == 200)   // az video: 200'e dek genişler
        #expect(AnaMetin.afisler(genislik: 0, adet: 3, enAz: 128, enCok: 200, aralik: 16).sigan == 2)
    }

    @Test func sutunlar_oksuz_kart_birakmaz() {
        #expect(AnaMetin.sutunlar(adet: 3, genislik: 577, enAz: 240, aralik: 16) == 1)
        #expect(AnaMetin.sutunlar(adet: 3, genislik: 1000, enAz: 240, aralik: 16) == 3)
        #expect(AnaMetin.sutunlar(adet: 2, genislik: 577, enAz: 240, aralik: 16) == 2)
        #expect(AnaMetin.sutunlar(adet: 4, genislik: 577, enAz: 240, aralik: 16) == 2)
        #expect(AnaMetin.sutunlar(adet: 4, genislik: 1000, enAz: 240, aralik: 16) == 2)
        #expect(AnaMetin.sutunlar(adet: 4, genislik: 1100, enAz: 240, aralik: 16) == 4)
        #expect(AnaMetin.sutunlar(adet: 1, genislik: 1000, enAz: 240, aralik: 16) == 1)
        for adet in 1...4 { for g in stride(from: 200.0, through: 1300.0, by: 50) {
            let c = AnaMetin.sutunlar(adet: adet, genislik: CGFloat(g), enAz: 240, aralik: 16)
            #expect(adet % c == 0)   // son satır dolu
        } }
    }

    @Test func izgara_genisligi_12_sutun() {
        let toplam: CGFloat = 1000
        let a = AnaMetin.izgaraGenisligi(7, toplam: toplam, oluk: 16), b = AnaMetin.izgaraGenisligi(5, toplam: toplam, oluk: 16)
        #expect(a + 16 + b <= toplam && toplam - (a + 16 + b) < 2)
        #expect(a > b)
        #expect(AnaMetin.izgaraGenisligi(12, toplam: toplam, oluk: 16) == toplam)
    }

    @Test func bekleyen_eylem_ve_suren_adlari() {
        let b = kenarBolumleri(durum: OnizlemeVerileri.anaDurum(senaryo: "ana"), paketler: [])
        #expect(Set(b.bekleyen.map(AnaMetin.bekleyenEylemi)) == ["Konu seç", "Türü seç", "Metni oku"])
        let calisan = b.suren.first { $0.kayitIsareti == .suruyor }
        #expect(calisan.map { AnaMetin.surenAdi($0, ilerleme: nil) } == "Render")
        let sirada = b.suren.filter { $0.kayitIsareti == .sirada }
        #expect(sirada.map(AnaMetin.sirada) == ["1. sırada", "2. sırada"])
        #expect(sirada.map(\.sira) == [1, 2])
        let hata = b.tamamlanmayan.map(AnaMetin.tamamlanmayan)
        #expect(hata.contains("Hata") && hata.contains("Durduruldu"))
        for k in b.bekleyen + b.tamamlanmayan { #expect(!AnaMetin.bekleyenEylemi(k).contains("·") && !AnaMetin.tamamlanmayan(k).contains("·")) }
    }

    @Test func kapali_nedenleri_birlikte_yazilir() {
        #expect(AnaMetin.kapaliNedenleri(kilitli: false, diskAz: false, diskGb: 40, ulasilamiyor: false).isEmpty)
        #expect(AnaMetin.kapaliNedenleri(kilitli: false, diskAz: true, diskGb: 1.2, ulasilamiyor: false).first?.contains("1,2 GB") == true)
        let hepsi = AnaMetin.kapaliNedenleri(kilitli: true, diskAz: true, diskGb: 1, ulasilamiyor: false)
        #expect(hepsi.count == 2 && hepsi[0].contains("Kilit") && hepsi[1].contains("Diskte"))   // kilit + disk: ikisi de yazılır
        #expect(AnaMetin.kapaliNedenleri(kilitli: false, diskAz: false, diskGb: nil, ulasilamiyor: true).first?.contains("ulaşılamıyor") == true)
    }

    @Test func afis_yuksekligi_kisa_ekranda_kirpilir() {
        // 1280x820: gövde 768, afiş 129 genişlik: doğal 229 yerine ~207
        let kisa = AnaMetin.afisYuksekligi(en: 129, govdeYuksekligi: 768)
        #expect(kisa < 229 && kisa >= 129 * Tema.Boy.afisKirpma - 1)
        #expect(AnaMetin.afisYuksekligi(en: 129, govdeYuksekligi: 1048) == 229)       // uzun ekranda 9:16
        #expect(AnaMetin.afisYuksekligi(en: 169, govdeYuksekligi: 768) >= (169 * Tema.Boy.afisKirpma - 1))   // geniş afişte hafif kırpma
    }
}

@MainActor
@Suite("Kahraman")
struct KahramanTestleri {
    final class Sayac { var aramalar: [String] = []; var neden: String? }

    private func kur(_ s: Sayac, etkin: Bool = true) -> KahramanModeli {
        KahramanModeli(nedenler: { s.neden.map { [$0] } ?? [] }, etkin: { _ in etkin }, aramaYap: { s.aramalar.append($0) })
    }

    @Test func cip_yalniz_yazar_aramaz() {
        let s = Sayac(), k = kur(s)
        k.cipSec("Red Dead Redemption 2")
        #expect(k.metin == "Red Dead Redemption 2" && s.aramalar.isEmpty)
        k.ara()
        #expect(s.aramalar == ["Red Dead Redemption 2"])
    }

    @Test func kapaliyken_ne_cip_yazar_ne_arama_gider() {
        let s = Sayac(); s.neden = "Disk az"
        let k = kur(s)
        k.cipSec("Zelda")
        #expect(k.metin.isEmpty && k.kapali)
        k.metin = "Zelda"
        k.ara()
        #expect(s.aramalar.isEmpty)
        s.neden = nil
        k.ara()
        #expect(s.aramalar == ["Zelda"])
    }

    @Test func bos_metin_ve_kapi_kapaliyken_aramaz() {
        let s = Sayac(), k = kur(s, etkin: false)
        k.metin = "GTA 6"
        k.ara()
        #expect(s.aramalar.isEmpty)
    }
}

@MainActor
@Suite("Kare önbelleği ve kahraman kutusu")
struct KareOnbellegiTestleri {
    @Test func ayni_kare_bir_kez_cozulur_ve_cozulemeyen_de_hatirlanir() {
        let o = KareOnbellegi()
        #expect(o.al(.isKaydi("a")) == nil)                       // henüz çözülmedi
        o.koy(nil, .isKaydi("a"))
        #expect(o.al(.isKaydi("a")) != nil && o.al(.isKaydi("a"))! == nil)   // çözülemedi: yeniden çözülmez
        #expect(o.al(.paket("a")) == nil)                         // farklı tür farklı anahtar
    }
}
