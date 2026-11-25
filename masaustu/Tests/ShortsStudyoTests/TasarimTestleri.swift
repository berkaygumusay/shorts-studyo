import AppKit
import SwiftUI
import Testing
@testable import ShortsStudyo

@Suite("Tasarım sistemi")
struct TasarimTestleri {
    private func parlaklik(_ c: Color) -> Double {
        let n = NSColor(c).usingColorSpace(.sRGB)!
        func lin(_ v: CGFloat) -> Double { let x = Double(v); return x <= 0.03928 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4) }
        return 0.2126 * lin(n.redComponent) + 0.7152 * lin(n.greenComponent) + 0.0722 * lin(n.blueComponent)
    }
    private func oran(_ a: Color, _ b: Color) -> Double {
        let (x, y) = (parlaklik(a), parlaklik(b))
        return (max(x, y) + 0.05) / (min(x, y) + 0.05)
    }

    @Test func solukGumusYuzeylerdeOkunur() {
        for yuzey in [Tema.tuval, Tema.yuzey1, Tema.yuzey2, Tema.yuzey3] { #expect(oran(Tema.solukGumus, yuzey) >= 4.5) }
    }

    @Test func birincilDugmeMetniOkunur() {
        #expect(oran(Tema.siyahMetin, Tema.parlak) >= 12)
    }

    @Test func zorlananHalGercekHaldenBagimsizBirlesir() {
        let h = EtkilesimHali(hover: false, basili: true, odak: false, zorla: .hover)
        #expect(h.hover && h.basili && !h.odak)
        #expect(EtkilesimHali(hover: false, basili: false, odak: false, zorla: .odak).odak)
        #expect(EtkilesimHali(hover: false, basili: false, odak: false, zorla: nil) == EtkilesimHali(hover: false, basili: false, odak: false, zorla: nil))
    }

    @Test func kareGorselOranlari() {
        #expect(abs(KareGorsel.Oran.dikey.deger - 9.0 / 16.0) < 1e-9)
        #expect(abs(KareGorsel.Oran.yatay.deger - 16.0 / 9.0) < 1e-9)
    }

    @Test func katalogSenaryosuKayitli() {
        #expect(Onizleme.ekranlar.contains("bilesenler"))
        #expect(Onizleme.ayristir(["bilesenler", "a.png", "--genislik", "1280", "--yukseklik", "1800"])?.yukseklik == 1800)
    }

    @Test func eskiAdlarYeniDegerlereBagli() {
        #expect(Tema.zemin == Tema.tuval && Tema.yuzey == Tema.yuzey1 && Tema.dugmeZemin == Tema.yuzey2)
    }

    @Test func tusVeTehlikeMetniOkunur() {
        #expect(oran(Tema.ortaGumus, Tema.yuzey3) >= 4.5)   // KisayolRozeti
        #expect(oran(Tema.hataMetin, Tema.yuzey1) >= 4.5)   // tehlike basılı
        #expect(oran(Tema.hata, Tema.tuval) >= 4.5)
        #expect(oran(Tema.acik, Tema.yuzeBasili) >= 4.5)    // basılı kart
    }

    @Test func hataBildirimiKaliciVeDuyurusuHataIleBaslar() {
        let h = ToastMesaji(metin: "Kare kaydedilemedi", tur: .hata)
        #expect(h.kalici && h.duyuru == "Hata: Kare kaydedilemedi")
        let b = ToastMesaji(metin: "Kopyalandı", tur: .basari)
        #expect(!b.kalici && b.duyuru == "Kopyalandı")
    }

    @Test func eskiHiyerarsiAdlari() {
        #expect(Tema.ikincil == Tema.ortaGumus && Tema.soluk == Tema.solukGumus && Tema.seciliCerceve == Tema.acik)
    }
}

@Suite("Tasarım sistemi: davranış")
struct TasarimDavranisTestleri {
    @Test func ilerlemeSayisalOlmayanDegerleriTemizler() {
        #expect(IlerlemeCizgisi.temizle(nil) == nil)
        #expect(IlerlemeCizgisi.temizle(.nan) == 0)
        #expect(IlerlemeCizgisi.temizle(.infinity) == 0)
        #expect(IlerlemeCizgisi.temizle(-0.5) == 0)
        #expect(IlerlemeCizgisi.temizle(1.7) == 1)
        #expect(IlerlemeCizgisi.temizle(0.4) == 0.4)
    }

    @Test func kaliciHataBilgiyleEzilmez() {
        let hata = ToastMesaji(metin: "Kaydedilemedi", tur: .hata)
        let bilgi = ToastMesaji(metin: "Kopyalandı", tur: .basari)
        #expect(ToastMesaji.birlestir(mevcut: hata, yeni: bilgi) == hata)
        #expect(ToastMesaji.birlestir(mevcut: hata, yeni: nil) == nil)
        let yeniHata = ToastMesaji(metin: "Kaydedilemedi", tur: .hata)
        #expect(ToastMesaji.birlestir(mevcut: hata, yeni: yeniHata) == yeniHata)
        #expect(ToastMesaji.birlestir(mevcut: bilgi, yeni: hata) == hata)
    }
}

@Suite("Tasarım sistemi: bildirim sırası")
struct ToastDurumuTestleri {
    private let hata = ToastMesaji(metin: "Kare kaydedilemedi", tur: .hata)
    private let bilgi = ToastMesaji(metin: "Kopyalandı", tur: .basari)

    @Test func hataGorunurkenBilgiHicGorunmezSiraya() {
        var d = ToastDurumu()
        d.gir(hata)
        #expect(d.gorunen == hata && d.sirada == nil)
        d.gir(bilgi)
        #expect(d.gorunen == hata)   // bir an bile bilgiye dönmez
        #expect(d.sirada == bilgi)
        d.gir(hata)                  // aynı hata yeniden bağlanınca da sabit
        #expect(d.gorunen == hata && d.sirada == bilgi)
    }

    @Test func hataKapaninca_siradakiBilgiGorunur() {
        var d = ToastDurumu()
        d.gir(hata); d.gir(bilgi)
        d.kapat()
        #expect(d.gorunen == bilgi && d.sirada == nil)
        d.kapat()
        #expect(d.gorunen == nil)
    }

    @Test func siradaEnYeniBilgiKalir() {
        var d = ToastDurumu()
        let ikinci = ToastMesaji(metin: "Yolu kopyalandı", tur: .bilgi)
        d.gir(hata); d.gir(bilgi); d.gir(ikinci)
        #expect(d.sirada == ikinci)
    }

    @Test func yeniHataEskiHatayiEzer_siradaKorunur() {
        var d = ToastDurumu()
        let ikinciHata = ToastMesaji(metin: "Disk dolu", tur: .hata)
        d.gir(hata); d.gir(bilgi); d.gir(ikinciHata)
        #expect(d.gorunen == ikinciHata && d.sirada == bilgi)
    }

    @Test func bilgiBilgiyiHemenDegistirir_nilHerSeyiTemizler() {
        var d = ToastDurumu()
        let b2 = ToastMesaji(metin: "Başka", tur: .bilgi)
        d.gir(bilgi); d.gir(b2)
        #expect(d.gorunen == b2 && d.sirada == nil)
        d.gir(hata); d.gir(bilgi); d.gir(nil)
        #expect(d.gorunen == nil && d.sirada == nil)
    }
}
