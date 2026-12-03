import SwiftUI
import AppKit
import StudyoCekirdek

/// Tasarım belirteçleri: ham renk ve ölçü yalnız burada yaşar. Uygulama renksizdir; rengi yalnız videonun karesi verir.
enum Tema {
    static func hexRenk(_ s: String?) -> Color? {
        guard let s, renkGecerli(s), let sayi = UInt32(s.dropFirst(), radix: 16) else { return nil }
        return Color(hex: sayi)
    }

    static let stilAltyaziBeyaz = Color(hex: 0xFFFFFF)
    // MARK: Yüzeyler (mavi tonsuz nötr)
    static let tuval = Color(hex: 0x000000)
    static let yuzey1 = Color(hex: 0x0C0C0D)
    static let yuzey2 = Color(hex: 0x151516)
    static let yuzey3 = Color(hex: 0x1F1F21)
    static let cizgi = Color.white.opacity(0.09)
    /// Yükselti: kart zemini yuzey2 (tuval siyah), üstte 1 pt beyaz %14 ışık çizgisi, çevrede %7; gölge yok.
    static let kartZemin = yuzey2
    static let isikCizgisi = Color.white.opacity(0.14)
    /// Kartın çevre çizgisi (üst ışık çizgisi `isikCizgisi`).
    static let kartCizgi = Color.white.opacity(0.07)
    /// Kart içi eylem çağrısı çerçevesi.
    static let cizgiEylem = Color.white.opacity(0.24)
    static let kareKarartma = Color.black.opacity(0.35)
    static let secilemezPerde = Color.black.opacity(0.55)
    static let kareEtiketZemin = Color.black.opacity(0.65)
    static let guvenliAlanZemin = Color.black.opacity(0.45)
    static let cizgiBelirgin = Color.white.opacity(0.16)
    static let cizgiHover = Color.white.opacity(0.28)
    static let cizgiKahraman = Color.white.opacity(0.28)
    static let cizgiKahramanHover = Color.white.opacity(0.5)
    static let yuzeBasili = Color(hex: 0x29292C)
    /// Opak kartın üstüne binen hover tonu.
    static let kartHover = Color.white.opacity(0.06)
    /// Yüzen panel satırı hover tonu: panel yüzeyinden hafif açık, seçili satırdan (yüzey3) koyu.
    static let satirHover = Color.white.opacity(0.035)
    static let filigran = Color.white
    static let filigranOpaklik: Double = 0.06
    static let gumusParlama = Color.white.opacity(0.16)

