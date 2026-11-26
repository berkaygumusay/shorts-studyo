import Foundation
import Testing
@testable import StudyoCekirdek

private let KIM = UUID()
private let ILK = "Ilk cumle. Ikinci cumle."

private func metinYaniti(sha: String = "s1", metin: String = ILK, uyarilar: [String] = [], bilinmiyor: Int = 0, guncelleme: String = "g1",
                         taslak: Bool = true, geriDonus: String? = nil) -> IsYaniti {
    var k = isOrnegi(asama: .metinOnayi, durum: .bekliyor)
    k.metinUyarilari = uyarilar.map { MetinUyarisi(cumle: $0, neden: "dayanaksiz") }
    k.guncelleme = guncelleme
    k.geriDonusNedeni = geriDonus
    let iddialar = (0..<bilinmiyor).map { Iddia(iddia: "i\($0)", kaynak: nil, zaman: nil, durum: .bilinmiyor) }
        + [Iddia(iddia: "k", kaynak: "vid", zaman: 75.9, durum: .kanit)]
    let t = Taslak(cikti: MetinCiktisi(metin: metin, iddialar: iddialar, kancaVaryantlari: ["Ilk cumle.", "Yeni kanca!"]), sha: sha)
    return IsYaniti(kayit: k, taslak: taslak ? t : nil)
}

