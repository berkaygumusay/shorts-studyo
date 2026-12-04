import Foundation
import Testing
@testable import StudyoCekirdek

@MainActor
struct AnimasyonOneriTestleri {
    private static let siniflar = SahteProtokol.json(200, """
        {"siniflar":[{"kimlik":"film","ad":"Film ve Dizi","program_adi":"Film ve Dizi","acik":true},
                     {"kimlik":"oyun","ad":"Oyun","program_adi":"Oyun","acik":true},
                     {"kimlik":"kapali","ad":"Kapalı","program_adi":"Kapalı","acik":false}]}
        """)
    private static let bos = SahteProtokol.json(200, #"{"durum":"bos","oneriler":[]}"#)
    private static let hazir = SahteProtokol.json(200, """
        {"sinif":"film","durum":"hazir","oneriler":[
          {"etkinlik":"Prömiyer","tarih":null,"tarih_kesin":false,"kaynaklar":[],"neden":"Yeni etkinlik"}
        ]}
        """)

    @Test(arguments: ["bos", "sirada", "calisiyor", "hazir", "hata", "gelecekteki_durum"])
    func acilisOneriDurumunuOkur(durum: String) async {
        let test = IstemciTestleri()
        let ilk = SahteProtokol.json(200, """
            {"sinif":"film","durum":"\(durum)","oneriler":[],"hata":"Araştırma başarısız."}
            """)
        let suruyor = ["sirada", "calisiyor"].contains(durum)
        let api = test.kur([Self.siniflar, durum == "bos" ? Self.bos : ilk, Self.hazir])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()

        #expect(test.istekler.map(\.url.path) == ["/api/animasyon/siniflar", "/api/animasyon/oner"] +
                (suruyor ? ["/api/animasyon/oner"] : []))
        #expect(oturum.sinif?.kimlik == (suruyor || ["hazir", "hata"].contains(durum) ? "film" : nil))
        #expect(oturum.oneriler.map(\.etkinlik) == (suruyor ? ["Prömiyer"] : []))
        #expect(oturum.onerildi == (suruyor || durum == "hazir"))
        #expect(oturum.hata == (durum == "hata" ? "Araştırma başarısız." : nil))
        #expect(!oturum.bekliyor)
    }

    @Test(arguments: ["eksik", "kapali", ""])
    func acilistaKullanilamayanSinifTakipEdilmez(sinif: String) async {
        let test = IstemciTestleri()
        let sinifAlani = sinif.isEmpty ? "" : #""sinif":"\#(sinif)","#
        let api = test.kur([Self.siniflar, SahteProtokol.json(200, """
            {\(sinifAlani)"durum":"calisiyor","oneriler":[]}
            """)])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()
        #expect(oturum.bilgi != nil && oturum.hata == nil)
        #expect(oturum.sinif == nil && oturum.oneriEylemi == nil)
        #expect(test.istekler.count == 2)
    }

