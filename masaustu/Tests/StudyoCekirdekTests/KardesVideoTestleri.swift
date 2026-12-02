import Foundation
import Testing
@testable import StudyoCekirdek

struct KardesVideoTestleri {
    @Test func karsilastirmaKontrolNullCozulur() throws {
        var govde = try #require(try JSONSerialization.jsonObject(with: ornek("v3/konu-karsilastir.json")) as? [String: Any])
        var isler = try #require(govde["isler"] as? [[String: Any]])
        try #require(!isler.isEmpty)
        isler[0]["kontrol"] = NSNull()
        govde["isler"] = isler
        let yanit = try StudyoJSON.coz(KarsilastirmaYaniti.self, JSONSerialization.data(withJSONObject: govde))
        #expect(yanit.isler.first?.kontrol == nil)
    }

    @Test func ek_video_kosullari() {
        let satirlar: [(Int?, Int, Bool, Bool, Bool, String?)] = [
            (3, 2, false, false, false, nil),
            (nil, 1, true, false, false, "Üretim ayarı okunamadı"),
            (1, 1, true, false, false, "Ayarlar'da aynı konudan video 1"),
            (3, 3, true, false, false, "Bu konudan en çok 3 video"),
            (2, 2, true, false, false, "Bu konudan en çok 2 video"),
            (3, 1, true, true, false, "Sunucu kilitli"),
            (2, 1, true, false, true, nil),
            (3, 2, true, false, true, nil),
        ]
        for (sinir, sayi, yetenek, kilitli, acilabilir, neden) in satirlar {
            let ayar = sinir.map { UretimAyari(ayniKonuEnCok: $0) }
            #expect(ekVideoAcilabilir(ayar: ayar, kardesSayisi: sayi, yetenek: yetenek, kilitli: kilitli) == acilabilir)
            #expect(ekVideoNedeni(ayar: ayar, kardesSayisi: sayi, yetenek: yetenek, kilitli: kilitli) == neden)
        }
    }

    @Test func ek_is_adi_sunucunun_adlandirmasini_izler() {
        #expect(ekVideoAdi(grup: "rdr2-konu", sira: 2) == "rdr2-konu-2")
        #expect(ekVideoAdi(grup: "rdr2-v", sira: 3) == "rdr2-v-3-k")
        let taban = String(repeating: "a", count: 61)
        #expect(ekVideoAdi(grup: taban + "-bc", sira: 2) == taban + "-2")
    }

