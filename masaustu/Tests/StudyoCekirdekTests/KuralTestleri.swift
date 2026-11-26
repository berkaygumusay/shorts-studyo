import Foundation
import Testing
@testable import StudyoCekirdek

struct KuralTestleri {
    @Test func planlama_ekranlari_adim_seridi_gostermez() {
        for (rota, ekran) in [(Rota.yapilacaklar, EkranAdi.yapilacaklar), (.kuyruk, .kuyruk)] {
            #expect(ekranSec(rota: rota, kesif: nil, is: nil) == ekran)
            #expect(!adimSeridiGorunur(rota: rota))
            #expect(adimSeridiKonumu(rota: rota, kesif: nil, is: nil) == 0)
        }
    }

    @Test func planlama_komutlari_kendi_yetenekleriyle_gorunur() {
        let komutlar = [("todolar", "Yapılacaklar", Rota.yapilacaklar), ("kuyruk", "Kuyruk", .kuyruk)]
        let kumeler: [Set<String>] = [[], ["stil_hazir"], ["todolar"], ["kuyruk"], ["todolar", "kuyruk"]]
        for kume in kumeler {
            let yetenekler = Yetenekler(surum: 3, ozellikler: kume)
            let kayitlar = paletKayitlari(durum: nil, isPaketi: nil, yetenekler: yetenekler)
            for (yetenek, baslik, rota) in komutlar {
                let eslesenler = kayitlar.filter { $0.baslik == baslik }
                if kume.contains(yetenek) {
                    #expect(eslesenler.count == 1)
                    #expect(eslesenler.first?.eylem == .git(rota))
                    #expect(eslesenler.first?.grup == .komutlar)
                } else {
                    #expect(eslesenler.isEmpty)
                }
            }
        }
    }

    @Test func kitaplik_ekrani_adim_seridi_gostermez() {
        #expect(ekranSec(rota: .kitaplik, kesif: nil, is: nil) == .kitaplik)
        #expect(!adimSeridiGorunur(rota: .kitaplik))
        #expect(adimSeridiKonumu(rota: .kitaplik, kesif: nil, is: nil) == 0)
    }

    @Test func kitaplik_komutu_yetenekle_gorunur() {
        let yalin = paletKayitlari(durum: nil, isPaketi: nil)
        #expect(!yalin.contains { $0.baslik == "Kitaplık" })
        let ilgisiz = Yetenekler(surum: 3, ozellikler: ["galeri"])
        #expect(!paletKayitlari(durum: nil, isPaketi: nil, yetenekler: ilgisiz).contains { $0.baslik == "Kitaplık" })

        for yetenek in ["stil_hazir", "marka_seti", "muzik_kitapligi"] {
            let yetenekler = Yetenekler(surum: 3, ozellikler: [yetenek])
            let kayitlar = paletKayitlari(durum: nil, isPaketi: nil, yetenekler: yetenekler)
            let kitaplik = kayitlar.filter { $0.baslik == "Kitaplık" }
            #expect(kitaplik.count == 1)
            #expect(kitaplik.first?.eylem == .git(.kitaplik))
        }
    }
    @Test func galeri_ekrani_adim_seridi_gostermez() {
        #expect(ekranSec(rota: .galeri, kesif: nil, is: nil) == .galeri)
        #expect(!adimSeridiGorunur(rota: .galeri))
        #expect(adimSeridiKonumu(rota: .galeri, kesif: nil, is: nil) == 0)
    }

