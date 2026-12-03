import Testing
@testable import StudyoCekirdek

struct KuyrukBasaAlmaTestleri {
    @Test func hedef_basa_tasinir_kalanlarin_sirasi_korunur() {
        let sira = ["is:a", "kesif:b", "yaz:c", "varyant:d:v-1"]
        let durumlar: [(sira: [String], hedef: String, beklenen: [String]?)] = [
            (sira, "is:a", ["is:a", "kesif:b", "yaz:c", "varyant:d:v-1"]),
            (sira, "kesif:b", ["kesif:b", "is:a", "yaz:c", "varyant:d:v-1"]),
            (sira, "varyant:d:v-1", ["varyant:d:v-1", "is:a", "kesif:b", "yaz:c"]),
            (sira, "varyant:d", nil),
            (["is:a"], "is:a", ["is:a"]),
            ([], "is:a", nil),
        ]
        for durum in durumlar {
            #expect(basaAlinmisSira(durum.sira, etiket: durum.hedef) == durum.beklenen)
        }
    }
}
@MainActor
struct B4OturumlariTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()

    private func modelYukle(_ ozellikler: Set<String>, kilitli: Bool = false) async throws -> StudyoModeli {
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        let yetenekler = Yetenekler(surum: 3, ozellikler: ozellikler)
        api.ekle("yetenekler", .tamam(durum: 200, veri: yetenekler))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(kilitli: kilitli)))
        model.baslat()
        let yuklendi = await bekle { model.yetenekler == yetenekler && model.durum != nil }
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

    @Test func yayinKaydiIkiTiktaBirIstekAtarVePaketiYeniler() async throws {
        let model = try await modelYukle(["yayin_paketi", "yayin_varyasyonlari"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.yayinOturumu()
        defer { oturum.durdur() }
        let paket = try StudyoJSON.coz(YayinPaketi.self, ornek("v3/yayin.json"))
        oturum.okuma.uygula(paket)
        var secim = try #require(paket.secim)
        secim.baslik = "Yeni başlık"
        var yenilenen = paket
        yenilenen.secim = secim
        yenilenen.aciklama = "Yenilenen paket"
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("yayinSecim", .tamam(durum: 200, veri: secim), kapi: kapi)
        api.ekle("yayinPaketi", .tamam(durum: 200, veri: yenilenen))

        oturum.kaydet(.init(baslik: String(repeating: "x", count: 101)))
        #expect(oturum.hata != nil)
        #expect(api.cagri("yayinSecim") == 0)
        oturum.kaydet(.init(kapak: 6))
        #expect(oturum.hata == "Seçilen kapak artık pakette yok.")
        #expect(api.cagri("yayinSecim") == 0)

        oturum.kaydet(.init(baslik: secim.baslik))
        try #require(await bekle { api.cagri("yayinSecim") == 1 })
        oturum.kaydet(.init(baslik: secim.baslik))
        oturum.oner()
        #expect(oturum.kaydediyor)
        kapi.ac()
        #expect(await bekle { oturum.okuma.deger == yenilenen })
        #expect(api.cagri("yayinSecim") == 1 && api.cagri("yayinOner") == 0 && api.cagri("yayinPaketi") == 1)
        #expect(!oturum.kaydediyor && oturum.hata == nil)
        oturum.kaydet(.init(baslik: secim.baslik))
        await yarat()
        #expect(api.cagri("yayinSecim") == 1)
    }

    @Test func yayinOnerisi202denSonraGuncelVaryasyonlariOkur() async throws {
        let model = try await modelYukle(["yayin_paketi", "yayin_varyasyonlari"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.yayinOturumu(uyu: { _ in })
        defer { oturum.durdur() }
        let paket = try StudyoJSON.coz(YayinPaketi.self, ornek("v3/yayin.json"))
        oturum.okuma.uygula(paket)
        var yenilenen = paket
        yenilenen.varyasyonlar?.basliklar[0] = "Yeni öneri"
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("yayinOner", .tamam(durum: 202, veri: Bos()))
        api.ekle("yayinPaketi", .tamam(durum: 200, veri: paket))
        api.ekle("yayinPaketi", .tamam(durum: 200, veri: yenilenen), kapi: kapi)

        oturum.oner()
        try #require(await bekle { api.cagri("yayinPaketi") == 2 })
        oturum.oner()
        #expect(oturum.oneriyor)
        kapi.ac()
        #expect(await bekle { oturum.okuma.deger == yenilenen && !oturum.oneriyor })
        #expect(api.cagri("yayinOner") == 1 && api.cagri("yayinPaketi") == 2)
    }

    @Test func yayinYetenegiYoksaYazmaIstegiAtmaz() async throws {
        let model = try await modelYukle(["yayin_paketi"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.yayinOturumu()
        oturum.okuma.uygula(try StudyoJSON.coz(YayinPaketi.self, ornek("v3/yayin.json")))
        oturum.kaydet(.init(baslik: "Yeni"))
        oturum.oner()
        await yarat()
        #expect(api.cagri("yayinSecim") == 0 && api.cagri("yayinOner") == 0)
    }

    @Test func bakim_temizleme_iki_tikta_bir_istek_ve_kilit_iletisi() async throws {
        let model = try await modelYukle(["bakim", "bakim_temizle"])
        defer { model.durdur() }
        let oturum = model.bakimOturumu()
        defer { oturum.durdur() }
        let ozet = try StudyoJSON.coz(BakimOzeti.self, ornek("v3/bakim.json"))
        oturum.okuma.uygula(ozet)
        api.ekle("bakimTemizle", ApiSonuc<BakimTemizlemeYaniti>.hata(durum: 423, ileti: "kilitli"))

        oturum.temizle(anahtarlar: ["kaynaklar"], isler: [])
        #expect(!oturum.bekliyor)
        oturum.temizle(anahtarlar: ["kaynaklar"], isler: ["rdr2-ornek-konu"])
        oturum.temizle(anahtarlar: ["kaynaklar"], isler: ["rdr2-ornek-konu"])

        #expect(await bekle { oturum.hata == "Sunucu kilitli; temizlik yapılamadı" })
        #expect(api.cagri("bakimTemizle") == 1)
        #expect(api.cagri("bakim") == 0)
    }

    @Test func bakim_temizleme_400_sunucu_iletisini_korur() async throws {
        let model = try await modelYukle(["bakim", "bakim_temizle"])
        defer { model.durdur() }
        let oturum = model.bakimOturumu()
        defer { oturum.durdur() }
        let ileti = "temizlenecek işleri seç"
        api.ekle("bakimTemizle", ApiSonuc<BakimTemizlemeYaniti>.hata(durum: 400, ileti: ileti))

        oturum.temizle(anahtarlar: ["kaynaklar"], isler: ["rdr2-ornek-konu"])

        #expect(await bekle { api.cagri("bakimTemizle") == 1 && !oturum.bekliyor })
        #expect(oturum.hata == ileti)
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
        #expect(oturum.acikSayisi == 3)
        #expect(oturum.hata == nil)
    }

    @Test func todo_onerisi_ayni_metin_ve_isle_kalici_olur() async throws {
        let model = try await modelYukle(["todolar"])
        defer { model.durdur() }
        let oturum = model.todoOturumu()
        let liste = try StudyoJSON.coz(TodoListesi.self, ornek("v3/todolar.json"))
        api.ekle("todoEkle", .tamam(durum: 200, veri: liste))
        let oneri = TodoOnerisi(tur: "izin_istenmedi", metin: "Klip izni iste", is: "x-1")

        oturum.oneriyiTodoYap(oneri)
        #expect(await bekle { oturum.okuma.deger == liste })
        #expect(api.todoEklemeleri == [.init(metin: oneri.metin, isAdi: oneri.is)])
    }

    @Test func todo_gecersiz_kimlikte_istek_atmaz_ve_tasima_tek_sira_gonderir() async throws {
        let model = try await modelYukle(["todolar"])
        defer { model.durdur() }
        let oturum = model.todoOturumu()
        var liste = try StudyoJSON.coz(TodoListesi.self, ornek("v3/todolar.json"))
        let bir = try #require(liste.ogeler.first)
        let gecersiz = Todo(kimlik: "t-kisa", metin: "Not", bitti: false, is: nil, sira: 1, olusturma: "", guncelleme: "")
        liste.ogeler.append(gecersiz)
        oturum.okuma.uygula(liste)

        oturum.bittiDegistir(gecersiz)
        oturum.metniDegistir(gecersiz, "Yeni not")
        oturum.sil(gecersiz)
        oturum.tasi(gecersiz, yukari: true)
        await yarat()
        #expect(api.cagri("todoGuncelle") == 0 && api.cagri("todoSil") == 0)

        var iki = gecersiz
        iki.kimlik = "t-ornek00002"
        iki.is = bir.is  // gruplu taşıma: komşu aynı işten
        liste.ogeler = [bir, iki]
        oturum.okuma.uygula(liste)
        api.ekle("todoGuncelle", .tamam(durum: 200, veri: liste))
        oturum.tasi(iki, yukari: true)
        #expect(await bekle { api.cagri("todoGuncelle") == 1 && !oturum.yaziyor })
        #expect(api.todoGuncellemeleri == [.init(kimlik: iki.kimlik, metin: nil, bitti: nil, sira: 0)])
    }

    @Test func todo_yukari_tasirken_aradaki_biten_ogeyi_atlar() async throws {
        let model = try await modelYukle(["todolar"])
        defer { model.durdur() }
        let oturum = model.todoOturumu()
        var liste = try StudyoJSON.coz(TodoListesi.self, ornek("v3/todolar.json"))
        let onceki = try #require(liste.ogeler.first)
        let biten = Todo(kimlik: "t-ornek00002", metin: "Biten", bitti: true, is: onceki.is,
                         sira: onceki.sira + 1, olusturma: "", guncelleme: "")
        let tasinan = Todo(kimlik: "t-ornek00003", metin: "Taşınan", bitti: false, is: onceki.is,
                           sira: onceki.sira + 2, olusturma: "", guncelleme: "")
        liste.ogeler = [onceki, biten, tasinan]
        oturum.okuma.uygula(liste)
        var yukariCikan = tasinan
        var asagiInen = onceki
        yukariCikan.sira = onceki.sira
        asagiInen.sira = tasinan.sira
        liste.ogeler = [yukariCikan, biten, asagiInen]
        api.ekle("todoGuncelle", .tamam(durum: 200, veri: liste))

        oturum.tasi(tasinan, yukari: true)

        #expect(await bekle { api.cagri("todoGuncelle") == 1 && !oturum.yaziyor })
        #expect(api.todoGuncellemeleri == [.init(kimlik: tasinan.kimlik, metin: nil, bitti: nil, sira: onceki.sira)])
        #expect(oturum.okuma.deger == liste)
    }

    @Test func todo_tasima_komsuyu_yalniz_ayni_isten_secer() async throws {
        let model = try await modelYukle(["todolar"])
        defer { model.durdur() }
        let oturum = model.todoOturumu()
        var liste = try StudyoJSON.coz(TodoListesi.self, ornek("v3/todolar.json"))
        let a1 = Todo(kimlik: "t-ornek00011", metin: "A1", bitti: false, is: "a", sira: 1, olusturma: "", guncelleme: "")
        let b1 = Todo(kimlik: "t-ornek00012", metin: "B1", bitti: false, is: "b", sira: 2, olusturma: "", guncelleme: "")
        let a2 = Todo(kimlik: "t-ornek00013", metin: "A2", bitti: false, is: "a", sira: 3, olusturma: "", guncelleme: "")
        liste.ogeler = [a1, b1, a2]
        oturum.okuma.uygula(liste)

        // B grubunun tek öğesi: başka işin komşusuyla yer değiştirmez, istek gitmez.
        oturum.tasi(b1, yukari: true)
        oturum.tasi(b1, yukari: false)
        #expect(api.cagri("todoGuncelle") == 0)

        api.ekle("todoGuncelle", .tamam(durum: 200, veri: liste))
        oturum.tasi(a2, yukari: true)
        #expect(await bekle { api.cagri("todoGuncelle") == 1 && !oturum.yaziyor })
        #expect(api.todoGuncellemeleri == [.init(kimlik: a2.kimlik, metin: nil, bitti: nil, sira: a1.sira)])
    }

    private func suruklemeListesi() -> KuyrukDurumu {
        let ajan = KuyrukOgesi(etiket: "kesif:d", tur: "kesif", ad: "d", baslik: nil,
                               sira: 0, asama: nil, tahminMs: nil, serit: "ajan")
        let motor = KuyrukOgesi(etiket: "bakim:b", tur: "bakim", ad: nil, baslik: nil,
                                sira: 0, asama: nil, tahminMs: nil, serit: "motor")
        return KuyrukDurumu(calisan: ajan, bekleyenler: [
            KuyrukOgesi(etiket: "is:a", tur: "is", ad: "a", baslik: nil, sira: 1, asama: nil, tahminMs: nil),
            KuyrukOgesi(etiket: "kesif:c", tur: "kesif", ad: "c", baslik: nil, sira: 2, asama: nil, tahminMs: nil),
            KuyrukOgesi(etiket: "yaz:ayar", tur: "diger", ad: nil, baslik: nil, sira: 3, asama: nil, tahminMs: nil),
        ], calisanlar: [ajan, motor])
    }

    @Test func surukleme_tam_kumeyi_gonderir_yaniti_bekler_ve_durumu_yeniler() async throws {
        let model = try await modelYukle(["kuyruk"])
        defer { model.durdur() }
        let oturum = model.kuyrukOturumu()
        let onceki = suruklemeListesi()
        oturum.okuma.uygula(onceki)
        var yanit = onceki
        yanit.bekleyenler = [onceki.bekleyenler[1], onceki.bekleyenler[0], onceki.bekleyenler[2]]
        for i in yanit.bekleyenler.indices { yanit.bekleyenler[i].sira = i + 1 }
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("kuyrukSirala", .tamam(durum: 200, veri: yanit), kapi: kapi)
        api.ekle("kuyruk", .tamam(durum: 200, veri: yanit))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(bekleyenler: ["kesif:c", "is:a", "yaz:ayar"])))

        oturum.surukle(tasinan: "is:a", hedef: "kesif:c", sonrasina: true)
        try #require(await bekle { api.cagri("kuyrukSirala") == 1 })
        #expect(oturum.okuma.deger == onceki)
        #expect(oturum.siralama.bekliyor)
        oturum.surukle(tasinan: "kesif:c", hedef: "is:a", sonrasina: false)
        await yarat()
        #expect(api.kuyrukSiralamalari == [["kesif:c", "is:a", "yaz:ayar"]])

        kapi.ac()
        #expect(await bekle { oturum.okuma.deger == yanit && api.cagri("kuyruk") == 1 && api.cagri("durum") == 2 })
        #expect(!oturum.siralama.bekliyor)
    }

    @Test(arguments: [true, false])
    func kenarda_tasima_gorunen_komsuyu_kullanir_ve_tam_kumeyi_gonderir(yukari: Bool) async throws {
        let model = try await modelYukle(["kuyruk"])
        defer { model.durdur() }
        let oturum = model.kuyrukOturumu()
        var onceki = suruklemeListesi()
        onceki.bekleyenler.swapAt(1, 2)
        for i in onceki.bekleyenler.indices { onceki.bekleyenler[i].sira = i + 1 }
        oturum.okuma.uygula(onceki)
        api.ekle("kuyrukSirala", ApiSonuc<KuyrukDurumu>.hata(durum: 400, ileti: "test"))

        let gorunen = ["is:a", "kesif:c"]
        oturum.tasi(etiket: yukari ? "kesif:c" : "is:a", yukari: yukari, gorunenEtiketler: gorunen)
        try #require(await bekle { api.biten("kuyrukSirala") == 1 })
        let beklenen = yukari ? ["kesif:c", "is:a", "yaz:ayar"] : ["yaz:ayar", "kesif:c", "is:a"]
        #expect(api.kuyrukSiralamalari == [beklenen])
    }

    @Test func surukleme_kilitliyken_istek_atmaz() async throws {
        let model = try await modelYukle(["kuyruk"], kilitli: true)
        defer { model.durdur() }
        let oturum = model.kuyrukOturumu()
        oturum.okuma.uygula(suruklemeListesi())

        oturum.surukle(tasinan: "kesif:c", hedef: "is:a", sonrasina: false)
        await yarat()
        #expect(api.kuyrukSiralamalari.isEmpty)
    }

    @Test func surukleme_okunmamis_listeden_veya_calisan_ogeden_istek_atmaz() async throws {
        let model = try await modelYukle(["kuyruk"])
        defer { model.durdur() }
        let oturum = model.kuyrukOturumu()
        oturum.surukle(tasinan: "kesif:c", hedef: "is:a", sonrasina: false)
        oturum.okuma.uygula(suruklemeListesi())

        for calisan in ["bakim:b", "kesif:d"] {
            #expect(!oturum.surukle(tasinan: calisan, hedef: "kesif:c", sonrasina: true))
            #expect(!oturum.surukle(tasinan: "kesif:c", hedef: calisan, sonrasina: false))
        }
        await yarat()
        #expect(api.kuyrukSiralamalari.isEmpty)
    }

    @Test func surukleme_409_sonrasi_yeniden_okunur() async throws {
        let model = try await modelYukle(["kuyruk"])
        defer { model.durdur() }
        let oturum = model.kuyrukOturumu()
        let onceki = suruklemeListesi()
        oturum.okuma.uygula(onceki)
        var calisan = onceki.bekleyenler[1]
        calisan.sira = 0
        var bekleyen = onceki.bekleyenler[2]
        bekleyen.sira = 1
        let yeni = KuyrukDurumu(calisan: calisan, bekleyenler: [bekleyen])
        api.ekle("kuyrukSirala", ApiSonuc<KuyrukDurumu>.hata(durum: 409, ileti: "kuyruk_degisti"))
        api.ekle("kuyruk", .tamam(durum: 200, veri: yeni))

        oturum.surukle(tasinan: "kesif:c", hedef: "is:a", sonrasina: false)
        #expect(await bekle { oturum.okuma.deger == yeni })
        #expect(oturum.hata == "Kuyruk bu arada değişti; yeniden okundu")
        #expect(api.cagri("kuyrukSirala") == 1 && api.cagri("kuyruk") == 1)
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

    @Test func basa_alma_yanitindan_sonra_kuyruktaki_yeni_kayit_okunur() async throws {
        let model = try await modelYukle(["kuyruk"])
        defer { model.durdur() }
        let oturum = model.kuyrukOturumu()
        let bir = KuyrukOgesi(etiket: "is:x-1", tur: "is", ad: "x-1", baslik: nil, sira: 1, asama: nil, tahminMs: nil)
        let iki = KuyrukOgesi(etiket: "kesif:k-1", tur: "kesif", ad: "k-1", baslik: nil, sira: 2, asama: nil, tahminMs: nil)
        let onceki = KuyrukDurumu(calisan: nil, bekleyenler: [bir, iki])
        let uc = KuyrukOgesi(etiket: "is:x-2", tur: "is", ad: "x-2", baslik: nil, sira: 3, asama: nil, tahminMs: nil)
        var siraliBir = bir, siraliIki = iki
        siraliBir.sira = 2
        siraliIki.sira = 1
        let siralanmis = KuyrukDurumu(calisan: nil, bekleyenler: [siraliIki, siraliBir])
        let guncel = KuyrukDurumu(calisan: nil, bekleyenler: [siraliIki, siraliBir, uc])
        let eskiOkuma = Kapi(iptalDuyarli: false)
        defer { eskiOkuma.ac() }
        oturum.okuma.uygula(onceki)
        api.ekle("kuyruk", .tamam(durum: 200, veri: onceki), kapi: eskiOkuma, iptaliYoksay: true)
        api.ekle("kuyruk", .tamam(durum: 200, veri: guncel))
        api.ekle("kuyrukSirala", .tamam(durum: 200, veri: siralanmis))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))

        oturum.okuma.yenile()
        try #require(await bekle { api.cagri("kuyruk") == 1 })
        oturum.basaAl(etiket: iki.etiket)
        #expect(await bekle { oturum.okuma.deger == guncel })
        #expect(api.cagri("kuyrukSirala") == 1)
        eskiOkuma.ac()
        #expect(await bekle { api.biten("kuyruk") == 2 })
        await yarat()
        #expect(oturum.okuma.deger == guncel)
    }

    @Test(arguments: [(false, false), (true, false), (true, true)])
    func varyant_bitmemis_iste_veya_sinirda_istek_atmaz(bitti: Bool, eskiVar: Bool) async throws {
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
                if eskiVar && kimlik == "v-3" {
                    oge.durum = "eski"
                    oge.medya = nil
                }
                return oge
            }
        }
        oturum.okuma.uygula(liste)

        oturum.uret(kanca: "Yeni kanca")
        await yarat()
        #expect(api.cagri("varyantUret") == 0)
        #expect(oturum.hata == (bitti ? Istemci.VARYANT_SINIRI : "Varyant üretmek için iş bitmiş olmalı"))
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

    @Test(arguments: [
        (507, "disk boş alanı 2 GB'tan az", Istemci.VARYANT_DISK_DOLU),
        (422, "x", "x"),
    ])
    func varyant_yalniz_507_iletisini_degistirir(ornekYanit: (Int, String, String)) async throws {
        let (durum, sunucuIletisi, beklenenIleti) = ornekYanit
        let model = try await modelYukle(["varyantlar"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.varyantOturumu()
        let liste = try StudyoJSON.coz(VaryantListesi.self, ornek("v3/varyantlar.json"))
        oturum.okuma.uygula(liste)
        api.ekle("varyantUret", ApiSonuc<VaryantListesi>.hata(durum: durum, ileti: sunucuIletisi))

        oturum.uret(kanca: "Yeni kanca")

        #expect(await bekle { api.cagri("varyantUret") == 1 && !oturum.uretim.bekliyor })
        #expect(oturum.hata == beklenenIleti)
        #expect(oturum.uretim.hataDurumu == durum)
    }

    @Test func cekim_yeniden_kaynak_yokken_istek_atmaz() async throws {
        let model = try await modelYukle(["cekim_yeniden"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.cekimYenidenOturumu()
        oturum.kaynaklarVar = false
        oturum.okuma.uygula(DegisimDurumu(durum: "yok"))

        oturum.uret(sira: 0, not: "")
        await yarat()
        #expect(api.cagri("cekimYeniden") == 0)
        #expect(oturum.hata == "Ham kaynak videolar silindi; bu çekim yeniden üretilemez")
    }

    @Test func cekim_yeniden_durum_okunmadan_istek_atmaz() async throws {
        let model = try await modelYukle(["cekim_yeniden"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.cekimYenidenOturumu()
        oturum.kaynaklarVar = true
        try #require(oturum.okuma.deger == nil)

        oturum.uret(sira: 0, not: "")

        #expect(!oturum.uretim.bekliyor)
        await yarat()
        #expect(api.cagri("cekimYeniden") == 0)
    }

    @Test func cekim_yeniden_basarisinda_is_ve_model_yenilenir() async throws {
        let model = try await modelYukle(["cekim_yeniden"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.cekimYenidenOturumu()
        oturum.kaynaklarVar = true
        oturum.okuma.uygula(DegisimDurumu(durum: "yok"))
        let yeniKayit = isOrnegi(asama: .uretim, durum: .sirada)
        let yeniDurum = durumYaniti(bekleyenler: ["is:x-1"])
        api.ekle("cekimYeniden", .tamam(durum: 202, veri: yeniKayit))
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(yeniKayit)))
        api.ekle("durum", .tamam(durum: 200, veri: yeniDurum))
        let degisim = DegisimDurumu(durum: "calisiyor", sira: 0)
        api.ekle("cekimYenidenDurumu", .tamam(durum: 200, veri: degisim))

        oturum.uret(sira: 0, not: "")
        #expect(await bekle { isOturumu.veri?.kayit == yeniKayit && model.durum == yeniDurum })
        #expect(api.cagri("cekimYeniden") == 1)
        #expect(await bekle { oturum.okuma.deger == degisim })
    }

    @Test func muzik_degisim_yetenek_yokken_istek_atmaz() async throws {
        let model = try await modelYukle([])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.muzikDegisimOturumu()

        oturum.okuma.baslat()
        oturum.degistir(muzik: nil, db: nil, ofset: nil)
        await yarat()
        #expect(oturum.okuma.durum == .gizli)
        #expect(api.cagri("isMuzigiSec") == 0 && api.cagri("muzikDegisimi") == 0)
    }

    @Test func muzik_degisim_kabul_edildikten_sonra_durum_okunurken_ve_surerken_ikinci_istek_atmaz() async throws {
        let model = try await modelYukle(["muzik_degistir"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.muzikDegisimOturumu()
        let kayit = try #require(isOturumu.veri?.kayit)
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("isMuzigiSec", .tamam(durum: 202, veri: kayit))
        let degisim = DegisimDurumu(durum: "calisiyor")
        api.ekle("muzikDegisimi", .tamam(durum: 200, veri: degisim), kapi: kapi)

        oturum.degistir(muzik: nil, db: nil, ofset: nil)
        let istekGitti = await bekle { api.cagri("muzikDegisimi") == 1 }
        try #require(istekGitti)
        oturum.degistir(muzik: nil, db: nil, ofset: nil)
        await yarat()
        #expect(api.cagri("isMuzigiSec") == 1)
        kapi.ac()

        let durumOkundu = await bekle { oturum.okuma.deger == degisim }
        try #require(durumOkundu)
        oturum.degistir(muzik: nil, db: nil, ofset: nil)
        await yarat()
        #expect(api.cagri("isMuzigiSec") == 1)
    }

    @Test func muzik_degisim_ses_efekti_icin_istek_atmaz() async throws {
        let model = try await modelYukle(["muzik_degistir"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.muzikDegisimOturumu()
        let kitaplik = try StudyoJSON.coz(MuzikKitapligi.self, ornek("v3/muzik.json"))
        var efekt = try #require(kitaplik.ogeler.first)
        efekt.tur = "sfx"

        oturum.degistir(muzik: efekt, db: nil, ofset: nil)
        await yarat()
        #expect(api.cagri("isMuzigiSec") == 0)
        #expect(oturum.hata == "Ses efekti işe müzik olarak seçilemez")
    }

    @Test(arguments: [false, true])
    func degisim_kullanimda_iletisini_gosterir(cekim: Bool) async throws {
        let model = try await modelYukle(["cekim_yeniden", "muzik_degistir"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let ileti = "Bu işte başka bir değişiklik sürüyor"
        let yanit = ApiSonuc<IsKaydi>.hata(durum: 409, ileti: ileti)
        if cekim {
            let oturum = isOturumu.cekimYenidenOturumu()
            oturum.kaynaklarVar = true
            oturum.okuma.uygula(DegisimDurumu(durum: "yok"))
            api.ekle("cekimYeniden", yanit)
            oturum.uret(sira: 0, not: "")
            #expect(await bekle { oturum.hata == ileti })
        } else {
            let oturum = isOturumu.muzikDegisimOturumu()
            api.ekle("isMuzigiSec", yanit)
            oturum.degistir(muzik: nil, db: nil, ofset: nil)
            #expect(await bekle { oturum.hata == ileti })
        }
    }

    @Test func cekim_yeniden_suren_durumda_istek_atmaz() async throws {
        let model = try await modelYukle(["cekim_yeniden"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let oturum = isOturumu.cekimYenidenOturumu()
        oturum.kaynaklarVar = true
        oturum.okuma.uygula(DegisimDurumu(durum: "sirada", sira: 0))

        oturum.uret(sira: 1, not: "")
        await yarat()
        #expect(api.cagri("cekimYeniden") == 0)
    }

    @Test func izleme_yalniz_suren_durumda_tek_gorevdir_ve_durdurulabilir() async throws {
        let model = try await modelYukle(["cekim_yeniden"])
        defer { model.durdur() }
        let isOturumu = try await isYukle(model)
        defer { isOturumu.durdur() }
        let degisimOkumasi = isOturumu.cekimYenidenOkumasi()
        let okuma = degisimOkumasi.okuma
        let oturum = CekimYenidenOturumu(api: api, model: model, ad: "x-1", yukleyici: isOturumu.yukleyici,
                                        degisimOkumasi: degisimOkumasi, uyu: saat.uyu)
        defer { oturum.durdur() }
        let aralik = Duration.seconds(2)
        let calisiyor = DegisimDurumu(durum: "calisiyor", sira: 0)
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("cekimYenidenDurumu", .tamam(durum: 200, veri: calisiyor), kapi: kapi)

        oturum.izle()
        await yarat()
        #expect(saat.kayitSayisi(aralik) == 0 && api.cagri("cekimYenidenDurumu") == 0)
        okuma.uygula(DegisimDurumu(durum: "sirada", sira: 0))
        let izlemeBasladi = await bekle { saat.bekleyen(aralik) == 1 }
        try #require(izlemeBasladi)
        oturum.izle()
        await yarat()
        #expect(saat.kayitSayisi(aralik) == 1)
        try #require(saat.birak(aralik))
        let ilkOkumaBasladi = await bekle { api.cagri("cekimYenidenDurumu") == 1 && saat.bekleyen(aralik) == 1 }
        try #require(ilkOkumaBasladi)
        try #require(saat.birak(aralik))
        #expect(await bekle { saat.kayitSayisi(aralik) == 3 })
        #expect(api.cagri("cekimYenidenDurumu") == 1)
        kapi.ac()
        #expect(await bekle { okuma.deger == calisiyor })

        oturum.durdur()
        await yarat()
        #expect(!saat.birak(aralik))
        #expect(api.cagri("cekimYenidenDurumu") == 1)

        let bitti = DegisimDurumu(durum: "bitti", sira: 0)
        api.ekle("cekimYenidenDurumu", .tamam(durum: 200, veri: bitti))
        oturum.izle()
        #expect(await bekle { okuma.deger == bitti })
        #expect(api.cagri("cekimYenidenDurumu") == 2)
    }
}
