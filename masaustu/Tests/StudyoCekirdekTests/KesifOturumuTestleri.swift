import Foundation
import Testing
@testable import StudyoCekirdek

struct KesifSafTestleri {
    @Test func imzalar_satir_yoksa_bos() {
        let d = durumOrnegi(kesifler: [KesifOzeti(kimlik: "k1", girdi: "x", durum: .turBekliyor, oyun: nil, olusturma: "t")],
                            isler: [isOzetiOrnegi(ad: "is-1", durum: .calisiyor, asama: .uretim)])
        #expect(kesifImzasi(durum: d, kimlik: "k1") == "tur_bekliyor")
        #expect(kesifImzasi(durum: d, kimlik: "yok") == "")
        #expect(kesifImzasi(durum: nil, kimlik: "k1") == "")
        #expect(isImzasi(durum: d, ad: "is-1") == "calisiyor|uretim|2026-11-23T10:00:00.000Z")
        #expect(isImzasi(durum: d, ad: "yok") == "")
        #expect(isImzasi(durum: nil, ad: "is-1") == "")
    }

    @Test func istek_anahtari_kayit_yoksa_bos() {
        #expect(kesifIstekAnahtari(nil) == "")
        let k = kesifOrnegi(.taraniyor, secilenTur: "gizem")
        #expect(kesifIstekAnahtari(k) == "k1|taraniyor|gizem|Red Dead Redemption 2")
        #expect(kesifIstekAnahtari(kesifOrnegi(.calisiyor, oyun: nil)) == "k1|calisiyor||")
    }

    @Test func oyun_adi_en_cok_200() {
        #expect(oyunAdiSinirla("rdr2") == "rdr2")
        #expect(oyunAdiSinirla(String(repeating: "a", count: 250)).count == 200)
        // 😀 iki UTF-16 birimi: 199 + emoji 200'ü aşar, emoji bütün atılır (yarım karakter kalmaz).
        let s = String(repeating: "a", count: 199) + "😀"
        #expect(oyunAdiSinirla(s) == String(repeating: "a", count: 199))
        #expect(oyunAdiSinirla(String(repeating: "😀", count: 120)).utf16.count == 200)
    }

    @Test func tanindi_satiri_yayinci_yoksa_ayrac_yok() {
        #expect(tanindiSatiri(ornekOyun) == "✓ Tanındı: Red Dead Redemption 2 (RDR2) · Rockstar Games")
        let y = Oyun(ad: "Bigfoot", kisaAd: "BF", takmaAdlar: [], yayinci: nil)
        #expect(tanindiSatiri(y) == "✓ Tanındı: Bigfoot (BF)")
    }

    @Test func tur_karti_aciklamasi() {
        #expect(turKartAciklamasi(KesifTuru(anahtar: "a", ad: "A", aciklama: "x", kilitli: false)) == "x")
        #expect(turKartAciklamasi(KesifTuru(anahtar: "a", ad: "A", aciklama: "x", kilitli: true)) == "yakında")
    }

    @Test func konu_basligi() {
        let t = [KesifTuru(anahtar: "gizem", ad: "Gizem", aciklama: "a", kilitli: false)]
        #expect(konuBasligi(kesifOrnegi(.konuBekliyor, turler: t, secilenTur: "gizem")) == "RDR2 · Gizem — bir konu seç")
        #expect(konuBasligi(kesifOrnegi(.konuBekliyor, oyun: nil, secilenTur: "x")) == "rdr2 · x — bir konu seç")
        #expect(konuBasligi(kesifOrnegi(.konuBekliyor)) == "RDR2 — bir konu seç")   // tür yoksa çift boşluk ya da sarkık "·" yok
    }

    func konu(id: String = "abcdefghijk", url: String = "https://www.youtube.com/watch?v=abcdefghijk", ek: [String] = [],
              tiklanabilir: Bool = true, neden: String? = nil, sure: Double? = 90) -> Konu {
        Konu(aday: "a", baslik: "B", aciklama: "A", videolar: [Video(id: id, url: url, baslik: "V", kanal: "K", sure: sure)], ekKaynaklar: ek,
             videoKaynak: 2, tiklanabilir: tiklanabilir, nedenTiklanamaz: neden, surprizbozan: true, onerilen: true)
    }

