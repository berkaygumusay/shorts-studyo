import Testing
@testable import StudyoCekirdek

@MainActor
struct SilmeOturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let hedef = SilmeHedefi.is(ad: "x", baslik: "B x")

    private func modelYukle(_ ozellikler: Set<String> = ["is_sil", "is_yeniden_adlandir"], kilitli: Bool = false,
                            isDurumu: IsDurumu = .bitti) async throws -> StudyoModeli {
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        let yetenekler = Yetenekler(surum: 3, ozellikler: ozellikler)
        var durum = durumOrnegi(isler: [isOzetiOrnegi(ad: "x", durum: isDurumu, asama: .bitti)])
        durum.kilitli = kilitli
        api.ekle("durum", .tamam(durum: 200, veri: durum))
        api.ekle("yetenekler", .tamam(durum: 200, veri: yetenekler))
        model.baslat()
        let yuklendi = await bekle { model.durum == durum && model.yetenekler == yetenekler }
        if !yuklendi { model.durdur() }
        try #require(yuklendi)
        return model
    }

    private func onizlemeEkle(_ hedef: SilmeHedefi, yontem: String = "isSilmeOnizlemesi", kapi: Kapi? = nil) {
        let o = SilmeOnizlemesi(kimlik: hedef.kimlik, baslik: hedef.gorunenAd, ogeler: [],
                                toplamBayt: nil, paketVar: nil, uyarilar: [])
        api.ekle(yontem, .tamam(durum: 200, veri: o), kapi: kapi)
    }

    @Test func silme_hazir_onizleme_ve_birebir_onayla_tek_istek_atar() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        let onizlemeKapisi = Kapi()
        let silmeKapisi = Kapi()
        defer { onizlemeKapisi.ac(); silmeKapisi.ac() }
        onizlemeEkle(hedef, kapi: onizlemeKapisi)
        api.ekle("isSil", .tamam(durum: 200, veri: SilmeYaniti(silindi: true)), kapi: silmeKapisi)
        model.rota = .isKaydi("x")
        model.taslaklar.yaz("x", sha: "sha", metin: "taslak")
        model.taslaklar.notYaz("x", "not")
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)

        oturum.onayMetni = "x"
        #expect(!oturum.silinebilir)
        oturum.sil()
        #expect(api.cagri("isSil") == 0)

        onizlemeKapisi.ac()
        try #require(await bekle { oturum.onizleme.deger != nil })
        for yanlis in ["", "X", "x ", " x", "x\n"] {
            oturum.onayMetni = yanlis
            #expect(!oturum.silinebilir)
            oturum.sil()
        }
        oturum.onayMetni = "x"
        #expect(oturum.silinebilir)
        oturum.sil()
        #expect(!oturum.silinebilir)
        oturum.sil()
        try #require(await bekle { api.cagri("isSil") == 1 })

        silmeKapisi.ac()
        #expect(await bekle { model.silmeOnayi == nil })
        #expect(api.cagri("isSil") == 1)
        #expect(model.durum?.isler.isEmpty == true && model.rota == .ana)
        #expect(model.taslaklar.al("x") == nil && model.taslaklar.notAl("x") == nil)
    }

    @Test func eski_durum_yanitinda_silinen_is_geri_gelmez() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        let eskiDurum = try #require(model.durum)
        let eskiKapi = Kapi()
        let yeniKapi = Kapi()
        defer { eskiKapi.ac(); yeniKapi.ac() }
        api.ekle("durum", .tamam(durum: 200, veri: eskiDurum), kapi: eskiKapi)
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: yeniKapi)
        model.yenile()
        try #require(await bekle { api.cagri("durum") == 2 })

        model.silindi(hedef)
        eskiKapi.ac()
        try #require(await bekle { api.cagri("durum") == 3 })
        #expect(model.durum?.isler.isEmpty == true)
    }

    @Test func cakismanin_ardindan_is_ve_onay_acik_kalir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        onizlemeEkle(hedef)
        let durum = 409
        let ileti = "Bu iş kuyrukta bekliyor; önce kuyruktan çıkar."
        api.ekle("isSil", ApiSonuc<SilmeYaniti>.hata(durum: durum, ileti: ileti))
        model.rota = hedef.rota
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)
        try #require(await bekle { oturum.onizleme.deger != nil })

        oturum.onayMetni = "x"
        oturum.sil()
        #expect(await bekle { oturum.hata == ileti })
        #expect(oturum.silme.hataDurumu == durum)
        #expect(model.durum?.isler.map(\.ad) == ["x"] && model.rota == hedef.rota)
        #expect(model.silmeOnayi === oturum)
    }

    @Test func acik_onayin_uygunlugu_canli_kuyrukla_degisebilir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        let bosKuyruk = try #require(model.durum)
        var calisan = bosKuyruk
        calisan.sira = Sira(calisan: "is:x", bekleyenler: [])
        onizlemeEkle(hedef)
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)
        try #require(await bekle { oturum.onizleme.deger != nil })
        oturum.onayMetni = "x"
        #expect(oturum.silinebilir)

        api.ekle("durum", .tamam(durum: 200, veri: calisan))
        model.yenile()
        try #require(await bekle { model.durum == calisan })
        #expect(oturum.engel == "Çalışan iş silinemez")
        #expect(!oturum.silinebilir)
        oturum.sil()

        api.ekle("durum", .tamam(durum: 200, veri: bosKuyruk))
        model.yenile()
        try #require(await bekle { model.durum == bosKuyruk })
        #expect(api.cagri("isSil") == 0)
        #expect(oturum.engel == nil && oturum.silinebilir)
    }

    @Test func gelen_kilit_silme_ve_baslik_duzenlemeyi_kapatir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        var kilitli = try #require(model.durum)
        kilitli.kilitli = true
        onizlemeEkle(hedef)
        model.silmeyiAc(hedef)
        model.baslikDuzenlemeyiAc(ad: "x")
        try #require(model.silmeOnayi != nil && model.basligiDuzenlenen == "x")

        api.ekle("durum", .tamam(durum: 200, veri: kilitli))
        model.yenile()
        try #require(await bekle { model.kilitli })
        #expect(model.silmeOnayi == nil && model.basligiDuzenlenen == nil)
    }

    @Test(arguments: [false, true])
    func onizleme_404u_kaydin_yoklugunu_gosterir_ve_listeleri_bir_kez_yeniler(_ hazir: Bool) async throws {
        let paketler = try StudyoJSON.coz(PaketListesi.self, ornek("paketler.json"))
        api.ekle("paketler", .tamam(durum: 200, veri: paketler))
        let model = try await modelYukle()
        defer { model.durdur() }
        try #require(await bekle { model.paketListesi.paketler == paketler.paketler })
        if hazir { onizlemeEkle(hedef) }
        api.ekle("isSilmeOnizlemesi", ApiSonuc<SilmeOnizlemesi>.hata(durum: 404, ileti: "iş yok"))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("paketler", .tamam(durum: 200, veri: PaketListesi(paketler: [])))
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)
        if hazir {
            try #require(await bekle { oturum.onizleme.deger != nil })
            oturum.onizleme.yenile()
        }

        #expect(await bekle { oturum.onizleme.durum == .hata("Bu kayıt artık yok; silinmiş olabilir.") })
        #expect(await bekle { model.durum?.isler.isEmpty == true && model.paketListesi.paketler.isEmpty })
        #expect(api.cagri("durum") == 2 && api.cagri("paketler") == 2)
        #expect(model.silmeOnayi === oturum)
    }

    @Test func silinen_isin_baslik_duzenlemesi_kapanir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        model.baslikDuzenlemeyiAc(ad: "x")
        try #require(model.basligiDuzenlenen == "x")

        model.silindi(hedef)
        #expect(model.basligiDuzenlenen == nil)
    }

    @Test func durumdan_kaybolan_isin_baslik_duzenlemesi_kapanir_ve_silme_onayi_kalir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        onizlemeEkle(hedef)
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)
        model.baslikDuzenlemeyiAc(ad: "x")
        try #require(model.basligiDuzenlenen == "x")

        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        model.yenile()
        try #require(await bekle { model.durum?.isler.isEmpty == true })
        #expect(model.basligiDuzenlenen == nil)
        #expect(model.silmeOnayi === oturum)
    }

    @Test(arguments: [500, 404])
    func silmede_kismi_sonuc_veya_kayip_kayit_listeden_cikar_ve_onayda_gorunur(_ durum: Int) async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        onizlemeEkle(hedef)
        let ileti = "silme hedefi beklenen dizin değil"
        api.ekle("isSil", ApiSonuc<SilmeYaniti>.hata(durum: durum, ileti: durum == 500 ? ileti : "iş yok"))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        model.rota = hedef.rota
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)
        try #require(await bekle { oturum.onizleme.deger != nil })
        oturum.onayMetni = "x"
        try #require(oturum.silinebilir)

        oturum.sil()
        let beklenen = durum == 500
            ? "Silmenin bir kısmı yapılamadı: silme hedefi beklenen dizin değil. Kalanları Finder'da denetle."
            : "Bu kayıt artık yok."
        try #require(await bekle { oturum.hata == beklenen })
        #expect(oturum.silme.hataDurumu == durum)
        #expect(model.durum?.isler.isEmpty == true && model.rota == .ana)
        #expect(model.silmeOnayi === oturum && !oturum.silinebilir)

        oturum.sil()
        await yarat()
        #expect(api.cagri("isSil") == 1)
    }

    @Test func olumsuz_silme_yaniti_hata_gosterir_ve_yeniden_denenebilir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        onizlemeEkle(hedef)
        api.ekle("isSil", .tamam(durum: 200, veri: SilmeYaniti(silindi: false)))
        api.ekle("isSil", .tamam(durum: 200, veri: SilmeYaniti(silindi: true)))
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)
        try #require(await bekle { oturum.onizleme.deger != nil })
        oturum.onayMetni = "x"

        oturum.sil()
        #expect(await bekle { oturum.hata == "Sunucu silmeyi onaylamadı." })
        #expect(oturum.silinebilir && model.silmeOnayi === oturum)
        #expect(model.durum?.isler.map(\.ad) == ["x"])

        oturum.sil()
        #expect(await bekle { model.silmeOnayi == nil })
        #expect(api.cagri("isSil") == 2)
    }

    @Test func paket_silinince_yenileme_beklenmeden_listeden_cikar() async throws {
        let hedef = SilmeHedefi.paket(kimlik: "2026-11-21-bigfoot", ad: "bigfoot")
        let paketler = try StudyoJSON.coz(PaketListesi.self, ornek("paketler.json"))
        let listeKapisi = Kapi()
        defer { listeKapisi.ac() }
        api.ekle("paketler", .tamam(durum: 200, veri: paketler))
        api.ekle("paketler", .tamam(durum: 200, veri: PaketListesi(paketler: [])), kapi: listeKapisi)
        let model = try await modelYukle(["paket_sil"])
        defer { model.durdur() }
        try #require(await bekle { model.paketListesi.paketler == paketler.paketler })
        onizlemeEkle(hedef, yontem: "paketSilmeOnizlemesi")
        api.ekle("paketSil", .tamam(durum: 200, veri: SilmeYaniti(silindi: true)))
        model.rota = hedef.rota
        model.silmeyiAc(hedef)
        let oturum = try #require(model.silmeOnayi)
        try #require(await bekle { oturum.onizleme.deger != nil })

        oturum.onayMetni = hedef.kimlik
        oturum.sil()
        #expect(await bekle { model.silmeOnayi == nil })
        #expect(model.paketListesi.paketler.map(\.kimlik) == ["2026-11-14-ufo-ornek"])
        #expect(model.rota == .ana)
        #expect(api.cagri("paketSil") == 1 && api.cagri("isSil") == 0)
        #expect(await bekle { api.cagri("paketler") == 2 })
    }

    @Test func yeteneksiz_veya_kilitli_eylem_acilmaz_istek_atmaz() async throws {
        let yeteneksiz = try await modelYukle([])
        defer { yeteneksiz.durdur() }
        yeteneksiz.silmeyiAc(hedef)
        yeteneksiz.baslikDuzenlemeyiAc(ad: "x")
        let onizlemesiz = yeteneksiz.silmeOturumu(hedef)
        onizlemesiz.onizleme.baslat()
        yeteneksiz.baslikOturumu(ad: "x").kaydet("Yeni")
        #expect(yeteneksiz.silmeOnayi == nil && yeteneksiz.basligiDuzenlenen == nil)
        #expect(onizlemesiz.onizleme.durum == .gizli)
        yeteneksiz.durdur()

        let kilitli = try await modelYukle(kilitli: true)
        defer { kilitli.durdur() }
        kilitli.silmeyiAc(hedef)
        kilitli.baslikDuzenlemeyiAc(ad: "x")
        kilitli.baslikOturumu(ad: "x").kaydet("Yeni")
        #expect(kilitli.silmeOnayi == nil && kilitli.basligiDuzenlenen == nil)
        await yarat()
        #expect(api.cagri("isSilmeOnizlemesi") == 0 && api.cagri("isBasligiDegistir") == 0)
    }

    @Test func bos_ve_cok_satirli_baslik_istek_atmaz_ayni_baslik_duzenlemeyi_kapatir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        model.baslikDuzenlemeyiAc(ad: "x")
        let oturum = model.baslikOturumu(ad: "x")

        oturum.kaydet(" \n ")
        #expect(oturum.hata == Istemci.BASLIK_BOS && model.basligiDuzenlenen == "x")
        oturum.kaydet("Yeni\r\nBaşlık")
        #expect(oturum.hata == "Başlık tek satır olmalı ve denetim karakteri içermemeli" && model.basligiDuzenlenen == "x")
        oturum.kaydet(" B x ")
        #expect(model.basligiDuzenlenen == nil && oturum.hata == nil)
        await yarat()
        #expect(api.cagri("isBasligiDegistir") == 0)
    }

    @Test func baslik_siniri_ve_denetim_karakteri_calisan_isin_basligini_kaydederken_denetlenir() async throws {
        let model = try await modelYukle(isDurumu: .calisiyor)
        defer { model.durdur() }
        let baslik = String(repeating: "👩🏽‍💻", count: 120)
        api.ekle("isBasligiDegistir", .tamam(durum: 200, veri: BaslikYaniti(ad: "x", baslik: baslik)))
        model.baslikDuzenlemeyiAc(ad: "x")
        let oturum = model.baslikOturumu(ad: "x")

        oturum.kaydet(baslik + "a")
        #expect(oturum.hata == "Başlık en çok 120 karakter olabilir")
        oturum.kaydet("a\u{0007}b")
        #expect(oturum.hata == "Başlık tek satır olmalı ve denetim karakteri içermemeli")
        await yarat()
        #expect(api.cagri("isBasligiDegistir") == 0 && model.basligiDuzenlenen == "x")

        oturum.kaydet(baslik)
        #expect(await bekle { model.basligiDuzenlenen == nil })
        #expect(api.cagri("isBasligiDegistir") == 1)
        #expect(model.durum?.isler.first?.baslik == baslik && oturum.hata == nil)
    }

    @Test func baslik_yaniti_tek_istekle_basligi_degistirir_ve_duzenlemeyi_kapatir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("isBasligiDegistir", .tamam(durum: 200, veri: BaslikYaniti(ad: "x", baslik: "Sunucudaki başlık")), kapi: kapi)
        model.rota = .isKaydi("x")
        model.baslikDuzenlemeyiAc(ad: "x")
        let oturum = model.baslikOturumu(ad: "x")

        oturum.kaydet(" Yeni ")
        oturum.kaydet("Başka")
        try #require(await bekle { api.cagri("isBasligiDegistir") == 1 })
        kapi.ac()
        #expect(await bekle { model.basligiDuzenlenen == nil })
        #expect(api.cagri("isBasligiDegistir") == 1)
        #expect(model.durum?.isler.first?.baslik == "Sunucudaki başlık")
        #expect(model.durum?.isler.first?.ad == "x" && model.rota == .isKaydi("x"))
    }

    @Test func baslik_hatasi_duzenlemeyi_acik_birakir() async throws {
        let model = try await modelYukle()
        defer { model.durdur() }
        api.ekle("isBasligiDegistir", ApiSonuc<BaslikYaniti>.hata(durum: 423, ileti: "bütünlük kilidi"))
        model.baslikDuzenlemeyiAc(ad: "x")
        let oturum = model.baslikOturumu(ad: "x")

        oturum.kaydet("Yeni")
        #expect(await bekle { oturum.hata == "bütünlük kilidi" })
        #expect(model.basligiDuzenlenen == "x" && model.durum?.isler.first?.baslik == "B x")
    }
}
