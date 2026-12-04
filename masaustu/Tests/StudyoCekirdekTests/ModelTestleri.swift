import Foundation
import Testing
@testable import StudyoCekirdek

struct ModelTestleri {
    @Test func durum_cozulur() throws {
        let d = try StudyoJSON.coz(DurumYaniti.self, ornek("durum.json"))
        #expect(d.kesifler.count == 1)
        #expect(d.kesifler[0].durum == .konuBekliyor)
        #expect(d.isler[0].asama == .uretim)
        #expect(d.isler[0].durum == .calisiyor)
        #expect(d.sira.calisan == "is:is-rdr2-gizem")
        #expect(d.sira.bekleyenler == ["yaz:is-rdr2-gizem"])
        #expect(d.diskBosGb == 42.5)
        #expect(d.kilitli == false)
        #expect(d.kilitNedeni == nil)
    }

    @Test func turler_cozulur() throws {
        let t = try StudyoJSON.coz([TurBilgisi].self, ornek("turler.json"))
        #expect(t.count == 2)
        #expect(t[1].uretilebilir == false)
    }

    @Test func tur_bekleyen_kesif() throws {
        let k = try StudyoJSON.coz(Kesif.self, ornek("kesif-tur-bekliyor.json"))
        #expect(k.durum == .turBekliyor)
        #expect(k.turler[1].kilitli)
        #expect(k.secilenTur == nil)
        #expect(k.oyun?.kisaAd == "RDR2")
    }

    @Test func konu_bekleyen_kesif() throws {
        let k = try StudyoJSON.coz(Kesif.self, ornek("kesif-konu-bekliyor.json"))
        #expect(k.konular.count == 3)
        #expect(k.konular[0].tiklanabilir)
        #expect(k.konular[1].nedenTiklanamaz != nil)
        #expect(!k.konular[2].tiklanabilir)
        #expect(k.konular[2].nedenTiklanamaz == "tek kaynak")
        #expect(k.konular[2].videolar[0].id == "kötü id")
        #expect(k.konular[2].ekKaynaklar.contains("javascript:alert(1)"))
        #expect(k.konular[0].videolar[0].sure == 312.5)
        #expect(k.konular[1].videolar[0].kanalKimligi == nil)
        #expect(k.reddedilen.count == 1)
    }

    /// `ajan` alanı sunucudan kaldırıldı; eski bir sunucunun hâlâ gönderdiği alan (ne değer olursa olsun) yok sayılır.
    @Test func durum_eski_sunucunun_ajan_alani_yok_sayilir() throws {
        let yeni = try StudyoJSON.coz(DurumYaniti.self, ornek("durum.json"))
        #expect(!String(decoding: ornek("durum.json"), as: UTF8.self).contains("\"ajan\""), "fikstür yeni sunucu biçiminde")
        for deger in ["sahte", "gercek", "x"] {
            let ham = String(decoding: ornek("durum.json"), as: UTF8.self).replacingOccurrences(of: "\"kilitli\"", with: "\"ajan\": \"\(deger)\", \"kilitli\"")
            #expect(ham.contains("\"ajan\": \"\(deger)\""))
            #expect(try StudyoJSON.coz(DurumYaniti.self, Data(ham.utf8)) == yeni, "ajan=\(deger)")
        }
    }

    @Test func metin_onayi_isi() throws {
        let i = try StudyoJSON.coz(IsYaniti.self, ornek("is-metin-onayi.json"))
        #expect(i.kayit.asama == .metinOnayi)
        #expect(i.kayit.metinUyarilari.count == 1)
        #expect(i.kayit.geriDonusNedeni != nil)
        #expect(i.taslak?.cikti.kancaVaryantlari.count == 3)
        #expect(i.taslak?.cikti.iddialar.filter { $0.durum == .bilinmiyor }.count == 1)
        #expect(i.taslak?.sha.count == 64)
    }

    @Test func uretim_isi() throws {
        let i = try StudyoJSON.coz(IsYaniti.self, ornek("is-uretim.json"))
        #expect(i.kayit.durum == .calisiyor)
        #expect(i.kayit.asama == .uretim)
        #expect(i.kayit.adimlar[.kur] == .suruyor)
        #expect(i.kayit.adimlar.count == 12)
        #expect(i.kayit.kareUyarilari[0].zaman == 3.5)
        // Plan 2b alanları (`kurgu_oturum`, `metin_uyarilari_sha`) örnekte var; Swift modeli bilmez ama çözme bozulmaz.
        let ham = String(decoding: ornek("is-uretim.json"), as: UTF8.self)
        #expect(ham.contains("\"kurgu_oturum\"") && ham.contains("\"metin_uyarilari_sha\""))
        #expect(i.kayit.tukendi == false)
    }

    @Test func biten_is() throws {
        let i = try StudyoJSON.coz(IsYaniti.self, ornek("is-bitti.json"))
        #expect(i.kayit.paket == "/Users/ornek/depo/kanallar/easter-egg-lab/inceleme/is-rdr2-gizem")
        #expect(i.kayit.paket?.hasPrefix("/") == true)
        #expect(i.yayin?.sabitYorum == "Sence bu ne?")
        #expect(i.ekranYazilari.count == 2)
        #expect(i.kontrolRaporu != nil)
    }

