import Foundation
import Testing
@testable import StudyoCekirdek

struct SilmeModelleriTestleri {
    @Test func silme_onizlemesi_tam_ornek() throws {
        let o = try StudyoJSON.coz(SilmeOnizlemesi.self, ornek("v3/silme-onizleme.json"))
        #expect(o.kimlik == "rdr2-ornek-konu")
        #expect(o.baslik == "Örnek konu")
        #expect(o.ogeler.map(\.yol) == [
            "isler/rdr2-ornek-konu",
            "inceleme/2026-11-21-rdr2-ornek-konu",
            "isler/rdr2-ornek-konu-v-1",
        ])
        #expect(o.ogeler.map(\.dizin) == [true, true, true])
        #expect(o.ogeler.map(\.boyut) == [525000000, 61000000, nil])
        #expect(o.toplamBayt == 586000000)
        #expect(o.paketVar == true)
        #expect(o.uyarilar == [
            "YouTube'a yüklenmiş videolar silinmez; yalnız bu bilgisayardaki kopyalar silinir",
            "Keşif kaydı silinmez",
            "Bu konu taramada yeniden önerilmez (bitmiş iş)",
        ])
        #expect(o.gosterilecekUyarilar == o.uyarilar)
    }

    @Test func paket_onizlemesi_kimlik_ve_gorunen_adi_ayirir() throws {
        let o = try StudyoJSON.coz(SilmeOnizlemesi.self, ornek("v3/paket-silme-onizleme.json"))
        #expect(o.kimlik == "2026-11-21-ornek" && o.baslik == "ornek")
        #expect(o.paketVar == nil)
        #expect(o.ogeler == [SilmeOgesi(yol: "inceleme/2026-11-21-ornek", dizin: true, boyut: 48000000)])
        #expect(o.toplamBayt == 48000000)
        #expect(o.gosterilecekUyarilar == o.uyarilar)
    }

    @Test func paket_kimligi_gecerli_ogeler_ve_varsayilan_youtube_notu() throws {
        let json = """
        {"ad":false,"kimlik":"2026-11-21-bigfoot","baslik":42,"ogeler":[null,7,{"tur":"dosya"},
        {"yol":2},{"yol":"dosya","boyut":"bilinmiyor"},{"yol":"dizin","tur":"dizin","boyut":5000000000}],
        "toplam_bayt":"bilinmiyor","paket_var":"evet"}
        """
        let o = try StudyoJSON.coz(SilmeOnizlemesi.self, Data(json.utf8))
        #expect(o.kimlik == "2026-11-21-bigfoot")
        #expect(o.baslik == nil)
        #expect(o.ogeler.map(\.yol) == ["dosya", "dizin"])
        #expect(o.ogeler.map(\.dizin) == [false, true])
        #expect(o.ogeler.map(\.boyut) == [nil, 5000000000])
        #expect(o.toplamBayt == nil && o.paketVar == nil)
        #expect(o.uyarilar.isEmpty)
        #expect(o.gosterilecekUyarilar == [YOUTUBE_NOTU])

        let yalnizPaket = try StudyoJSON.coz(SilmeOnizlemesi.self, Data(#"{"kimlik":"paket","ogeler":true}"#.utf8))
        #expect(yalnizPaket.kimlik == "paket" && yalnizPaket.ogeler.isEmpty)
        #expect(throws: DecodingError.self) { try StudyoJSON.coz(SilmeOnizlemesi.self, Data("{}".utf8)) }
    }

    @Test func uyarilarda_bosluk_ve_harf_buyuklugu_yinelenmeye_yol_acmaz() throws {
        let json = #"{"ad":"is","kimlik":"paket","baslik":"Başlık","uyari":["Diğer uyarı",7,"  YouTube'a YÜKLENMİŞ videolar SİLİNMEZ  "]}"#
        let o = try StudyoJSON.coz(SilmeOnizlemesi.self, Data(json.utf8))
        #expect(o.kimlik == "paket" && o.baslik == "Başlık")
        #expect(o.gosterilecekUyarilar == ["Diğer uyarı", "  YouTube'a YÜKLENMİŞ videolar SİLİNMEZ  "])
    }

    @Test func youtube_notu_basta_yoksa_uyarilarin_basina_eklenir() throws {
        let json = #"{"ad":"is","uyari":["Not: YouTube'a yüklenmiş videolar silinmez"]}"#
        let o = try StudyoJSON.coz(SilmeOnizlemesi.self, Data(json.utf8))
        #expect(o.kimlik == "is" && o.baslik == nil)
        #expect(o.gosterilecekUyarilar == [YOUTUBE_NOTU, "Not: YouTube'a yüklenmiş videolar silinmez"])
    }

    @Test func silindi_eksik_veya_bozuksa_basari_sayilmaz() throws {
        for json in ["{}", #"{"silindi":"true"}"#] {
            let yanit = try StudyoJSON.coz(SilmeYaniti.self, Data(json.utf8))
            #expect(!yanit.silindi)
        }
        let yanit = try StudyoJSON.coz(SilmeYaniti.self, ornek("v3/is-sil.json"))
        #expect(yanit.silindi)
    }

    private let tumYetenekler: Set<String> = ["is_sil", "is_yeniden_adlandir", "paket_sil"]

    private func satir(_ rota: Rota, _ bolum: KenarBolumu) -> KenarKaydi {
        KenarKaydi(rota: rota, ad: "Görünen ad", durum: "", isaret: .hata, kayitIsareti: .hata,
                   bolum: bolum, oyunAdi: nil, kare: nil, adim: nil, zaman: nil)
    }

    @Test func tamamlanmayan_is_ve_onceki_video_menuleri() throws {
        let isMenusu = try #require(kenarMenusu(kayit: satir(.isKaydi("x"), .tamamlanmayan), durum: nil, yetenek: tumYetenekler.contains))
        #expect(isMenusu.yenidenAdlandir && isMenusu.sil == .uygun && isMenusu.silmeNedeni == nil)
        #expect(isMenusu.hedef == .is(ad: "x", baslik: "Görünen ad"))
        #expect(isMenusu.hedef.kimlik == "x" && isMenusu.hedef.gorunenAd == "Görünen ad")
        #expect(isMenusu.hedef.rota == .isKaydi("x") && isMenusu.hedef.yetenek == "is_sil")

        let kimlik = "2026-11-21-bigfoot"
        let paket = try #require(kenarMenusu(kayit: satir(.paket(kimlik), .video), durum: nil, yetenek: tumYetenekler.contains))
        #expect(!paket.yenidenAdlandir && paket.sil == .uygun && paket.silmeNedeni == nil)
        #expect(paket.hedef == .paket(kimlik: kimlik, ad: "Görünen ad"))
        #expect(paket.hedef.kimlik == kimlik && paket.hedef.gorunenAd == "Görünen ad")
        #expect(paket.hedef.rota == .paket(kimlik) && paket.hedef.yetenek == "paket_sil")
    }

    @Test func kuyruk_ve_is_ozeti_silmeyi_devre_disi_birakir() throws {
        let kayit = satir(.isKaydi("x"), .video)
        let durumlar: [(DurumYaniti, SilmeUygunlugu, String)] = [
            (durumOrnegi(calisan: "is:x"), .calisiyor, "Çalışan iş silinemez"),
            (durumOrnegi(bekleyenler: ["is:x"]), .sirada, "Kuyruktaki iş silinemez; önce kuyruktan çıkar"),
            (durumOrnegi(isler: [isOzetiOrnegi(ad: "x", durum: .calisiyor)]), .calisiyor, "Çalışan iş silinemez"),
            (durumOrnegi(isler: [isOzetiOrnegi(ad: "x", durum: .sirada)]), .sirada, "Kuyruktaki iş silinemez; önce kuyruktan çıkar"),
        ]
        for (durum, uygunluk, neden) in durumlar {
            let menu = try #require(kenarMenusu(kayit: kayit, durum: durum, yetenek: tumYetenekler.contains))
            #expect(menu.yenidenAdlandir)
            #expect(menu.sil == uygunluk && menu.silmeNedeni == neden)
        }
    }

    @Test func menu_yetenek_kilit_bolum_ve_rotaya_gore_gizlenir() {
        let isSatiri = satir(.isKaydi("x"), .video)
        #expect(kenarMenusu(kayit: isSatiri, durum: nil, yetenek: { _ in false }) == nil)
        let yalnizBaslik = kenarMenusu(kayit: isSatiri, durum: nil, yetenek: { $0 == "is_yeniden_adlandir" })
        #expect(yalnizBaslik?.yenidenAdlandir == true && yalnizBaslik?.sil == nil)
        #expect(kenarMenusu(kayit: isSatiri, durum: durumYaniti(kilitli: true), yetenek: tumYetenekler.contains) == nil)
        #expect(kenarMenusu(kayit: satir(.kesif("x"), .tamamlanmayan), durum: nil, yetenek: tumYetenekler.contains) == nil)
        for bolum in [KenarBolumu.suren, .bekleyen, .gecmis] {
            #expect(kenarMenusu(kayit: satir(.isKaydi("x"), bolum), durum: nil, yetenek: tumYetenekler.contains) == nil)
        }
    }

    @Test func sira_etiketinden_is_adi_alinir() {
        let ornekler: [(String, String?)] = [
            ("is:rdr2", "rdr2"), ("taslak:x", "x"), ("varyant:rdr2:v1", "rdr2"),
            ("muzik:x", "x"), ("muzik:rdr2:m1:yenile", "rdr2"),
            ("kesif:x", nil), ("yaz:x", nil), ("bilinmeyen:x", nil),
            ("is", nil), ("is:", nil), ("varyant::v1", nil),
        ]
        for (etiket, ad) in ornekler {
            #expect(siraEtiketiIsAdi(etiket) == ad, "\(etiket)")
        }
    }

    @Test(arguments: ["varyant:x:v1", "taslak:x", "muzik:x:m1"])
    func yan_islemler_ait_olduklari_isin_silmesini_engeller(_ etiket: String) {
        let kayit = satir(.isKaydi("x"), .video)
        let bekleyen = durumOrnegi(calisan: "taslak:y", bekleyenler: [etiket])
        let calisan = durumOrnegi(calisan: etiket, bekleyenler: ["is:x"])
        #expect(kenarMenusu(kayit: kayit, durum: bekleyen, yetenek: tumYetenekler.contains)?.sil == .sirada)
        #expect(kenarMenusu(kayit: kayit, durum: calisan, yetenek: tumYetenekler.contains)?.sil == .calisiyor)
    }
}
