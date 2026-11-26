import Foundation
import Testing
@testable import StudyoCekirdek

struct ModelV3Testleri {
    @Test func bakim_ornegi() throws {
        let bakim = try StudyoJSON.coz(BakimOzeti.self, ornek("v3/bakim.json"))
        #expect(bakim.diskBos == 5_583_457_484 && bakim.toplam == 790_000_000)
        #expect(bakim.kalemler.first?.silinebilir == false)
        #expect(bakim.isler.first?.kaynakBoyut == 480_000_000)
    }

    @Test func bakim_eksik_dizileri_bostur() throws {
        let veri = Data(#"{"disk_bos": 42, "toplam": 12}"#.utf8)
        let bakim = try StudyoJSON.coz(BakimOzeti.self, veri)
        #expect(bakim.diskBos == 42 && bakim.toplam == 12)
        #expect(bakim.kalemler.isEmpty && bakim.isler.isEmpty)
        #expect(!bakim.eksik)
    }

    @Test func bakim_null_disk_ve_is_durumu() throws {
        let veri = Data(#"""
        {"disk_bos":null,"toplam":0,"kalemler":[],"isler":[
          {"ad":"bigfoot","boyut":1024,"kaynak_boyut":0,"durum":null}
        ],"eksik":true}
        """#.utf8)
        let bakim = try StudyoJSON.coz(BakimOzeti.self, veri)
        let isKalemi = try #require(bakim.isler.first)
        #expect(bakim.diskBos == nil && bakim.toplam == 0)
        #expect(isKalemi.ad == "bigfoot" && isKalemi.boyut == 1024)
        #expect(isKalemi.kaynakBoyut == 0 && isKalemi.durum == nil)
        #expect(bakim.eksik)
    }

    @Test func asama_sureleri_ornegi() throws {
        let sureler = try StudyoJSON.coz(AsamaSureleri.self, ornek("v3/is-sureler.json"))
        try #require(sureler.adimlar.count == 2)
        #expect(sureler.adimlar[0].sureMs == 31_600)
        #expect(sureler.adimlar[1].bitis == nil)
        #expect(sureler.adimlar[1].sureMs == nil)
        #expect(sureler.toplamMs == 31_600)
        #expect(sureler.tahmin.first?.ortancaMs == 7_900)
    }

    @Test func kontrol_raporu_ornegi() throws {
        let rapor = try StudyoJSON.coz(KontrolRaporuV3.self, ornek("v3/kontrol.json"))
        #expect(rapor.varMi)
        #expect(rapor.gecti == true)
        try #require(rapor.maddeler.count == 2)
        #expect(rapor.maddeler[1].tur == .uyari)
        #expect(rapor.liste.first?.no == "1")
    }

    @Test func kontrol_raporu_null_video_ve_sonuc() throws {
        let veri = Data(#"{"var":true,"video":null,"gecti":null,"maddeler":[],"liste":[],"dusen":[],"uyari":[]}"#.utf8)
        let rapor = try StudyoJSON.coz(KontrolRaporuV3.self, veri)
        #expect(rapor.varMi && rapor.video == nil && rapor.gecti == nil)
    }

    @Test func cekim_listesi_ornegi() throws {
        let liste = try StudyoJSON.coz(CekimListesi.self, ornek("v3/cekimler.json"))
        #expect(liste.varMi)
        #expect(liste.sureSn == 31.445)
        #expect(!liste.kaynaklarVar)
        #expect(liste.kaynaklar.first?.harf == "A")
        let cekim = try #require(liste.cekimler.first)
        #expect(cekim.sure == 2.0)
        #expect(cekim.kadraj.first?.z == 1.0)
    }

    @Test func cekim_null_alanlari_ve_bozuk_kadraj_ogeleri() throws {
        let veri = Data(#"""
        {"var":true,"sha":null,"sure_sn":null,"kaynaklar_var":false,"kaynaklar":[
          {"harf":"A","kanal":null,"etiket":null,"url":null}
        ],"cekimler":[
          {"sira":0,"bas":null,"son":null,"kaynak":null,"kt":null,"hiz":1,"altyazi":true,
           "katmanlar":[],"oneriler":[],"kadraj":[
             {"x":0.5,"y":0.6,"z":1},{"t":1.2,"x":0.4,"y":0.5,"z":1.1},{"bozuk":true},7
           ]},
          {"sira":1,"bas":0,"son":2,"kaynak":"A","kt":85,"hiz":1,"altyazi":true,
           "katmanlar":[],"oneriler":[],"kadraj":[null,{"u":0.25,"t":null,"x":0.5,"y":0.6,"z":1}]}
        ]}
        """#.utf8)
        let liste = try StudyoJSON.coz(CekimListesi.self, veri)
        #expect(liste.sha == nil && liste.sureSn == nil)
        let kaynak = try #require(liste.kaynaklar.first)
        #expect(kaynak.harf == "A" && kaynak.kanal == nil && kaynak.etiket == nil && kaynak.url == nil)
        try #require(liste.cekimler.count == 2)
        let cekim = liste.cekimler[0]
        #expect(cekim.bas == nil && cekim.son == nil && cekim.kaynak == nil && cekim.kt == nil)
        #expect(cekim.sure == nil)
        try #require(cekim.kadraj.count == 2)
        #expect(cekim.kadraj[0].u == nil && cekim.kadraj[0].t == nil && cekim.kadraj[0].z == 1)
        #expect(cekim.kadraj[1].u == nil && cekim.kadraj[1].t == 1.2 && cekim.kadraj[1].z == 1.1)

        var sureli = liste.cekimler[1]
        #expect(sureli.sure == 2.0 && sureli.kadraj.count == 1)
        #expect(sureli.kadraj.first?.u == 0.25 && sureli.kadraj.first?.t == nil)
        sureli.bas = nil
        #expect(sureli.sure == nil)
        sureli.bas = 0
        sureli.son = nil
        #expect(sureli.sure == nil)
    }

    @Test func eksik_diziler_bostur() throws {
        let sureler = try StudyoJSON.coz(AsamaSureleri.self, Data("{}".utf8))
        #expect(sureler.adimlar.isEmpty && sureler.tahmin.isEmpty && sureler.toplamMs == 0)

        let yok = Data(#"{"var": false}"#.utf8)
        let rapor = try StudyoJSON.coz(KontrolRaporuV3.self, yok)
        #expect(!rapor.varMi && rapor.video == nil && rapor.gecti == nil)
        #expect(rapor.maddeler.isEmpty && rapor.liste.isEmpty && rapor.dusen.isEmpty && rapor.uyari.isEmpty)

        let liste = try StudyoJSON.coz(CekimListesi.self, yok)
        #expect(!liste.varMi && liste.sha == nil && liste.sureSn == nil)
        #expect(!liste.kaynaklarVar && liste.kaynaklar.isEmpty && liste.cekimler.isEmpty)
    }

    @Test func kontrol_sonuclari() {
        let eslemeler: [(String, KontrolSonucu)] = [
            ("EVET", .evet), ("HAYIR", .hayir), ("UYARI", .uyari), ("BİLGİ", .bilgi), ("BILGI", .bilgi),
            ("—", .yok), ("?", .bilinmiyor), ("xyz", .bilinmiyor),
        ]
        for (sonuc, tur) in eslemeler {
            #expect(KontrolMaddesi(madde: "", sonuc: sonuc, ayrinti: "").tur == tur)
        }
    }

    @Test func bilinmeyen_asama_sonucu_ve_oneri_degeri() throws {
        let satir = Data(#"{"adim":"kur","deneme":2,"baslangic":"2026-11-25T18:00:00.000Z","sonuc":"tekrar"}"#.utf8)
        #expect(try StudyoJSON.coz(AdimSuresi.self, satir).sonuc == "tekrar")
        let oneri = Data(#"{"tur":"kadraj","aciklama":"yakınlaştır","deger":{"degerler":[1,true,null]}}"#.utf8)
        #expect(try StudyoJSON.coz(CekimOnerisi.self, oneri) == CekimOnerisi(tur: "kadraj", aciklama: "yakınlaştır"))
    }

    @Test func sure_bicimleri() {
        #expect(sureBicimi(ms: 12_400) == "12 sn")
        #expect(sureBicimi(ms: 12_500) == "13 sn")
        #expect(sureBicimi(ms: 185_000) == "3 dk 05 sn")
        #expect(sureBicimi(ms: 3_720_000) == "1 sa 02 dk")
    }

    @Test func kalan_tahmini_eksik_olcumu_uydurmaz() throws {
        var sureler = try StudyoJSON.coz(AsamaSureleri.self, ornek("v3/is-sureler.json"))
        let gorunen = ["kur", "kontrol"]
        #expect(kalanTahmini(sureler: sureler, gorunenAdimlar: gorunen) == nil)
        sureler.tahmin.append(AdimTahmini(adim: "kur", ortancaMs: 31_600, ornek: 1))
        var baslamamis = sureler
        baslamamis.adimlar.removeAll { $0.adim == "kontrol" }
        #expect(kalanTahmini(sureler: baslamamis, gorunenAdimlar: gorunen) == 7_900)
        #expect(kalanTahmini(sureler: sureler, gorunenAdimlar: gorunen) == nil)
        sureler.adimlar[1].sureMs = 1_000
        #expect(kalanTahmini(sureler: sureler, gorunenAdimlar: gorunen) == 6_900)
    }

    @Test func kalan_tahmini_suren_adim_ortancaya_ulastiginda_bilinmez() throws {
        var sureler = try StudyoJSON.coz(AsamaSureleri.self, ornek("v3/is-sureler.json"))
        let gorunen = ["kontrol", "paket"]
        sureler.tahmin.append(AdimTahmini(adim: "paket", ortancaMs: 2_000, ornek: 1))
        sureler.adimlar[1].sureMs = 7_900
        #expect(kalanTahmini(sureler: sureler, gorunenAdimlar: gorunen) == nil)
        sureler.adimlar[1].sureMs = 8_000
        #expect(kalanTahmini(sureler: sureler, gorunenAdimlar: gorunen) == nil)
    }
}
