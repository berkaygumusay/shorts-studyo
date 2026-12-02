import Foundation
import Testing
@testable import StudyoCekirdek

struct AnimasyonTestleri {
    static func bolum(ucret: String = #"{"ucretli_karakter":1240,"onbellek_karakter":300}"#,
                      sha: String? = String(repeating: "a", count: 64), asama: String = "metin_onayi") -> String {
        let shaAlani = sha.map { ",\"sha\":\"\($0)\"" } ?? ""
        let ucretAlani = ucret.isEmpty ? "" : ",\"ucret\":\(ucret)"
        return """
        {"bolum":"ornek","kanal":"ornek-a","sinif":"ornek","asama":"\(asama)","durum":"bekliyor",
         "adimlar":{},"metin":{"narration":"Örnek anlatım"\(shaAlani)\(ucretAlani)}}
        """
    }

    @Test func metinKapisiTablosu() throws {
        let ornekler = [(Self.bolum(), false, false, true),
                        (Self.bolum(ucret: ""), false, false, false),
                        (Self.bolum(ucret: "null"), false, false, false),
                        (Self.bolum(ucret: "{}"), false, false, false),
                        (Self.bolum(sha: nil), false, false, false),
                        (Self.bolum(asama: "metin"), false, false, false),
                        (Self.bolum(), true, false, false), (Self.bolum(), false, true, false)]
        for (json, bekliyor, kilitli, beklenen) in ornekler {
            let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
            #expect(metinOnayiGonderilebilir(bolum: bolum, istekSuruyor: bekliyor, kilitli: kilitli) == beklenen)
        }
    }

    @Test(arguments: ["seri-1", " seri-1", "seri-1 ", "Seri-1", "seri-1\n", ""])
    func seriKimligiBirebir(yazilan: String) {
        #expect(seriOnayiTutar(yazilan: yazilan, seri: "seri-1") == (yazilan == "seri-1"))
    }

    @Test(arguments: ["stil-1", "kare-12", "contact", "kapak", "youtube", "instagram", "final", "x", String(repeating: "a", count: 64)])
    func gecerliMedya(anahtar: String) { #expect(bolumMedyaAnahtariGecerli(anahtar)) }

    @Test(arguments: ["", "../kapak", "kare/2", "YouTube", "-a", "a\n", "a%2f", String(repeating: "a", count: 65)])
    func gecersizMedya(anahtar: String) { #expect(!bolumMedyaAnahtariGecerli(anahtar)) }

    @Test func kaynakDetaylariVeGecersizSemaGosterilmez() throws {
        let veri = Data(#"{"etkinlik":"Örnek","tarih_kesin":false,"neden":"Örnek","kaynaklar":[{"url":"https://duyuru.example/takvim?iz=1"},{"url":"file:///ornek"},{"url":"https://kullanici@not.example/"},{"url":"https://duyuru.example/arsiv"}]}"#.utf8)
        let onerilen = try StudyoJSON.coz(AnimasyonOnerisi.self, veri)
        #expect(onerilen.kaynakAlanAdlari == ["duyuru.example"])
        #expect(!onerilen.tarihKesin)
    }

    @Test func bolumListesiAyrikSozlesmeyiCozuyor() throws {
        let json = #"{"bolumler":[{"bolum":"ornek","seri":"seri-1","sinif":"ornek","karakter":"Karakter 1","asama":"stil_onayi","durum":"bekliyor","guncelleme":"2026-12-02T10:00:00Z"}]}"#
        let liste = try StudyoJSON.coz(AnimasyonBolumListesi.self, Data(json.utf8))
        let bolum = try #require(liste.bolumler.first)
        #expect(bolum.seri == "seri-1")
        #expect(bolum.sinif == "ornek")
        #expect(bolum.durum == "bekliyor")
        #expect(bolum.guncelleme == "2026-12-02T10:00:00Z")
        #expect(konumBasligi(rota: .bolum("ornek"), durum: nil, animasyonBolumleri: liste.bolumler) == "Karakter 1")
        #expect(!adimSeridiGorunur(rota: .bolum("ornek")))
    }

    @Test func bolumListesi404BosVeHatasiz() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(404, "{}")])
        let sonuc = await api.animasyonBolumleri()
        #expect(sonuc.veri?.bolumler.isEmpty == true)
        #expect(sonuc.hataIletisi == nil)
    }

