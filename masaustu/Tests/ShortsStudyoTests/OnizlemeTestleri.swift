import AppKit
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

@Suite("Önizleme düzeneği")
struct OnizlemeTestleri {
    @Test(arguments: ["ana-kanallar", "kanal-menu", "ana-animasyon", "kenar-kanal-sabit",
                      "kenar-kanal-gizli", "kenar-kanal-ustte", "kenar-kanal-menu"])
    func kanalOnizlemeleriKomutSatirindanSecilebilir(ad: String) {
        #expect(Onizleme.ayristir([ad, "/tmp/ornek.png"])?.ad == ad)
    }

    @Test func argumanlarAyristirilir() {
        #expect(Onizleme.ayristir(["konu", "/tmp/a.png"]) == Onizleme.Secenekler(ad: "konu", cikti: "/tmp/a.png"))
        let s = Onizleme.ayristir(["konu-cok", "a.png", "--genislik", "1000", "--yukseklik", "700", "--hal", "odak"])
        #expect(s?.genislik == 1000 && s?.yukseklik == 700 && s?.hal == .odak)
        #expect(Onizleme.ayristir(["konu-cok", "a.png", "--genislik", "1728"])?.genislik == 1728)
    }

    @Test(arguments: [
        [], ["konu"], ["konu", "a.png", "--genislik"], ["konu", "a.png", "--genislik", "abc"], ["konu", "a.png", "--genislik", "0"],
        ["konu", "a.png", "--yukseklik", "-5"], ["konu", "a.png", "--genislik", "99999"], ["konu", "a.png", "--hal", "yok"],
        ["konu", "a.png", "--bilinmeyen", "1"], ["konu", "a.png", "fazla"], ["--genislik", "800", "a.png"],
    ])
    func gecersizArgumanlarReddedilir(a: [String]) {
        #expect(Onizleme.ayristir(a) == nil)
    }

