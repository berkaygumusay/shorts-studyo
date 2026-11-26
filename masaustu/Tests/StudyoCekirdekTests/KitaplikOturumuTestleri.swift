import Testing
@testable import StudyoCekirdek

@MainActor
struct KitaplikOturumuTestleri {
    let api = SahteAPI()

    @Test func marka_gecersiz_renkle_yazilmaz() async {
        let oturum = StudyoModeli(api: api).markaOturumu()
        oturum.kaydet(vurgu: "#FFF")
        await yarat()
        #expect(api.cagri("markaKaydet") == 0)
        #expect(oturum.hata == "Renk #RRGGBB biçiminde olmalı")
    }

    @Test(arguments: [false, true])
    func marka_basarisinda_okuma_yenilenir(okumaHatasi: Bool) async throws {
        let saat = SahteSaat()
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["marka_seti"])))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        model.baslat()
        defer { model.durdur() }
        let yetenekVar = await bekle { model.yetenek("marka_seti") }
        try #require(yetenekVar)

        let oturum = model.markaOturumu()
        let marka = MarkaSeti(stil: "klasik", vurgu: "#112233", acilis: nil, not: "")
        api.ekle("markaKaydet", .tamam(durum: 200, veri: marka))
        let okumaYaniti: ApiSonuc<MarkaSeti> = okumaHatasi
            ? .hata(durum: 500, ileti: "okunamadı")
            : .tamam(durum: 200, veri: marka)
        api.ekle("marka", okumaYaniti)
        oturum.kaydet(vurgu: "#112233", acilis: .bos)
        #expect(await bekle { api.biten("marka") == 1 && oturum.okuma.deger == marka })
        #expect(api.cagri("marka") == 1)
        #expect(oturum.hata == nil)
    }

    @Test func muzik_eksik_lisansla_alinmaz() async {
        let oturum = StudyoModeli(api: api).muzikKitapligiOturumu()
        oturum.al(dosya: "parca.wav", ad: "Parça", sanatci: "", lisansTur: "CC BY", lisansKaynak: " ", lisansNot: "")
        await yarat()
        #expect(api.cagri("muzikAl") == 0)
        #expect(oturum.hata == "Ad, lisans türü ve lisans kaynağı gerekli")
    }

    @Test func muzik_sil_kullanimda_hatasini_gosterir() async {
        let oturum = StudyoModeli(api: api).muzikKitapligiOturumu()
        // IstemciTestleri, ham 409 gövdesinden bu iletiye geçişi sınar.
        let ileti = "Bu parça bir işte kullanılıyor; silinemez"
        api.ekle("muzikSil", ApiSonuc<MuzikKitapligi>.hata(durum: 409, ileti: ileti))
        oturum.sil(kimlik: "m-ornek00001")
        #expect(await bekle { oturum.hata == ileti })

        api.ekle("muzikSil", ApiSonuc<MuzikKitapligi>.hata(durum: 400, ileti: "sunucu iletisi"))
        oturum.sil(kimlik: "m-ornek00001")
        #expect(await bekle { oturum.hata == "sunucu iletisi" })
    }

    @Test func muzik_al_ve_sil_guncel_kitapligi_uygular() async {
        let oturum = StudyoModeli(api: api).muzikKitapligiOturumu()
        let lisans = MuzikLisansi(tur: "CC BY", kaynak: "arşiv")
        let parca = MuzikParcasi(kimlik: "m-ornek00001", ad: "Parça", sanatci: "", sureSn: 30,
                                lisans: lisans, bpm: nil, kullanim: 0, eklendi: "")
        let dolu = MuzikKitapligi(gelenDizin: "/gelen", ogeler: [parca], gelen: [])
        let bos = MuzikKitapligi(gelenDizin: "/gelen", ogeler: [], gelen: [])
        api.ekle("muzikAl", .tamam(durum: 200, veri: dolu))
        api.ekle("muzikSil", .tamam(durum: 200, veri: bos))
        oturum.al(dosya: "parca.wav", ad: "Parça", sanatci: "", lisansTur: "CC BY", lisansKaynak: "arşiv", lisansNot: "")
        #expect(await bekle { oturum.okuma.deger == dolu })
        oturum.sil(kimlik: parca.kimlik)
        #expect(await bekle { oturum.okuma.deger == bos })
        #expect(api.cagri("muzikKitapligi") == 0)
        #expect(oturum.hata == nil)
    }

    @Test func kurgu_bittiginde_stil_istegi_atilmaz() async throws {
        let isOturumu = try await isYukle(isOrnegi(adimlar: [.kurgu: .bitti]))
        defer { isOturumu.durdur() }
        let secim = isOturumu.kitaplikSecimi()
        secim.stilSec("klasik")
        await yarat()
        #expect(api.cagri("isStiliSec") == 0)
    }

    @Test func kur_bittiginde_muzik_istegi_atilmaz() async throws {
        let isOturumu = try await isYukle(isOrnegi(adimlar: [.kur: .bitti]))
        defer { isOturumu.durdur() }
        let secim = isOturumu.kitaplikSecimi()
        secim.muzikSec(nil, db: nil, ofset: nil)
        await yarat()
        #expect(api.cagri("isMuzigiSec") == 0)
    }

    @Test func sfx_muzik_secimi_istek_atmaz_ve_kimlikle_422_gosterilir() async throws {
        let isOturumu = try await isYukle(isOrnegi())
        defer { isOturumu.durdur() }
        let secim = isOturumu.kitaplikSecimi()
        let parca = MuzikParcasi(kimlik: "m-ornek00001", ad: "Ses efekti", sanatci: "", sureSn: 2,
                                lisans: MuzikLisansi(), bpm: nil, kullanim: 0, eklendi: "", tur: "sfx")
        secim.muzikSec(parca, db: nil, ofset: nil)
        await yarat()
        #expect(api.cagri("isMuzigiSec") == 0)
        #expect(secim.hata == "Ses efekti işe müzik olarak seçilemez")

        api.ekle("isMuzigiSec", ApiSonuc<IsKaydi>.hata(durum: 422, ileti: "sunucu iletisi"))
        secim.muzikSec(parca.kimlik, db: nil, ofset: nil)
        #expect(await bekle { secim.hata == "sunucu iletisi" })
        #expect(api.cagri("isMuzigiSec") == 1)
        #expect(secim.muzikKaydi.hataDurumu == 422)
    }

    @Test func bitmis_iste_iki_yazma_da_kapali() async throws {
        let isOturumu = try await isYukle(isOrnegi(asama: .bitti, adimlar: [:]))
        defer { isOturumu.durdur() }
        let secim = isOturumu.kitaplikSecimi()
        secim.stilSec("klasik")
        secim.muzikSec(nil, db: nil, ofset: nil)
        await yarat()
        #expect(api.cagri("isStiliSec") == 0)
        #expect(api.cagri("isMuzigiSec") == 0)
    }

    @Test func bekleyen_muzik_secimi_tek_istek_ve_sonra_yenileme() async throws {
        let kayit = isOrnegi(adimlar: [.muzik: .bitti])
        let isOturumu = try await isYukle(kayit)
        defer { isOturumu.durdur() }
        let secim = isOturumu.kitaplikSecimi()
        let kapi = Kapi()
        defer { kapi.ac() }
        let yeniMuzik = IsMuzigi(kimlik: nil, ad: "Geçici yatak", gecici: true)
        api.ekle("isMuzigiSec", .tamam(durum: 202, veri: kayit), kapi: kapi)
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: kayit, muzik: yeniMuzik)))
        secim.muzikSec(nil, db: nil, ofset: nil)
        #expect(await bekle { api.cagri("isMuzigiSec") == 1 })
        secim.muzikSec("m-ornek00001", db: -15, ofset: 10)
        await yarat()
        #expect(api.cagri("isMuzigiSec") == 1)

        kapi.ac()
        #expect(await bekle { isOturumu.veri?.muzik == yeniMuzik })
        #expect(api.cagri("isOku") == 2)
        #expect(secim.hata == nil)
    }

    @Test func yenileme_beklerken_yazma_yanitindaki_kur_kilidi_gecerli() async throws {
        let isOturumu = try await isYukle(isOrnegi())
        defer { isOturumu.durdur() }
        let secim = isOturumu.kitaplikSecimi()
        let yeni = isOrnegi(adimlar: [.kur: .bitti])
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("isMuzigiSec", .tamam(durum: 202, veri: yeni))
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(yeni)), kapi: kapi)
        secim.muzikSec(nil, db: nil, ofset: nil)
        #expect(await bekle { api.cagri("isOku") == 2 })

        secim.muzikSec("m-ornek00001", db: nil, ofset: nil)
        await yarat()
        #expect(api.cagri("isMuzigiSec") == 1)

        kapi.ac()
        #expect(await bekle { isOturumu.veri?.kayit == yeni })
    }

    private func isYukle(_ kayit: IsKaydi) async throws -> IsOturumu {
        let oturum = StudyoModeli(api: api).isOturumu("x-1")
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(kayit)))
        oturum.baslat()
        let yuklendi = await bekle { oturum.veri?.kayit == kayit }
        try #require(yuklendi)
        return oturum
    }
}
