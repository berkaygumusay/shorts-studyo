import Foundation
import Testing
@testable import StudyoCekirdek

@MainActor
struct AjanModelleriModeliTestleri {
    func fikstur() -> AjanModelleri { try! StudyoJSON.coz(AjanModelleri.self, ornek("ajan-modeller.json")) }

    func hazirModel(_ api: SahteAPI) async -> AjanModelleriModeli {
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: fikstur()))
        let m = AjanModelleriModeli(api: api)
        await m.yukle()
        return m
    }

    func hazirMi(_ m: AjanModelleriModeli) -> AjanModelleri? {
        if case .hazir(let a) = m.gorunum { return a }
        return nil
    }

    @Test func baslangic_yukleniyor() {
        #expect(AjanModelleriModeli(api: SahteAPI()).gorunum == .yukleniyor)
    }

    @Test func uc_yoksa_gizli() async {
        let api = SahteAPI()
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.hata(durum: 404, ileti: "yok"))
        let m = AjanModelleriModeli(api: api)
        await m.yukle()
        #expect(m.gorunum == .gizli)
    }

    @Test func baska_hata_gorunur() async {
        let api = SahteAPI()
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.hata(durum: 500, ileti: "bozuk"))
        let m = AjanModelleriModeli(api: api)
        await m.yukle()
        #expect(m.gorunum == .hata("bozuk"))
    }

    @Test func sekiz_asama_dinamik() async {
        let m = await hazirModel(SahteAPI())
        #expect(m.asamaSirasi.count == 8)
        #expect(m.asamaSirasi.contains { $0.ad == "Son bakış" && $0.anahtar == "kurgu_bak" })
        // Sabit liste yok: sunucu başka bir aşama gönderirse o görünür.
        var a = fikstur()
        a.asamaAdlari = ["yeni_asama": "Çeviri"]
        let api = SahteAPI()
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: a))
        let m2 = AjanModelleriModeli(api: api)
        await m2.yukle()
        #expect(m2.asamaSirasi.map(\.anahtar) == ["yeni_asama"])
    }

    @Test func asama_sirasi_ada_gore() async {
        let m = await hazirModel(SahteAPI())
        #expect(m.asamaSirasi.map(\.ad) == ["Konu bulma", "Kurgu", "Kurgu düzeltme", "Metin denetimi", "Metin düzeltme", "Metin yazımı", "Son bakış", "Tür önerisi"])
        // tr yerel ayarı: "Ş" "S"den sonra, "Z"den önce; "I" "ı"/"İ" sırası.
        var a = fikstur()
        a.asamaAdlari = ["a": "Zeta", "b": "Şu", "c": "Sa", "d": "Çay", "e": "Can"]
        let api = SahteAPI()
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: a))
        let m2 = AjanModelleriModeli(api: api)
        await m2.yukle()
        #expect(m2.asamaSirasi.map(\.ad) == ["Can", "Çay", "Sa", "Şu", "Zeta"])
    }

    @Test func genel_secimi_kismi_post() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        var yeni = fikstur(); yeni.genel = "claude-sonnet-5-5"
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: yeni))
        m.genelSec("claude-sonnet-5-5")
        #expect(await bekle { api.biten("ajanModelleriKaydet") == 1 })
        #expect(api.modelKaydi.count == 1)
        #expect(api.modelKaydi[0].genel == "claude-sonnet-5-5")
        #expect(api.modelKaydi[0].asamalar == nil)
    }

    @Test func degismeyen_secim_istek_atmaz() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        m.genelSec("claude-opus-5-5")
        m.asamaSec("kurgu", "claude-sonnet-5-5")
        m.asamaSec("metin", nil)
        await yarat()
        #expect(api.cagri("ajanModelleriKaydet") == 0)
    }

    @Test func asama_genele_donus_null() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        var yeni = fikstur(); yeni.asamalar["kurgu"] = .some(nil)
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: yeni))
        m.asamaSec("kurgu", nil)
        #expect(await bekle { api.biten("ajanModelleriKaydet") == 1 })
        let k = api.modelKaydi[0]
        #expect(k.genel == nil)
        #expect(k.asamalar?.count == 1)
        #expect(k.asamalar?["kurgu"] == .some(nil))
    }

    @Test func asama_hatadan_sonra_ayni_secim_yeniden_gonderilir() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.hata(durum: 500, ileti: "yazılamadı"))
        m.asamaSec("kurgu", "claude-sonnet-5-5")   // mevcutla aynı: normalde istek atmaz
        await yarat()
        #expect(api.cagri("ajanModelleriKaydet") == 0)
        m.asamaSec("kurgu", "claude-haiku-5-5")
        #expect(await bekle { m.kayit.hata == "yazılamadı" })
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: fikstur()))
        m.asamaSec("kurgu", "claude-haiku-5-5")   // sonucu bilinmeyen kayıttan sonra aynı seçim yeniden gider
        #expect(await bekle { api.biten("ajanModelleriKaydet") == 2 })
        #expect(api.modelKaydi.count == 2)
        #expect(api.modelKaydi[1].asamalar?["kurgu"] == .some("claude-haiku-5-5"))
    }

    @Test func asama_secimi_kimlik_gonderir() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: fikstur()))
        m.asamaSec("metin", "claude-haiku-5-5")
        #expect(await bekle { api.biten("ajanModelleriKaydet") == 1 })
        #expect(api.modelKaydi[0].asamalar?["metin"] == .some("claude-haiku-5-5"))
        #expect(api.modelKaydi[0].genel == nil)
    }

    @Test func basari_yeni_durumu_gosterir() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        var yeni = fikstur(); yeni.genel = "claude-haiku-5-5"
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: yeni))
        m.genelSec("claude-haiku-5-5")
        #expect(await bekle { hazirMi(m)?.genel == "claude-haiku-5-5" })
        #expect(m.kayit.hata == nil)
    }

    @Test(arguments: [400, 423])
    func hata_gorunur_durum_kalir(kod: Int) async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.hata(durum: kod, ileti: "reddedildi \(kod)"))
        m.genelSec("claude-haiku-5-5")
        #expect(await bekle { m.kayit.hata != nil })
        #expect(m.kayit.hata == "reddedildi \(kod)")
        #expect(hazirMi(m) == fikstur())
        #expect(!m.kayit.bekliyor)
    }

    @Test func kilitli_cift_tik_tek_istek() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        let kapi = Kapi()
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: fikstur()), kapi: kapi)
        m.genelSec("claude-haiku-5-5")
        m.genelSec("claude-sonnet-5-5")
        m.asamaSec("metin", "claude-haiku-5-5")
        #expect(await bekle { api.cagri("ajanModelleriKaydet") == 1 })
        await yarat()
        #expect(api.cagri("ajanModelleriKaydet") == 1)
        #expect(m.kayit.bekliyor)
        #expect(api.modelKaydi.count == 1)
        #expect(api.modelKaydi[0].genel == "claude-haiku-5-5")
        #expect(api.modelKaydi[0].asamalar == nil)
        kapi.ac()
        #expect(await bekle { api.biten("ajanModelleriKaydet") == 1 })
    }

    @Test func gec_gelen_eski_yukleme_yeni_kaydi_ezmez() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        let kapi = Kapi()
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: fikstur()), kapi: kapi)
        let y = Task { await m.yukle() }
        #expect(await bekle { api.cagri("ajanModelleri") == 2 })
        var yeni = fikstur(); yeni.genel = "claude-haiku-5-5"
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: yeni))
        m.genelSec("claude-haiku-5-5")
        #expect(await bekle { hazirMi(m)?.genel == "claude-haiku-5-5" })
        kapi.ac()
        await y.value
        #expect(hazirMi(m)?.genel == "claude-haiku-5-5")
    }

    @Test func gec_gelen_yukleme_hatasi_durumu_bozmaz() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        let kapi = Kapi()
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.hata(durum: 500, ileti: "geç hata"), kapi: kapi)
        let y = Task { await m.yukle() }
        #expect(await bekle { api.cagri("ajanModelleri") == 2 })
        var yeni = fikstur(); yeni.genel = "claude-haiku-5-5"
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: yeni))
        m.genelSec("claude-haiku-5-5")
        #expect(await bekle { hazirMi(m)?.genel == "claude-haiku-5-5" })
        kapi.ac()
        await y.value
        #expect(hazirMi(m)?.genel == "claude-haiku-5-5")
    }

    @Test func ust_uste_yuklemelerde_en_yenisi_kazanir() async {
        let api = SahteAPI()
        let m = AjanModelleriModeli(api: api)
        let kapi1 = Kapi()
        var eski = fikstur(); eski.genel = "claude-haiku-5-5"
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: eski), kapi: kapi1)
        let y1 = Task { await m.yukle() }
        #expect(await bekle { api.cagri("ajanModelleri") == 1 })
        api.ekle("ajanModelleri", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: fikstur()))
        await m.yukle()
        #expect(hazirMi(m)?.genel == "claude-opus-5-5")
        kapi1.ac()
        await y1.value
        #expect(hazirMi(m)?.genel == "claude-opus-5-5")
    }

    @Test func belirsiz_kayit_sonrasi_ayni_secim_yeniden_gonderir() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.hata(durum: 0, ileti: Istemci.ULASILAMIYOR))
        m.asamaSec("kurgu", nil)
        #expect(await bekle { m.kayit.hata != nil })
        // Aynı seçim (şu an gösterilen duruma göre değişiklik yok) yine de yeniden gider.
        var yeni = fikstur(); yeni.asamalar["kurgu"] = .some(nil)
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: yeni))
        m.genelSec("claude-opus-5-5")
        #expect(await bekle { api.biten("ajanModelleriKaydet") == 2 })
        #expect(await bekle { m.kayit.hata == nil && !m.kayit.bekliyor })
        #expect(api.modelKaydi.count == 2)
    }

    @Test func hatadan_sonra_basarili_yeniden_deneme() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.hata(durum: 423, ileti: "kilitli"))
        m.genelSec("claude-haiku-5-5")
        #expect(await bekle { m.kayit.hata == "kilitli" })
        var yeni = fikstur(); yeni.genel = "claude-haiku-5-5"
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: yeni))
        m.genelSec("claude-haiku-5-5")
        #expect(await bekle { hazirMi(m)?.genel == "claude-haiku-5-5" })
        #expect(m.kayit.hata == nil && !m.kayit.bekliyor)
        #expect(api.modelKaydi.count == 2)
        #expect(api.modelKaydi[1].genel == "claude-haiku-5-5")
    }

    @Test func ardisik_iki_secim_iki_post() async {
        let api = SahteAPI()
        let m = await hazirModel(api)
        var bir = fikstur(); bir.genel = "claude-haiku-5-5"
        var iki = bir; iki.asamalar["metin"] = .some("claude-sonnet-5-5")
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: bir))
        api.ekle("ajanModelleriKaydet", ApiSonuc<AjanModelleri>.tamam(durum: 200, veri: iki))
        m.genelSec("claude-haiku-5-5")
        #expect(await bekle { hazirMi(m)?.genel == "claude-haiku-5-5" })
        #expect(await bekle { !m.kayit.bekliyor })
        m.asamaSec("metin", "claude-sonnet-5-5")
        #expect(await bekle { hazirMi(m)?.asamalar["metin"] == .some("claude-sonnet-5-5") })
        #expect(api.modelKaydi.count == 2)
        #expect(api.modelKaydi[1].asamalar?["metin"] == .some("claude-sonnet-5-5"))
    }

    @Test func not_metni() {
        #expect(AjanModelleriModeli.NOT == "Değişiklik sonraki ajan koşularından itibaren geçerli")
    }
}