    @Test func seriBosVeIcindekiPlanAyriCozulur() throws {
        let bos = try StudyoJSON.coz(AnimasyonSerisi.self, Data(#"{"durum":"bos","sorular":[],"plan":null}"#.utf8))
        #expect(bos.seri == nil)
        #expect(bos.sorular.isEmpty)
        #expect(bos.plan == nil)
        let plan = try StudyoJSON.coz(AnimasyonSerisi.self, Data(#"{"seri":"seri-1","durum":"hazir","sorular":[],"plan":{"bolumler":[{"sira":1,"karakter":"Örnek","onerilen_yayin_tarihi":null,"dogrulanamayan":[]}]}}"#.utf8))
        #expect(plan.plan?.bolumler.first?.karakter == "Örnek")
    }

    @Test(arguments: [true, false])
    func tahminiTutarKarakterOnayindanBagimsiz(varMi: Bool) throws {
        let tutar = varMi ? #"{"deger":12.346,"para_birimi":"USD"}"# : "null"
        let json = Self.bolum(ucret: #"{"ucretli_karakter":1240,"onbellek_karakter":300,"tahmini_tutar":\#(tutar)}"#)
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
        let ucret = try #require(bolum.metin?.ucret)
        #expect(ucret.tahminiTutar?.deger == (varMi ? 12.346 : nil))
        #expect(ucret.tahminiTutarMetni == (varMi ? "Tahmini tutar: ~12,35 USD (kendi girdiğin birim fiyattan; doğrulanmadı)" : nil))
        #expect(metinOnayiGonderilebilir(bolum: bolum))
    }

    @Test func sunucudakiBolumIskeletiCozulur() throws {
        let json = #"{"bolum":"ornek","kanal":"ornek-a","sinif":"ornek","asama":"arastirma","durum":"bekliyor","adimlar":[]}"#
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
        #expect(bolum.adimlar?.isEmpty == true)
    }

    @Test func uclarKanalVeGovde() async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, "{}")])
        api.seciliKanal = "ornek-a"
        _ = await api.animasyonSiniflari()
        _ = await api.animasyonOner(sinif: "ornek")
        _ = await api.animasyonOnerileri()
        _ = await api.animasyonSeriBaslat(sinif: "ornek", etkinlik: "Etkinlik", kapsam: ["Soru": "Yanıt"])
        _ = await api.animasyonSeriOku()
        _ = await api.animasyonBolumleri()
        _ = await api.animasyonSeriOnayla(seri: "seri-1", onay: "seri-1", cikarilan: [2])
        _ = await api.animasyonBolumOku(bolum: "ornek")
        _ = await api.animasyonStilSec(bolum: "ornek", id: "stil-1")
        _ = await api.animasyonMetinDuzelt(bolum: "ornek", not: "Örnek")
        let sha = String(repeating: "a", count: 64)
        _ = await api.animasyonMetinOnayla(bolum: "ornek", sha: sha)
        _ = await api.animasyonMuzikSec(bolum: "ornek", kimlik: "ornek", tekrarIzin: nil)
        _ = await api.animasyonMuzikSec(bolum: "ornek", kimlik: "ornek", tekrarIzin: true)
        _ = await api.animasyonMedya(bolum: "ornek", anahtar: "stil-1")
        _ = await api.bolumYuklemeDurumu(bolum: "ornek")
        _ = await api.bolumYukle(bolum: "ornek", onay: "ornek", kanalKimligi: "UC_a-9", yeniden: true)
        let beklenen = [
            ("GET", "/api/animasyon/siniflar", ""), ("POST", "/api/animasyon/oner", #"{"sinif":"ornek"}"#),
            ("GET", "/api/animasyon/oner", ""),
            ("POST", "/api/animasyon/seri", #"{"etkinlik":"Etkinlik","kapsam":{"Soru":"Yanıt"},"sinif":"ornek"}"#),
            ("GET", "/api/animasyon/seri", ""), ("GET", "/api/bolumler", ""),
            ("POST", "/api/animasyon/seri/seri-1/onayla", #"{"cikarilan":[2],"onay":"seri-1"}"#),
            ("GET", "/api/bolum/ornek", ""), ("POST", "/api/bolum/ornek/stil", #"{"id":"stil-1"}"#),
            ("POST", "/api/bolum/ornek/metin-duzelt", #"{"not":"Örnek"}"#),
            ("POST", "/api/bolum/ornek/metin-onayla", "{\"metin_sha256\":\"\(sha)\",\"ucretli_onay\":true}"),
            ("POST", "/api/bolum/ornek/muzik", #"{"kimlik":"ornek"}"#),
            ("POST", "/api/bolum/ornek/muzik", #"{"kimlik":"ornek","tekrar_izin":true}"#),
            ("GET", "/api/bolum/ornek/medya/stil-1", ""),
            ("GET", "/api/bolum/ornek/yukleme", ""),
            ("POST", "/api/bolum/ornek/yukle", #"{"kanal_kimligi":"UC_a-9","onay":"ornek","yeniden":true}"#),
        ]
        try #require(test.istekler.count == beklenen.count)
        for (istek, (metot, yol, govde)) in zip(test.istekler, beklenen) {
            #expect(istek.metot == metot)
            #expect(istek.url.path == yol)
            #expect(istek.basliklar["X-Kanal"] == "ornek-a")
            #expect(test.metin(istek.govde) == govde)
        }
        let akis = api.olayIstegi(yol: .bolum("ornek"), sonra: 5)
        #expect(akis.url?.path == "/api/bolum/ornek/olaylar")
        #expect(akis.url?.query == "sonra=5")
        #expect(akis.value(forHTTPHeaderField: "X-Kanal") == "ornek-a")
    }

    @MainActor @Test func bolumYuklemeDurumu404OluncaOrtakOnayKapanir() async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, #"{"durum":"yok"}"#), SahteProtokol.json(404, "{}")])
        let oturum = YuklemeOturumu(ad: "ornek", yetenekVar: { true }, kilitli: { false }, eksikUcuGizle: true,
                                    oku: { await api.bolumYuklemeDurumu(bolum: "ornek") },
                                    gonder: { await api.bolumYukle(bolum: "ornek", onay: $0, kanalKimligi: $1, yeniden: $2) })
        defer { oturum.durdur() }
        #expect(!oturum.okumaBasarili)
        oturum.baslat()
        try #require(await bekle { oturum.okumaBasarili })
        #expect(oturum.engel == nil)
        oturum.yenile()
        try #require(await bekle { !oturum.okumaBasarili })
        #expect(oturum.engel != nil)
        #expect(oturum.okumaHatasi == nil)
        oturum.yukle(onay: "ornek", kanalKimligi: "UC_a-9", yeniden: false)
        #expect(!oturum.gonderiyor)
        #expect(test.istekler.map(\.metot) == ["GET", "GET"])
    }

    @MainActor @Test func baskaSerininPlaniOnaylanamaz() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, #"{"seri":"seri-2","durum":"hazir","sorular":[],"plan":{"bolumler":[{"sira":1,"karakter":"Örnek","dogrulanamayan":[]}]}}"#)])
        let oturum = SeriOturumu(api: api, kimlik: "seri-1")
        await oturum.baslat()
        oturum.seriOnayiniAc()
        #expect(!oturum.onayAcik)
        #expect(oturum.hata != nil)
    }

    @Test func gecersizKimliklerAgIstegiYapmaz() async {
        let test = IstemciTestleri()
        let api = test.kur([])
        _ = await api.animasyonOner(sinif: "a/b")
        _ = await api.animasyonSeriBaslat(sinif: "..", etkinlik: "Örnek", kapsam: [:])
        _ = await api.animasyonSeriOnayla(seri: "..", onay: "..", cikarilan: [])
        _ = await api.animasyonBolumOku(bolum: "..")
        _ = await api.bolumYuklemeDurumu(bolum: "..")
        _ = await api.bolumYukle(bolum: "..", onay: "..", kanalKimligi: nil, yeniden: nil)
        _ = await api.animasyonStilSec(bolum: "ornek", id: "a/b")
        _ = await api.animasyonMetinDuzelt(bolum: "..", not: "not")
        _ = await api.animasyonMetinOnayla(bolum: "..", sha: String(repeating: "a", count: 64))
        _ = await api.animasyonMuzikSec(bolum: "..", kimlik: "ornek", tekrarIzin: nil)
        _ = await api.animasyonMedya(bolum: "ornek", anahtar: "../kapak")
        #expect(api.olayKaynagi(yol: .bolum("..")) == nil)
        #expect(api.animasyonMedyaURL(bolum: "ornek", anahtar: "../kapak") == nil)
        #expect(test.istekler.isEmpty)
    }

    @MainActor @Test func ucretYokkenVeSeriKimligiYanliskenPostYok() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.bolum(ucret: "null")),
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"hazir","sorular":[],"plan":{"bolumler":[{"sira":1,"karakter":"Örnek","dogrulanamayan":[]}]}}"#)])
        let bolum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await bolum.baslat()
        bolum.metinOnayiniAc()
        await bolum.metinOnayiniGonder()
        let seri = SeriOturumu(api: api, kimlik: "seri-1")
        await seri.baslat()
        seri.seriOnayiniAc()
        #expect(seri.onayAcik)
        seri.yazilan = "seri-1 "
        await seri.seriOnayiniGonder()
        #expect(bolum.metinOnayi == nil)
        #expect(test.istekler.map(\.metot) == ["GET", "GET"])
    }

    @MainActor @Test func bolumOturumuKanalDegisinceYeniKanalaYazmaz() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.bolum())])
        api.seciliKanal = "ornek-a"
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        oturum.metinOnayiniAc()
        #expect(oturum.metinOnayi != nil)
        api.seciliKanal = "ornek-b"
        await oturum.metinOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    @MainActor @Test func ucretliOnayHatasiAnlasilirVeOtomatikTekrarlanmaz() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.bolum()),
                            SahteProtokol.json(422, #"{"kod":"ucretli_onay_gerekli","hata":"Eksik"}"#),
                            SahteProtokol.json(200, Self.bolum())])
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        oturum.metinOnayiniAc()
        await oturum.metinOnayiniGonder()
        #expect(oturum.hata?.contains("ücretli seslendirme") == true)
        #expect(oturum.metinOnayi == nil)
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
    }

    @MainActor @Test func metinDegisinceTekrarOkuVeOnayiSifirla() async {
        let test = IstemciTestleri()
        let yeniSha = String(repeating: "b", count: 64)
        let api = test.kur([SahteProtokol.json(200, Self.bolum()),
                            SahteProtokol.json(409, #"{"kod":"metin_degisti","hata":"Değişti"}"#),
                            SahteProtokol.json(200, Self.bolum(sha: yeniSha))])
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        oturum.metinOnayiniAc()
        await oturum.metinOnayiniGonder()
        #expect(oturum.metinOnayi == nil)
        #expect(oturum.bolum?.metin?.sha == yeniSha)
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        await oturum.metinOnayiniGonder()
        #expect(test.istekler.count == 3)
    }

    @MainActor @Test func onerYoklamasiSinirliVeIptalEdilebilir() async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, #"{"siniflar":[{"kimlik":"ornek","ad":"Örnek","program_adi":"Örnek","acik":true}]}"#),
                            SahteProtokol.json(202, #"{"durum":"sirada","oneriler":[]}"#), SahteProtokol.json(200, #"{"durum":"calisiyor","oneriler":[]}"#)])
        let oturum = AnimasyonAnaOturumu(api: api, denemeSiniri: 2, uyu: { _ in })
        await oturum.baslat()
        oturum.sinifSec(try #require(oturum.siniflar.first))
        await oturum.oner()
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET", "GET"])
        #expect(oturum.hata != nil)

        let iptalTesti = IstemciTestleri()
        let iptalApi = iptalTesti.kur([SahteProtokol.json(200, #"{"siniflar":[{"kimlik":"ornek","ad":"Örnek","program_adi":"Örnek","acik":true}]}"#),
                                     SahteProtokol.json(202, #"{"durum":"sirada","oneriler":[]}"#)])
        let iptalOturumu = AnimasyonAnaOturumu(api: iptalApi, uyu: { _ in
            withUnsafeCurrentTask { $0?.cancel() }
        })
        await iptalOturumu.baslat()
        iptalOturumu.sinifSec(try #require(iptalOturumu.siniflar.first))
        await Task { await iptalOturumu.oner() }.value
        #expect(iptalTesti.istekler.map(\.metot) == ["GET", "POST"])
        #expect(!iptalOturumu.bekliyor)
    }

    @MainActor @Test func kapsamVePlanYoklamasiOnayGondermez() async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, #"{"siniflar":[{"kimlik":"ornek","ad":"Örnek","program_adi":"Örnek","acik":true}]}"#),
                            SahteProtokol.json(202, #"{"durum":"sirada","oneriler":[]}"#),
                            SahteProtokol.json(200, #"{"durum":"hazir","oneriler":[{"etkinlik":"Örnek","tarih_kesin":false,"kaynaklar":[],"neden":"Örnek"}]}"#),
                            SahteProtokol.json(202, #"{"seri":"seri-1"}"#),
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"calisiyor","sorular":[],"plan":null}"#),
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"soru_bekliyor","sorular":["Hangi karakter?"],"plan":null}"#),
                            SahteProtokol.json(202, #"{"seri":"seri-1"}"#),
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"hazir","sorular":[],"plan":{"bolumler":[{"sira":1,"karakter":"Karakter 1","dogrulanamayan":[]}]}}"#)])
        let oturum = AnimasyonAnaOturumu(api: api, uyu: { _ in })
        await oturum.baslat()
        oturum.sinifSec(try #require(oturum.siniflar.first))
        await oturum.oner()
        await oturum.kapsamiBaslat(try #require(oturum.oneriler.first))
        #expect(oturum.sorular == ["Hangi karakter?"])
        #expect(!oturum.kapsamHazir)
        oturum.kapsam["Hangi karakter?"] = "Karakter 1"
        await oturum.planiOlustur()
        #expect(oturum.plan?.plan?.bolumler.count == 1)
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET", "POST", "GET", "GET", "POST", "GET"])
        let postlar = test.istekler.filter { $0.metot == "POST" }
        #expect(postlar.map { $0.url.path } == ["/api/animasyon/oner", "/api/animasyon/seri", "/api/animasyon/seri"])
        #expect(postlar.last.map { test.metin($0.govde) } == #"{"etkinlik":"Örnek","kapsam":{"Hangi karakter?":"Karakter 1"},"sinif":"ornek"}"#)
    }
}
