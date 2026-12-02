import Foundation
import Testing
@testable import StudyoCekirdek

struct GaleriTestleri {
    @Test func sutunSayisiOluklariHesaplarVeDordunAltinaInmez() {
        let ornekler: [(genislik: CGFloat, kart: CGFloat, oluk: CGFloat, beklenen: Int)] = [
            (0, 168, 16, 4),
            (600, 168, 16, 4),
            (903, 168, 16, 4),
            (904, 168, 16, 5),
            (1_088, 168, 16, 6),
            (1_000, 200, 0, 5),
        ]
        for ornek in ornekler {
            #expect(galeriSutunSayisi(genislik: ornek.genislik, enAzKart: ornek.kart, oluk: ornek.oluk) == ornek.beklenen)
        }
    }

    private func oge(_ rota: Rota, _ baslik: String, oyun: String? = nil, altBilgi: String = "",
                     tarih: Date? = nil, uygulamaninMi: Bool = true) -> GaleriOgesi {
        GaleriOgesi(rota: rota, baslik: baslik, oyun: oyun, altBilgi: altBilgi,
                    tarih: tarih, kare: nil, uygulamaninMi: uygulamaninMi)
    }

    @Test func yalniz_video_bolumunden_is_ve_paket() throws {
        let biten = isOzetiOrnegi(ad: "bit", durum: .bitti, asama: .bitti)
        let bekleyen = isOzetiOrnegi(ad: "bek", durum: .bekliyor, asama: .metinOnayi)
        let suren = isOzetiOrnegi(ad: "sur", durum: .calisiyor)
        let paket = PaketOzeti(kimlik: "2026-11-21-eski", ad: "Eski video", tarih: "2026-11-21")
        let bolumler = kenarBolumleri(durum: durumOrnegi(isler: [biten, bekleyen, suren]), paketler: [paket, paket])
        #expect(bolumler.bekleyen.count == 1 && bolumler.suren.count == 1)

        let ogeler = galeriOgeleri(bolumler)
        #expect(ogeler.map(\.id) == [.isKaydi(biten.ad), .paket(paket.kimlik)])
        #expect(ogeler.map(\.rota) == ogeler.map(\.id))
        #expect(ogeler.map(\.uygulamaninMi) == [true, false])
        #expect(ogeler.map(\.oyun) == [biten.oyun.ad, nil])
        #expect(ogeler.map(\.baslik) == bolumler.videolar.map(\.ad))
        #expect(ogeler.map(\.altBilgi) == bolumler.videolar.map(\.durum))
        #expect(ogeler.map(\.tarih) == bolumler.videolar.map(\.zaman))
        #expect(ogeler.map(\.kare) == bolumler.videolar.map(\.kare))

        var kisaAdli = bolumler
        let isSatiri = try #require(kisaAdli.videolar.first)
        kisaAdli.videolar[0].oyunTamAd = nil
        #expect(galeriOgeleri(kisaAdli).first?.oyun == isSatiri.oyunAdi)
    }

    @Test func sorgu_turkce_harf_aksan_ve_kenar_bosluklarina_duyarsiz() {
        let baslik = oge(.isKaydi("a"), "GİZEM")
        let oyun = oge(.isKaydi("b"), "Klip", oyun: "ÇÖL")
        let durum = oge(.paket("c"), "Video", altBilgi: "SÜRÜM", uygulamaninMi: false)
        let ogeler = [baslik, oyun, durum]

        #expect(galeriListesi(ogeler, sorgu: " \ngizem ", oyun: nil, kaynak: .hepsi, siralama: .yeni) == [baslik])
        #expect(galeriListesi(ogeler, sorgu: "col", oyun: nil, kaynak: .hepsi, siralama: .yeni) == [oyun])
        #expect(galeriListesi(ogeler, sorgu: "surum", oyun: nil, kaynak: .hepsi, siralama: .yeni) == [durum])
        #expect(galeriListesi(ogeler, sorgu: " \n\t", oyun: nil, kaynak: .hepsi, siralama: .yeni) == ogeler)
    }

    @Test func sorgu_noktali_ve_noktasiz_iyi_esitler() {
        let gizem = oge(.isKaydi("a"), "GİZEM")
        let istanbul = oge(.isKaydi("b"), "Istanbul")
        let ogeler = [gizem, istanbul]

        #expect(galeriListesi(ogeler, sorgu: "gızem", oyun: nil, kaynak: .hepsi, siralama: .yeni) == [gizem])
        #expect(galeriListesi(ogeler, sorgu: "istanbul", oyun: nil, kaynak: .hepsi, siralama: .yeni) == [istanbul])
    }

