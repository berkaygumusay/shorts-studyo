import Testing
@testable import StudyoCekirdek

@MainActor
struct B4OturumlariTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()

    private func modelYukle(_ ozellikler: Set<String>) async throws -> StudyoModeli {
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        let yetenekler = Yetenekler(surum: 3, ozellikler: ozellikler)
        api.ekle("yetenekler", .tamam(durum: 200, veri: yetenekler))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        model.baslat()
        let yuklendi = await bekle { model.yetenekler == yetenekler }
        if !yuklendi { model.durdur() }
        try #require(yuklendi)
        return model
    }

    private func isYukle(_ model: StudyoModeli, asama: Asama = .bitti) async throws -> IsOturumu {
        let oturum = model.isOturumu("x-1")
        let kayit = isOrnegi(asama: asama, durum: asama == .bitti ? .bitti : .calisiyor)
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(kayit)))
        oturum.baslat()
        let yuklendi = await bekle { oturum.veri?.kayit == kayit }
        if !yuklendi { oturum.durdur() }
        try #require(yuklendi)
        return oturum
    }

    @Test func todo_bos_metin_istek_atmaz_ve_sinir_iletisi() async throws {
        let model = try await modelYukle(["todolar"])
        defer { model.durdur() }
        let oturum = model.todoOturumu()
        oturum.ekle(metin: " \n ", is: nil)
        await yarat()
        #expect(api.cagri("todoEkle") == 0)
        #expect(oturum.hata == "Not 1 ile 500 karakter arasında olmalı")

        api.ekle("todoEkle", ApiSonuc<TodoListesi>.hata(durum: 409, ileti: "sinir"))
        oturum.ekle(metin: "Not", is: nil)
        #expect(await bekle { oturum.hata == "En çok 500 yapılacak tutulabilir" })
        #expect(api.cagri("todoEkle") == 1)
    }

    @Test func todo_eszamanli_yazmalari_engeller_ve_yaniti_uygular() async throws {
        let model = try await modelYukle(["todolar"])
        defer { model.durdur() }
        let oturum = model.todoOturumu()
        let liste = try StudyoJSON.coz(TodoListesi.self, ornek("v3/todolar.json"))
        let todo = try #require(liste.ogeler.first)
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("todoEkle", .tamam(durum: 200, veri: liste), kapi: kapi)

        oturum.ekle(metin: todo.metin, is: todo.is)
        let gonderildi = await bekle { api.cagri("todoEkle") == 1 }
        try #require(gonderildi)
        oturum.ekle(metin: "İkinci", is: nil)
        oturum.sil(todo)
        await yarat()
        #expect(api.cagri("todoEkle") == 1 && api.cagri("todoSil") == 0)

        kapi.ac()
        #expect(await bekle { oturum.okuma.deger == liste })
        #expect(oturum.acikSayisi == 2)
        #expect(oturum.hata == nil)
    }

    @Test func kuyruk_409_sonrasi_yeniden_okunur() async throws {
        let model = try await modelYukle(["kuyruk"])
        defer { model.durdur() }
        let oturum = model.kuyrukOturumu()
        let bir = KuyrukOgesi(etiket: "is:x-1", tur: "is", ad: "x-1", baslik: nil, sira: 1, asama: nil, tahminMs: nil)
        let iki = KuyrukOgesi(etiket: "kesif:k-1", tur: "kesif", ad: "k-1", baslik: nil, sira: 2, asama: nil, tahminMs: nil)
        oturum.okuma.uygula(KuyrukDurumu(calisan: nil, bekleyenler: [bir, iki]))
        let yeni = KuyrukDurumu(calisan: bir, bekleyenler: [iki])
        api.ekle("kuyrukSirala", ApiSonuc<KuyrukDurumu>.hata(durum: 409, ileti: "kuyruk_degisti"))
        api.ekle("kuyruk", .tamam(durum: 200, veri: yeni))

        oturum.tasi(etiket: iki.etiket, yukari: true)
        #expect(await bekle { oturum.okuma.deger == yeni })
        #expect(oturum.hata == "Kuyruk bu arada değişti; yeniden okundu")
        #expect(api.cagri("kuyrukSirala") == 1 && api.cagri("kuyruk") == 1)
    }

    @Test(arguments: [false, true])
    func varyant_bitmemis_iste_veya_sinirda_istek_atmaz(bitti: Bool) async throws {
        let model = try await modelYukle(["varyantlar"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model, asama: bitti ? .bitti : .uretim)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.varyantOturumu()
        var liste = try StudyoJSON.coz(VaryantListesi.self, ornek("v3/varyantlar.json"))
        if bitti {
            let varyant = try #require(liste.ogeler.first)
            liste.ogeler = ["v-1", "v-2", "v-3"].map { kimlik in
                var oge = varyant
                oge.kimlik = kimlik
                return oge
            }
        }
        oturum.okuma.uygula(liste)

        oturum.uret(kanca: "Yeni kanca")
        await yarat()
        #expect(api.cagri("varyantUret") == 0)
        #expect(oturum.hata != nil)
    }

    @Test func varyant_ayni_kanca_calisirken_istek_atmaz() async throws {
        let model = try await modelYukle(["varyantlar"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.varyantOturumu()
        var liste = try StudyoJSON.coz(VaryantListesi.self, ornek("v3/varyantlar.json"))
        liste.ogeler[0].durum = "calisiyor"
        oturum.okuma.uygula(liste)

        oturum.uret(kanca: liste.ogeler[0].kanca)
        await yarat()
        #expect(api.cagri("varyantUret") == 0)
        #expect(oturum.hata != nil)
    }

    @Test func cekim_yeniden_kaynak_yokken_istek_atmaz() async throws {
        let model = try await modelYukle(["cekim_yeniden"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.cekimYenidenOturumu()
        oturum.kaynaklarVar = false

        oturum.uret(sira: 0, not: "")
        await yarat()
        #expect(api.cagri("cekimYeniden") == 0)
        #expect(oturum.hata == "Ham kaynak videolar silindi; bu çekim yeniden üretilemez")
    }

    @Test func cekim_yeniden_basarisinda_is_ve_model_yenilenir() async throws {
        let model = try await modelYukle(["cekim_yeniden"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.cekimYenidenOturumu()
        oturum.kaynaklarVar = true
        let yeniKayit = isOrnegi(asama: .uretim, durum: .sirada)
        let yeniDurum = durumYaniti(bekleyenler: ["is:x-1"])
        api.ekle("cekimYeniden", .tamam(durum: 202, veri: yeniKayit))
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(yeniKayit)))
        api.ekle("durum", .tamam(durum: 200, veri: yeniDurum))

        oturum.uret(sira: 0, not: "")
        #expect(await bekle { isOturumu.veri?.kayit == yeniKayit && model.durum == yeniDurum })
        #expect(api.cagri("cekimYeniden") == 1)
    }
}