@MainActor
struct MetinOnayiOturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()

    func modelKur(durum: DurumYaniti? = nil) async -> StudyoModeli {
        let m = StudyoModeli(api: api, uyu: saat.uyu)
        if let d = durum {
            api.ekle("durum", .tamam(durum: 200, veri: d))
            api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
            m.baslat()
            #expect(await bekle { m.durum != nil })
        }
        return m
    }

    /// İş oturumu (yükleyici dahil) + metin oturumu; ilk yanıt yüklenmiş.
    func kur(_ m: StudyoModeli, _ y: IsYaniti = metinYaniti(), ad: String = "is-1") async -> (IsOturumu, MetinOnayiOturumu) {
        api.ekle("isOku", .tamam(durum: 200, veri: y))
        let io = m.isOturumu(ad)
        io.baslat()
        #expect(await bekle { io.veri != nil })
        let o = io.metinOturumu()!
        o.canliBagla(UUID()) { [weak o] in o?.durum.metin }   // ekranın düzenleyicisi gibi: canlı metin = model
        return (io, o)
    }

    @Test func alt_baslik_tam_oyun_adini_ve_katalog_yokken_tur_anahtarini_gosterir() async {
        let model = await modelKur()
        let (_, oturum) = await kur(model)
        #expect(oturum.altBaslik == "Red Dead Redemption 2, gizem")
    }

    @Test func gonderilmemis_not_yeni_oturumda_geri_gelir_ve_yeniden_yazimda_silinir() async {
        let depo = TaslakDeposu()
        let m = StudyoModeli(api: api, uyu: saat.uyu, taslaklar: depo)
        let (_, o) = await kur(m)
        o.notYaz("kısa tut")
        // sunucu çöktü, yeni model aynı depoyla: not geri gelir
        let m2 = StudyoModeli(api: api, uyu: saat.uyu, taslaklar: depo)
        let (_, o2) = await kur(m2)
        #expect(o2.not == "kısa tut")
        #expect(depo.notAl("is-1") == "kısa tut")
        o2.notYaz("")
        #expect(depo.notAl("is-1") == nil)
        o2.notYaz("yine")
        depo.sil("is-1")
        #expect(depo.notAl("is-1") == nil)
    }

    // MARK: tek istek

    @Test func tik_yigini_tek_post_ve_istek_tiklama_aninda_alinir() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        let kapi = Kapi()
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        for _ in 0..<5 { o.onayla() }
        #expect(o.bekliyor && !o.onaylaEtkin)
        o.yaz("Sonradan düzenlendi.")        // bekleme sırasında düzenleme yok
        o.okudumDegistir(false)
        o.notYaz("x")
        await yarat()
        #expect(api.cagri("metinOnayla") == 1)
        #expect(api.onaylar == [SahteAPI.Onay(ad: "is-1", metin: ILK, taslakSha: "s1", uyarilariKabul: false)])
        #expect(o.durum.metin == ILK && o.not == "")
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 && o.durum.uyariMetni == ILK })   // başarı kapanışı yanıttan sonra çalışır
        await yarat()
        #expect(api.cagri("metinOnayla") == 1)
        // Başarı: gönderilen metin kapıya ve depoya işlenir; kutular sıfırlanır; depo gonderilen'i taşır.
        #expect(o.durum.uyariMetni == ILK && !o.durum.okudum)
        #expect(m.taslaklar.al("is-1") == TaslakDeposu.Giris(sha: "s1", metin: ILK, gonderilen: ILK))
        io.durdur()
    }

    @Test func okunmadan_onay_gitmez_dugme_kurali_cekirdekten() async {
        let m = await modelKur()
        let (io, o) = await kur(m, metinYaniti(bilinmiyor: 1))
        #expect(!o.onaylaEtkin)
        o.onayla()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0)
        #expect(o.durum.okudumEtiketi == "Metni okudum (1 iddia kanıtsız: 'bilinmiyor')")
        o.okudumDegistir(true)
        #expect(o.onaylaEtkin)
        io.durdur()
    }

    @Test func kilitliyken_onay_ve_duzeltme_kapali() async {
        let m = await modelKur(durum: durumYaniti(kilitli: true))
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        o.notYaz("nota")
        #expect(o.kilitli && !o.onaylaEtkin && !o.duzeltEtkin)
        o.onayla(); o.yenidenYaz()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0 && api.cagri("metinDuzelt") == 0)
        io.durdur()
    }

    // MARK: geç başarı, uyarı kapısı

    @Test func gec_basari_duzenlemeden_sonra_uyari_kapisini_yeniden_ister() async {
        let m = await modelKur()
        m.taslaklar.yaz("is-1", sha: "s1", metin: ILK, gonderilen: .some(ILK))
        let (io, o) = await kur(m, metinYaniti(uyarilar: ["Ikinci cumle."]))
        #expect(o.uyariKutusuGorunur)
        o.okudumDegistir(true); o.uyariyiGordumDegistir(true)
        #expect(o.onaylaEtkin)
        let kapi = Kapi()
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        o.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 1 })
        #expect(api.onaylar[0].uyarilariKabul && api.onaylar[0].metin == ILK)
        // Sunucu işi ilerletti (anahtar değişti): kapılar açılır, kullanıcı metni düzenler; sonra eski POST'un başarısı gelir.
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(uyarilar: ["Ikinci cumle."], guncelleme: "g2")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.guncelleme == "g2" })
        o.yanitUygula()
        #expect(!o.bekliyor)
        o.yaz("Duzenlendi. Ikinci cumle.")
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 && o.durum.uyariMetni == ILK })
        await yarat()
        #expect(o.durum.uyariMetni == ILK)                       // sunucuya giden metin
        #expect(!o.durum.okudum && !o.durum.uyariyiGordum)       // kutular yeniden gerekir
        #expect(!o.uyariKutusuGorunur)                           // düzenlenmiş metin için uyarı kabulü geçerli değil
        #expect(!o.onaylaEtkin)
        #expect(m.taslaklar.al("is-1") == TaslakDeposu.Giris(sha: "s1", metin: "Duzenlendi. Ikinci cumle.", gonderilen: ILK))
        io.durdur()
    }

    @Test func onaydan_sonra_uyarilar_gelince_iki_kutu_ve_uyari_kabulu() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        let kapi = Kapi()
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        // Başarı kapanışı `yukleyici.yenile()` yapar: uyarılı yanıt ONDAN ÖNCE kuyruğa konur (kapı açılana dek hiçbir okuma gitmez).
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(uyarilar: ["Ikinci cumle."], guncelleme: "g2")))
        o.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 1 })
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 && io.veri?.kayit.guncelleme == "g2" })
        #expect(api.onaylar[0].uyarilariKabul == false)
        o.yanitUygula()
        #expect(o.uyariKutusuGorunur && !o.durum.okudum && !o.durum.uyariyiGordum)
        o.okudumDegistir(true)
        #expect(!o.onaylaEtkin)
        o.uyariyiGordumDegistir(true)
        #expect(o.onaylaEtkin)
        let kapi2 = Kapi()
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi2)
        o.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 2 })
        #expect(api.onaylar[1].uyarilariKabul)
        kapi2.ac()
        #expect(await bekle { api.biten("metinOnayla") == 2 })
        io.durdur()
    }

    // MARK: hata yolları

    @Test func hata_409_yeniden_okur_ve_gorunur() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "taslak değişti; yeniden oku"))
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(sha: "s2", metin: "Yeni taslak.", guncelleme: "g2")))
        o.onayla()
        #expect(await bekle { o.hata == "taslak değişti; yeniden oku" })
        #expect(await bekle { api.cagri("isOku") == 2 })           // kayit.yenile()
        #expect(await bekle { io.veri?.taslak?.sha == "s2" })
        o.yanitUygula()
        #expect(o.durum.cakisma && !o.onaylaEtkin)                 // çakışma: kapı kapalı
        #expect(o.hata == "taslak değişti; yeniden oku")
        io.durdur()
    }

    @Test func hata_422_gorunur_kapi_acik_yeniden_denenir() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 422, ileti: "metin denetim karakteri içeremez"))
        o.onayla()
        #expect(await bekle { o.hata == "metin denetim karakteri içeremez" })
        #expect(api.cagri("isOku") == 1)                           // 422 yeniden okuma gerektirmez
        #expect(!o.bekliyor && o.onaylaEtkin)
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()))
        o.onayla()
        #expect(await bekle { api.biten("metinOnayla") == 2 })
        #expect(o.hata == nil)
        io.durdur()
    }

    @Test func taslak_okunamadi_gorunur_kapi_kapali() async {
        let m = await modelKur()
        let (io, o) = await kur(m, metinYaniti(taslak: false))
        #expect(o.taslakHatasi == "Taslak okunamadı; işi yeniden oku.")
        o.okudumDegistir(true)
        #expect(!o.durum.okudum && !o.onaylaEtkin && !o.kancaEtkin)
        o.onayla()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0)
        #expect(o.iddiaSatirlari.isEmpty && o.kancalar.isEmpty)
        io.durdur()
    }

    // MARK: ekran bırakılırken

    @Test func ekran_birakilirken_basari_depoya_islenir_ve_durum_yenilenir() async {
        let m = await modelKur(durum: durumYaniti())
        let kapi = Kapi()
        var (io, o): (IsOturumu?, MetinOnayiOturumu?) = (nil, nil)
        do { let (a, b) = await kur(m); io = a; o = b }
        o?.okudumDegistir(true)
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        o?.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 1 })
        weak var zayif = o
        io?.durdur()
        io = nil; o = nil                    // kullanıcı başka ekrana gitti
        await yarat()
        #expect(zayif == nil)
        let once = api.cagri("durum")
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 })
        #expect(await bekle { api.cagri("durum") == once + 1 })   // model.yenile() kaybolmadı
        #expect(await bekle { m.taslaklar.al("is-1") == TaslakDeposu.Giris(sha: "s1", metin: ILK, gonderilen: ILK) })
    }

    @Test func baska_kaydin_gec_yaniti_bu_kaydi_etkilemez() async {
        let m = await modelKur()
        let kapi = Kapi()
        let (ioA, a) = await kur(m, ad: "is-a")
        a.okudumDegistir(true)
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        a.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 1 })
        ioA.durdur()
        let (ioB, b) = await kur(m, metinYaniti(sha: "sb", metin: "B metni."), ad: "is-b")
        b.yaz("B düzenlendi.")
        kapi.ac()                              // A'nın geç yanıtı
        #expect(await bekle { api.biten("metinOnayla") == 1 && m.taslaklar.al("is-a")?.gonderilen == ILK })
        await yarat()
        #expect(b.durum.metin == "B düzenlendi." && b.durum.uyariMetni == nil && !b.bekliyor)
        #expect(m.taslaklar.al("is-b") == TaslakDeposu.Giris(sha: "sb", metin: "B düzenlendi.", gonderilen: nil))
        #expect(m.taslaklar.al("is-a")?.gonderilen == ILK)
        ioB.durdur()
    }

    // MARK: depo, çakışma

    @Test func her_yazim_depoya_gonderilen_korunur() async {
        let m = await modelKur()
        m.taslaklar.yaz("is-1", sha: "s1", metin: ILK, gonderilen: .some("eski gonderilen"))
        let (io, o) = await kur(m)
        #expect(o.durum.metin == ILK && o.durum.uyariMetni == "eski gonderilen")   // depodan geri yükleme (gönderilen dahil)
        o.yaz("Elle yazildi.")
        #expect(m.taslaklar.al("is-1") == TaslakDeposu.Giris(sha: "s1", metin: "Elle yazildi.", gonderilen: "eski gonderilen"))
        o.yaz("Elle yazildi.")                  // değişiklik yok: kutular sıfırlanmaz
        o.okudumDegistir(true)
        o.yaz("Elle yazildi.")
        #expect(o.durum.okudum)
        o.kancaKullan("Yeni kanca!")
        #expect(o.durum.metin == "Yeni kanca!")
        #expect(m.taslaklar.al("is-1")?.metin == "Yeni kanca!")
        #expect(!o.durum.okudum)
        io.durdur()
    }

    @Test func cakisma_akisi_ve_yeni_taslak_gonderileni_temizler() async {
        let m = await modelKur()
        m.taslaklar.yaz("is-1", sha: "eski", metin: "Benim duzenlemem.", gonderilen: .some("Benim duzenlemem."))
        let (io, o) = await kur(m, metinYaniti(sha: "yeni", metin: "Sunucunun yeni metni."))
        #expect(o.durum.cakisma)
        #expect(o.durum.metin == "Benim duzenlemem.")
        #expect(o.yeniTaslakMetni == "Sunucunun yeni metni.")
        o.okudumDegistir(true)
        #expect(!o.onaylaEtkin)
        o.onayla()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0)
        o.yeniTaslagiAl()
        #expect(!o.durum.cakisma && o.durum.metin == "Sunucunun yeni metni." && !o.durum.okudum)
        #expect(m.taslaklar.al("is-1") == TaslakDeposu.Giris(sha: "yeni", metin: "Sunucunun yeni metni.", gonderilen: nil))
        io.durdur()
    }

    // MARK: not ve düzeltme

    @Test func not_sinirli_tek_post_kirpilmis_basarida_depo_silinir() async {
        let m = await modelKur()
        m.taslaklar.yaz("is-1", sha: "s1", metin: "elle")
        let (io, o) = await kur(m)
        #expect(!o.duzeltEtkin)
        o.notYaz("   \n ")
        #expect(!o.duzeltEtkin)
        o.notYaz("  " + String(repeating: "a", count: 600))
        #expect(o.not.utf16.count == 500 && o.notSayaci == "500 / 500")
        o.notYaz(String(repeating: "a", count: 499) + "😀")
        #expect(o.not == String(repeating: "a", count: 499))     // yarım karakter kalmaz
        o.notYaz("  kancayı güçlendir  ")
        #expect(o.duzeltEtkin)
        let kapi = Kapi()
        api.ekle("metinDuzelt", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        for _ in 0..<4 { o.yenidenYaz() }
        #expect(o.bekliyor && !o.onaylaEtkin)                  // iki kapı ortak bekler
        o.okudumDegistir(true)
        await yarat()
        #expect(api.cagri("metinDuzelt") == 1 && api.duzeltmeler == ["kancayı güçlendir"])
        kapi.ac()
        #expect(await bekle { api.biten("metinDuzelt") == 1 && m.taslaklar.al("is-1") == nil })   // başarı kapanışı yanıttan sonra çalışır
        io.durdur()
    }

    @Test func onay_beklerken_duzeltme_gitmez() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        o.notYaz("not")
        let kapi = Kapi()
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        o.onayla()
        o.yenidenYaz()
        await yarat()
        #expect(api.cagri("metinDuzelt") == 0)
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 })
        io.durdur()
    }

    // MARK: yanıt uygulama

    @Test func yeni_yanit_kutulari_sifirlar_ve_kapilari_acar() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        let kapi = Kapi()
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        o.onayla()
        #expect(o.bekliyor)
        o.yanitUygula()                         // aynı yanıt: kapı açılmaz
        #expect(o.bekliyor)
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(guncelleme: "g2")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.guncelleme == "g2" })
        o.yanitUygula()
        #expect(!o.bekliyor && !o.durum.okudum)
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 })
        io.durdur()
    }

    // MARK: inceleme düzeltmeleri

    @Test func hata_en_yenisi_gorunur() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        o.notYaz("not")
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 422, ileti: "onay hatası"))
        o.onayla()
        #expect(await bekle { o.hata == "onay hatası" })
        api.ekle("metinDuzelt", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "düzeltme hatası"))
        o.yenidenYaz()
        #expect(await bekle { o.duzeltIstegi.hata == "düzeltme hatası" })
        #expect(o.hata == "düzeltme hatası")                      // eski onay hatası yenisini gizlemez
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 422, ileti: "yeni onay hatası"))
        o.onayla()
        #expect(await bekle { o.onay.hata == "yeni onay hatası" })
        #expect(o.hata == "yeni onay hatası")
        io.durdur()
    }

    @Test func tiklama_aninda_canli_metin_ayrisirsa_onay_gitmez() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        o.canliBagla(UUID()) { "Düzenleyicide başka metin" }
        o.onayla()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0)
        #expect(o.hata?.contains("onay gönderilmedi") == true)
        #expect(o.durum.metin == "Düzenleyicide başka metin" && !o.durum.okudum)   // model canlı metne çekildi, kutular sıfırlandı
        // Aynı metin (bayt bayt) olunca gider; NFD ≠ NFC.
        o.okudumDegistir(true)
        o.canliBagla(UUID()) { "Düzenleyicide başka metin" }
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()))
        o.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 1 })
        #expect(o.hata == nil)
        io.durdur()
    }

    @Test func canli_metin_yoksa_onay_kapali_basarisiz_olur() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        let k = UUID()
        o.canliBagla(k) { "x" }
        o.canliBirak(k)                      // düzenleyici kalktı, yenisi bağlanmadı
        o.onayla()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0 && o.hata?.contains("okunamadı") == true)
        io.durdur()
    }

    @Test func eski_duzenleyicinin_birakmasi_yeni_baglantiyi_silmez() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        let eski = UUID(), yeni = UUID()
        o.canliBagla(eski) { "eski" }
        o.canliBagla(yeni) { o.durum.metin }   // yeni düzenleyici önce bağlandı
        o.canliBirak(eski)                      // eski düzenleyici sonradan kaldırıldı
        #expect(o.canliMetin == o.durum.metin)
        o.bilesimDegisti(metin: true, kimlik: yeni)
        o.bilesimDegisti(metin: false, kimlik: eski)   // eski görünümün kapanışı yeninin bileşimini silmez
        #expect(o.metinBilesimiAcik && o.bilesimNedeni != nil && !o.kancaEtkin)
        o.bilesimDegisti(metin: false, kimlik: yeni)
        #expect(!o.metinBilesimiAcik && o.bilesimNedeni == nil && o.kancaEtkin)
        io.durdur()
    }

    @Test func metin_bilesimi_acikken_duzelt_de_kapali() async {
        let m = await modelKur()
        m.taslaklar.yaz("is-1", sha: "s1", metin: "elle")
        let (io, o) = await kur(m)
        let kim = UUID()
        o.notYaz("kancayı güçlendir")
        #expect(o.duzeltEtkin)
        o.bilesimDegisti(metin: true, kimlik: kim)
        #expect(!o.duzeltEtkin)
        o.bilesimDegisti(metin: false, kimlik: kim)
        #expect(o.duzeltEtkin)
        io.durdur()
    }

    @Test func bildirilen_hata_kapatilir_ve_sonraki_durum_degisikliginde_kalkar() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "iş metin onayı beklemiyor"))
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(guncelleme: "g2")))
        o.onayla()
        #expect(await bekle { io.bildirilenHata != nil && io.veri?.kayit.guncelleme == "g2" })
        io.yanitGeldi()                                     // hatayı doğuran yeniden okuma: hata kalır
        #expect(io.bildirilenHata != nil)
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(guncelleme: "g3")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.guncelleme == "g3" })
        io.yanitGeldi()                                     // sonraki durum değişikliği: çözüldü
        #expect(io.bildirilenHata == nil)
        // Kapatma
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "yine"))
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(guncelleme: "g4")))
        o.yanitUygula()
        o.okudumDegistir(true)
        o.onayla()
        #expect(await bekle { io.bildirilenHata == "yine" })
        io.bildirilenHatayiKapat()
        #expect(io.bildirilenHata == nil)
        io.durdur()
    }

    @Test func yeni_taslak_bilesim_sirasinda_kapali() async {
        let m = await modelKur()
        m.taslaklar.yaz("is-1", sha: "eski", metin: "Benim duzenlemem.")
        let (io, o) = await kur(m, metinYaniti(sha: "yeni", metin: "Sunucu."))
        #expect(o.yeniTaslakEtkin)
        o.bilesimDegisti(metin: true, kimlik: KIM)
        #expect(!o.yeniTaslakEtkin)
        o.yeniTaslagiAl()
        #expect(o.durum.cakisma && o.durum.metin == "Benim duzenlemem." && o.durum.temel == "eski")
        o.bilesimDegisti(metin: false, kimlik: KIM)
        o.yeniTaslagiAl()
        #expect(!o.durum.cakisma && o.durum.metin == "Sunucu.")
        io.durdur()
    }

    @Test func yanit_tohumlamasi_bilesim_sirasinda_yapilmaz() async {
        let m = await modelKur()
        let (io, o) = await kur(m, metinYaniti(taslak: false))
        o.bilesimDegisti(metin: true, kimlik: KIM)
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(sha: "s1", metin: "Taslak metni.", guncelleme: "g2")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.taslak != nil })
        o.yanitUygula()
        #expect(o.durum.metin == "")                 // bileşim sürerken model metni değiştirilmez (tohumsuz kalır)
        o.yaz("KANBilesen")                          // bileşim kesinleşir
        o.bilesimDegisti(metin: false, kimlik: KIM)
        #expect(o.durum.metin == "KANBilesen")       // tohumlama yapılmadı: kesinleşen metin ezilmedi
        #expect(o.durum.cakisma && !o.onaylaEtkin)   // taslaksız bir düzenleme çakışma sayılır: kapı kapalı, kullanıcı yeni taslağı alır
        io.durdur()
    }

    @Test func bilesim_nedeni_metni_return_esc_der() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.bilesimDegisti(metin: true, kimlik: KIM)
        let n = o.bilesimNedeni ?? ""
        #expect(n.contains("Return") && n.contains("Esc") && !n.contains("dışarı tıkla"))
        #expect(n.contains("onay") && n.contains("yeni taslak") && n.contains("kanca") && n.contains("yeniden yaz"))   // kapanan her eylem adıyla
        io.durdur()
    }

    @Test func degismeyen_yeniden_okuma_da_409_okumasi_sayilir() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "iş metin onayı beklemiyor"))
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti()))        // aynı yanıt: durum değişmedi
        o.onayla()
        #expect(await bekle { io.bildirilenHata != nil && api.biten("isOku") == 2 })
        await yarat()
        io.yanitGeldi()
        #expect(io.bildirilenHata != nil)                                    // hata kalır
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(guncelleme: "g3")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.guncelleme == "g3" })
        await yarat()
        io.yanitGeldi()
        #expect(io.bildirilenHata == nil)                                    // ilk gerçek durum değişikliğinde kalkar
        io.durdur()
    }

    @Test func canli_metin_kanonik_esdeger_farkli_sayilir() async {
        let m = await modelKur()
        let (io, o) = await kur(m, metinYaniti(metin: "caf\u{e9}"))
        o.okudumDegistir(true)
        o.canliBagla(UUID()) { "cafe\u{301}" }
        o.onayla()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0)
        io.durdur()
    }

    @Test func bilesim_acikken_onay_ve_duzeltme_kapali() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        o.notYaz("n")
        #expect(o.onaylaEtkin && o.duzeltEtkin)
        o.bilesimDegisti(metin: true, kimlik: KIM)
        #expect(!o.onaylaEtkin && !o.duzeltEtkin)
        o.onayla()
        await yarat()
        #expect(api.cagri("metinOnayla") == 0)
        o.bilesimDegisti(metin: false, kimlik: KIM)
        o.bilesimDegisti(not: true, kimlik: KIM)
        #expect(o.onaylaEtkin && !o.duzeltEtkin)
        io.durdur()
    }

    @Test func gec_202_yeni_taslak_alindiktan_sonra_gonderileni_yeniden_yazmaz() async {
        let m2 = await modelKur()
        let (io2, p) = await kur(m2, metinYaniti(sha: "s1"), ad: "is-2")
        p.okudumDegistir(true)
        let kapi = Kapi()
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        p.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 1 })
        // Sunucu taslağı değiştirdi: yeni anahtar kapıyı açar, çakışma çıkar, kullanıcı yeni taslağı alır.
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(sha: "s2", metin: ILK, guncelleme: "g2")))
        io2.yukleyici.yenile()
        #expect(await bekle { io2.veri?.taslak?.sha == "s2" })
        p.yanitUygula()
        p.yeniTaslagiAl()
        #expect(p.durum.temel == "s2" && p.durum.uyariMetni == nil)
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 })
        await yarat()
        #expect(p.durum.uyariMetni == nil)                                        // aynı metin olsa da yeni taslağa gönderilen işlenmez
        #expect(m2.taslaklar.al("is-2") == TaslakDeposu.Giris(sha: "s2", metin: ILK, gonderilen: nil))
        io2.durdur()
    }

    @Test func gec_202_ekran_birakilmisken_yeni_duzenlemeyi_ezmez() async {
        let m = await modelKur()
        let kapi = Kapi()
        var (io, o): (IsOturumu?, MetinOnayiOturumu?) = (nil, nil)
        do { let (a, b) = await kur(m); io = a; o = b }
        o?.okudumDegistir(true)
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)
        o?.onayla()
        #expect(await bekle { api.cagri("metinOnayla") == 1 })
        io?.durdur(); io = nil; o = nil
        await yarat()
        // Kullanıcı döndü, yeni oturumda düzenledi (depo yeni metni taşır).
        m.taslaklar.yaz("is-1", sha: "s1", metin: "Daha yeni duzenleme.")
        kapi.ac()
        #expect(await bekle { api.biten("metinOnayla") == 1 && m.taslaklar.al("is-1")?.gonderilen == ILK })
        #expect(m.taslaklar.al("is-1") == TaslakDeposu.Giris(sha: "s1", metin: "Daha yeni duzenleme.", gonderilen: ILK))
    }

    @Test func taslaksiz_baglanip_sonra_okununca_sahte_cakisma_olmaz() async {
        let m = await modelKur()
        let (io, o) = await kur(m, metinYaniti(taslak: false))
        #expect(o.taslakHatasi != nil && !o.duzeltEtkin && o.notKilitli)
        o.notYaz("not")
        #expect(o.not == "")
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(sha: "s1", metin: "Taslak metni.", guncelleme: "g2")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.taslak != nil })
        o.yanitUygula()
        #expect(!o.durum.cakisma && o.durum.metin == "Taslak metni." && o.durum.temel == "s1")
        o.okudumDegistir(true)
        #expect(o.onaylaEtkin)
        io.durdur()
    }

    @Test func taslaksiz_baglanip_kayitli_duzenleme_varsa_tohumlanmaz() async {
        let m = await modelKur()
        m.taslaklar.yaz("is-1", sha: "eski", metin: "Benim duzenlemem.")
        let (io, o) = await kur(m, metinYaniti(taslak: false))
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(sha: "yeni", metin: "Sunucu.", guncelleme: "g2")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.taslak != nil })
        o.yanitUygula()
        #expect(o.durum.cakisma && o.durum.metin == "Benim duzenlemem.")   // gerçek çakışma korunur
        io.durdur()
    }

    @Test func ileti_409_kayit_duzeyinde_kalir() async {
        let m = await modelKur()
        let (io, o) = await kur(m)
        o.okudumDegistir(true)
        api.ekle("metinOnayla", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "iş metin onayı beklemiyor"))
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(guncelleme: "g2")))
        o.onayla()
        #expect(await bekle { io.bildirilenHata == "iş metin onayı beklemiyor" })
        // Ekran değişse (oturum bırakılsa) de kayıt düzeyindeki ileti kalır; yeni onay denemesi temizler.
        #expect(o.hata == "iş metin onayı beklemiyor")
        io.durdur()
    }

    // MARK: metinler

    @Test func baslik_sure_ve_satirlar() async {
        let m = await modelKur()
        var y = metinYaniti(bilinmiyor: 1, geriDonus: "kurgu metni değiştirmeyi önerdi")
        y.taslak?.cikti.goruntuYetersiz = Neden(neden: "kare azdı")
        let (io, o) = await kur(m, y)
        #expect(o.baslik == "RDR2 gizemi · RDR2 · gizem")          // tür adı katalogda yoksa anahtar
        #expect(o.sureSatiri == "1 sn tahmini · 4 kelime")
        #expect(o.geriDonusSatiri == "Üretim metni geri gönderdi: kurgu metni değiştirmeyi önerdi")
        #expect(o.goruntuYetersizSatiri == "Görüntü yetersiz: kare azdı")
        #expect(o.iddiaSatirlari == [
            IddiaSatiri(isaret: .bilinmiyor, iddia: "i0", kaynak: "bilinmiyor"),
            IddiaSatiri(isaret: .kanit, iddia: "k", kaynak: "vid · 1:15")])
        #expect(o.kancalar == [KancaSatiri(metin: "Ilk cumle.", mevcut: true), KancaSatiri(metin: "Yeni kanca!", mevcut: false)])
        io.durdur()
    }
}