    @Test func oyun_ve_kaynak_suzgecleri_birlikte_uygulanir() {
        let ilk = oge(.isKaydi("a"), "A", oyun: "GTA 6")
        let ikinci = oge(.isKaydi("b"), "B", oyun: "RDR2")
        let eski = oge(.paket("c"), "C", oyun: "GTA 6", uygulamaninMi: false)
        let ogeler = [ilk, ikinci, eski]

        #expect(galeriListesi(ogeler, sorgu: "", oyun: "GTA 6", kaynak: .hepsi, siralama: .yeni) == [ilk, eski])
        #expect(galeriListesi(ogeler, sorgu: "", oyun: "gta 6", kaynak: .hepsi, siralama: .yeni).isEmpty)
        #expect(galeriListesi(ogeler, sorgu: "", oyun: nil, kaynak: .uygulama, siralama: .yeni) == [ilk, ikinci])
        #expect(galeriListesi(ogeler, sorgu: "", oyun: "GTA 6", kaynak: .onceki, siralama: .yeni) == [eski])
        #expect(galeriListesi(ogeler, sorgu: "zzz", oyun: "GTA 6", kaynak: .onceki, siralama: .yeni).isEmpty)
        #expect(galeriListesi(ogeler, sorgu: "C", oyun: "GTA 6", kaynak: .onceki, siralama: .yeni) == [eski])
    }

    @Test func siralamalar_kararli_ve_tarih_siralamalarinda_tarihsizler_sonda() {
        let eski = Date(timeIntervalSince1970: 100)
        let yeni = Date(timeIntervalSince1970: 200)
        let a = oge(.isKaydi("a"), "Video 10", tarih: eski)
        let b = oge(.isKaydi("b"), "Video 2", tarih: yeni)
        let c = oge(.isKaydi("c"), "Video 2", tarih: eski)
        let d = oge(.isKaydi("d"), "Video 1")
        let e = oge(.isKaydi("e"), "Video 3")
        let ogeler = [d, a, b, c, e]

        #expect(galeriListesi(ogeler, sorgu: "", oyun: nil, kaynak: .hepsi, siralama: .yeni) == [b, a, c, d, e])
        #expect(galeriListesi(ogeler, sorgu: "", oyun: nil, kaynak: .hepsi, siralama: .eski) == [a, c, b, d, e])
        #expect(galeriListesi(ogeler, sorgu: "", oyun: nil, kaynak: .hepsi, siralama: .ad) == [d, b, c, e, a])
    }

    @Test func oyun_adlari_alfabetik_ve_tekil() {
        let ogeler = [
            oge(.isKaydi("a"), "A", oyun: "RDR2"),
            oge(.isKaydi("b"), "B", oyun: "GTA 6"),
            oge(.isKaydi("c"), "C", oyun: "RDR2"),
            oge(.paket("d"), "D", uygulamaninMi: false),
        ]
        #expect(galeriOyunlari(ogeler) == ["GTA 6", "RDR2"])
    }

    @Test func karsilastirma_secimi_sinir_cikarma_ve_esitleme() {
        var secim = KarsilastirmaSecimi()
        let a = Rota.isKaydi("a")
        let b = Rota.isKaydi("b")
        let c = Rota.paket("c")
        let d = Rota.paket("d")
        #expect(KarsilastirmaSecimi.enCok == 3)
        #expect(!secim.karsilastirilabilir)
        let ilkEklendi = secim.degistir(a)
        #expect(ilkEklendi)
        #expect(!secim.karsilastirilabilir)
        let ikinciEklendi = secim.degistir(b)
        #expect(ikinciEklendi)
        #expect(secim.karsilastirilabilir)
        let ucuncuEklendi = secim.degistir(c)
        let doluykenEklendi = secim.degistir(d)
        #expect(ucuncuEklendi && !doluykenEklendi)
        #expect(secim.secili == [a, b, c])
        let cikarildi = secim.degistir(b)
        #expect(cikarildi)
        #expect(secim.secili == [a, c])
        let bosalincaEklendi = secim.degistir(d)
        #expect(bosalincaEklendi)
        secim.esitle(gecerli: [d, c])
        #expect(secim.secili == [c, d] && secim.karsilastirilabilir)
        secim.esitle(gecerli: [d])
        #expect(!secim.karsilastirilabilir)
        secim.temizle()
        #expect(secim.secili.isEmpty)
    }
}