    @Test func kucuk_resim_yalniz_gecerli_kimlikten() {
        #expect(konuKucukResmi(konu())?.absoluteString == "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg")
        #expect(konuKucukResmi(konu(id: "kötü id")) == nil)
        #expect(konuKucukResmi(konu(id: "../../x/y/zz")) == nil)
        var k = konu(id: "kötü id")
        k.videolar.append(Video(id: "lmnopqrstuv", url: "https://x.example", baslik: "w", kanal: "k"))
        #expect(konuKucukResmi(k)?.host == "i.ytimg.com")
    }

    @Test func kart_metni() {
        let a = konuKartMetni(konu(ek: ["https://a", "https://b"]))
        #expect(a == KonuKartMetni(videoSayisi: "1 video", kanal: "2 kanal", ekKaynak: "+2 kaynak", sure: "1:30", sureEtiketi: "1:30 klip", neden: nil, onerilen: true, surprizbozan: true))
        let b = konuKartMetni(konu(tiklanabilir: false, neden: "tek kaynak", sure: nil))
        #expect(b.neden == "tek kaynak" && b.sure == "süre bilinmiyor" && b.sureEtiketi == "süre bilinmiyor" && b.ekKaynak == nil)
        #expect(konuKartMetni(konu(tiklanabilir: false)).neden == "seçilemez")
    }

    @Test func kaynak_satirlari_yalniz_https_baglanti() {
        var k = konu(ek: ["https://example.com/makale", "javascript:alert(1)", "http://example.com"])
        k.videolar.append(Video(id: "lmnopqrstuv", url: "javascript:alert(2)", baslik: "Kötü", kanal: "X"))
        let s = kaynakSatirlari(k)
        #expect(s[0] == KaynakSatiri(ana: "V", ek: "· K", baglanti: URL(string: "https://www.youtube.com/watch?v=abcdefghijk")))
        #expect(s[1] == KaynakSatiri(ana: "Kötü · X · javascript:alert(2)", ek: nil, baglanti: nil))
        #expect(s[2].baglanti?.absoluteString == "https://example.com/makale")
        #expect(s[3] == KaynakSatiri(ana: "javascript:alert(1)", ek: nil, baglanti: nil))
        #expect(s[4].baglanti == nil)
    }
}