    @MainActor
    @Test func ek_is_adi_202de_yoksa_yeni_durumdan_bulunur() async throws {
        let api = SahteAPI()
        let saat = SahteSaat()
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        let ozellikler = Yetenekler(surum: 3, ozellikler: ["ayni_konu_coklu"])
        let eskiIsler = [isOzetiOrnegi(ad: "x-1"), isOzetiOrnegi(ad: "x-1-2")]
        api.ekle("yetenekler", .tamam(durum: 200, veri: ozellikler))
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi(isler: eskiIsler)))
        let kayit = isOrnegi(asama: .bitti, durum: .bitti)
        api.ekle("isOku", .tamam(durum: 200, veri: isYanitiOrnegi(kayit)))
        model.rota = .isKaydi("x-1")
        model.baslat()
        defer { model.durdur() }
        try #require(await bekle { model.yetenekler == ozellikler && model.durum != nil })
        let oturum = model.isOturumu("x-1")
        oturum.baslat()
        defer { oturum.durdur() }
        try #require(await bekle { oturum.veri != nil })
        var yeni = isOrnegi(asama: .hazirlik, durum: .sirada)
        yeni.kardes = .init(grup: "x-1", sira: 3)
        api.ekle("konuSec", .tamam(durum: 202, veri: yeni))
        let yeniDurum = durumOrnegi(isler: eskiIsler + [isOzetiOrnegi(ad: "x-1-3")])
        api.ekle("durum", .tamam(durum: 200, veri: yeniDurum))
        api.ekle("durum", .tamam(durum: 200, veri: yeniDurum))

        let sonuc = await oturum.ekVideoAc(ek: true, bilinenAdlar: ["x-1-2"])
        #expect(sonuc.veri?.ad == "x-1-3")
        #expect(api.cagri("konuSec") == 1)
    }

    @MainActor
    @Test func yukleme_uyarisi_kardesin_is_ayrintisindan_okunur() async throws {
        let api = SahteAPI()
        let saat = SahteSaat()
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        let karsilastirma = try StudyoJSON.coz(KarsilastirmaYaniti.self, ornek("v3/konu-karsilastir.json"))
        let ilk = try #require(karsilastirma.isler.first)
        let ikinci = try #require(karsilastirma.isler.last)
        model.rota = .isKaydi(ikinci.ad)
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["ayni_konu_coklu"])))
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi()))
        api.ekle("konuKarsilastir", .tamam(durum: 200, veri: karsilastirma))
        var ayrinti = isYanitiOrnegi(isOrnegi(asama: .bitti, durum: .bitti))
        ayrinti.yukleme = try StudyoJSON.coz(YuklemeDurumu.self, ornek("v3/yukleme-bitti.json")).yukleme
        api.ekle("isOku", .tamam(durum: 200, veri: ayrinti))
        model.baslat()
        defer { model.durdur() }
        try #require(await bekle { model.yetenek("ayni_konu_coklu") })
        let ad = await model.yuklenenKardesAdi(grup: karsilastirma.grup, haric: ikinci.ad)
        #expect(ad == ilk.ad)
        #expect(api.cagri("isOku") == 1)
    }

    @Test func durum_calisanlari_eski_yanitla_uyumludur() throws {
        let eski = try StudyoJSON.coz(DurumYaniti.self, Data(#"""
        {"kesifler":[],"isler":[],"sira":{"calisan":"is:a","bekleyenler":[]},"disk_bos_gb":12,"kilitli":false}
        """#.utf8))
        let yeni = try StudyoJSON.coz(DurumYaniti.self, Data(#"""
        {"kesifler":[],"isler":[],"sira":{"calisan":"is:a","calisanlar":[
        {"etiket":"is:a","serit":"ajan"},{"etiket":"is:b","serit":"yeni"}],"bekleyenler":[]},"disk_bos_gb":12,"kilitli":false}
        """#.utf8))
        #expect(eski.sira.calisanlar == nil)
        #expect(eski.sira.calisanEtiketleri == ["is:a"])
        #expect(yeni.sira.calisanEtiketleri == ["is:a", "is:b"])
        #expect(yeni.sira.calisanlar?.map(\.serit) == ["ajan", "yeni"])
        #expect(kuyrukSeritAdi("yeni") == "yeni")
    }

    @Test func birden_cok_calisan_gonderilen_bekleyen_kumesine_girmez() throws {
        let liste = try StudyoJSON.coz(KuyrukDurumu.self, Data(#"""
        {"calisan":{"etiket":"is:a","tur":"is","sira":0},"calisanlar":[
        {"etiket":"is:a","tur":"is","sira":0},{"etiket":"is:b","tur":"is","sira":0}],
        "bekleyenler":[{"etiket":"yaz:ayar","tur":"diger","sira":1},
        {"etiket":"muzik:al","tur":"muzik","sira":2},{"etiket":"muzik:al","tur":"muzik","sira":3}]}
        """#.utf8))
        #expect(liste.etkinCalisanlar.count == 2)
        #expect(liste.etkinCalisanlar.allSatisfy { !$0.siralanabilir })
        #expect(liste.siralamaEtiketleri == ["yaz:ayar", "muzik:al", "muzik:al"])
        #expect(suruklenmisSira(liste.siralamaEtiketleri, tasinan: "is:b", hedef: "yaz:ayar", sonrasina: true) == nil)
        #expect(suruklenmisSira(liste.siralamaEtiketleri, tasinan: "yaz:ayar", hedef: "muzik:al", sonrasina: true)
                == ["muzik:al", "yaz:ayar", "muzik:al"])
    }
}
