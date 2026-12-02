import Testing
@testable import StudyoCekirdek

@MainActor
struct AyarlarB6OturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let yetenekler: Set<String> = ["oncelik", "ayni_konu_coklu"]
    let normal = OncelikDurumu(kip: "normal", aciklama: "İlk açıklama.")
    let sessiz = OncelikDurumu(kip: "sessiz", aciklama: "Yeni açıklama.")
    let tek = UretimAyari(ayniKonuEnCok: 1)

    private func modelYukle(_ ozellikler: Set<String>, kilitli: Bool = false) async throws -> StudyoModeli {
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        let katalog = Yetenekler(surum: 3, ozellikler: ozellikler)
        api.ekle("yetenekler", .tamam(durum: 200, veri: katalog))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(kilitli: kilitli)))
        model.baslat()
        let yuklendi = await bekle { model.yetenekler == katalog && model.durum != nil }
        if !yuklendi { model.durdur() }
        try #require(yuklendi)
        return model
    }

    private func okumalariHazirla(_ oturum: AyarlarB6Oturumu) async throws {
        api.ekle("oncelik", .tamam(durum: 200, veri: normal))
        api.ekle("uretimAyari", .tamam(durum: 200, veri: tek))
        oturum.baslat()
        try #require(await bekle { oturum.oncelik.deger == normal && oturum.uretim.deger == tek })
    }

    @Test func yetenekler_okumalari_ayri_ayri_acar() async throws {
        let model = try await modelYukle(["oncelik"])
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        api.ekle("oncelik", .tamam(durum: 200, veri: normal))
        oturum.baslat()
        try #require(await bekle { oturum.oncelik.deger == normal })
        #expect(api.cagri("oncelik") == 1)
        #expect(oturum.uretim.durum == .gizli)
        #expect(api.cagri("uretimAyari") == 0)
    }

    @Test func yalniz_paralel_yetenegi_de_ayari_okur_ve_hata_sunucu_degerini_korur() async throws {
        let model = try await modelYukle(["paralel_uretim"])
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        let ayar = UretimAyari(ayniKonuEnCok: 2, paralel: false)
        api.ekle("uretimAyari", .tamam(durum: 200, veri: ayar))
        oturum.baslat()
        try #require(await bekle { oturum.uretim.deger == ayar })
        #expect(!oturum.uretimVar && oturum.paralelUretimVar)

        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("uretimAyarla", ApiSonuc<UretimAyari>.hata(durum: 423, ileti: "Sunucu kilitli."), kapi: kapi)
        oturum.uretimAyarla(paralel: true)
        oturum.uretimAyarla(paralel: true)
        try #require(await bekle { api.cagri("uretimAyarla") == 1 })
        #expect(oturum.bekliyor && oturum.uretim.deger == ayar)
        kapi.ac()
        try #require(await bekle { oturum.uretimKaydi.hataDurumu == 423 })
        #expect(!oturum.bekliyor && oturum.uretim.deger == ayar)
        #expect(api.cagri("uretimAyarla") == 1)
    }

    @Test func yetenekler_yokken_okuma_ve_yazma_baslamaz() async throws {
        let model = try await modelYukle([])
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        oturum.baslat()
        #expect(oturum.oncelik.durum == .gizli && oturum.uretim.durum == .gizli)
        oturum.oncelik.uygula(normal)
        oturum.uretim.uygula(tek)
        oturum.oncelikAyarla(kip: "sessiz")
        oturum.uretimAyarla(ayniKonuEnCok: 2)
        await yarat()
        #expect(api.cagri("oncelik") == 0 && api.cagri("uretimAyari") == 0)
        #expect(api.cagri("oncelikAyarla") == 0 && api.cagri("uretimAyarla") == 0)
    }

    @Test func model_kilitliyken_ayarlar_yazilmaz() async throws {
        let model = try await modelYukle(yetenekler, kilitli: true)
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        try await okumalariHazirla(oturum)
        oturum.oncelikAyarla(kip: "sessiz")
        oturum.uretimAyarla(ayniKonuEnCok: 2)
        await yarat()
        #expect(api.cagri("oncelikAyarla") == 0 && api.cagri("uretimAyarla") == 0)
    }

    @Test func istek_surerken_ikinci_gonderim_yok_ve_sunucu_yaniti_uygulanir() async throws {
        let model = try await modelYukle(yetenekler)
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        try await okumalariHazirla(oturum)
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("oncelikAyarla", .tamam(durum: 200, veri: sessiz), kapi: kapi)

        oturum.oncelikAyarla(kip: "sessiz")
        try #require(await bekle { api.cagri("oncelikAyarla") == 1 })
        #expect(oturum.bekliyor)
        #expect(oturum.oncelik.deger == normal)
        oturum.oncelikAyarla(kip: "sessiz")
        oturum.uretimAyarla(ayniKonuEnCok: 2)
        await yarat()
        #expect(api.cagri("oncelikAyarla") == 1 && api.cagri("uretimAyarla") == 0)
        kapi.ac()
        try #require(await bekle { !oturum.bekliyor && oturum.oncelik.deger == sessiz })

        let coklu = UretimAyari(ayniKonuEnCok: 3)
        api.ekle("uretimAyarla", .tamam(durum: 200, veri: coklu))
        oturum.uretimAyarla(ayniKonuEnCok: 3)
        #expect(await bekle { !oturum.bekliyor && oturum.uretim.deger == coklu })
    }

    @Test func iki_ucta_da_423_iletisi_gosterilir_ve_deger_korunur() async throws {
        let model = try await modelYukle(yetenekler)
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        try await okumalariHazirla(oturum)
        api.ekle("oncelikAyarla", ApiSonuc<OncelikDurumu>.hata(durum: 423, ileti: "Sunucu kilitli."))
        api.ekle("uretimAyarla", ApiSonuc<UretimAyari>.hata(durum: 423, ileti: "Sunucu kilitli."))
        oturum.oncelikAyarla(kip: "sessiz")
        try #require(await bekle { oturum.oncelikKaydi.hataDurumu == 423 })
        #expect(oturum.oncelikKaydi.hata == "Sunucu kilitli.")
        #expect(oturum.oncelik.deger == normal && !oturum.bekliyor)
        oturum.uretimAyarla(ayniKonuEnCok: 2)
        try #require(await bekle { oturum.uretimKaydi.hataDurumu == 423 })
        #expect(oturum.uretimKaydi.hata == "Sunucu kilitli.")
        #expect(oturum.uretim.deger == tek && !oturum.bekliyor)
    }

    @Test func bilinmeyen_kip_degisiklige_kapalidir() async throws {
        let model = try await modelYukle(yetenekler)
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        oturum.oncelik.uygula(.init(kip: "yeni-kip", aciklama: "Sunucunun açıklaması."))
        oturum.oncelikAyarla(kip: "normal")
        oturum.oncelikAyarla(kip: "sessiz")
        await yarat()
        #expect(api.cagri("oncelikAyarla") == 0)
    }

    @Test func yeniden_okuma_basarisizsa_onceki_kip_yerine_hata_gosterilir() async throws {
        let model = try await modelYukle(yetenekler)
        defer { model.durdur() }
        let oturum = model.ayarlarB6Oturumu()
        try await okumalariHazirla(oturum)
        api.ekle("oncelik", ApiSonuc<OncelikDurumu>.hata(durum: 0, ileti: "Ayar okunamadı."))
        api.ekle("uretimAyari", .tamam(durum: 200, veri: tek))
        oturum.baslat()
        #expect(await bekle { oturum.oncelik.durum == .hata("Ayar okunamadı.") })
        #expect(oturum.oncelik.deger == nil)
    }
}
