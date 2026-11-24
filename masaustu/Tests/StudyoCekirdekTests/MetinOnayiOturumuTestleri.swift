import Foundation
import Testing
@testable import StudyoCekirdek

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
        return (io, io.metinOturumu()!)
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
        #expect(await bekle { api.biten("metinOnayla") == 1 })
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
        #expect(await bekle { api.biten("metinOnayla") == 1 })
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
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()))
        o.onayla()
        #expect(await bekle { api.biten("metinOnayla") == 1 })
        #expect(api.onaylar[0].uyarilariKabul == false)
        // Sunucu denetledi, metin geri geldi: uyarılar + yeni güncelleme.
        api.ekle("isOku", .tamam(durum: 200, veri: metinYaniti(uyarilar: ["Ikinci cumle."], guncelleme: "g2")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.guncelleme == "g2" })
        o.yanitUygula()
        #expect(o.uyariKutusuGorunur && !o.durum.okudum && !o.durum.uyariyiGordum)
        o.okudumDegistir(true)
        #expect(!o.onaylaEtkin)
        o.uyariyiGordumDegistir(true)
        #expect(o.onaylaEtkin)
        api.ekle("metinOnayla", .tamam(durum: 202, veri: isOrnegi()))
        o.onayla()
        #expect(await bekle { api.biten("metinOnayla") == 2 })
        #expect(api.onaylar[1].uyarilariKabul)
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
        #expect(m.taslaklar.al("is-1") == TaslakDeposu.Giris(sha: "s1", metin: ILK, gonderilen: ILK))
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
        #expect(await bekle { api.biten("metinOnayla") == 1 })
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
        #expect(await bekle { api.biten("metinDuzelt") == 1 })
        #expect(m.taslaklar.al("is-1") == nil)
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
