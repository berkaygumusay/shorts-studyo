import Testing
@testable import StudyoCekirdek

@MainActor
struct YetenekliOkumaTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let veri = AsamaSureleri(adimlar: [], toplamMs: 1_000, tahmin: [])

    private func okumaKur(yetenekVar: Bool = true) async throws -> YetenekliOkuma<AsamaSureleri> {
        let yetenekler = Yetenekler(surum: 3, ozellikler: yetenekVar ? ["asama_sureleri"] : ["baska"])
        api.ekle("yetenekler", .tamam(durum: 200, veri: yetenekler))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        model.baslat()
        defer { model.durdur() }
        let yuklendi = await bekle { model.yetenekler == yetenekler }
        try #require(yuklendi)
        return model.isOturumu("ornek").sureOkuma()
    }

    @Test func yetenek_yokken_istek_atmaz() async throws {
        let okuma = try await okumaKur(yetenekVar: false)
        okuma.baslat()
        okuma.yenile()
        await yarat()
        #expect(api.cagri("isSureleri") == 0)
        #expect(okuma.durum == .gizli)
    }

    @Test(arguments: [false, true])
    func bakim_yetenegi_istegi_kontrol_eder(yetenekVar: Bool) async throws {
        let yetenekler = Yetenekler(surum: 3, ozellikler: yetenekVar ? ["bakim"] : ["asama_sureleri"])
        let veri = try StudyoJSON.coz(BakimOzeti.self, ornek("v3/bakim.json"))
        api.ekle("yetenekler", .tamam(durum: 200, veri: yetenekler))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("bakim", .tamam(durum: 200, veri: veri))
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        model.baslat()
        defer { model.durdur() }
        let yuklendi = await bekle { model.yetenekler == yetenekler }
        try #require(yuklendi)

        let okuma = model.bakimOkuma()
        okuma.baslat()
        if yetenekVar {
            #expect(await bekle { okuma.durum == .hazir(veri) })
            #expect(api.cagri("bakim") == 1)
        } else {
            okuma.yenile()
            await yarat()
            #expect(api.cagri("bakim") == 0)
            #expect(okuma.durum == .gizli)
        }
    }

    @Test func muzik_yetenegi_yokken_istek_atmaz() async throws {
        let yetenekler = Yetenekler(surum: 3, ozellikler: ["stil_hazir", "marka_seti"])
        api.ekle("yetenekler", .tamam(durum: 200, veri: yetenekler))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        model.baslat()
        defer { model.durdur() }
        let yuklendi = await bekle { model.yetenekler == yetenekler }
        try #require(yuklendi)

        let okuma = model.muzikOkuma()
        okuma.baslat()
        okuma.yenile()
        await yarat()
        #expect(api.cagri("muzikKitapligi") == 0)
        #expect(okuma.durum == .gizli)
    }

    @Test func b4_yetenekleri_yokken_okumalar_istek_atmaz() async throws {
        let yetenekler = Yetenekler(surum: 3, ozellikler: ["ozgunluk"])
        api.ekle("yetenekler", .tamam(durum: 200, veri: yetenekler))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        model.baslat()
        defer { model.durdur() }
        let yuklendi = await bekle { model.yetenekler == yetenekler }
        try #require(yuklendi)

        let isOturumu = model.isOturumu("ornek")
        let todo = model.todoOkuma()
        let kuyruk = model.kuyrukOkuma()
        let yayin = isOturumu.yayinOkuma()
        let varyant = isOturumu.varyantOkuma()
        todo.baslat()
        kuyruk.baslat()
        yayin.baslat()
        varyant.baslat()
        todo.yenile()
        kuyruk.yenile()
        yayin.yenile()
        varyant.yenile()
        await yarat()
        #expect(todo.durum == .gizli && api.cagri("todolar") == 0)
        #expect(kuyruk.durum == .gizli && api.cagri("kuyruk") == 0)
        #expect(yayin.durum == .gizli && api.cagri("yayinPaketi") == 0)
        #expect(varyant.durum == .gizli && api.cagri("varyantlar") == 0)
    }

    @Test func yetenek_varken_veriyi_okur() async throws {
        let okuma = try await okumaKur()
        api.ekle("isSureleri", .tamam(durum: 200, veri: veri))
        okuma.baslat()
        #expect(okuma.durum == .yukleniyor)
        #expect(await bekle { okuma.durum == .hazir(veri) })
        #expect(okuma.deger == veri)
        #expect(api.cagri("isSureleri") == 1)
    }

    @Test func bulunamayan_uc_gizlenir() async throws {
        let okuma = try await okumaKur()
        api.ekle("isSureleri", ApiSonuc<AsamaSureleri>.hata(durum: 404, ileti: "yok"))
        okuma.baslat()
        #expect(await bekle { okuma.durum == .gizli })
        #expect(api.cagri("isSureleri") == 1)
    }

    @Test func ilk_okuma_hatasi_gorunur() async throws {
        let okuma = try await okumaKur()
        api.ekle("isSureleri", ApiSonuc<AsamaSureleri>.hata(durum: 500, ileti: "sunucu hatası"))
        okuma.baslat()
        #expect(await bekle { okuma.durum == .hata("sunucu hatası") })
        #expect(okuma.deger == nil)
    }

    @Test func yenileme_sirasinda_ve_hata_sonrasinda_veri_korunur() async throws {
        let okuma = try await okumaKur()
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("isSureleri", .tamam(durum: 200, veri: veri))
        api.ekle("isSureleri", ApiSonuc<AsamaSureleri>.hata(durum: 500, ileti: "sunucu hatası"), kapi: kapi)
        okuma.baslat()
        let hazir = await bekle { okuma.durum == .hazir(veri) }
        try #require(hazir)
        okuma.yenile()
        #expect(await bekle { api.cagri("isSureleri") == 2 })
        #expect(okuma.durum == .hazir(veri))
        kapi.ac()
        #expect(await bekle { api.biten("isSureleri") == 2 })
        await yarat()
        #expect(okuma.durum == .hazir(veri))
    }

    @Test func durdur_gec_yaniti_yok_sayar() async throws {
        let okuma = try await okumaKur()
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("isSureleri", .tamam(durum: 200, veri: veri), kapi: kapi, iptaliYoksay: true)
        okuma.baslat()
        #expect(await bekle { api.cagri("isSureleri") == 1 })
        okuma.durdur()
        let sonDurum = okuma.durum
        #expect(await bekle { api.biten("isSureleri") == 1 })
        await yarat()
        #expect(okuma.durum == sonDurum)
    }

    @Test func yenileme_eski_yaniti_yok_sayar() async throws {
        let okuma = try await okumaKur()
        let kapi = Kapi(iptalDuyarli: false)
        defer { kapi.ac() }
        let yeni = AsamaSureleri(adimlar: [], toplamMs: 2_000, tahmin: [])
        api.ekle("isSureleri", .tamam(durum: 200, veri: veri), kapi: kapi, iptaliYoksay: true)
        api.ekle("isSureleri", .tamam(durum: 200, veri: yeni))
        okuma.baslat()
        #expect(await bekle { api.cagri("isSureleri") == 1 })
        okuma.yenile()
        #expect(await bekle { okuma.durum == .hazir(yeni) })
        kapi.ac()
        #expect(await bekle { api.biten("isSureleri") == 2 })
        await yarat()
        #expect(okuma.durum == .hazir(yeni))
    }
}