struct MetinYardimciTestleri {
    @Test func dakika_saniye() {
        #expect(dakikaSaniye(0) == "0:00" && dakikaSaniye(5.9) == "0:05" && dakikaSaniye(75) == "1:15" && dakikaSaniye(600) == "10:00")
        #expect(dakikaSaniye(-3) == "0:00" && dakikaSaniye(.nan) == "0:00" && dakikaSaniye(.infinity) == "0:00")
    }

    @Test func iddia_satiri_kaynaksiz_ve_zamansiz() {
        #expect(iddiaSatiri(Iddia(iddia: "a", kaynak: nil, zaman: nil, durum: .kanit)).kaynak == "kaynak yok")
        #expect(iddiaSatiri(Iddia(iddia: "a", kaynak: "v", zaman: nil, durum: .kanit)).kaynak == "v")
        #expect(iddiaSatiri(Iddia(iddia: "a", kaynak: "v", zaman: 3, durum: .bilinmiyor)).kaynak == "bilinmiyor")
    }

    @Test func utf16_siniri_ve_sinirli_ekleme() {
        #expect(utf16Sinirla("abc", enCok: 5) == "abc" && utf16Sinirla("abcdef", enCok: 3) == "abc")
        #expect(utf16Sinirla("a😀b", enCok: 2) == "a")                      // emoji iki birim; ortadan bölünmez
        #expect(utf16Sinirla("e\u{301}x", enCok: 1) == "")                  // birleşik karakter bütün ya da hiç
        #expect(sinirliEkleme(mevcut: 498, silinen: 0, yeni: "abcd", enCok: 500) == "ab")
        #expect(sinirliEkleme(mevcut: 500, silinen: 0, yeni: "a", enCok: 500) == "")
        #expect(sinirliEkleme(mevcut: 500, silinen: 3, yeni: "abcdef", enCok: 500) == "abc")   // seçili 3 birimin yerine
    }

    @Test func onizleme_etiketi_uyarilari_isaretler() {
        let p = vurgula("A. B. C.", ["B."])
        #expect(onizlemeEtiketi(p) == "A. [uyarılı cümle: B.] C.")
    }

    @Test func istek_anahtari_bicimi() {
        #expect(metinIstekAnahtari(ad: "is-1", yanit: metinYaniti()) == "is-1|bekliyor|g1|s1")
        #expect(metinIstekAnahtari(ad: "is-1", yanit: metinYaniti(taslak: false)) == "is-1|bekliyor|g1|")
    }
}