    // MARK: Gümüş (soluk siyahta ≥ 4,5:1)
    static let parlak = Color(hex: 0xF5F5F6)
    static let acik = Color(hex: 0xD6D6D9)
    static let ortaGumus = Color(hex: 0xA3A3A8)
    static let solukGumus = Color(hex: 0x86868C)
    static let gumusBasili = Color(hex: 0xC4C4C9)
    // Birincil düğme: hafif dikey gümüş geçiş (metal), abartısız.
    static let metal = LinearGradient(colors: [Color(hex: 0xFFFFFF), Color(hex: 0xD2D2D6)], startPoint: .top, endPoint: .bottom)
    static let metalHover = LinearGradient(colors: [Color(hex: 0xF0F0F2), Color(hex: 0xBEBEC3)], startPoint: .top, endPoint: .bottom)
    static let metalParilti = LinearGradient(colors: [Color.white, Color.white.opacity(0)], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.5))
    static let siyahMetin = Color(hex: 0x000000)

    // MARK: Hata (kırmızı yalnız hata, kilit ve uyarı)
    static let hata = Color(hex: 0xE5484D)
    static let hataMetin = Color(hex: 0xF0A3A5)
    static let hataZemin = Color(hex: 0xE5484D).opacity(0.10)
    static let hataCerceve = Color(hex: 0xE5484D).opacity(0.35)

    static let playheadPay = Color.black.opacity(0.55)
    static let anaDenetimZemini = yuzey1.opacity(0.85)
    static let halka = Color(hex: 0xF5F5F6)
    static let halkaSoluk = Color.white.opacity(0.16)
    static let golge = Color(hex: 0x000000)
    static let modalPerde = golge.opacity(0.5)

    // MARK: Eski adlar (F2 ekranları): yeni değerlere takma ad
    static let zemin = tuval
    static let kenar = yuzey1
    static let yuzey = yuzey1
    static let girisZemin = yuzey1
    static let girisCizgi = cizgiBelirgin
    static let dugmeZemin = yuzey2
    static let dugmeCizgi = cizgiBelirgin
    static let ustCizgi = cizgi
    static let gumusAcik = parlak
    static let birincilMetin = siyahMetin
    static let metin = acik
    static let orta = ortaGumus
    static let ikincil = ortaGumus
    static let soluk = solukGumus
    static let seciliCerceve = acik
    static let gumus = acik
    static let yerTutucu = yuzey2

    // MARK: AppKit karşılıkları (pencere zemini, simge, düzenleyici)
    static let zeminNS = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 1)
    static let simgeUstNS = NSColor(srgbRed: 0xF5 / 255, green: 0xF5 / 255, blue: 0xF6 / 255, alpha: 1)
    static let simgeAltNS = NSColor(srgbRed: 0xC4 / 255, green: 0xC4 / 255, blue: 0xC9 / 255, alpha: 1)
    static let simgeZeminNS = NSColor(srgbRed: 0x06 / 255, green: 0x06 / 255, blue: 0x07 / 255, alpha: 1)
    static let metinNS = NSColor(srgbRed: 0xD6 / 255, green: 0xD6 / 255, blue: 0xD9 / 255, alpha: 1)
    static let imlecNS = NSColor(srgbRed: 0xF5 / 255, green: 0xF5 / 255, blue: 0xF6 / 255, alpha: 1)
    static let secimNS = NSColor(srgbRed: 0xA3 / 255, green: 0xA3 / 255, blue: 0xA8 / 255, alpha: 0.35)
    static let vurguZemin = secimNS.withAlphaComponent(0.20)
    static let bilinmiyorVurguZemin = secimNS.withAlphaComponent(0.11)
    static var notYazisiNS: NSFont { .systemFont(ofSize: 13) }
    static var belgeNS: NSFont {
        let taban = NSFont.systemFont(ofSize: 15)
        return taban.fontDescriptor.withDesign(.serif).flatMap { NSFont(descriptor: $0, size: 15) } ?? taban
    }

    // MARK: Yazı: SF Pro (görüntü başlıkları genişletilmiş), belge New York, günlük SF Mono; en küçük 12
    /// Kenar zemininin malzeme üstündeki opaklığı (siyaha yakın kalır).
    static let kenarMalzemeOpakligi = 0.88

    enum Yazi {
        static func stilAltyazi(boyut: Double?, onizlemeEni: CGFloat, agirlik: Font.Weight) -> Font {
            let punto = boyut.map { CGFloat($0) * onizlemeEni / 1080 } ?? 18
            return .system(size: max(1, punto), weight: agirlik)
        }
        /// Eski durum işareti glifi (boyut çağıranın verdiği ölçüdür).
        static func eskiIsaret(_ boyut: CGFloat) -> Font { Font.system(size: boyut) }
        static let goruntu = Font.system(size: 30, weight: .semibold).width(.expanded)
        static let oynat = Font.system(size: 15, weight: .semibold)
        static let kutuAd = Font.system(size: 15, weight: .semibold).width(.expanded)
        static let canliAd = Font.system(size: 22, weight: .semibold)
        static let canliAdim = Font.system(size: 17)
        static let canliSayac = Font.system(size: 17).monospacedDigit()
        static let eylemCagrisi = Font.system(size: 13, weight: .semibold)
        static let baslik1 = Font.system(size: 22, weight: .semibold).width(.expanded)
        static let baslik2 = Font.system(size: 17, weight: .semibold)
        static let govde = Font.system(size: 14)
        static let govdeKalin = Font.system(size: 14, weight: .semibold)
        static let ikincil = Font.system(size: 13)
        static let ikincilKalin = Font.system(size: 13, weight: .semibold)
        static let kucuk = Font.system(size: 12)
        static let ayarSayi = Font.system(size: 17, weight: .semibold).monospacedDigit()
        static let paletSimge = Font.system(size: 17, weight: .medium)
        static let boslukSimgesi = Font.system(size: 24, weight: .thin)
        static let durumSimgesi = Font.system(size: 20, weight: .medium)
        static let durumSimgesiKucuk = Font.system(size: 14, weight: .medium)
        static let isaretX = Font.system(size: 9, weight: .bold)
        static let simge13 = Font.system(size: 13, weight: .medium)
        static let simge14 = Font.system(size: 14)
        static let paletArama = Font.system(size: 17)
        static let kucukKalin = Font.system(size: 12, weight: .medium)
        static let onayIsareti = Font.system(size: 10, weight: .bold)
        static let turSimgesi = Font.system(size: 40, weight: .light)
        static let turFiligrani = Font.system(size: 124, weight: .ultraLight)
        static let kareEnKucukOlcek: CGFloat = 0.6
    }
    static let baslik = Yazi.baslik2
    static let govde = Yazi.ikincil
    static let govdeKalin = Yazi.ikincilKalin
    static let kucuk = Yazi.kucuk
    static let etiket = Font.system(size: 12, weight: .semibold)
    static let kisayol = Yazi.kucuk
    static let belge = Font.system(size: 15, design: .serif)
    static let gunluk = Font.system(.body, design: .monospaced)
    static let gunlukKucuk = Font.system(size: 12, design: .monospaced)
    static let isaret = Font.system(size: 12)

    // MARK: Boşluk, köşe, boy
    enum Bosluk {
        static let xs: CGFloat = 4, s: CGFloat = 8, m: CGFloat = 12, l: CGFloat = 16, xl: CGFloat = 24, xxl: CGFloat = 32
        static let kareYatayPay: CGFloat = 6
    }
    enum Kose {
        static let kontrol: CGFloat = 8, kart: CGFloat = 12, kahraman: CGFloat = 16, kare: CGFloat = 8, tus: CGFloat = 5
        static let aramaOrta: CGFloat = 10, aramaKucuk: CGFloat = 9, icOrta: CGFloat = 5
        static let bakimCubuk: CGFloat = 4
    }
    enum Boy {
        static let kitaplikStilEn: CGFloat = 220, kitaplikPaletRengi: CGFloat = 14
        static let kitaplikVurguOrnegi: CGFloat = 22, kitaplikNotYuk: CGFloat = 80
        static let kitaplikAltyaziGolgesi: CGFloat = 1
        static let kitaplikSutunEnAz = 3
        static let kitaplikKareCozunurlugu: CGFloat = 960, kitaplikKareBulanikligi: CGFloat = 6
        static let muzikDalgaBoy: CGFloat = 36, muzikDalgaCizgi: CGFloat = 1, muzikDalgaCubukOrani: CGFloat = 0.6
        static let muzikBirakmaBoy: CGFloat = 280
        static let ayarlarEn: CGFloat = 720, ayarlarPortEn: CGFloat = 120, ayarlarSeciciEn: CGFloat = 220
        static let ayarlarEtiketEn: CGFloat = 156, ayarlarSekmeEn: CGFloat = 76
        static let ayarlarBakimEnCokBoy: CGFloat = 700
        static let ayarlarOnizlemeBoy: CGFloat = 432, ayarlarAyrintiliOnizlemeBoy: CGFloat = 520
        static let ayarlarBakimOnizlemeBoy: CGFloat = 490, ayarlarTemizleOnizlemeBoy: CGFloat = 660
        static let bakimCubuk: CGFloat = 8, bakimCubukAralik: CGFloat = 1, bakimIsaret: CGFloat = 8
        static let dugmeBuyuk: CGFloat = 44, dugmeOrta: CGFloat = 34, dugmeKucuk: CGFloat = 28
        static let aramaKahraman: CGFloat = 60, aramaOrta: CGFloat = 40, aramaKucuk: CGFloat = 32
        static let rozet: CGFloat = 22, cip: CGFloat = 28, segment: CGFloat = 28
        static let aramaPayKahraman: CGFloat = 8, aramaPayOrta: CGFloat = 5, aramaPayKucuk: CGFloat = 4
        static let ilerlemeCubuk: CGFloat = 3, ilerlemePlayheadYuk: CGFloat = 11, ilerlemeAralik: CGFloat = 2
        static let kareSimge: CGFloat = 20, bosSimge: CGFloat = 28, bosMetinEn: CGFloat = 360, tusEn: CGFloat = 20
        static let ocrKucukKareEn: CGFloat = 64, ocrBuyukKareBoy: CGFloat = 480
        static let halkaKalinlik: CGFloat = 2, halkaAralik: CGFloat = 2
        static let inceCizgi: CGFloat = 1
        static let playheadKalinlik: CGFloat = 2
        static let kartPlayhead: CGFloat = 3, kartSeciliCerceve: CGFloat = 1.5
        /// Seçili görsel kartta içerik soldan: playhead (5 pt pay dahil 10 pt) + 8 pt.
        static let kartSeciliIcPay: CGFloat = 18
        static let sayfaEnCok: CGFloat = 1280, darSayfa: CGFloat = 1100
        static let kenarPayi: CGFloat = 32, darKenarPayi: CGFloat = 24
        // Kabuk: kenar listesi, üst çubuk, adım şeridi, palet
        static let kenarGenislik: CGFloat = 232, trafikPayi: CGFloat = 44
        static let trafikIsigiPayi: CGFloat = 78, kenarDugmesi: CGFloat = 24, kenarAlgilama: CGFloat = 6
        static let kenarSatir: CGFloat = 32, kenarSatirIki: CGFloat = 40
        static let kenarMenu: CGFloat = 20, kenarBaslikAlani: CGFloat = 24
        static let silmeKartiEn: CGFloat = 560, silmeListeYuk: CGFloat = 240, silmeOgeSatiri: CGFloat = 24
        static let ustCubuk: CGFloat = 52, komutCubugu: CGFloat = 260
        static let onayMetinYuksekligi: CGFloat = 220
        static let kenarKanalLogo: CGFloat = 16, kanalMenuLogo: CGFloat = 36
        static let kanalMenuEn: CGFloat = 460, kanalMenuSatir: CGFloat = 64, kanalMenuBoy: CGFloat = 384
        static let kanalIletiEn: CGFloat = 245
        static let adimIz: CGFloat = 1, adimBitenIz: CGFloat = 2, adimTik: CGFloat = 6, adimPlayhead: CGFloat = 16
        static let paletEn: CGFloat = 640, paletArama: CGFloat = 52, paletSatir: CGFloat = 40, paletBaslik: CGFloat = 34
        static let paletEnCokListe: CGFloat = 380, paletIpucu: CGFloat = 36, paletUstPay: CGFloat = 72, paletBosYuk: CGFloat = 140, paletKesikSatir: CGFloat = 20, acilisIz: CGFloat = 120, paletSolma: CGFloat = 16
        // Eski durum işareti ve metin alanı (Ortak.swift)
        static let eskiIsaretHalkaOrani: CGFloat = 0.8, eskiIsaretYukOrani: CGFloat = 1.2, eskiIsaretCizgi: CGFloat = 1.3
        static let eskiIsaretKesik: [CGFloat] = [2, 1.6]
        static let alanCerceve: CGFloat = 1, alanCerceveOdak: CGFloat = 1.5, alanHalka: CGFloat = 3
        static let isaretNokta: CGFloat = 6, isaretHalka: CGFloat = 8, isaretCizgi: CGFloat = 2, isaretHalkaCizgi: CGFloat = 1.5
        // Ana sayfa: 12 sütunlu ızgara (oluk 16), kart 84, kare kutusu 72, canlı kart 176
        static let oynatDaire: CGFloat = 44, anaDenetim: CGFloat = 24, anaAyirac: CGFloat = 1
        static let afisOrani: CGFloat = 9.0 / 16.0, afisKirpma: CGFloat = 1.45, afisYukOrani: CGFloat = 0.25
        static let iskeletBaslik: CGFloat = 14, iskeletKucuk: CGFloat = 90, iskeletOrta: CGFloat = 120, iskeletBuyuk: CGFloat = 150
        static let kahramanIzgaraEsigi: CGFloat = 900
        static let oluk: CGFloat = 16, kahramanEnCok: CGFloat = 760, kahramanUstPay: CGFloat = 20, bolumAra: CGFloat = 24
        static let anaKart: CGFloat = 84, anaSatirKart: CGFloat = 72, anaKutu: CGFloat = 72, anaKartEnAz: CGFloat = 240, anaIkiSutun: CGFloat = 700
        static let turKart: CGFloat = 180
        static let kesifAramaEn: CGFloat = 720, sonOyunKartEnAz: CGFloat = 168
        static let kesifCanliVideoSutunlari = 3
        static let canliSesZarfiBoy: CGFloat = 18
        static let uretimOnizlemePayi: CGFloat = 0.36
        static let kesifGorselOrani: CGFloat = 16.0 / 9.0, kesifOyunGorseliEn: CGFloat = 144
        static let kesifOyunSatiri: CGFloat = 64, kesifAsamaIsareti: CGFloat = 36
        static let kesifTaramaCizgisiEn: CGFloat = 112, kesifParlama: CGFloat = 12
        static let olayGunluguBoy: CGFloat = 118, olayGunluguSatirAra: CGFloat = 2
        static let olayGunluguSimge: CGFloat = 10, olayGunluguSimgeAra: CGFloat = 6, olayGunluguYanPay: CGFloat = 10
        static let konuPanelEsigi: CGFloat = 940
        static let konuPanel: CGFloat = 360, konuKartEnAz: CGFloat = 280, konuAyrintiDar: CGFloat = 320
        static let konuKucukKareEn: CGFloat = 48, konuKucukKareBoy: CGFloat = 27
        static let kanitNokta: CGFloat = 6, kanitNoktaAralik: CGFloat = 3
        static let kareEtiketYatayPay: CGFloat = 6, kareEtiketDikeyPay: CGFloat = 2
        static let canliKart: CGFloat = 176, canliKare: CGFloat = 99, canliCubuk: CGFloat = 5, canliIcPay: CGFloat = 20, sSatir: CGFloat = 30
        static let kuyrukCizgi: CGFloat = 2, kuyrukTutamak: CGFloat = 24, kuyrukSiraEn: CGFloat = 20
        static let afisEnAz: CGFloat = 128, afisEnCok: CGFloat = 200, eylemCagrisi: CGFloat = 30, adimKart: CGFloat = 168
        static let galeriAfisEn: CGFloat = 168, galeriAramaEnCok: CGFloat = 360, galeriOynaticiEnCok: CGFloat = 240
        static let galeriAramaEnAz: CGFloat = 144, galeriSuzgecEnCok: CGFloat = 112
        static let galeriHoverOlcegi: CGFloat = 1.02
        static let kenarDisk: CGFloat = 24, simgeSutunu: CGFloat = 16, durumRozeti: CGFloat = 56, durumRozetiKucuk: CGFloat = 36
        static let metinSagSutun: CGFloat = 380, metinUyariListesi: CGFloat = 104
        static let metinDarEsik: CGFloat = 980, metinSagSutunDar: CGFloat = 280
        static let sureOlcerEn: CGFloat = 180, sureOlcerBant: CGFloat = 4
        static let sureOlcerIsaretEn: CGFloat = 2, sureOlcerIsaretBoy: CGFloat = 12
        static let notAlani: CGFloat = 56, notYerTutucuYatayPay: CGFloat = 13
        static let onayKutusu: CGFloat = 18, metinUyarisininIsareti: CGFloat = 12
        static let todoOnayKutusu: CGFloat = 26, todoKapak: CGFloat = 36, todoBagEnCok: CGFloat = 180
        static let todoPanelEn: CGFloat = 360, todoPanelBoy: CGFloat = 360
        // Bitmiş video stüdyosu
        static let oynaticiEnCok: CGFloat = 620, studyoOynaticiSutunEnAz: CGFloat = 180
        static let studyoPanelEnAz: CGFloat = 320
        static let studyoGorselBoy: CGFloat = 220, studyoKancaEn: CGFloat = 140
        static let studyoKapakEn: CGFloat = 96, studyoKapakSecimCizgisi: CGFloat = 2
        static let cekimSeridi: CGFloat = 28, studyoCizgi: CGFloat = 1
        static let cekimSeridiEnAz: CGFloat = 64, cekimSeridiEnCok: CGFloat = 192
        static let guvenliAlanKesik: [CGFloat] = [4, 4]
    }
    enum Sure {
        static let hover = 0.12, secim = 0.22
        static let galeriOnizlemeBekleme = 0.4, galeriGirisAraligi = 0.035
        static let kesifGecisi = 0.24, belirsizIlerleme = 1.1, kesifTarama = 2.4
        static let muzikKonumGozlemAraligi = 0.1
    }
    enum Oran {
        static let kitaplikVideoKaresi = 0.35
        static let kitaplikKareKarartma = 0.45
        static let kitaplikAltyaziKonumu: CGFloat = 5.0 / 6.0
        static let muzikBirakmaKarartma = 0.65
        static let muzikBosAlanYuksekligi: CGFloat = 0.6
        static let muzikKonumErisilebilirlikAdimi = 0.05
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: 1)
    }
}
