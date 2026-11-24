import Foundation
import Testing
@testable import StudyoCekirdek

@MainActor
struct KayitYukleyiciTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let zaman = SahteSimdi()
    let yarim = Duration.milliseconds(500)

    func yukleyici(kaynak: OlayKaynagi? = nil) -> KayitYukleyici<Kesif> {
        let api = self.api, zaman = self.zaman
        return KayitYukleyici<Kesif>(oku: { await api.kesifOku(kimlik: "k1") }, kaynak: kaynak, enAz: yarim, uyu: saat.uyu, simdi: { zaman.simdi })
    }

    func kesif(_ d: KesifDurumu) -> ApiSonuc<Kesif> { .tamam(durum: 200, veri: kesifOrnegi(d)) }

    @Test func ilk_okuma() async {
        api.ekle("kesifOku", kesif(.turBekliyor))
        let y = yukleyici()
        #expect(y.veri == nil && y.hata == nil)
        y.baslat()
        y.baslat()   // ikinci baslat yeni okuma açmaz
        #expect(await bekle { y.veri?.durum == .turBekliyor })
        await yarat()
        #expect(api.cagri("kesifOku") == 1)
        y.durdur()
    }

    @Test func okuyor_bayragi_ilk_hatadan_sonra_yeniden_okurken_acik() async {
        api.ekle("kesifOku", ApiSonuc<Kesif>.hata(durum: 500, ileti: "bozuk"))
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { y.hata == "bozuk" })
        #expect(!y.okuyor)
        let kapi = Kapi()
        api.ekle("kesifOku", kesif(.turBekliyor), kapi: kapi)
        y.yenile()
        #expect(y.okuyor && y.hata == "bozuk")
        kapi.ac()
        #expect(await bekle { y.veri?.durum == .turBekliyor })
        #expect(!y.okuyor)
        y.durdur()
    }

    @Test func olay_gelince_yeniden_okur() async {
        api.ekle("kesifOku", kesif(.calisiyor))
        api.ekle("kesifOku", kesif(.turBekliyor))
        var k: AsyncThrowingStream<[UInt8], Error>.Continuation!
        let akis = AsyncThrowingStream<[UInt8], Error> { k = $0 }
        let y = yukleyici(kaynak: SahteKaynak([.akis(akis)]))
        y.baslat()
        #expect(await bekle { y.veri?.durum == .calisiyor })
        zaman.ilerlet(.milliseconds(600))
        k.yield(olayBlogu(1))
        #expect(await bekle { y.veri?.durum == .turBekliyor })
        #expect(y.olaylar.map(\.sira) == [1])
        #expect(api.cagri("kesifOku") == 2)
        y.durdur()
    }

    @Test func imza_degisince_yeniden_okur() async {
        api.ekle("kesifOku", kesif(.calisiyor))
        api.ekle("kesifOku", kesif(.taraniyor))
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { y.veri != nil })
        zaman.ilerlet(.seconds(1))
        y.imzaDegisti("calisiyor")   // ilk imza temel çizgi: okuma yok
        await yarat()
        #expect(api.cagri("kesifOku") == 1)
        y.imzaDegisti("taraniyor")
        #expect(await bekle { y.veri?.durum == .taraniyor })
        y.imzaDegisti("taraniyor")   // aynı imza: okuma yok
        await yarat()
        #expect(api.cagri("kesifOku") == 2)
        y.durdur()
    }

    @Test func ilk_imza_okuma_tetiklemez() async {
        api.ekle("kesifOku", kesif(.calisiyor))
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { y.veri != nil })
        zaman.ilerlet(.seconds(5))
        y.imzaDegisti("a")
        await yarat()
        #expect(api.cagri("kesifOku") == 1 && saat.toplamBekleyen == 0)
        y.durdur()
    }

    @Test func okuma_500ms_icinde_tek_okuma_sondaki_tetik_kaybolmaz() async {
        for _ in 0..<4 { api.ekle("kesifOku", kesif(.calisiyor)) }
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { y.veri != nil })
        y.imzaDegisti("0")
        zaman.ilerlet(.milliseconds(100))
        y.imzaDegisti("a"); y.imzaDegisti("b"); y.imzaDegisti("c")
        #expect(await bekle { saat.bekleyen(.milliseconds(400)) == 1 })   // tek bekleyen tetik, kalan pencere kadar
        await yarat()
        #expect(api.cagri("kesifOku") == 1)
        zaman.ilerlet(.milliseconds(400))
        saat.birak(.milliseconds(400))
        #expect(await bekle { api.cagri("kesifOku") == 2 })   // sondaki tetik kaybolmadı
        // Yeni pencere: hemen sonrasındaki tetik yine ertelenir.
        y.imzaDegisti("d")
        #expect(await bekle { saat.bekleyen(yarim) == 1 })
        await yarat()
        #expect(api.cagri("kesifOku") == 2)
        zaman.ilerlet(yarim)
        saat.birak(yarim)
        #expect(await bekle { api.cagri("kesifOku") == 3 })
        y.durdur()
    }

    @Test func pencere_dolduktan_sonra_tetik_hemen_okur() async {
        for _ in 0..<2 { api.ekle("kesifOku", kesif(.calisiyor)) }
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { y.veri != nil })
        y.imzaDegisti("w")
        zaman.ilerlet(yarim)
        y.imzaDegisti("x")
        #expect(await bekle { api.cagri("kesifOku") == 2 })
        #expect(saat.toplamBekleyen == 0)
        y.durdur()
    }

    @Test func eski_yanit_yok_sayilir() async {
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("kesifOku", kesif(.calisiyor), kapi: kapi, iptaliYoksay: true)   // yavaş, eski
        api.ekle("kesifOku", kesif(.konuBekliyor))                                // hızlı, yeni
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { api.cagri("kesifOku") == 1 })
        y.yenile()
        #expect(await bekle { y.veri?.durum == .konuBekliyor })
        kapi.ac()
        #expect(await bekle { api.biten("kesifOku") == 2 })
        await yarat()
        #expect(y.veri?.durum == .konuBekliyor)
        y.durdur()
    }

    @Test func bulunamadi_gorunur() async {
        api.ekle("kesifOku", ApiSonuc<Kesif>.hata(durum: 404, ileti: "keşif bulunamadı"))
        api.ekle("kesifOku", kesif(.calisiyor))
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { y.hata == "keşif bulunamadı" })
        #expect(y.veri == nil)
        y.yenile()
        #expect(await bekle { y.veri != nil })
        #expect(y.hata == nil)
        y.durdur()
    }

    @Test func durdur_sonrasi_sonuc_ve_tetik_yok() async {
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("kesifOku", kesif(.calisiyor), kapi: kapi, iptaliYoksay: true)
        api.ekle("kesifOku", kesif(.calisiyor))
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { api.cagri("kesifOku") == 1 })
        y.durdur()
        kapi.ac()
        #expect(await bekle { api.biten("kesifOku") == 1 })
        await yarat()
        #expect(y.veri == nil && y.hata == nil)
        zaman.ilerlet(.seconds(2))
        y.imzaDegisti("z"); y.yenile()
        await yarat()
        #expect(api.cagri("kesifOku") == 1)   // durdurulmuşken tetik de yenile de okumaz
    }

    @Test func durdur_bekleyen_zamanlayiciyi_iptal_eder() async {
        for _ in 0..<2 { api.ekle("kesifOku", kesif(.calisiyor)) }
        let y = yukleyici()
        y.baslat()
        #expect(await bekle { y.veri != nil })
        y.imzaDegisti("0"); y.imzaDegisti("a")
        #expect(await bekle { saat.bekleyen(yarim) == 1 })
        y.durdur()
        #expect(await bekle { saat.toplamBekleyen == 0 })
        await yarat()
        #expect(api.cagri("kesifOku") == 1)
    }

    @Test func birakilan_yukleyici_serbest_kalir() async {
        let kapandi = Sayac()
        let akis = AsyncThrowingStream<[UInt8], Error> { k in k.onTermination = { _ in kapandi.artir() } }
        api.ekle("kesifOku", kesif(.calisiyor))
        weak var zayif: KayitYukleyici<Kesif>?
        do {
            let y = yukleyici(kaynak: SahteKaynak([.akis(akis)]))
            zayif = y
            y.baslat()
            #expect(await bekle { y.veri != nil })
            y.imzaDegisti("0"); y.imzaDegisti("a")   // bekleyen zamanlayıcı da yaşarken bırakılır
            #expect(await bekle { saat.bekleyen(yarim) == 1 })
        }
        #expect(await bekle { zayif == nil })
        #expect(await bekle { saat.toplamBekleyen == 0 })
        #expect(await bekle { kapandi.deger == 1 })   // olay akışı da kapandı
        await yarat()
        #expect(api.cagri("kesifOku") == 1)
    }
}