    @Test(arguments: ["kesif-canli", "kesif-canli-hata", "uretim-canli"])
    func canliSurecOnizlemeleriKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
    }

    @Test func yeniSenaryolarKayitli() {
        for ad in ["tur-uzun", "konu-cok", "konu-bos", "oyun-secimi", "sirada", "ulasilamiyor", "kenar-gizli", "kenar-ustte"] {
            #expect(Onizleme.ekranlar.contains(ad))
        }
    }

    @Test func secilemezKonularAcikOnizlemesiKayitli() {
        #expect(Onizleme.ekranlar.contains("konu-secilemez-acik"))
    }

    @Test(arguments: ["acilis-eel-eski", "acilis-eel-iki", "acilis-eel-yarim", "acilis-sir-yok"])
    func acilisHatasiOnizlemeleriKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }

    @Test(arguments: ["ayarlar", "ayarlar-gelismis", "ayarlar-ajan", "ayarlar-bakim", "ayarlar-temizle", "ayarlar-sirlar"])
    func ayarlarOnizlemeleriKayitli(ad: String) throws {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
        let ayarlar = try #require(Onizleme.ayarlarBaslangiclari[ad])
        let sekme: AyarlarSekmesi = switch ad {
        case "ayarlar-ajan": .ajan
        case "ayarlar-bakim", "ayarlar-temizle": .bakim
        case "ayarlar-sirlar": .sirlar
        default: .genel
        }
        #expect(ayarlar.sekme == sekme)
        #expect(ayarlar.gelismisAcik == (ad == "ayarlar-gelismis"))
        #expect(ayarlar.bakimSecimi == (ad == "ayarlar-temizle" ? "kaynaklar" : nil))
    }

    @Test(arguments: ["ana-paralel", "bitti-kardes", "ek-video-onay", "konu-karsilastir"])
    func paralel_ve_kardes_video_onizlemeleri_kayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }

    @Test func cekimOnizlemeleriIkinciCekimdeBaslar() {
        for ad in ["bitti-cekim", "bitti-cekim-yeniden"] {
            #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
            guard case .cekim(let sira, let formAcik)? = OnizlemeVerileri.bittiBaslangiclari[ad] else {
                Issue.record("Çekim önizlemesi eksik: \(ad)")
                continue
            }
            #expect(sira == 1)
            #expect(formAcik == (ad == "bitti-cekim-yeniden"))
        }
    }

    @Test(arguments: ["uretim-hata", "uretim-kontrol-hata", "uretim-surdur-ucretli", "rapor"])
    func uretimHataOnizlemeleriKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }

    @Test func yeniKesifOnizlemesindeDortFarkliOyunVar() {
        let durum = OnizlemeVerileri.anaDurum(senaryo: "yeni-kesif")
        let oyunlar = sonOyunlar(durum: durum)
        let kare = oyunKaresiKaynagi(durum: durum)
        #expect(oyunlar.count >= 4)
        #expect(oyunlar.contains { kare($0.ad) != nil })
        #expect(oyunlar.contains { kare($0.ad) == nil })
    }

    @Test(arguments: ["ana-oyun-resmi", "yeni-kesif-oyun-resmi"])
    func oyunResmiOnizlemelerindeSentetikResimVeRozetVar(ad: String) throws {
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
        let durum = OnizlemeVerileri.anaDurum(senaryo: ad)
        let oyunlar = sonOyunlar(durum: durum)
        let yollar = oyunlar.map { oyunKucukResimYolu(oyun: $0.oyun, kisaAd: $0.kisaAd, yetenek: true) }
        #expect(yollar.filter { $0 == nil }.count == 1)
        let yol = try #require(yollar.compactMap { $0 }.first)
        #expect(OnizlemeGorselleri.resim(anahtar: "oyun:\(yol)", oran: Tema.Boy.kesifGorselOrani) != nil)
        let kare = oyunKaresiKaynagi(durum: durum)
        #expect(zip(oyunlar, yollar).contains { oyun, yol in yol != nil && kare(oyun.ad) == nil })
        if ad == "ana-oyun-resmi" {
            let bekleyenler = kenarBolumleri(durum: durum, paketler: []).bekleyen
            #expect(bekleyenler.contains { $0.oyunKaresi == nil && $0.oyun?.kucukResim != nil })
            #expect(bekleyenler.contains { $0.oyunKaresi == nil && $0.oyun?.kisaAd == "TotK" && $0.oyun?.kucukResim == nil })
        }
    }

    @Test func anaSayfaSenaryolariKayitliVeVerisiTutarli() {
        for ad in ["ana", "ana-bos", "ana-yukleniyor", "ana-hata", "ana-uzun", "palet-sonuc", "palet-bos", "kenar-uzun"] {
            #expect(Onizleme.ekranlar.contains(ad), "\(ad)")
            #expect(OnizlemeVerileri.anaSenaryolari.contains(ad), "\(ad)")
        }
        // Dolu senaryonun kenar listesi bütün bölümleri, ana sayfa en az beş oyunu alır.
        let dolu = OnizlemeVerileri.anaDurum(senaryo: "ana")
        let paket = PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")
        let b = kenarBolumleri(durum: dolu, paketler: [paket])
        #expect(b.dolular.map(\.bolum) == KenarBolumu.allCases)
        #expect(sonOyunlar(durum: dolu).count >= 5)
        #expect(dolu?.sira.calisan == "is:is-rdr2-gizem")
        // Boş senaryo gerçekten boş, uzun kenar listesi 20+ kayıt.
        #expect(kenarBolumleri(durum: OnizlemeVerileri.anaDurum(senaryo: "ana-bos"), paketler: []).bos)
        let uzun = kenarBolumleri(durum: OnizlemeVerileri.anaDurum(senaryo: "kenar-uzun"), paketler: OnizlemeVerileri.anaPaketler(senaryo: "kenar-uzun")?.paketler ?? [PaketOzeti]())
        #expect(uzun.tumu.count >= 20)
        #expect(OnizlemeVerileri.anaDurum(senaryo: "tur") == nil)   // ana ailesi dışı: fikstür dosyası
    }

    @Test(arguments: ["kabuk", "ana-hover", "ana-oynatma"])
    func anaSayfaEtkilesimSenaryolari(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png", "--hal", "hover"])?.hal == .hover)
        let durum = OnizlemeVerileri.anaDurum(senaryo: ad)
        let paketler = OnizlemeVerileri.anaPaketler(senaryo: ad)?.paketler ?? []
        let sayfa = anaSayfa(durum: durum, paketler: paketler)
        #expect(sayfa.surenler.contains { $0.kayitIsareti == .sirada })
        #expect(sayfa.sonVideolar.first?.rota == .isKaydi("is-gta6-ufo"))
        #expect(sayfa.sonVideolar.contains {
            if case .paket = $0.rota { return true }
            return false
        })
    }

    @Test(arguments: 0..<OnizlemeGorselleri.sahneSayisi) func sahneCizilirVeBosDegildir(n: Int) throws {
        for yatay in [true, false] {
            let r = try #require(OnizlemeGorselleri.ciz(sahne: n, tohum: 42, yatay: yatay))
            #expect(abs(r.size.width / r.size.height - (yatay ? 16.0 / 9.0 : 9.0 / 16.0)) < 0.01)
            let cg = try #require(r.cgImage(forProposedRect: nil, context: nil, hints: nil))
            let veri = try #require(cg.dataProvider?.data) as Data
            let bayt = [UInt8](veri)
            var toplam = 0.0, kare = 0.0, n = 0.0
            for i in stride(from: 0, to: bayt.count, by: 4 * 37) { let l = Double(bayt[i]) + Double(bayt[i + 1]) + Double(bayt[i + 2]); toplam += l; kare += l * l; n += 1 }
            let sapma = (kare / n - (toplam / n) * (toplam / n)).squareRoot()
            #expect(sapma > 20, "sahne \(n) düz bir renk")
        }
    }

    @Test func ayniAnahtarAyniKare() throws {
        let a = try #require(OnizlemeGorselleri.ciz(sahne: 2, tohum: 7, yatay: true)?.tiffRepresentation)
        let b = try #require(OnizlemeGorselleri.ciz(sahne: 2, tohum: 7, yatay: true)?.tiffRepresentation)
        let c = try #require(OnizlemeGorselleri.ciz(sahne: 2, tohum: 8, yatay: true)?.tiffRepresentation)
        #expect(a == b)
        #expect(a != c)
    }

    @Test func konuCokFiksturu() {
        let k = OnizlemeVerileri.konuCok()
        #expect(k.konular.count == 7)
        #expect(k.konular.filter(\.tiklanabilir).count == 4)
        #expect(k.konular.filter(\.onerilen).count == 1)
        #expect(k.konular.contains { $0.surprizbozan })
        #expect(k.konular.contains { $0.videoKaynak == 1 && !$0.tiklanabilir })
        #expect(k.konular.contains { $0.videolar.allSatisfy { $0.sure == nil } })
        let kimlikler = k.konular.flatMap { $0.videolar.map(\.id) }
        #expect(kimlikler.allSatisfy { kucukResim($0) != nil })
        #expect(Set(k.konular.map { OnizlemeGorselleri.sahneNo($0.videolar[0].id) }).count >= 5)
    }

    @Test func digerFiksturler() {
        #expect(OnizlemeVerileri.konuBos().konular.allSatisfy { !$0.tiklanabilir })
        #expect(OnizlemeVerileri.oyunSecimi().belirsiz.count == 3)
        #expect(OnizlemeVerileri.turUzun().turler.count >= 5)
    }
}
