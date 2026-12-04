import Foundation
import Testing
@testable import StudyoCekirdek

/// Önceki videolar: liste modeli (yenileme tetikleri, geç yanıt, 404/hata) ve salt okunur paket oturumu.
@Suite(.serialized) @MainActor
struct PaketOturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let uc = Duration.seconds(3)

    static let bigfoot = PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")
    static let ufo = PaketOzeti(kimlik: "2026-11-14-ufo-ornek", ad: "ufo-ornek", tarih: "2026-11-14")

    func liste(_ p: [PaketOzeti]) -> ApiSonuc<PaketListesi> { .tamam(durum: 200, veri: PaketListesi(paketler: p)) }

    func model() -> StudyoModeli { StudyoModeli(api: api, aralik: uc, zamanAsimi: .seconds(10), uyu: saat.uyu) }

    /// Yoklama turu: önceki okumanın sonucu modelde işlenmeden (`okumaSurerken`) tik atılırsa tur düşer; API'nin "bitti" sayacı bunu
    /// göstermez (sonuç ana aktöre sonradan iner), bu yüzden modelin kendi bayrağı beklenir.
    func tik(_ m: StudyoModeli) async {
        #expect(await bekle { !m.okumaSurerken })
        let once = saat.kayitSayisi(uc)
        #expect(await bekle { saat.bekleyen(uc) > 0 })
        saat.birak(uc)
        #expect(await bekle { saat.kayitSayisi(uc) > once })
    }

    func durumlu(_ d: DurumYaniti = durumYaniti()) -> StudyoModeli {
        api.ekle("durum", .tamam(durum: 200, veri: d))
        api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
        return model()
    }

    // MARK: liste modeli

    @Test func sunucu_hazir_olunca_bir_kez_okunur_yoklamaya_eklenmez() async {
        api.ekle("paketler", liste([Self.bigfoot, Self.ufo]))
        for _ in 0..<4 { api.ekle("durum", .tamam(durum: 200, veri: durumYaniti())) }
        api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
        let m = model()
        m.baslat()
        #expect(await bekle { m.paketListesi.paketler.count == 2 })
        #expect(await bekle { api.biten("durum") == 1 })
        for n in 2...4 {
            await tik(m)
            #expect(await bekle { api.biten("durum") == n })   // önceki istek bitmeden tik yeni istek açmaz: her turu bekle
        }
        #expect(api.cagri("paketler") == 1)      // değişmeyen yoklama turları listeyi yeniden okumaz
        #expect(m.paketListesi.paketler == [Self.bigfoot, Self.ufo])
        #expect(m.paketListesi.gorunur)
        m.durdur()
    }

    @Test func is_bitti_olunca_ve_pencere_one_gelince_yenilenir() async {
        var calisan = durumYaniti(); calisan.isler = [isOzetiOrnegi(ad: "is-1", durum: .calisiyor)]
        var bitmis = durumYaniti(); bitmis.isler = [isOzetiOrnegi(ad: "is-1", durum: .bitti, asama: .bitti)]
        api.ekle("durum", .tamam(durum: 200, veri: calisan))
        api.ekle("durum", .tamam(durum: 200, veri: calisan))
        api.ekle("durum", .tamam(durum: 200, veri: bitmis))
        api.ekle("durum", .tamam(durum: 200, veri: bitmis))   // bitti kalmaya devam eder: yeniden tetiklemez
        api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
        for _ in 0..<4 { api.ekle("paketler", liste([Self.bigfoot])) }
        let m = model()
        m.baslat()
        #expect(await bekle { api.cagri("paketler") == 1 })
        #expect(await bekle { api.biten("durum") == 1 })   // ilk okuma bitmeden tik yeni istek açmaz (yük altında yarış)
        await tik(m)                                   // çalışıyor -> çalışıyor
        #expect(await bekle { api.biten("durum") == 2 })
        await yarat()
        #expect(api.cagri("paketler") == 1)
        await tik(m)                                   // çalışıyor -> bitti
        #expect(await bekle { api.cagri("paketler") == 2 })
        await tik(m)                                   // bitti -> bitti
        #expect(await bekle { api.biten("durum") == 4 })
        await yarat()
        #expect(api.cagri("paketler") == 2)
        m.pencereOneGeldi()
        #expect(await bekle { api.cagri("paketler") == 3 })
        m.durdur()
        m.pencereOneGeldi()                           // durmuşken etkisiz
        await yarat()
        #expect(api.cagri("paketler") == 3)
    }

    @Test func ilk_okumada_zaten_bitmis_isler_yenilemeyi_tetiklemez() async {
        var d = durumYaniti(); d.isler = [isOzetiOrnegi(ad: "is-1", durum: .bitti, asama: .bitti)]
        api.ekle("paketler", liste([Self.bigfoot]))
        let m = durumlu(d)
        m.baslat()
        #expect(await bekle { m.durum != nil && m.paketListesi.paketler.count == 1 })
        await yarat()
        #expect(api.cagri("paketler") == 1)
        m.durdur()
    }

    @Test func gec_gelen_eski_yanit_yenisini_ezmez() async {
        let eski = Kapi(iptalDuyarli: false)
        api.ekle("paketler", liste([Self.ufo]), kapi: eski, iptaliYoksay: true)    // iptale uymayan kötü API: yeni okuma bitince döner
        api.ekle("paketler", liste([Self.bigfoot, Self.ufo]))
        let m = durumlu()
        m.baslat()
        #expect(await bekle { api.cagri("paketler") == 1 })
        m.pencereOneGeldi()
        #expect(await bekle { m.paketListesi.paketler.count == 2 })
        eski.ac()
        #expect(await bekle { api.biten("paketler") == 2 })
        await yarat()
        #expect(m.paketListesi.paketler == [Self.bigfoot, Self.ufo])
        m.durdur()
    }

    @Test func durdurulunca_gec_yanit_uygulanmaz() async {
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("paketler", liste([Self.bigfoot]), kapi: kapi, iptaliYoksay: true)
        let m = durumlu()
        m.baslat()
        #expect(await bekle { api.cagri("paketler") == 1 })
        m.durdur()
        kapi.ac()
        #expect(await bekle { api.biten("paketler") == 1 })
        await yarat()
        #expect(m.paketListesi.paketler.isEmpty && !m.paketListesi.gorunur)
    }

    @Test func eski_sunucu_404_bolumu_gizler() async {
        api.ekle("paketler", ApiSonuc<PaketListesi>.hata(durum: 404, ileti: "bulunamadı"))
        let m = durumlu()
        m.baslat()
        #expect(await bekle { m.paketListesi.gizli })
        #expect(!m.paketListesi.gorunur && m.paketListesi.hata == nil && m.paketListesi.paketler.isEmpty)
        m.durdur()
    }

    @Test func hata_eldeki_listeyi_korur_tek_satir() async {
        api.ekle("paketler", liste([Self.bigfoot]))
        api.ekle("paketler", ApiSonuc<PaketListesi>.hata(durum: 500, ileti: "sunucu hatası (500)"))
        api.ekle("paketler", liste([Self.bigfoot, Self.ufo]))
        let m = durumlu()
        m.baslat()
        #expect(await bekle { m.paketListesi.paketler.count == 1 })
        m.pencereOneGeldi()
        #expect(await bekle { m.paketListesi.hata != nil })
        #expect(m.paketListesi.hata == "sunucu hatası (500)")
        #expect(m.paketListesi.paketler == [Self.bigfoot] && m.paketListesi.gorunur && !m.paketListesi.gizli)
        m.pencereOneGeldi()                           // başarı hatayı siler
        #expect(await bekle { m.paketListesi.paketler.count == 2 })
        #expect(m.paketListesi.hata == nil)
        m.durdur()
    }

    @Test func bos_liste_bolum_yok_ilk_hata_baslik_gorunur() async {
        api.ekle("paketler", liste([]))
        let m = durumlu()
        m.baslat()
        #expect(await bekle { m.paketListesi.yuklendi })
        #expect(!m.paketListesi.gorunur)
        api.ekle("paketler", ApiSonuc<PaketListesi>.hata(durum: 0, ileti: Istemci.ULASILAMIYOR))
        m.pencereOneGeldi()
        #expect(await bekle { m.paketListesi.hata != nil })
        #expect(m.paketListesi.gorunur)               // liste boş ama hata satırı bölümü açar
        m.durdur()
    }

    // MARK: oturum

    final class Kayit: @unchecked Sendable {
        var kopyalanan: [String] = []
        var gosterilen: [URL] = []
        var kopyaBasarili = true
    }
    func eylemler(_ k: Kayit, var_: Bool = true) -> BittiEylemleri {
        BittiEylemleri(klasorVar: { _ in var_ }, kopyala: { k.kopyalanan.append($0); return k.kopyaBasarili }, goster: { k.gosterilen.append($0) })
    }

    func ayrinti(yayin: Yayin? = Yayin(basliklar: ["B1", "B2"], aciklama: "Açıklama", sabitYorum: "Yorum"), rapor: String? = "rapor metni",
                 medya: PaketMedya = PaketMedya(video: true, paylas: true, kareler: true, kanca: true)) -> PaketAyrintisi {
        PaketAyrintisi(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21", dizin: "/p/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot",
                       yayin: yayin, kontrolRaporu: rapor, medya: medya)
    }

    func oturum(_ a: PaketAyrintisi? = nil, _ k: Kayit = Kayit(), var_: Bool = true) async -> (StudyoModeli, PaketOturumu, PaketOturumu) {
        api.ekle("paketOku", .tamam(durum: 200, veri: a ?? ayrinti()))
        let m = model()
        let po = m.paketOturumu("2026-11-21-bigfoot", eylemler: eylemler(k, var_: var_))
        po.baslat()
        #expect(await bekle { po.veri != nil })
        return (m, po, po)
    }

    @Test func baslik_not_ve_yazi_alanlari() async {
        let (_, po, o) = await oturum()
        #expect(o.baslik == "bigfoot · 21.11.2026")
        #expect(o.baslikNotu == "uygulama kaydı yok")
        #expect(o.paket == "/p/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot" && o.paketVar)
        #expect(o.yayinMetinleri == YayinMetinleri(basliklar: ["B1", "B2"], aciklama: "Açıklama", sabitYorum: "Yorum", ekranYazilari: [], bilinmiyor: false))
        #expect(po.rapor.metin == "rapor metni")
        #expect(api.cagri("paketOku") == 1)
        po.durdur()
    }

    @Test func eksik_bolumler_bilinmiyor_hata_degil() async {
        let (_, po, o) = await oturum(ayrinti(yayin: nil, rapor: nil, medya: PaketMedya(video: true, paylas: false, kareler: false, kanca: false)))
        #expect(o.yayinMetinleri.bilinmiyor && o.yayinMetinleri.basliklar == nil)
        #expect(po.rapor.metin == RaporOturumu.BILINMIYOR)
        #expect(o.kancaGorseli == nil && o.karelerGorseli == nil)     // "görsel bilinmiyor": yükleyici yok, istek yok
        po.rapor.ac()
        #expect(po.rapor.acik && po.rapor.kareler == nil && po.rapor.karelerBilinmiyor)
        await yarat()
        #expect(api.cagri("paketMedya") == 0)
        po.durdur()
    }

    @Test func gorseller_paket_medyasindan_ayni_yukleyiciyle() async {
        api.ekle("paketMedya", ApiSonuc<Data>.tamam(durum: 200, veri: Data([0xFF, 0xD8, 0xFF, 0xE0])))
        api.ekle("paketMedya", ApiSonuc<Data>.tamam(durum: 200, veri: Data([0xFF, 0xD8, 0xFF, 0xE0])))
        let (_, po, o) = await oturum()
        let kanca = o.kancaGorseli, kareler = o.karelerGorseli
        #expect(kanca != nil && kareler != nil)
        #expect(kanca === o.kancaGorseli)                 // kararlı kimlik: görünüm yeniden çizilince yeni yükleyici doğmaz
        kanca?.baslat(); kareler?.baslat()
        #expect(await bekle { kanca?.durum != .yukleniyor && kareler?.durum != .yukleniyor })
        #expect(api.paketMedyaIstekleri.sorted() == ["2026-11-21-bigfoot/kanca", "2026-11-21-bigfoot/kareler"])
        #expect(api.cagri("medya") == 0)                  // iş medyası yolu kullanılmadı
        po.rapor.ac()
        #expect(po.rapor.kareler != nil && !po.rapor.karelerBilinmiyor)
        po.durdur()
    }

    @Test func finder_ve_kopyala_ortak_kod_klasor_yoksa_ayni_ileti() async {
        let k = Kayit()
        let (_, po, o) = await oturum(nil, k)
        o.finderdaGoster()
        #expect(k.gosterilen == [URL(fileURLWithPath: "/p/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot")] && o.eylemSonucu == nil)
        o.yoluKopyala()
        #expect(k.kopyalanan == ["/p/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot"] && o.eylemSonucu == EylemSonucu(tamam: true, ileti: "Kopyalandı"))
        po.durdur()
        let k2 = Kayit()
        let (_, po2, o2) = await oturum(nil, k2, var_: false)
        o2.finderdaGoster()
        #expect(o2.eylemSonucu == EylemSonucu(tamam: false, ileti: "Finder'da gösterilemedi: paket klasörü yok: /p/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot"))
        #expect(k2.gosterilen.isEmpty)
        o2.yoluKopyala()
        #expect(o2.eylemSonucu?.ileti == "Kopyalanamadı: paket klasörü yok: /p/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot")
        po2.durdur()
    }

    @Test func is_oturumuyla_ayni_protokol_ayni_davranis() async {
        // BittiOturumu da aynı salt okunur kaynak protokolünü sağlar; eylem iletileri aynı koddan gelir.
        let k = Kayit()
        let m = model()
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p/is-1"))))
        let io = m.isOturumu("is-1")
        io.baslat()
        #expect(await bekle { io.veri != nil })
        let is_: any BittiKaynagi = io.bittiOturumu(eylemler: eylemler(k, var_: false))
        is_.finderdaGoster()
        #expect(is_.eylemSonucu?.ileti == "Finder'da gösterilemedi: paket klasörü yok: /p/is-1")
        #expect(is_.baslikNotu == nil)
        io.durdur()
        let (_, po, o) = await oturum(nil, k, var_: false)
        let pk: any BittiKaynagi = o
        pk.finderdaGoster()
        #expect(pk.eylemSonucu?.ileti.hasPrefix("Finder'da gösterilemedi: paket klasörü yok: ") == true)
        po.durdur()
    }

    @Test func video_adresi_cerez_ve_kilit() async {
        let (m, po, o) = await oturum()
        #expect(o.videoURL == api.paketMedyaURL(kimlik: "2026-11-21-bigfoot", anahtar: .video))
        #expect(o.videoYokIletisi == nil && o.videoAcik)
        #expect(!m.kilitli)
        po.durdur()
        // Gerçekten kilitli sunucu: video açılmaz; çerez değeri API'den olduğu gibi geçer.
        let kilitliModel = durumlu(durumYaniti(kilitli: true))
        kilitliModel.baslat()
        #expect(await bekle { kilitliModel.kilitli })
        api.ekle("paketOku", .tamam(durum: 200, veri: ayrinti()))
        let pk = kilitliModel.paketOturumu("2026-11-21-bigfoot", eylemler: eylemler(Kayit()))
        pk.baslat()
        #expect(await bekle { pk.veri != nil })
        #expect(pk.videoYokIletisi == nil && !pk.videoAcik)
        let cerez = HTTPCookie(properties: [.name: "arayuz_oturum", .value: "gizli-test-degeri", .domain: "127.0.0.1", .path: "/"])
        api.medyaCereziAyarla(cerez)
        #expect(pk.videoCerezi() == cerez)
        pk.durdur()
        kilitliModel.durdur()
        let (_, po2, o2) = await oturum(ayrinti(medya: PaketMedya(video: false, paylas: false, kareler: false, kanca: false)))
        #expect(o2.videoYokIletisi == "video bulunamadı: pakette video yok")
        #expect(!o2.videoAcik)
        po2.durdur()
    }

    @Test func yukleme_hatasi_ve_404() async {
        api.ekle("paketOku", ApiSonuc<PaketAyrintisi>.hata(durum: 404, ileti: "paket bulunamadı"))
        let m = model()
        let po = m.paketOturumu("2026-11-21-bigfoot", eylemler: eylemler(Kayit()))
        po.baslat()
        #expect(await bekle { po.yukleyici.hata != nil })
        let o = po
        #expect(o.yuklemeHatasi == "paket bulunamadı" && !o.yuklendi)
        #expect(o.baslik == "bigfoot" && !o.videoAcik)       // yüklenmeden de başlık kimlikten
        api.ekle("paketOku", .tamam(durum: 200, veri: ayrinti()))
        o.yenidenOku()
        #expect(await bekle { o.yuklendi })
        po.durdur()
    }

    @Test func rota_baglari_dizin_ve_rapor() async {
        let (m, po, _) = await oturum()
        #expect(m.seciliPaketDizini == nil)                 // rota başka
        m.rota = .paket("2026-11-21-bigfoot")
        #expect(m.seciliPaketDizini == "/p/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot")
        #expect(m.seciliRapor === po.rapor)
        #expect(!m.seritGorunur)
        #expect(m.seritKonumu == 5)
        po.durdur()
        #expect(m.seciliPaketDizini == nil && m.seciliRapor == nil)
        m.rota = .yeni(oyun: nil)
        #expect(m.seritGorunur)
    }

    @Test func sahne_yalniz_okur_hicbir_yazan_cagri_yok() async {
        let (_, po, o) = await oturum()
        o.raporuAc(); o.finderdaGoster(); o.yoluKopyala(); o.kapat()
        po.durdur()
        for y in ["durdur", "surdur", "metinOnayla", "metinDuzelt", "konuSec", "kesifBaslat", "oyunSec", "turSec", "kesifIptal", "ajanModelleriKaydet"] {
            #expect(api.cagri(y) == 0, "\(y)")
        }
    }
}