@MainActor
struct KesifOturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()

    func modelKur(durum: DurumYaniti? = nil, baslat: Bool = false) async -> StudyoModeli {
        let m = StudyoModeli(api: api, uyu: saat.uyu)
        m.rota = .yeni(oyun: nil)   // bu testler yeni video ekranından başlar (uygulama varsayılanı artık ana sayfa)
        if let d = durum {
            api.ekle("durum", .tamam(durum: 200, veri: d))
            api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
            m.baslat()
            #expect(await bekle { m.durum != nil })
        }
        return m
    }

    func oturum(_ m: StudyoModeli, kesif: Kesif) async -> KesifOturumu {
        api.ekle("kesifOku", .tamam(durum: 200, veri: kesif))
        let o = m.kesifOturumu("k1")
        o.baslat()
        #expect(await bekle { o.veri != nil })
        o.anahtarDegisti(o.istekAnahtari)   // görünümün `.onChange(initial: true)` davranışı
        return o
    }

    let turler = [KesifTuru(anahtar: "gizem", ad: "Gizem", aciklama: "a", kilitli: false),
                  KesifTuru(anahtar: "ipucu", ad: "İpucu", aciklama: "b", kilitli: true)]

    // MARK: yeni keşif

    @Test func ara_kirpar_tek_post_ve_rotayi_degistirir() async {
        let m = await modelKur()
        let b = m.kesifBaslatici()
        b.gorunduYa()
        let kapi = Kapi()
        api.ekle("kesifBaslat", .tamam(durum: 202, veri: kesifOrnegi(.calisiyor, kimlik: "kesif-yeni")), kapi: kapi)
        #expect(!b.araEtkin("  "))
        for _ in 0..<4 { b.ara("  rdr2 \n") }   // Return yığını
        #expect(b.istek.bekliyor)
        await yarat()
        #expect(api.cagri("kesifBaslat") == 1)
        kapi.ac()
        #expect(await bekle { m.rota == .kesif("kesif-yeni") })
        #expect(api.cagri("kesifBaslat") == 1)
    }

    @Test func ara_ana_sayfadayken_basarida_kesfe_gecer() async {
        let m = await modelKur()
        m.rota = .ana
        let b = m.kesifBaslatici(ekran: .ana)
        b.gorunduYa()
        api.ekle("kesifBaslat", .tamam(durum: 202, veri: kesifOrnegi(.calisiyor, kimlik: "kesif-ana")))
        b.ara("rdr2")
        #expect(await bekle { m.rota == .kesif("kesif-ana") })
    }

    @Test func ara_ana_sayfadan_baslayip_baska_yere_gidilirse_gecmez() async {
        let m = await modelKur()
        m.rota = .ana
        let b = m.kesifBaslatici(ekran: .ana)
        b.gorunduYa()
        let kapi = Kapi()
        api.ekle("kesifBaslat", .tamam(durum: 202, veri: kesifOrnegi(.calisiyor, kimlik: "kesif-ana")), kapi: kapi)
        b.ara("rdr2")
        m.rota = .isKaydi("baska")
        kapi.ac()
        #expect(await bekle { api.biten("kesifBaslat") == 1 })
        await yarat()
        #expect(m.rota == .isKaydi("baska"))
    }

    @Test func ara_yeni_ekran_baslaticisi_ana_sayfaya_gecilmisse_cekmez() async {
        let m = await modelKur()
        m.rota = .yeni(oyun: nil)
        let b = m.kesifBaslatici()
        b.gorunduYa()
        let kapi = Kapi()
        api.ekle("kesifBaslat", .tamam(durum: 202, veri: kesifOrnegi(.calisiyor, kimlik: "kesif-yeni")), kapi: kapi)
        b.ara("rdr2")
        m.rota = .ana
        kapi.ac()
        #expect(await bekle { api.biten("kesifBaslat") == 1 })
        await yarat()
        #expect(m.rota == .ana)
    }

    @Test func ara_ana_baslaticisi_yeni_ekrana_gecilmisse_cekmez() async {
        let m = await modelKur()
        m.rota = .ana
        let b = m.kesifBaslatici(ekran: .ana)
        b.gorunduYa()
        let kapi = Kapi()
        api.ekle("kesifBaslat", .tamam(durum: 202, veri: kesifOrnegi(.calisiyor, kimlik: "kesif-ana")), kapi: kapi)
        b.ara("rdr2")
        m.rota = .yeni(oyun: nil)
        kapi.ac()
        #expect(await bekle { api.biten("kesifBaslat") == 1 })
        await yarat()
        #expect(m.rota == .yeni(oyun: nil))
    }

    @Test func ara_kullanici_ayrildiysa_rotaya_dokunmaz() async {
        let m = await modelKur()
        let b = m.kesifBaslatici()
        b.gorunduYa()
        let kapi = Kapi()
        api.ekle("kesifBaslat", .tamam(durum: 202, veri: kesifOrnegi(.calisiyor, kimlik: "kesif-yeni")), kapi: kapi)
        b.ara("rdr2")
        b.ayrildi()
        m.rota = .isKaydi("baska")
        kapi.ac()
        #expect(await bekle { api.biten("kesifBaslat") == 1 })
        await yarat()
        #expect(m.rota == .isKaydi("baska"))
    }

    @Test func ara_ayrilmis_ve_geri_gelen_yeni_ekran_eski_yanitla_cekilmez() async {
        let m = await modelKur()
        let eski = m.kesifBaslatici()
        eski.gorunduYa()
        let kapi = Kapi()
        api.ekle("kesifBaslat", .tamam(durum: 202, veri: kesifOrnegi(.calisiyor, kimlik: "kesif-yeni")), kapi: kapi)
        eski.ara("rdr2")
        eski.ayrildi()
        m.rota = .kesif("x")
        m.rota = .yeni(oyun: nil)   // kullanıcı geri geldi: eski nesne artık sahip değil
        kapi.ac()
        #expect(await bekle { api.biten("kesifBaslat") == 1 })
        await yarat()
        #expect(m.rota == .yeni(oyun: nil))
    }

    @Test func ara_hata_gorunur_kapi_acilir() async {
        let m = await modelKur()
        let b = m.kesifBaslatici()
        api.ekle("kesifBaslat", ApiSonuc<Kesif>.hata(durum: 409, ileti: "sunucu meşgul"))
        b.ara("rdr2")
        #expect(await bekle { b.istek.hata == "sunucu meşgul" })
        #expect(b.araEtkin("rdr2"))
        #expect(m.rota == .yeni(oyun: nil))
    }

    @Test func ara_disk_az_ve_kilitliyken_post_gitmez() async {
        let m = await modelKur(durum: durumYaniti(disk: 1.0))
        let b = m.kesifBaslatici()
        #expect(!b.araEtkin("rdr2"))
        b.ara("rdr2")
        await yarat()
        #expect(api.cagri("kesifBaslat") == 0)
        let k = StudyoModeli(api: SahteAPI(), uyu: saat.uyu)
        #expect(k.kesifBaslatici().araEtkin("rdr2"))
    }

    // MARK: keşif oturumu

    @Test func oyun_sec_tek_post_anahtar_degisene_dek_kapali() async {
        let m = await modelKur()
        let o = await oturum(m, kesif: kesifOrnegi(.oyunBekliyor, belirsiz: [Belirsiz(ad: "RDR2", aciklama: "x")]))
        let kapi = Kapi()
        api.ekle("oyunSec", .tamam(durum: 200, veri: kesifOrnegi(.calisiyor)), kapi: kapi)
        api.ekle("kesifOku", .tamam(durum: 200, veri: kesifOrnegi(.calisiyor)))
        for _ in 0..<3 { o.oyunSec("RDR2") }
        await yarat()
        #expect(api.cagri("oyunSec") == 1)
        kapi.ac()
        #expect(await bekle { o.veri?.durum == .calisiyor })   // başarıdan sonra kayıt yeniden okundu
        o.anahtarDegisti(o.istekAnahtari)
        #expect(!o.adimIstegi.bekliyor)                          // kayıt ilerledi: kapı açıldı
        #expect(api.cagri("oyunSec") == 1)
    }

    @Test func yuklu_anahtarla_baglaninca_tek_post() async {
        let m = await modelKur()
        let o = await oturum(m, kesif: kesifOrnegi(.oyunBekliyor))
        let kapi = Kapi()
        api.ekle("oyunSec", .tamam(durum: 200, veri: kesifOrnegi(.calisiyor)), kapi: kapi)
        o.oyunSec("A")
        o.oyunSec("B")
        o.anahtarDegisti(o.istekAnahtari)   // aynı anahtar: kapıyı açmaz
        o.oyunSec("C")
        await yarat()
        #expect(api.cagri("oyunSec") == 1)
        kapi.ac()
        #expect(await bekle { api.biten("oyunSec") == 1 })
    }

    @Test func tur_karti_yalniz_isaretler_post_taramayla_gider() async {
        let m = await modelKur()
        let o = await oturum(m, kesif: kesifOrnegi(.turBekliyor, turler: turler))
        #expect(!o.taramaEtkin)
        o.turIsaretle("ipucu")        // kilitli: işaretlenmez
        #expect(o.isaretliTur == nil && !o.taramaEtkin)
        o.turIsaretle("yok")
        #expect(o.isaretliTur == nil)
        o.taramayiBaslat()
        await yarat()
        #expect(api.cagri("turSec") == 0)
        o.turIsaretle("gizem")
        #expect(o.isaretliTur == "gizem" && o.taramaEtkin)
        await yarat()
        #expect(api.cagri("turSec") == 0)   // işaretlemek POST etmez
        api.ekle("turSec", .tamam(durum: 200, veri: kesifOrnegi(.taraniyor, secilenTur: "gizem")))
        o.taramayiBaslat()
        o.taramayiBaslat()
        #expect(await bekle { api.biten("turSec") == 1 })
        #expect(api.cagri("turSec") == 1)
    }

    @Test func iptal_tek_post_hata_gorunur() async {
        let m = await modelKur()
        let o = await oturum(m, kesif: kesifOrnegi(.taraniyor, turler: turler, secilenTur: "gizem"))
        api.ekle("kesifIptal", ApiSonuc<IptalYaniti>.hata(durum: 500, ileti: "iptal edilemedi"))
        o.iptal()
        #expect(await bekle { o.adimIstegi.hata == "iptal edilemedi" })
        #expect(!o.yenidenKapali)
    }

    @Test func kilitliyken_kapali() async {
        let m = await modelKur(durum: durumYaniti(kilitli: true))
        let o = await oturum(m, kesif: kesifOrnegi(.oyunBekliyor))
        #expect(o.yenidenKapali)
        o.oyunSec("A"); o.iptal()
        await yarat()
        #expect(api.cagri("oyunSec") == 0 && api.cagri("kesifIptal") == 0)
    }

    // MARK: konu

    func konuOturumu(_ m: StudyoModeli, konular: [Konu]) async -> KesifOturumu {
        m.rota = .kesif("k1")
        return await oturum(m, kesif: kesifOrnegi(.konuBekliyor, turler: turler, secilenTur: "gizem", konular: konular))
    }

    @Test func konu_secimi_sunucudaki_listeyle_uyumlu() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [konuOrnegi("a"), konuOrnegi("s", tiklanabilir: false)])
        #expect(!o.devamEtkin)
        o.konuIsaretle(konuOrnegi("s", tiklanabilir: false))
        #expect(o.seciliKonu == nil && !o.devamEtkin)
        o.konuIsaretle(konuOrnegi("a"))
        #expect(o.seciliKonu == "a" && o.devamEtkin)
        // Kayıt yenilenip konu kalktıysa seçim düşer.
        api.ekle("kesifOku", .tamam(durum: 200, veri: kesifOrnegi(.konuBekliyor, secilenTur: "gizem", konular: [konuOrnegi("b")])))
        o.yukleyici.yenile()
        #expect(await bekle { o.veri?.konular.map(\.aday) == ["b"] })
        #expect(o.seciliKonu == nil && !o.devamEtkin)
    }

    @Test func devam_202_durum_is_adini_bulur_rota_isKaydi() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [konuOrnegi("a")])
        o.konuIsaretle(konuOrnegi("a"))
        let kapi = Kapi()
        api.ekle("konuSec", .tamam(durum: 202, veri: isOrnegi()), kapi: kapi)   // aday-1
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi(isler: [
            isOzetiOrnegi(ad: "eski", aday: "aday-1", guncelleme: "2026-11-23T09:00:00.000Z"),
            isOzetiOrnegi(ad: "yeni", aday: "aday-1", guncelleme: "2026-11-23T11:00:00.000Z"),
            isOzetiOrnegi(ad: "baska", aday: "aday-9", guncelleme: "2026-11-23T12:00:00.000Z")])))
        for _ in 0..<3 { o.devamEt() }
        await yarat()
        #expect(api.cagri("konuSec") == 1 && !o.devamEtkin)
        kapi.ac()
        #expect(await bekle { m.rota == .isKaydi("yeni") })
        #expect(o.kayip == nil)
        #expect(api.cagri("konuSec") == 1)
    }

    @Test func devam_is_listede_yoksa_IS_YOK() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [konuOrnegi("a")])
        o.konuIsaretle(konuOrnegi("a"))
        api.ekle("konuSec", .tamam(durum: 202, veri: isOrnegi()))
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi()))
        o.devamEt()
        #expect(await bekle { o.kayip == IS_YOK })
        #expect(m.rota == .kesif("k1"))
    }

    @Test func devam_durum_okunamazsa_sunucu_iletisi() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [konuOrnegi("a")])
        o.konuIsaretle(konuOrnegi("a"))
        api.ekle("konuSec", .tamam(durum: 202, veri: isOrnegi()))
        api.ekle("durum", ApiSonuc<DurumYaniti>.hata(durum: 500, ileti: "durum okunamadı"))
        o.devamEt()
        #expect(await bekle { o.kayip == "durum okunamadı" })
    }

    @Test func devam_kullanici_ayrildiysa_rota_cekilmez() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [konuOrnegi("a")])
        o.konuIsaretle(konuOrnegi("a"))
        let kapi = Kapi()
        api.ekle("konuSec", .tamam(durum: 202, veri: isOrnegi()))
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi(isler: [isOzetiOrnegi(ad: "yeni", aday: "aday-1")])), kapi: kapi)
        o.devamEt()
        #expect(await bekle { api.cagri("durum") == 1 })
        m.rota = .yeni(oyun: nil)   // yanıt beklenirken kullanıcı başka yere gitti
        kapi.ac()
        #expect(await bekle { api.biten("durum") == 1 })
        await yarat()
        #expect(m.rota == .yeni(oyun: nil))
        #expect(o.kayip == nil)
    }

    @Test func devam_hata_gorunur_ve_yeniden_denenir() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [konuOrnegi("a")])
        o.konuIsaretle(konuOrnegi("a"))
        api.ekle("konuSec", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "bu aday zaten işlendi"))
        o.devamEt()
        #expect(await bekle { o.konuIstegi.hata == "bu aday zaten işlendi" })
        #expect(o.devamEtkin)
    }

    @Test func devam_disk_az_ya_da_kilitliyken_gitmez() async {
        let m = await modelKur(durum: durumYaniti(disk: 1.5))
        let o = await konuOturumu(m, konular: [konuOrnegi("a")])
        o.konuIsaretle(konuOrnegi("a"))
        #expect(!o.devamEtkin)
        o.devamEt()
        await yarat()
        #expect(api.cagri("konuSec") == 0)
    }

    @Test func yeni_kesif_ayni_oyunla() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [])
        o.yeniKesif(ayniOyunla: true)
        #expect(m.rota == .yeni(oyun: "Red Dead Redemption 2"))
        o.yeniKesif(ayniOyunla: false)
        #expect(m.rota == .yeni(oyun: nil))
    }

    // MARK: yükleyici ve imza

    @Test func imza_modelin_durumundan_gelir() async {
        let m = await modelKur(durum: durumOrnegi(kesifler: [KesifOzeti(kimlik: "k1", girdi: "x", durum: .taraniyor, oyun: nil, olusturma: "t")]))
        let o = m.kesifOturumu("k1")
        #expect(o.imza == "taraniyor")
        #expect(m.kesifOturumu("yok").imza == "")
        #expect(m.isOturumu("yok").imza == "")
    }

    @Test func kayit_degisince_eski_oturum_birakilir_ve_okumaz() async {
        let m = await modelKur()
        api.ekle("kesifOku", .tamam(durum: 200, veri: kesifOrnegi(.calisiyor)))
        let sonlandi = Sayac()
        let (akis, c) = AsyncThrowingStream<[UInt8], Error>.makeStream()
        c.onTermination = { _ in sonlandi.artir() }
        let kaynak = SahteKaynak([.akis(akis)])
        api.kaynak = kaynak
        var o: KesifOturumu? = m.kesifOturumu("k1")
        weak var zayif = o
        o?.baslat()
        #expect(await bekle { o?.veri != nil })
        #expect(await bekle { kaynak.sonralar.count == 1 })   // SSE açıldı
        o?.durdur()
        o = nil
        // Akış sonlandı (bağlantı kapandı) ve geç gelen olay yeni okuma doğurmaz.
        #expect(await bekle { sonlandi.deger == 1 })
        c.yield(olayBlogu(1))
        await yarat()
        #expect(api.cagri("kesifOku") == 1)
        #expect(kaynak.sonralar.count == 1)   // yeniden bağlanma da yok
        #expect(zayif == nil)   // yükleyici ve akış nesneyi sahiplenmez
    }

    @Test func basari_oturum_birakilsa_da_durum_yenilenir() async {
        let m = await modelKur(durum: durumYaniti())
        api.ekle("kesifOku", .tamam(durum: 200, veri: kesifOrnegi(.oyunBekliyor)))
        var o: KesifOturumu? = m.kesifOturumu("k1")
        weak var zayif = o
        o?.baslat()
        #expect(await bekle { o?.veri != nil })
        o?.anahtarDegisti(o?.istekAnahtari ?? "")
        let kapi = Kapi()
        api.ekle("oyunSec", .tamam(durum: 200, veri: kesifOrnegi(.calisiyor)), kapi: kapi)
        o?.oyunSec("A")
        #expect(await bekle { api.cagri("oyunSec") == 1 })
        o?.durdur()
        o = nil
        await yarat()
        #expect(zayif == nil)
        let once = api.cagri("durum")
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        kapi.ac()
        #expect(await bekle { api.cagri("durum") == once + 1 })   // model.yenile() kaybolmadı
    }

    @Test func devam_ayrilip_donunce_eski_yanit_rotayi_cekmez() async {
        let m = await modelKur()
        let o = await konuOturumu(m, konular: [konuOrnegi("a")])
        o.konuIsaretle(konuOrnegi("a"))
        let kapi = Kapi()
        api.ekle("konuSec", .tamam(durum: 202, veri: isOrnegi()))
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi(isler: [isOzetiOrnegi(ad: "yeni", aday: "aday-1")])), kapi: kapi)
        o.devamEt()
        #expect(await bekle { api.cagri("durum") == 1 })
        o.durdur()        // kullanıcı ayrıldı
        o.baslat()        // ve aynı keşfe geri döndü (rota aynı)
        #expect(m.rota == .kesif("k1"))
        kapi.ac()
        #expect(await bekle { api.biten("durum") == 1 })
        await yarat()
        #expect(m.rota == .kesif("k1"))
        #expect(o.kayip == nil)
        o.durdur()
    }

    @Test func serit_konumu_bagli_oturumdan_yoksa_ozetten() async {
        let ozet = durumOrnegi(kesifler: [KesifOzeti(kimlik: "k1", girdi: "x", durum: .hata, oyun: ornekOyun, olusturma: "t")])
        let m = await modelKur(durum: ozet)
        m.rota = .kesif("k1")
        #expect(m.seritKonumu == 1)   // bağlı oturum yok: özet; başarısız keşif "Oyun"a geri atlamaz
        let o = await oturum(m, kesif: kesifOrnegi(.hata, oyun: ornekOyun, secilenTur: "gizem", hata: "x"))
        #expect(m.seritKonumu == 2)   // ayrıntı: oyun + tür var
        o.durdur()
        #expect(m.seritKonumu == 1)   // bırakıldı
        m.rota = .isKaydi("is-1")
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(isOrnegi(asama: .bitti, durum: .bitti))))
        let i = m.isOturumu("is-1")
        i.baslat()
        #expect(await bekle { i.veri != nil })
        #expect(m.seritKonumu == 5)
        i.durdur()
        m.rota = .kesif("baska")
        #expect(m.seritKonumu == 0)
    }

    @Test func is_oturumu_yukleyiciyi_baglar() async {
        let m = await modelKur()
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(isOrnegi())))
        let o = m.isOturumu("is-1")
        o.baslat()
        #expect(await bekle { o.veri?.kayit.aday == "aday-1" })
        o.durdur()
    }

    @Test func istemci_sse_kaynagi_verir_sahte_vermez() {
        #expect(SahteAPI().olayKaynagi(yol: .kesif("k1")) == nil)
        #expect(Istemci(taban: URL(string: "http://127.0.0.1:1")!).olayKaynagi(yol: .isKaydi("is-1")) != nil)
    }
}