    // MARK: ekran seçimi
    @Test func ekran_sec() {
        func isY(_ asama: Asama, _ durum: IsDurumu) -> IsYaniti { isYanitiOrnegi(isOrnegi(asama: asama, durum: durum)) }
        #expect(ekranSec(rota: .yeni(oyun: nil), kesif: nil, is: nil) == .yeni)
        #expect(ekranSec(rota: .kesif("k1"), kesif: kesifOrnegi(.konuBekliyor), is: nil) == .konu)
        for d in [KesifDurumu.calisiyor, .oyunBekliyor, .turBekliyor, .taraniyor, .hata] {
            #expect(ekranSec(rota: .kesif("k1"), kesif: kesifOrnegi(d), is: nil) == .kesif)
        }
        #expect(ekranSec(rota: .kesif("k1"), kesif: nil, is: nil) == .kesif)
        #expect(ekranSec(rota: .isKaydi("x"), kesif: nil, is: nil) == .uretim)
        #expect(ekranSec(rota: .isKaydi("x"), kesif: nil, is: isY(.metinOnayi, .bekliyor)) == .metin)
        #expect(ekranSec(rota: .isKaydi("x"), kesif: nil, is: isY(.bitti, .bitti)) == .bitti)
        #expect(ekranSec(rota: .isKaydi("x"), kesif: nil, is: isY(.metinOnayi, .sirada)) == .uretim)
        #expect(ekranSec(rota: .isKaydi("x"), kesif: nil, is: isY(.uretim, .calisiyor)) == .uretim)
        #expect(ekranSec(rota: .isKaydi("x"), kesif: nil, is: isY(.hazirlik, .hata)) == .uretim)
    }

    // MARK: şerit
    @Test func serit_kurcalandi_once() {
        let k = isOrnegi(durum: .durduruldu, adimlar: adimlarOrnegi(.bekliyor, [.kontrol: .hata]), tukendi: true, kurcalandi: true)
        #expect(uretimSeridi(k) == Serit(tur: .hata, metin: "Ajan bu işin dosyalarına dokundu; konu yeniden seçilmeli", eylem: .yeniKesif, rapor: false))
    }

    @Test func serit_goruntu_yetersiz() {
        let k = isOrnegi(durum: .goruntuYetersiz, adimlar: adimlarOrnegi(.bekliyor, [.kontrol: .hata]), hata: IsHatasi(adim: nil, ileti: "çekim yok"), tukendi: true)
        #expect(uretimSeridi(k) == Serit(tur: .bilgi, metin: "çekim yok", eylem: .yeniKesif, rapor: false))
        #expect(uretimSeridi(isOrnegi(durum: .goruntuYetersiz))?.metin == "Görüntü yetersiz")
    }

    @Test func serit_tukendi_kontrol() {
        let k = isOrnegi(durum: .hata, adimlar: adimlarOrnegi(.bekliyor, [.kontrol: .hata]), tukendi: true, sonRed: "kesim 2 kısa")
        #expect(uretimSeridi(k) == Serit(tur: .hata, metin: "Kontrol 3 turda geçmedi", eylem: .surdur, rapor: true))
    }

