import Foundation
import Testing
@testable import StudyoCekirdek

private func yanitOrnegi(sha: String = "s1", metin: String = "Ilk cumle. Ikinci cumle.", bilinmiyor: Int = 0,
                         uyarilar: [String] = [], guncelleme: String = "g1", taslak: Bool = true) -> IsYaniti {
    var k = isOrnegi(asama: .metinOnayi, durum: .bekliyor)
    k.metinUyarilari = uyarilar.map { MetinUyarisi(cumle: $0, neden: "dayanaksiz") }
    k.guncelleme = guncelleme
    let iddialar = (0..<bilinmiyor).map { Iddia(iddia: "i\($0)", kaynak: nil, zaman: nil, durum: .bilinmiyor) }
        + [Iddia(iddia: "k", kaynak: "v", zaman: 3, durum: .kanit)]
    let t = Taslak(cikti: MetinCiktisi(metin: metin, iddialar: iddialar, kancaVaryantlari: ["Ilk cumle.", "Yeni kanca!"]), sha: sha)
    return IsYaniti(kayit: k, taslak: taslak ? t : nil)
}

struct MetinOnayiDurumuTestleri {
    @Test func okudum_isaretlenmeden_onay_kapali() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        #expect(!d.onaylaEtkin(kilitli: false, bekliyor: false))
        d.okudum = true
        #expect(d.onaylaEtkin(kilitli: false, bekliyor: false))
    }

    @Test func bilinmiyor_etiketi_sayiyi_soyler() {
        #expect(MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil).okudumEtiketi == "Metni okudum")
        let d = MetinOnayiDurumu(yanit: yanitOrnegi(bilinmiyor: 2), kayitli: nil)
        #expect(d.bilinmiyorSayisi == 2)
        #expect(d.okudumEtiketi == "Metni okudum (2 iddia kanıtsız: 'bilinmiyor')")
    }

    @Test func uyari_kutusu_yalniz_gonderilen_metinde() {
        let y = yanitOrnegi(uyarilar: ["Ikinci cumle."])
        let k = TaslakDeposu.Giris(sha: "s1", metin: "Ilk cumle. Ikinci cumle.", gonderilen: "Ilk cumle. Ikinci cumle.")
        var d = MetinOnayiDurumu(yanit: y, kayitli: k)
        #expect(d.uyariKutusuGerekli)
        #expect(d.uyariEtiketi == "Uyarıyı gördüm: denetim 1 cümleyi dayanaksız buldu")
        d.okudum = true
        #expect(!d.onaylaEtkin(kilitli: false, bekliyor: false))
        d.uyariyiGordum = true
        #expect(d.onaylaEtkin(kilitli: false, bekliyor: false))
        d.yaz("Duzenlendi.", bekliyor: false)
        #expect(!d.uyariKutusuGerekli)
        d.okudum = true
        d.uyariyiGordum = true
        #expect(d.onaylaEtkin(kilitli: false, bekliyor: false))
        #expect(!d.onayIstegi().uyarilariKabul)
    }

    @Test func kayit_yokken_uyari_kabul_sayilmaz() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(uyarilar: ["x"]), kayitli: nil)
        #expect(!d.uyariKutusuGerekli)
        d.okudum = true
        d.uyariyiGordum = true
        #expect(!d.onayIstegi().uyarilariKabul)
    }

    @Test func uyarilara_ragmen_onay_istegi() {
        let k = TaslakDeposu.Giris(sha: "s1", metin: "Ilk cumle. Ikinci cumle.", gonderilen: "Ilk cumle. Ikinci cumle.")
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(uyarilar: ["Ikinci cumle."]), kayitli: k)
        d.okudum = true
        d.uyariyiGordum = true
        let i = d.onayIstegi()
        #expect(i.uyarilariKabul)
        #expect(i.taslakSha == d.temel)
        #expect(i.metin == "Ilk cumle. Ikinci cumle.")
    }

    @Test func yazinca_kutular_sifirlanir() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        d.okudum = true
        d.uyariyiGordum = true
        d.yaz("x", bekliyor: false)
        #expect(!d.okudum && !d.uyariyiGordum)
        #expect(d.metin == "x")
    }

    @Test func sha_degisince_kutular_sifirlanir() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        d.okudum = true
        d.yanitGuncellendi(yanitOrnegi())
        #expect(d.okudum)
        d.yanitGuncellendi(yanitOrnegi(guncelleme: "g2"))
        #expect(!d.okudum)
        d.okudum = true
        d.uyariyiGordum = true
        d.yanitGuncellendi(yanitOrnegi(sha: "s2", guncelleme: "g2"))
        #expect(!d.okudum && !d.uyariyiGordum)
    }

    @Test func cakisma_eski_sha_gondermez() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        d.yaz("Benim duzenlemem.", bekliyor: false)
        d.yanitGuncellendi(yanitOrnegi(sha: "s2", metin: "Yeni taslak."))
        #expect(d.cakisma)
        d.okudum = true
        #expect(!d.onaylaEtkin(kilitli: false, bekliyor: false))
        #expect(d.metin == "Benim duzenlemem.")
        d.yeniTaslagiAl()
        #expect(d.temel == "s2" && d.metin == "Yeni taslak." && !d.cakisma)
        #expect(d.uyariMetni == nil && !d.okudum)
        #expect(d.depoGirisi() == TaslakDeposu.Giris(sha: "s2", metin: "Yeni taslak.", gonderilen: nil))
    }

    @Test func farkli_sha_kayitli_duzenleme_kaybolmaz() {
        let k = TaslakDeposu.Giris(sha: "eski", metin: "Kayitli metin.", gonderilen: nil)
        let d = MetinOnayiDurumu(yanit: yanitOrnegi(sha: "s1"), kayitli: k)
        #expect(d.cakisma)
        #expect(d.metin == "Kayitli metin.")
        #expect(d.temel == "eski")
    }

    @Test func cakisma_ayni_sha() {
        let k = TaslakDeposu.Giris(sha: "s1", metin: "Kayitli.", gonderilen: nil)
        #expect(!MetinOnayiDurumu(yanit: yanitOrnegi(sha: "s1"), kayitli: k).cakisma)
    }

    @Test func kanca_isareti_ve_kullan() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        #expect(d.mevcutKancaIndeksi == 0)
        d.okudum = true
        d.kancaKullan("Yeni kanca!", bekliyor: false)
        #expect(d.metin == "Yeni kanca! Ikinci cumle.")
        #expect(d.mevcutKancaIndeksi == 1)
        #expect(!d.okudum)
        d.kancaKullan("Ilk cumle.", bekliyor: true)
        #expect(d.mevcutKancaIndeksi == 1)
    }

    @Test func bekliyorken_yazim_yok_sayilir() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        d.okudum = true
        d.yaz("x", bekliyor: true)
        #expect(d.metin == "Ilk cumle. Ikinci cumle.")
        #expect(d.okudum)
    }

    @Test func kilitliyken_kapali() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        d.okudum = true
        #expect(d.onaylaEtkin(kilitli: false, bekliyor: false))
        #expect(!d.onaylaEtkin(kilitli: true, bekliyor: false))
        #expect(!d.onaylaEtkin(kilitli: false, bekliyor: true))
        #expect(!d.duzeltEtkin(not: "not", kilitli: true, bekliyor: false))
        #expect(!d.duzeltEtkin(not: "not", kilitli: false, bekliyor: true))
    }

    @Test func duzelt_bos_notta_kapali() {
        let d = MetinOnayiDurumu(yanit: yanitOrnegi(), kayitli: nil)
        #expect(!d.duzeltEtkin(not: "  \n ", kilitli: false, bekliyor: false))
        #expect(d.duzeltEtkin(not: " duzelt ", kilitli: false, bekliyor: false))
    }

    @Test func taslak_yokken_onay_kapali() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(taslak: false), kayitli: nil)
        d.okudum = true
        #expect(!d.onaylaEtkin(kilitli: false, bekliyor: false))
        #expect(d.bilinmiyorSayisi == 0 && d.mevcutKancaIndeksi == nil)
    }

    @Test func onay_basarili_ve_depo_girisi() {
        var d = MetinOnayiDurumu(yanit: yanitOrnegi(uyarilar: ["Ikinci cumle."]), kayitli: nil)
        d.yaz("Yeni.", bekliyor: false)
        #expect(d.depoGirisi() == TaslakDeposu.Giris(sha: "s1", metin: "Yeni.", gonderilen: nil))
        d.onayBasarili()
        #expect(d.depoGirisi().gonderilen == "Yeni.")
    }

    @Test func parcalar_ve_sayilar() {
        let d = MetinOnayiDurumu(yanit: yanitOrnegi(uyarilar: ["Ikinci cumle."]), kayitli: nil)
        #expect(d.parcalar.contains { $0.uyari && $0.metin == "Ikinci cumle." })
        #expect(d.kelimeSayisi == 4)
    }
}