    @Test func acilisOneriOkumaHatasiSessizSinifHatasiGorunur() async {
        let test = IstemciTestleri()
        let hata = SahteProtokol.json(500, #"{"hata":"Okunamadı."}"#)
        let oturum = AnimasyonAnaOturumu(api: test.kur([Self.siniflar, hata]))
        await oturum.baslat()
        #expect(oturum.siniflar.count == 3 && oturum.hata == nil)
        #expect(oturum.bilgi == nil && !oturum.bekliyor)

        let sinifTesti = IstemciTestleri()
        let sinifOturumu = AnimasyonAnaOturumu(api: sinifTesti.kur([hata, Self.bos]))
        await sinifOturumu.baslat()
        #expect(sinifOturumu.hata == "Okunamadı.")
        #expect(sinifTesti.istekler.count == 1)
    }

    @Test(arguments: [200, 202])
    func postKabulEdilinceSonucaKadarTakipEder(durum: Int) async throws {
        let test = IstemciTestleri()
        let api = test.kur([Self.siniflar, Self.bos,
                            SahteProtokol.json(durum, #"{"sinif":"film","durum":"sirada","oneriler":[]}"#), Self.hazir])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()
        oturum.sinifSec(try #require(oturum.siniflar.first))
        await oturum.oner()
        #expect(oturum.hata == nil && oturum.bilgi == nil)
        #expect(oturum.oneriler.first?.etkinlik == "Prömiyer")
        #expect(test.istekler.map(\.metot) == ["GET", "GET", "POST", "GET"])
    }

    @Test func istemci202yiApiSonucuOlarakDondurur() async {
        let api = IstemciTestleri().kur([SahteProtokol.json(202, #"{"sinif":"film","durum":"calisiyor","oneriler":[]}"#)])
        guard case .sonuc(.tamam(202, let veri)) = await api.animasyonOner(sinif: "film") else {
            Issue.record("202, başarılı öneri yanıtı olmalı.")
            return
        }
        #expect(veri.sinif == "film" && veri.durum == "calisiyor")
    }

    @Test(arguments: [false, true])
    func surenIsCakismasindaGetIleBaglanir(eski: Bool) async throws {
        let test = IstemciTestleri()
        let cakisma = eski ? #"{"hata":"öneri zaten sırada veya çalışıyor: eski sunucu"}"#
                           : #"{"kod":"oner_suruyor","hata":"Çevrilmemiş ileti"}"#
        let kayit = eski ? #"{"durum":"calisiyor","oneriler":[]}"#
                         : #"{"sinif":"oyun","durum":"calisiyor","oneriler":[]}"#
        let sinif = eski ? "film" : "oyun"
        let sonuc = eski ? SahteProtokol.json(200, #"{"durum":"hazir","oneriler":[]}"#)
                         : SahteProtokol.json(200, #"{"sinif":"oyun","durum":"hazir","oneriler":[]}"#)
        let api = test.kur([Self.siniflar, Self.bos, SahteProtokol.json(409, cakisma), SahteProtokol.json(200, kayit), sonuc])
        let uyku = Kapi()
        let takip = AsyncStream<Void>.makeStream()
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in
            takip.continuation.yield(())
            await uyku.bekle()
        })
        await oturum.baslat()
        oturum.sinifSec(try #require(oturum.siniflar.first))
        let gorev = Task { await oturum.oner(); takip.continuation.finish() }
        defer { gorev.cancel(); uyku.ac() }
        var olaylar = takip.stream.makeAsyncIterator()
        let takipBasladi = await olaylar.next()
        try #require(takipBasladi != nil)
        #expect(oturum.sinif?.kimlik == sinif)
        #expect(oturum.bilgi == (eski ? "Süren öneri araştırmasının sınıfı bilinmiyor."
                                      : "Şu an Oyun için öneri araştırılıyor."))
        #expect(oturum.hata == nil && oturum.bekliyor)
        uyku.ac()
        await gorev.value
        #expect(oturum.onerildi && oturum.hata == nil)
        #expect(oturum.sinif?.kimlik == (eski ? nil : "oyun"))
        #expect(oturum.oneriSinifAdi == (eski ? nil : "Oyun"))
        #expect(test.istekler.map(\.metot) == ["GET", "GET", "POST", "GET", "GET"])
    }

    @Test func baska409SurenIsDiyeYorumlanmaz() async throws {
        let test = IstemciTestleri()
        let api = test.kur([Self.siniflar, Self.bos,
                            SahteProtokol.json(409, #"{"kod":"sinif_kapali","hata":"öneri zaten sırada veya çalışıyor"}"#)])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()
        oturum.sinifSec(try #require(oturum.siniflar.first))
        await oturum.oner()
        #expect(oturum.hata == "Bu sınıf henüz açılmadı.")
        #expect(oturum.oneriEylemi == .oner)
        #expect(test.istekler.map(\.metot) == ["GET", "GET", "POST"])
    }

    @Test func cakismadanSonraIlkOkumaBasarisizsaYenidenPostEtmez() async throws {
        let test = IstemciTestleri()
        let cakisma = SahteProtokol.json(409, #"{"kod":"oner_suruyor","hata":"Araştırma sürüyor."}"#)
        let okumaHatasi = SahteProtokol.json(500, #"{"hata":"Okunamadı."}"#)
        let api = test.kur([Self.siniflar, Self.bos, cakisma, okumaHatasi, Self.hazir])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()
        oturum.sinifSec(try #require(oturum.siniflar.first))
        await oturum.oner()
        #expect(oturum.hata == nil && oturum.bilgi != nil)
        #expect(oturum.oneriEylemi == .takibeBaglan)
        await oturum.oner()
        #expect(oturum.oneriler.first?.etkinlik == "Prömiyer")
        #expect(test.istekler.map(\.metot) == ["GET", "GET", "POST", "GET", "GET"])
    }

    @Test(arguments: [false, true])
    func beklemeBirakilincaAyniIsiSonucunaKadarIzler(arkaPlandaBitti: Bool) async throws {
        let test = IstemciTestleri()
        let sirada = SahteProtokol.json(200, #"{"sinif":"film","durum":"calisiyor","oneriler":[],"baslatildi_ms":1000000}"#)
        let yenidenOkuma = arkaPlandaBitti ? [Self.hazir] : [sirada, Self.hazir]
        let api = test.kur([Self.siniflar, Self.bos, sirada] + yenidenOkuma)
        let uyku = Kapi()
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in await uyku.bekle() })
        await oturum.baslat()
        oturum.sinifSec(try #require(oturum.siniflar.first))
        let ilkTakip = Task { await oturum.oner() }
        defer { ilkTakip.cancel(); uyku.ac() }
        guard await bekle({ oturum.oneriTakipBaslangici != nil }) else {
            Issue.record("İlk takip başlamadı.")
            return
        }
        ilkTakip.cancel()
        await ilkTakip.value
        #expect(!oturum.bekliyor && oturum.oneriTakipBaslangici == nil)
        #expect(oturum.hata == nil && oturum.oneriEylemi == .takibeBaglan)
        #expect(oturum.arkaPlandakiOneri?.sinif == "film")
        #expect(oturum.arkaPlandakiOneri?.baslangic == Date(timeIntervalSince1970: 1_000))

        uyku.ac()
        await oturum.oner()
        #expect(oturum.oneriler.first?.etkinlik == "Prömiyer")
        #expect(oturum.oneriEylemi == .yenidenOner && oturum.hata == nil)
        #expect(test.istekler.map(\.metot) == ["GET", "GET", "POST", "GET"] +
                (arkaPlandaBitti ? [] : ["GET"]))
    }

    @Test func zamanAsimindanSonraBaglanirVeSunucuHatasiniGosterir() async throws {
        let test = IstemciTestleri()
        let suruyor = SahteProtokol.json(200, #"{"sinif":"film","durum":"calisiyor","oneriler":[]}"#)
        let hata = SahteProtokol.json(200, #"{"sinif":"film","durum":"hata","oneriler":[],"hata":"Kaynak hizmeti yanıt vermedi."}"#)
        let api = test.kur([Self.siniflar, suruyor, suruyor, hata])
        let uyku = SahteSaat()
        let saat = SahteSimdi()
        let oturum = AnimasyonAnaOturumu(api: api, uyu: uyku.uyu, yoklamaSimdi: { saat.simdi })
        let ilkTakip = Task { await oturum.baslat() }
        defer { ilkTakip.cancel() }
        try #require(await bekle { uyku.bekleyen(.seconds(3)) == 1 })
        saat.ilerlet(.seconds(300))
        #expect(uyku.birak(.seconds(3)))
        await ilkTakip.value
        #expect(oturum.bilgi == "Öneri hâlâ sürüyor. Takibe yeniden bağlanabilirsin.")
        #expect(oturum.hata == nil && oturum.oneriEylemi == .takibeBaglan)

        let ikinciTakip = Task { await oturum.oner() }
        defer { ikinciTakip.cancel() }
        try #require(await bekle { uyku.bekleyen(.seconds(3)) == 1 })
        #expect(uyku.birak(.seconds(3)))
        await ikinciTakip.value
        #expect(oturum.hata == "Kaynak hizmeti yanıt vermedi.")
        #expect(oturum.bilgi == nil && oturum.oneriEylemi == .yenidenOner)
        #expect(test.istekler.map(\.metot) == Array(repeating: "GET", count: 4))
    }

    @Test(arguments: [("955000", 955.0), ("null", 1000.0), ("1100000", 1000.0), ("-5000", 1000.0)])
    func takipBaslangiciSunucuZamaniniVeyaIstemciAniniKullanir(ms: String, beklenen: Double) async {
        let test = IstemciTestleri()
        let api = test.kur([Self.siniflar, SahteProtokol.json(200, """
            {"sinif":"film","durum":"calisiyor","oneriler":[],"baslatildi_ms":\(ms)}
            """)])
        let oturum = AnimasyonAnaOturumu(api: api, denemeSiniri: 0, simdi: { Date(timeIntervalSince1970: 1_000) })
        await oturum.baslat()
        #expect(oturum.arkaPlandakiOneri?.baslangic == Date(timeIntervalSince1970: beklenen))
    }

    @Test(arguments: [(0, "0 sn"), (45, "45 sn"), (65, "1 dk 05 sn"), (720, "12 dk 00 sn")])
    func sureBicimi(saniye: Int, metin: String) {
        #expect(animasyonOneriGecenSure(saniye) == metin)
    }

    @Test(arguments: [
        ("hazir", "film", AnimasyonOneriEylemi.yenidenOner),
        ("hata", "film", AnimasyonOneriEylemi.yenidenOner),
        ("hazir", "kapali", nil), ("hata", "kapali", nil), ("hazir", "eksik", nil),
    ] as [(String, String, AnimasyonOneriEylemi?)])
    func sonucSinifinaGoreTekOneriEylemiGorunur(durum: String, sinif: String, eylem: AnimasyonOneriEylemi?) async throws {
        let test = IstemciTestleri()
        let api = test.kur([Self.siniflar, SahteProtokol.json(200, """
            {"sinif":"\(sinif)","durum":"\(durum)","oneriler":[]}
            """)])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()
        #expect(oturum.oneriEylemi == eylem)
        if durum == "hazir" {
            let basliklar = ["film": "Film ve Dizi", "kapali": "Kapalı", "eksik": "eksik"]
            #expect(oturum.oneriSinifAdi == basliklar[sinif])
        }
        oturum.sinifSec(try #require(oturum.siniflar.first(where: { $0.kimlik == "oyun" })))
        #expect(!oturum.onerildi && oturum.oneriler.isEmpty)
        #expect(oturum.oneriEylemi == .oner && oturum.hata == nil)
    }

    @Test func yenidenOnerEskiKaydinYeriniAlir() async {
        let test = IstemciTestleri()
        let api = test.kur([Self.siniflar, Self.hazir,
                            SahteProtokol.json(200, #"{"sinif":"film","durum":"hazir","oneriler":[]}"#)])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()
        #expect(oturum.oneriler.first?.etkinlik == "Prömiyer")
        #expect(oturum.oneriEylemi == .yenidenOner)
        await oturum.oner()
        #expect(oturum.onerildi && oturum.oneriler.isEmpty && oturum.hata == nil)
        #expect(test.istekler.map(\.metot) == ["GET", "GET", "POST"])
        #expect(test.istekler.last.map { test.metin($0.govde) } == #"{"sinif":"film"}"#)
    }

    @Test func eskiGovdeVeBilinmeyenDurumCozulur() throws {
        let eski = try StudyoJSON.coz(AnimasyonOnerileri.self, Data(#"{"durum":"hazir","oneriler":[]}"#.utf8))
        #expect(eski.sinif == nil && eski.baslatildiMs == nil)
        let yeni = try StudyoJSON.coz(AnimasyonOnerileri.self, Data(#"{"durum":"yeni","oneriler":[]}"#.utf8))
        #expect(yeni.oneriDurumu == .bilinmiyor)
    }
}