    @Test func serit_tukendi_kurgu_son_red() {
        #expect(uretimSeridi(isOrnegi(durum: .hata, tukendi: true, sonRed: "kesim 2 kısa"))
            == Serit(tur: .hata, metin: "Kurgu taslağı 3 kez reddedildi: kesim 2 kısa", eylem: .surdur, rapor: false))
        #expect(uretimSeridi(isOrnegi(durum: .hata, tukendi: true))?.metin == "Kurgu taslağı 3 kez reddedildi")
        #expect(uretimSeridi(isOrnegi(durum: .hata, tukendi: true, sonRed: ""))?.metin == "Kurgu taslağı 3 kez reddedildi")
    }

    @Test func serit_durduruldu_yarida() {
        #expect(uretimSeridi(isOrnegi(durum: .durduruldu)) == Serit(tur: .uyari, metin: "Durduruldu", eylem: .surdur, rapor: false))
        #expect(uretimSeridi(isOrnegi(durum: .yarida)) == Serit(tur: .uyari, metin: "Yarıda kaldı", eylem: .surdur, rapor: false))
    }

    @Test func serit_adim_hatasi() {
        let k = isOrnegi(durum: .hata, hata: IsHatasi(adim: .kur, ileti: "render başarısız"))
        #expect(uretimSeridi(k) == Serit(tur: .hata, metin: "render başarısız", eylem: .surdur, rapor: false))
        #expect(uretimSeridi(isOrnegi(durum: .calisiyor)) == nil)
        #expect(uretimSeridi(isOrnegi(asama: .bitti, durum: .bitti)) == nil)
    }

    @Test func durdurulabilirKurali() {
        #expect(durdurulabilir(isOrnegi(durum: .sirada)))
        #expect(durdurulabilir(isOrnegi(durum: .calisiyor)))
        for d in [IsDurumu.bekliyor, .hata, .durduruldu, .yarida, .bitti, .goruntuYetersiz] { #expect(!durdurulabilir(isOrnegi(durum: d))) }
    }

    // MARK: adımlar
    @Test func gorunen_adimlar() {
        #expect(gorunenAdimlar(isOrnegi(asama: .hazirlik)) == [.onay, .topla, .metin])
        #expect(gorunenAdimlar(isOrnegi(asama: .metinOnayi)) == [.onay, .topla, .metin])
        #expect(gorunenAdimlar(isOrnegi(asama: .uretim)).count == 12)
        #expect(gorunenAdimlar(isOrnegi(asama: .hazirlik)).count == 3)
    }

    @Test func uretim_ilerlemesi() throws {
        let y = try StudyoJSON.coz(IsYaniti.self, ornek("is-uretim.json"))
        let p = uretimIlerlemesi(y.kayit)
        #expect(p.adim == .kur)
        #expect(p.sira == 9)
        #expect(p.toplam == 12)
        #expect(p.oran == 9.0 / 12.0)
    }

    @Test func uretim_ilerlemesi_dallar() {
        let hata = isOrnegi(durum: .hata, adimlar: adimlarOrnegi(.bitti, [.sik: .hata, .kurgu: .bekliyor]))
        #expect(uretimIlerlemesi(hata).adim == .sik)
        #expect(uretimIlerlemesi(hata).sira == 5)
        let bekleyen = isOrnegi(durum: .sirada, adimlar: adimlarOrnegi(.bitti, [.muzik: .bekliyor, .kurgu: .bekliyor]))
        #expect(uretimIlerlemesi(bekleyen).adim == .muzik)
        let hazirlik = isOrnegi(asama: .hazirlik, adimlar: adimlarOrnegi(.bitti, [.metin: .suruyor, .seslendir: .bekliyor]))
        let ph = uretimIlerlemesi(hazirlik)
        #expect(ph.adim == .metin && ph.sira == 3 && ph.toplam == 3 && ph.oran == 1.0)
        let bitti = uretimIlerlemesi(isOrnegi(asama: .bitti, durum: .bitti, adimlar: adimlarOrnegi(.bitti)))
        #expect(bitti.adim == nil && bitti.sira == 12 && bitti.toplam == 12 && bitti.oran == 1.0)
    }

    @Test func adim_seridi_konumu() {
        func k(_ d: KesifDurumu, oyun: Oyun? = ornekOyun, tur: String? = nil) -> Kesif { kesifOrnegi(d, oyun: oyun, secilenTur: tur) }
        func s(_ a: Asama, _ d: IsDurumu) -> IsYaniti { isYanitiOrnegi(isOrnegi(asama: a, durum: d)) }
        #expect(adimSeridiKonumu(rota: .yeni(oyun: nil), kesif: nil, is: nil) == 0)
        #expect(adimSeridiKonumu(rota: .yeni(oyun: "x"), kesif: nil, is: nil) == 0)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.calisiyor), is: nil) == 0)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.oyunBekliyor), is: nil) == 0)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.turBekliyor), is: nil) == 1)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.taraniyor), is: nil) == 1)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.konuBekliyor), is: nil) == 2)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.hata, oyun: nil), is: nil) == 0)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.hata, tur: nil), is: nil) == 1)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: k(.hata, tur: "gizem"), is: nil) == 2)
        #expect(adimSeridiKonumu(rota: .kesif("k1"), kesif: nil, is: nil) == 0)
        #expect(adimSeridiKonumu(rota: .isKaydi("x"), kesif: nil, is: s(.hazirlik, .calisiyor)) == 3)
        #expect(adimSeridiKonumu(rota: .isKaydi("x"), kesif: nil, is: s(.metinOnayi, .bekliyor)) == 3)
        #expect(adimSeridiKonumu(rota: .isKaydi("x"), kesif: nil, is: s(.uretim, .calisiyor)) == 4)
        #expect(adimSeridiKonumu(rota: .isKaydi("x"), kesif: nil, is: s(.bitti, .bitti)) == 5)
        #expect(adimSeridiKonumu(rota: .isKaydi("x"), kesif: nil, is: nil) == 4)
    }

    // MARK: iş adı, çıkış, palet
    @Test func is_adi_en_yeni() {
        let d = durumOrnegi(isler: [
            isOzetiOrnegi(ad: "eski", guncelleme: "2026-11-23T10:00:00.000Z"),
            isOzetiOrnegi(ad: "yeni", guncelleme: "2026-11-23T11:00:00.000Z"),
            isOzetiOrnegi(ad: "baska-aday", aday: "aday-2", guncelleme: "2026-11-23T12:00:00.000Z"),
            isOzetiOrnegi(ad: "baska-kesif", kesif: "k2", guncelleme: "2026-11-23T13:00:00.000Z"),
        ])
        #expect(isAdiBul(durum: d, kesif: "k1", aday: "aday-1") == "yeni")
        #expect(isAdiBul(durum: d, kesif: "k1", aday: "aday-9") == nil)
        #expect(IS_YOK == "iş başlatıldı ama listede görünmedi: kenar listesine bak")
    }

    @Test func cikis_onayi() {
        #expect(cikisOnayiGerekli(durumOrnegi(calisan: "is-x")))
        #expect(!cikisOnayiGerekli(durumOrnegi(bekleyenler: ["yaz:x"])))
        #expect(cikisOnayiGerekli(durumOrnegi(bekleyenler: ["kesif:k"])))
        #expect(cikisOnayiGerekli(durumOrnegi(bekleyenler: ["yaz:x", "is-y"])))
        #expect(!cikisOnayiGerekli(durumOrnegi()))
        #expect(!cikisOnayiGerekli(nil))
    }

    @Test func palet_kapi_komutu_yok() {
        let d = durumOrnegi(
            kesifler: [KesifOzeti(kimlik: "k1", girdi: "rdr2", durum: .konuBekliyor, oyun: ornekOyun, olusturma: "x")],
            isler: [isOzetiOrnegi(ad: "is-a", durum: .bekliyor, asama: .metinOnayi), isOzetiOrnegi(ad: "is-b", durum: .bitti, asama: .bitti)])
        let k = paletKomutlari(durum: d, isPaketi: (ad: "is-b", paket: "kuyruk/is-b"))
        #expect(k.map(\.baslik) == ["Ana sayfa", "Yeni video", "RDR2", "B is-a", "B is-b", "Finder'da göster", "Galeri", "Ayarlar"])
        #expect(k[0].eylem == .git(.ana))
        #expect(k[1].eylem == .yeniKesif)
        #expect(k[2].eylem == .git(.kesif("k1")))
        #expect(k[3].eylem == .git(.isKaydi("is-a")))
        #expect(k[4].eylem == .git(.isKaydi("is-b")))
        #expect(k[5].eylem == .finderdaGoster("kuyruk/is-b"))
        #expect(k[6].eylem == .git(.galeri))
        #expect(k[7].eylem == .ayarlar)
        // Onay ya da üretim eylemi yok: eylemler yalnız gezinme, yeni video, Ayarlar ve Finder.
        for (_, e) in k {
            switch e {   // kapsamlı: yeni bir eylem eklenirse derleme burada durur
            case .git, .yeniKesif, .finderdaGoster, .ayarlar: break
            }
        }
        let yalin = paletKomutlari(durum: nil, isPaketi: nil)
        #expect(yalin.map(\.baslik) == ["Ana sayfa", "Yeni video", "Galeri", "Ayarlar"])
    }

    @Test func palet_finder_yalniz_biten_isde() {
        let d = durumOrnegi(isler: [isOzetiOrnegi(ad: "is-a", durum: .bekliyor, asama: .metinOnayi), isOzetiOrnegi(ad: "is-c", durum: .calisiyor, asama: .uretim)])
        for ad in ["is-a", "is-c", "yok"] {
            #expect(!paletKomutlari(durum: d, isPaketi: (ad: ad, paket: "kuyruk/\(ad)")).contains { $0.baslik == "Finder'da göster" }, "\(ad)")
        }
        #expect(!paletKomutlari(durum: nil, isPaketi: (ad: "is-a", paket: "kuyruk/is-a")).contains { $0.baslik == "Finder'da göster" })
    }

    @Test func ara_etkin_js_kirpma_ve_oyun_adi() {
        #expect(!araEtkin(metin: "\u{A0}\u{FEFF}\u{2003} \n", diskAz: false, kilitli: false, bekliyor: false))
        #expect(araEtkin(metin: " rdr2 ", diskAz: false, kilitli: false, bekliyor: false))
        #expect(!araEtkin(metin: "rdr2", diskAz: true, kilitli: false, bekliyor: false))
        #expect(kirpilmisOyunAdi("\u{FEFF}\u{A0} RDR2 \u{2028}") == "RDR2")
        #expect(kirpilmisOyunAdi("a b") == "a b")
    }

    // MARK: güvenli
    @Test func guvenli_baglanti_yalniz_https() {
        #expect(guvenliBaglanti("https://www.youtube.com/watch?v=KdiQCp0mqqk")?.absoluteString == "https://www.youtube.com/watch?v=KdiQCp0mqqk")
        for u in ["javascript:alert(1)", "data:text/html,x", "http://x", "//x", "bozuk", "", "ftp://x", "htps//", "https://", "https://u@x.com", "https://u:p@x.com", "https://@x.com", "https://:p@x.com", "https://x.com\\@evil.com", "https://\\x", "https://:443", "https://:443/yol"] {
            #expect(guvenliBaglanti(u) == nil, "\(u)")
        }
    }

    @Test func kucuk_resim_yalniz_11_karakter() {
        #expect(kucukResim("KdiQCp0mqqk")?.absoluteString == "https://i.ytimg.com/vi/KdiQCp0mqqk/mqdefault.jpg")
        for id in ["../x", "kötü", "KdiQCp0mqqk/../x", "KdiQCp0mqq", "KdiQCp0mqqkk", "", "KdiQCp0mqq\n"] { #expect(kucukResim(id) == nil, "\(id)") }
        #expect(kucukResim("a_b-c1234AB")?.host == "i.ytimg.com")
    }

    @Test func toplam_sure() {
        func v(_ s: Double?) -> Video { Video(id: "x", url: "https://x", baslik: "b", kanal: "k", sure: s) }
        #expect(toplamSure([v(60), v(65.4)]) == "2:05")
        #expect(toplamSure([v(nil), v(9)]) == "0:09")
        #expect(toplamSure([v(3725)]) == "62:05")
        #expect(toplamSure([v(nil)]) == "süre bilinmiyor")
        #expect(toplamSure([]) == "süre bilinmiyor")
        #expect(toplamSure([v(.infinity)]) == "süre bilinmiyor")
        #expect(toplamSure([v(.nan), v(5)]) == "0:05")
        #expect(toplamSure([v(1e300)]) == "süre bilinmiyor")
        #expect(toplamSure([v(Double.greatestFiniteMagnitude), v(Double.greatestFiniteMagnitude)]) == "süre bilinmiyor")
        #expect(toplamSure([v(-5)]) == "süre bilinmiyor")
    }
}