    @Test func is_yaniti_stil_ve_muzigi_cozer() throws {
        var j = try JSONSerialization.jsonObject(with: ornek("is-bitti.json")) as! [String: Any]
        j["stil"] = "klasik"
        let muzik: [String: Any] = ["kimlik": "m-ornek00001", "ad": "Örnek parça", "gecici": false]
        j["muzik"] = muzik
        let i = try StudyoJSON.coz(IsYaniti.self, JSONSerialization.data(withJSONObject: j))
        #expect(i.stil == "klasik")
        #expect(i.muzik == IsMuzigi(kimlik: "m-ornek00001", ad: "Örnek parça", gecici: false))
    }

    @Test func eski_is_yanitinda_stil_ve_muzik_yoktur() throws {
        let i = try StudyoJSON.coz(IsYaniti.self, ornek("is-bitti.json"))
        #expect(i.stil == nil)
        #expect(i.muzik == nil)
    }

    @Test func bozuk_muzik_is_yanitini_dusurmez() throws {
        var j = try JSONSerialization.jsonObject(with: ornek("is-bitti.json")) as! [String: Any]
        j["stil"] = "klasik"
        j["muzik"] = 5
        let i = try StudyoJSON.coz(IsYaniti.self, JSONSerialization.data(withJSONObject: j))
        #expect(i.kayit.asama == .bitti)
        #expect(i.stil == "klasik")
        #expect(i.muzik == nil)
    }

    @Test func ajan_modelleri() throws {
        let a = try StudyoJSON.coz(AjanModelleri.self, ornek("ajan-modeller.json"))
        #expect(a.modeller.map(\.kimlik) == ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"])
        #expect(a.genel == "claude-opus-5-5")
        #expect(a.asamaAdlari.count == 8)
        #expect(a.asamaAdlari["kurgu_bak"] == "Son bakış")
        #expect(a.asamalar["metin"] == .some(nil))
        #expect(a.asamalar["kurgu"] == .some("claude-sonnet-5-5"))
        #expect(a.asamalar["konu"] == .some(nil))
        #expect(a.gecerli?["kurgu"] == "claude-sonnet-5-5")
    }

    @Test func taslak_okunamadi_cozulur() throws {
        var j = try JSONSerialization.jsonObject(with: ornek("is-bitti.json")) as! [String: Any]
        j["taslak_okunamadi"] = true
        let i = try StudyoJSON.coz(IsYaniti.self, try JSONSerialization.data(withJSONObject: j))
        #expect(i.taslakOkunamadi == true)
        #expect(i.taslak == nil)
    }

    @Test func hata_adimi_null_cozulur() throws {
        var j = try JSONSerialization.jsonObject(with: ornek("is-bitti.json")) as! [String: Any]
        var kayit = j["kayit"] as! [String: Any]
        kayit["hata"] = ["adim": NSNull(), "ileti": "boş yer kalmadı"]
        j["kayit"] = kayit
        let i = try StudyoJSON.coz(IsYaniti.self, try JSONSerialization.data(withJSONObject: j))
        #expect(i.kayit.hata?.adim == nil)
        #expect(i.kayit.hata?.ileti == "boş yer kalmadı")
    }

    @Test func hata_govdesi() throws {
        let h = try StudyoJSON.coz(HataGovdesi.self, ornek("hata-423.json"))
        #expect(h.hata == "sunucu kilitli: korunan dosyalar değişti; kanallar/easter-egg-lab/isler/.arayuz.kilitli dosyasını incele, sil, sonra aç")
    }

    @Test func asamalar_null_kodlanir() throws {
        let veri = try StudyoJSON.kodla(["metin": String?.none])
        #expect(String(decoding: veri, as: UTF8.self) == #"{"metin":null}"#)
    }

    @Test func adim_sozlugu_kodlanir_ve_geri_cozulur() throws {
        let i = try StudyoJSON.coz(IsYaniti.self, ornek("is-uretim.json"))
        let geri = try StudyoJSON.coz(IsKaydi.self, try StudyoJSON.kodla(i.kayit))
        #expect(geri == i.kayit)
    }

    @Test func adim_sirasi_ADIMLAR() {
        #expect(Adim.allCases.map(\.rawValue) == ["onay", "topla", "metin", "seslendir", "sik", "zaman", "muzik", "kurgu", "kur", "kontrol", "paket", "temizlik"])
    }

    @Test func bilinmeyen_alan_yok_sayilir() throws {
        let json = #"{"kimlik":"k","ad":"A","fazladan":[1,2,3]}"#
        let m = try StudyoJSON.coz(ModelSecenegi.self, Data(json.utf8))
        #expect(m.kimlik == "k")
    }

    @Test func gecerli_bozuksa_nil() throws {
        let json = #"{"modeller":[],"genel":"x","asamalar":{},"asama_adlari":{},"gecerli":["bozuk"]}"#
        let a = try StudyoJSON.coz(AjanModelleri.self, Data(json.utf8))
        #expect(a.gecerli == nil)
    }

    @Test func bilinmeyen_enum_degeri_hatadir() {
        let json = #"{"kimlik":"k","girdi":"g","durum":"yok_boyle","oyun":null,"olusturma":"t"}"#
        #expect(throws: (any Error).self) { try StudyoJSON.coz(KesifOzeti.self, Data(json.utf8)) }
    }

    @Test func olay_turleri_ve_adim() throws {
        let o = try StudyoJSON.coz(Olay.self, Data(#"{"sira":3,"zaman":"t","tur":"hata","adim":"kur","ileti":"x"}"#.utf8))
        #expect(o.tur == .hata)
        #expect(o.adim == .kur)
        let o2 = try StudyoJSON.coz(Olay.self, Data(#"{"sira":4,"zaman":"t","tur":"kapi","ileti":"x"}"#.utf8))
        #expect(o2.adim == nil)
    }
}
