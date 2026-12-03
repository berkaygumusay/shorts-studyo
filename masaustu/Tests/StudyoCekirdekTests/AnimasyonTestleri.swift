import Foundation
import Testing
@testable import StudyoCekirdek

struct AnimasyonTestleri {
    static func bolum(ucret: String = #"{"ucretli_karakter":1240,"onbellek_karakter":300,"tahmini_tutar":null}"#,
                      sha: String? = String(repeating: "a", count: 64), asama: String = "ucret",
                      durum: String = "hazir", adimlar: String = "[]",
                      ocr: String? = nil, medya: String = "{}") -> String {
        let shaAlani = sha.map { "\"\($0)\"" } ?? "null"
        let ocrAlani = ocr.map { "\"ocr\":\($0)," } ?? ""
        return """
        {"bolum":"ornek","kanal":"ornek-a","sinif":"ornek","asama":"\(asama)","durum":"\(durum)",
         "adimlar":\(adimlar),"stil":{"oneriler":[],"secim":null},\(ocrAlani)"medya":\(medya),
         "metin":{"narration":{"baslik":"Örnek","lines":[{"id":"hook","text":"Örnek anlatım","facts":[]}]},"sha":\(shaAlani),"ucret":\(ucret)}}
        """
    }

    @Test func metinKapisiTablosu() throws {
        let ornekler = [(Self.bolum(), false, false, true),
                        (Self.bolum(ucret: "null"), false, false, false),
                        (Self.bolum(sha: nil), false, false, false),
                        (Self.bolum(asama: "metin"), false, false, false),
                        (Self.bolum(durum: "bekliyor"), false, false, false),
                        (Self.bolum(), true, false, false), (Self.bolum(), false, true, false)]
        for (json, bekliyor, kilitli, beklenen) in ornekler {
            let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
            #expect(metinOnayiGonderilebilir(bolum: bolum, istekSuruyor: bekliyor, kilitli: kilitli) == beklenen)
        }
        #expect(throws: DecodingError.self) {
            try StudyoJSON.coz(AnimasyonBolumu.self, Data(Self.bolum(ucret: "{}").utf8))
        }
    }

    @Test(arguments: ["seri-1", " seri-1", "seri-1 ", "Seri-1", "seri-1\n", ""])
    func seriKimligiBirebir(yazilan: String) {
        #expect(seriOnayiTutar(yazilan: yazilan, seri: "seri-1") == (yazilan == "seri-1"))
    }

    @Test(arguments: ["stil-ab", "kare-12", "contact", "kapak", "youtube", "instagram", "final", "kare-12.25", "stil-ink-wash"])
    func gecerliMedya(anahtar: String) { #expect(bolumMedyaAnahtariGecerli(anahtar)) }

    @Test(arguments: ["", "../kapak", "kare/2", "YouTube", "x", "kare-2.", "stil-karsilastirma", "stil-a", "stil-aa\n", "kare-2%2f"])
    func gecersizMedya(anahtar: String) { #expect(!bolumMedyaAnahtariGecerli(anahtar)) }

    @Test func ocrRetMedyaAnahtariTablosu() {
        let ornekler = [("ocr-ret-1", true), ("ocr-ret-9", true), ("ocr-ret-10", true), ("ocr-ret-20", true),
                        ("ocr-ret-0", false), ("ocr-ret-21", false), ("ocr-ret-01", false), ("ocr-ret-1a", false),
                        ("ocr-ret-1\n", false), ("ocr-ret-１", false)]
        for (anahtar, beklenen) in ornekler {
            #expect(bolumMedyaAnahtariGecerli(anahtar) == beklenen, "Anahtar: \(anahtar.debugDescription)")
        }
    }

    @Test func kaynakDetaylariVeGecersizSemaGosterilmez() throws {
        let veri = Data(#"{"etkinlik":"Örnek","tarih":null,"tarih_kesin":false,"neden":"Örnek","kaynaklar":[{"url":"https://duyuru.example/takvim?iz=1"},{"url":"file:///ornek"},{"url":"https://kullanici@not.example/"},{"url":"https://duyuru.example/arsiv"}]}"#.utf8)
        let onerilen = try StudyoJSON.coz(AnimasyonOnerisi.self, veri)
        #expect(onerilen.kaynakAlanAdlari == ["duyuru.example"])
        #expect(!onerilen.tarihKesin)
    }

    @Test func bolumListesiAyrikSozlesmeyiCozuyor() throws {
        let json = #"{"bolumler":[{"bolum":"ornek","seri":"seri-1","sinif":"ornek","karakter":"Karakter 1","asama":"stil","durum":"bekliyor","guncelleme":"2026-12-02T10:00:00Z"}]}"#
        let liste = try StudyoJSON.coz(AnimasyonBolumListesi.self, Data(json.utf8))
        let bolum = try #require(liste.bolumler.first)
        #expect(bolum.seri == "seri-1")
        #expect(bolum.sinif == "ornek")
        #expect(bolum.durum == "bekliyor")
        #expect(bolum.guncelleme == "2026-12-02T10:00:00Z")
        #expect(konumBasligi(rota: .bolum("ornek"), durum: nil, animasyonBolumleri: liste.bolumler) == "Karakter 1")
        #expect(!adimSeridiGorunur(rota: .bolum("ornek")))
    }

    @Test func bolumListesiSeriVeKarakterNullOlabilir() throws {
        let json = #"{"bolumler":[{"bolum":"ornek","seri":null,"sinif":"ornek","karakter":null,"asama":"arastirma","durum":"bekliyor","guncelleme":"2026-12-02T10:00:00Z"}]}"#
        let liste = try StudyoJSON.coz(AnimasyonBolumListesi.self, Data(json.utf8))
        let bolum = try #require(liste.bolumler.first)
        #expect(bolum.seri == nil && bolum.karakter == nil)
        #expect(konumBasligi(rota: .bolum("ornek"), durum: nil, animasyonBolumleri: liste.bolumler) == "ornek")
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
        let ucret = try #require(bolum.metin.ucret)
        #expect(ucret.tahminiTutar?.deger == (varMi ? 12.346 : nil))
        #expect(ucret.tahminiTutarMetni == (varMi ? "Tahmini tutar: ~12,35 USD (kendi girdiğin birim fiyattan; doğrulanmadı)" : nil))
        #expect(metinOnayiGonderilebilir(bolum: bolum))
    }

    @Test func sunucudakiBolumIskeletiCozulur() throws {
        let json = #"{"bolum":"ornek","kanal":"ornek-a","sinif":"ornek","asama":"arastirma","durum":"bekliyor","adimlar":[],"stil":{"oneriler":[],"secim":null},"metin":{"narration":null,"sha":null,"ucret":null},"medya":{},"yeni_alan":true}"#
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
        #expect(bolum.adimlar.isEmpty)
    }

    @Test func uclarKanalVeGovde() async throws {
        let test = IstemciTestleri()
        let bos = SahteProtokol.json(200, "{}")
        let stil = SahteProtokol.json(200, ##"{"secim":{"id":"stil-1","ad":"Örnek","lemo_stil":"ink-wash","palet":{"zemin":"#111111","murekkep":"#eeeeee","vurgu":"#ff5500"},"secen":"kullanici","tarih":"2026-12-02T00:00:00.000Z"}}"##)
        let kabul = SahteProtokol.json(202, #"{"kabul":true}"#)
        let surdur = SahteProtokol.json(200, #"{"kabul":true}"#)
        let muzik = SahteProtokol.json(200, #"{"kimlik":"ornek"}"#)
        let yukleme = SahteProtokol.json(200, #"{"durum":"yok","yuzde":null,"hata":null,"yukleme":null}"#)
        let sirada = SahteProtokol.json(202, #"{"durum":"sirada","yuzde":null,"hata":null,"yukleme":null}"#)
        let api = test.kur(Array(repeating: bos, count: 8) +
            [stil, kabul, kabul, surdur, muzik, muzik, bos, bos, yukleme, sirada, sirada])
        api.seciliKanal = "ornek-a"
        _ = await api.animasyonSiniflari()
        _ = await api.animasyonOner(sinif: "ornek")
        _ = await api.animasyonOnerileri()
        _ = await api.animasyonSeriBaslat(sinif: "ornek", etkinlik: "Etkinlik", kapsam: ["Soru": "Yanıt"])
        _ = await api.animasyonSeriOku()
        _ = await api.animasyonBolumleri()
        _ = await api.animasyonSeriOnayla(seri: "seri-1", onay: "seri-1", cikarilan: [2])
        _ = await api.animasyonBolumOku(bolum: "ornek")
        #expect(await api.animasyonStilSec(bolum: "ornek", id: "stil-1").veri?.secim.id == "stil-1")
        #expect(await api.animasyonMetinDuzelt(bolum: "ornek", not: "Örnek").veri?.kabul == true)
        let sha = String(repeating: "a", count: 64)
        guard case .sonuc(.tamam(202, let onay)) = await api.animasyonMetinOnayla(bolum: "ornek", sha: sha) else {
            Issue.record("Ücret onayı 202 ile kabul edilmeliydi.")
            return
        }
        #expect(onay.kabul)
        #expect(await api.animasyonSurdur(bolum: "ornek").veri?.kabul == true)
        #expect(await api.animasyonMuzikSec(bolum: "ornek", kimlik: "ornek", tekrarIzin: nil).veri?.kimlik == "ornek")
        #expect(await api.animasyonMuzikSec(bolum: "ornek", kimlik: "ornek", tekrarIzin: true).veri?.kimlik == "ornek")
        _ = await api.animasyonMedya(bolum: "ornek", anahtar: "stil-ab")
        _ = await api.animasyonMedya(bolum: "ornek", anahtar: "kare-1.25")
        #expect(await api.bolumYuklemeDurumu(bolum: "ornek").veri?.durum == "yok")
        guard case .tamam(202, let yuklemeDurumu) = await api.bolumYukle(bolum: "ornek", onay: "ornek", kanalKimligi: "UC_a-9", yeniden: true) else {
            Issue.record("Gizli yükleme 202 ile kabul edilmeliydi.")
            return
        }
        #expect(yuklemeDurumu.durum == "sirada")
        _ = await api.bolumYukle(bolum: "ornek", onay: "ornek", kanalKimligi: nil, yeniden: nil)
        let beklenen = [
            ("GET", "/api/animasyon/siniflar", ""), ("POST", "/api/animasyon/oner", #"{"sinif":"ornek"}"#),
            ("GET", "/api/animasyon/oner", ""),
            ("POST", "/api/animasyon/seri", #"{"etkinlik":"Etkinlik","kapsam":{"Soru":"Yanıt"},"sinif":"ornek"}"#),
            ("GET", "/api/animasyon/seri", ""), ("GET", "/api/bolumler", ""),
            ("POST", "/api/animasyon/seri/seri-1/onayla", #"{"cikarilan":[2],"onay":"seri-1"}"#),
            ("GET", "/api/bolum/ornek", ""), ("POST", "/api/bolum/ornek/stil", #"{"id":"stil-1"}"#),
            ("POST", "/api/bolum/ornek/metin-duzelt", #"{"not":"Örnek"}"#),
            ("POST", "/api/bolum/ornek/metin-onayla", "{\"metin_sha256\":\"\(sha)\",\"ucretli_onay\":true}"),
            ("POST", "/api/bolum/ornek/surdur", "{}"),
            ("POST", "/api/bolum/ornek/muzik", #"{"kimlik":"ornek"}"#),
            ("POST", "/api/bolum/ornek/muzik", #"{"kimlik":"ornek","tekrar_izin":true}"#),
            ("GET", "/api/bolum/ornek/medya/stil-ab", ""),
            ("GET", "/api/bolum/ornek/medya/kare-1.25", ""),
            ("GET", "/api/bolum/ornek/yukleme", ""),
            ("POST", "/api/bolum/ornek/yukle", #"{"kanal_kimligi":"UC_a-9","onay":"ornek","yeniden":true}"#),
            ("POST", "/api/bolum/ornek/yukle", #"{"onay":"ornek"}"#),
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

    @MainActor @Test func bolumKimligiBirebirTutmazsaYuklemePostuYok() async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, #"{"durum":"yok","yuzde":null,"hata":null,"yukleme":null}"#)])
        let oturum = YuklemeOturumu(ad: "ornek", yetenekVar: { true }, kilitli: { false }, eksikUcuGizle: true,
                                   oku: { await api.bolumYuklemeDurumu(bolum: "ornek") },
                                   gonder: { await api.bolumYukle(bolum: "ornek", onay: $0, kanalKimligi: $1, yeniden: $2) })
        defer { oturum.durdur() }
        oturum.baslat()
        try #require(await bekle { oturum.okumaBasarili })
        for onay in ["ornek ", "Ornek", "ornek\n", ""] {
            oturum.yukle(onay: onay, kanalKimligi: "UC_a-9", yeniden: false)
            _ = await api.bolumYukle(bolum: "ornek", onay: onay, kanalKimligi: nil, yeniden: nil)
            #expect(!oturum.gonderiyor)
        }
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    @MainActor @Test func sesHatasiniSurdurmekAyriUcretOnayiIster() async throws {
        let test = IstemciTestleri()
        let sha = String(repeating: "b", count: 64)
        let adimlar = #"[{"asama":"ses","durum":"hata"}]"#
        let api = test.kur([SahteProtokol.json(200, Self.bolum(sha: sha, asama: "ses", durum: "hata", adimlar: adimlar)),
                            SahteProtokol.json(200, #"{"kabul":true}"#),
                            SahteProtokol.json(200, Self.bolum(asama: "ses", durum: "sirada"))])
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        await oturum.ucretsizSurdur()
        await oturum.sesTekrarOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET"])
        oturum.sesTekrarOnayiniAc()
        #expect(oturum.sesTekrarOnayi?.ucret != nil)
        #expect(test.istekler.count == 1)
        await oturum.sesTekrarOnayiniGonder()
        #expect(test.istekler.map { $0.url.path } == ["/api/bolum/ornek", "/api/bolum/ornek/surdur", "/api/bolum/ornek"])
        let post = try #require(test.istekler.first { $0.metot == "POST" })
        #expect(test.metin(post.govde) == #"{"metin_sha256":"\#(sha)","ucretli_onay":true}"#)
    }

    @MainActor @Test func sesBitmisseSurdurmedeUcretliOnayGonderilmez() async throws {
        let test = IstemciTestleri()
        let bolum = Self.bolum(ucret: "null", asama: "ocr", durum: "hata",
                              adimlar: #"[{"asama":"ses","durum":"bitti"},{"asama":"ocr","durum":"hata"}]"#)
        let api = test.kur([SahteProtokol.json(200, bolum), SahteProtokol.json(200, #"{"kabul":true}"#),
                            SahteProtokol.json(200, Self.bolum(asama: "ocr", durum: "sirada"))])
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        #expect(oturum.ucretsizSurdurulebilir)
        oturum.sesTekrarOnayiniAc()
        #expect(oturum.sesTekrarOnayi == nil)
        await oturum.ucretsizSurdur()
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        let post = try #require(test.istekler.first { $0.metot == "POST" })
        #expect(post.url.path == "/api/bolum/ornek/surdur")
        #expect(test.metin(post.govde) == "{}")
    }

    @MainActor @Test func sesTekrarindaUcretYokkenOnayGonderilmez() async {
        let test = IstemciTestleri()
        let bolum = Self.bolum(ucret: "null", asama: "ses", durum: "hata")
        let api = test.kur([SahteProtokol.json(200, bolum)])
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        oturum.sesTekrarOnayiniAc()
        #expect(oturum.sesTekrarOnayi != nil)
        #expect(!oturum.sesTekrarOnaylanabilir)
        await oturum.sesTekrarOnayiniGonder()
        await oturum.ucretsizSurdur()
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    @MainActor @Test(arguments: [409, 422])
    func sesTekrariReddedilinceBolumYenidenOkunurVeOnaySifirlanir(durum: Int) async {
        let test = IstemciTestleri()
        let eski = Self.bolum(asama: "ses", durum: "hata")
        let yeniSha = String(repeating: "c", count: 64)
        let yeni = Self.bolum(sha: yeniSha, asama: "ses", durum: "hata")
        let kod = durum == 409 ? "metin_degisti" : "ucretli_onay_gerekli"
        let api = test.kur([SahteProtokol.json(200, eski),
                            SahteProtokol.json(durum, #"{"kod":"\#(kod)","hata":"Reddedildi"}"#),
                            SahteProtokol.json(200, yeni)])
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        oturum.sesTekrarOnayiniAc()
        await oturum.sesTekrarOnayiniGonder()
        #expect(oturum.hata?.contains(durum == 409 ? "Metin değişti" : "ücretli seslendirme") == true)
        #expect(oturum.bolum?.metin.sha == yeniSha)
        #expect(oturum.sesTekrarOnayi == nil)
        await oturum.sesTekrarOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        oturum.sesTekrarOnayiniAc()
        #expect(oturum.sesTekrarOnayi?.sha == yeniSha)
    }

    @Test(arguments: ["yok", "gecti", "ret", "yapilamadi", "gelecek"])
    func kaliciOcrAcikKumeOlarakCozulur(durum: String) throws {
        let ocr = """
        {"durum":"\(durum)","zaman":"2026-12-02T00:00:00.000Z","kare_sayisi":11,"yeni_alan":true,"bulgular":[
          {"t":1.25,"metin":"REKLAM","tur":"onaysiz","ileti":"Onaysız yazı bulundu.","ek":true},
          {"t":2,"metin":"Başlık","tur":"eksik","ileti":"Ekran cümlesi eksik."},
          {"t":3,"metin":"Örnek","tur":"guvenli_alan","ileti":"Yazı güvenli alanın dışında."},
          {"t":null,"metin":"","tur":"kunye","ileti":"Künye bulunamadı."},
          {"t":null,"metin":"Örnek","tur":"gelecek","ileti":"Yeni OCR bulgusu."}
        ]}
        """
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(Self.bolum(ocr: ocr).utf8))
        let denetim = try #require(bolum.ocr)
        #expect(denetim.durum == durum)
        #expect(denetim.zaman == "2026-12-02T00:00:00.000Z")
        #expect(denetim.kareSayisi == 11)
        #expect(denetim.kip == nil && denetim.uyarilar.isEmpty)
        #expect(denetim.bulgular.allSatisfy { $0.kare == nil })
        // Eski sunucu kare saklamaz: "Kare saklanmadı" notu çıkmaz.
        #expect(denetim.bulgular.allSatisfy { !denetim.kareSaklanmadi($0) })
        #expect(denetim.bulgular.map(\.tur) == ["onaysiz", "eksik", "guvenli_alan", "kunye", "gelecek"])
        #expect(denetim.bulgular.first?.t == 1.25)
        #expect(denetim.bulgular.last?.t == nil)
        #expect(denetim.bulgular.last?.ileti == "Yeni OCR bulgusu.")
        #expect(bolum.ocrBulgulari(olaylar: []) == (durum == "ret" ? denetim.bulgular : []))
        #expect((bolum.ocrUyarisi != nil) == ["ret", "yapilamadi"].contains(durum))
    }

    @Test(arguments: ["katman", "texts", "gelecek"])
    func ocrKipiUyarilariVeKareleriCozulur(kip: String) throws {
        let ocr = """
        {"durum":"ret","zaman":null,"kare_sayisi":11,"kip":"\(kip)",
         "uyarilar":[{"tur":"bindirme_ocr","id":"prog","eksik":"Program adı"},
                     {"tur":"gelecek","id":"etiket","eksik":"Alt başlık"}],
         "bulgular":[{"t":1.25,"metin":"REKLAM","tur":"sablon_degismis","ileti":"Yazı değişmiş.",
                      "kare":"/api/bolum/ornek/medya/ocr-ret-1"},
                     {"t":null,"metin":"Kapak yazısı","tur":"gelecek","ileti":"Yeni bulgu.","kare":null}]}
        """
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(Self.bolum(ocr: ocr).utf8))
        let denetim = try #require(bolum.ocr)
        #expect(denetim.kip == kip)
        #expect(denetim.uyarilar.map(\.tur) == ["bindirme_ocr", "gelecek"])
        #expect(denetim.uyarilar.map(\.id) == ["prog", "etiket"])
        #expect(denetim.uyarilar.map(\.eksik) == ["Program adı", "Alt başlık"])
        #expect(denetim.bulgular.map(\.tur) == ["sablon_degismis", "gelecek"])
        #expect(denetim.bulgular.map(\.kare) == ["/api/bolum/ornek/medya/ocr-ret-1", nil])
        #expect(denetim.bulgular.last?.t == nil)
        #expect(denetim.bulgular.map { denetim.kareSaklanmadi($0) } == [false, true])
    }

    @Test func ocrRetKaresiYoluTablosu() throws {
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(Self.bolum().utf8))
        #expect(bolum.medya.isEmpty)
        let ornekler: [(String?, String?)] = [
            ("/api/bolum/ornek/medya/ocr-ret-1", "ocr-ret-1"),
            ("/api/bolum/ornek/medya/ocr-ret-20", "ocr-ret-20"),
            ("/api/bolum/baska/medya/ocr-ret-1", nil),
            ("/api/bolum/ornek/medya/../ocr-ret-1", nil),
            ("/api/bolum/ornek/medya/ocr-ret-1?x=1", nil),
            ("http://ornek.test/api/bolum/ornek/medya/ocr-ret-1", nil),
            ("/api/bolum/ornek/medya/ocr-ret-21", nil),
            ("/api/bolum/ornek/medya/ocr-ret-0", nil),
            ("/api/bolum/ornek/medya/ocr-ret-01", nil),
            ("/api/bolum/ornek/medya/kare-1", nil),
            ("/api/is/ornek/medya/ocr-ret-1", nil),
            (nil, nil)
        ]
        for (yol, beklenen) in ornekler {
            let bulgu = AnimasyonOCRBulgusu(t: nil, metin: "", tur: "eksik", ileti: "Yazı eksik.", kare: yol)
            #expect(bolum.ocrRetKaresiAnahtari(bulgu) == beklenen, "Yol: \(yol ?? "nil")")
        }
    }

    @Test func ocrEtiketleri() {
        let bulguTurleri: [(String, String?)] = [
            ("onaysiz", "Onaysız yazı"), ("eksik", "Eksik yazı"), ("guvenli_alan", "Güvenli alan dışında"),
            ("kunye", "Künye"), ("sablon_degismis", "Şablon değişmiş"), ("gelecek", nil)
        ]
        for (tur, beklenen) in bulguTurleri { #expect(ocrBulguTuruEtiketi(tur) == beklenen) }
        let kipler: [(String?, String?)] = [
            ("katman", "Sahne katmanı denetimi"), ("texts", "Bilgi kipi (eski bölüm): yalnız bilgi verir"),
            ("gelecek", nil), (nil, nil)
        ]
        for (kip, beklenen) in kipler { #expect(ocrKipEtiketi(kip) == beklenen) }
    }

    @Test func ocrPanelGorunurluguTablosu() throws {
        let uyarilar = #"[{"tur":"bindirme_ocr","id":"prog","eksik":"Program adı"}]"#
        let ornekler = [("gecti", "[]", false), ("gecti", uyarilar, true), ("ret", "[]", true),
                        ("yapilamadi", "[]", true), ("yok", "[]", false), ("gelecek", uyarilar, true)]
        for (durum, uyarilar, beklenen) in ornekler {
            let ocr = #"{"durum":"\#(durum)","zaman":null,"kare_sayisi":0,"bulgular":[],"uyarilar":\#(uyarilar)}"#
            let json = Self.bolum(asama: "paket", durum: "bitti", adimlar: #"[{"asama":"ocr","durum":"bitti"}]"#, ocr: ocr)
            let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
            #expect(bolum.ocrPaneliGorunur == beklenen)
            if durum == "gecti" { #expect(bolum.paketHazir) }
        }
    }

    @MainActor @Test func ocrRetKaresiMedyaSozluguOlmadanOkunur() async {
        let ocr = """
        {"durum":"ret","zaman":null,"kare_sayisi":11,"kip":"katman","bulgular":[
            {"t":1.25,"metin":"Örnek","tur":"eksik","ileti":"Yazı eksik.","kare":"/api/bolum/ornek/medya/ocr-ret-1"},
            {"t":3,"metin":"Başka","tur":"eksik","ileti":"Yazı eksik.","kare":"/api/bolum/baska/medya/ocr-ret-2"}
        ]}
        """
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.bolum(ocr: ocr)), SahteProtokol.json(200, "{}")])
        let oturum = BolumOturumu(api: api, kimlik: "ornek", akisAcik: false)
        await oturum.baslat()
        #expect(await oturum.medya("ocr-ret-2") == nil)
        #expect(await oturum.medya("ocr-ret-1") == Data("{}".utf8))
        #expect(test.istekler.map { $0.url.path } == ["/api/bolum/ornek", "/api/bolum/ornek/medya/ocr-ret-1"])
    }

    @Test(arguments: ["null", #"{"durum":"yok","zaman":null,"kare_sayisi":0,"bulgular":[]}"#])
    func kaliciOcrAlaniVarsaEskiOlaydanUyariCikmaz(ocr: String) throws {
        let json = Self.bolum(asama: "ocr", durum: "hata", adimlar: #"[{"asama":"ocr","durum":"hata"}]"#, ocr: ocr)
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
        let olay = Olay(sira: 9, zaman: "2026-12-03T12:00:00Z", tur: .hata, ileti: "onaysız ekran metni: 1.25 sn: REKLAM")
        #expect((bolum.ocr == nil) == (ocr == "null"))
        #expect(bolum.ocr?.zaman == nil)
        #expect(bolum.ocrUyarisi == nil)
        #expect(bolum.ocrBulgulari(olaylar: [olay]).isEmpty)
    }

    @Test(arguments: ["gecti", "ret", "yapilamadi"])
    func kaliciOcrPaketVeYuklemeKapisi(durum: String) throws {
        let ocr = #"{"durum":"\#(durum)","zaman":null,"kare_sayisi":0,"bulgular":[]}"#
        let medya = #"{"youtube":"/api/bolum/ornek/medya/youtube"}"#
        for adim in ["bitti", "hata"] {
            let json = Self.bolum(asama: "paket", durum: "bitti", adimlar: #"[{"asama":"ocr","durum":"\#(adim)"}]"#,
                                  ocr: ocr, medya: medya)
            let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
            #expect(bolum.medyaVar("youtube"))
            let hazir = durum == "gecti" && adim == "bitti"
            #expect(bolum.paketHazir == hazir)
            #expect(bolum.youtubeTeslimiHazir == hazir)
            if durum == "yapilamadi" {
                #expect(bolum.ocrUyarisi?.contains("OCR denetimi yapılamadı") == true)
            }
        }
    }

    @Test func ocrReddiOlayindanZamanVeMetinOkunur() throws {
        let json = Self.bolum(asama: "ocr", durum: "hata", adimlar: #"[{"asama":"yapim","durum":"bitti"},{"asama":"ocr","durum":"hata"}]"#)
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(json.utf8))
        let olay = Olay(sira: 9, zaman: "2026-12-03T12:00:00Z", tur: .hata,
                        ileti: "onaysız ekran metni: 1.25 sn: REKLAM\n3 sn: ÖRNEK")
        let bulgular = bolum.ocrBulgulari(olaylar: [olay])
        #expect(bulgular.map(\.t) == [1.25, 3])
        #expect(bulgular.map(\.metin) == ["REKLAM", "ÖRNEK"])
        #expect(bulgular.allSatisfy { $0.kare == nil })
        #expect(bolum.ocrPaneliGorunur)
        #expect(!bolum.paketHazir && !bolum.youtubeTeslimiHazir)
    }

    @Test func yayinPaketiMetaverisiBolumKokundenOkunur() throws {
        let depo = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let kok = depo.appendingPathComponent("kanallar/ornek-a/bolumler/ornek", isDirectory: true)
        try FileManager.default.createDirectory(at: kok.appendingPathComponent("publish"), withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: depo) }
        let dosya = kok.appendingPathComponent("paket.json")
        let json = ##"{"platformlar":{"youtube":"publish/youtube.mp4","instagram":"publish/instagram.mp4"},"kapak":"publish/cover.jpg","baslik":"Örnek","aciklama":"Açıklama","hashtag":["#Ornek"],"gelecek":true}"##
        try Data(json.utf8).write(to: dosya)
        let bolum = try StudyoJSON.coz(AnimasyonBolumu.self, Data(Self.bolum(asama: "paket", durum: "bitti",
            adimlar: #"[{"asama":"ocr","durum":"bitti"}]"#).utf8))
        let paket = try #require(bolum.yayinPaketiOku(depo: depo))
        #expect(paket.platformlar.youtube == "publish/youtube.mp4" && paket.platformlar.instagram == "publish/instagram.mp4")
        #expect(paket.kapak == "publish/cover.jpg" && paket.baslik == "Örnek")
        #expect(paket.aciklama == "Açıklama" && paket.hashtag == ["#Ornek"])

        let baska = depo.appendingPathComponent("baska.json")
        try FileManager.default.moveItem(at: dosya, to: baska)
        try FileManager.default.createSymbolicLink(at: dosya, withDestinationURL: baska)
        #expect(bolum.yayinPaketiOku(depo: depo) == nil)
    }

    @MainActor @Test func baskaSerininPlaniOnaylanamaz() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, #"{"seri":"seri-2","durum":"hazir","sorular":[],"plan":{"bolumler":[{"sira":1,"karakter":"Örnek","onerilen_yayin_tarihi":null,"dogrulanamayan":[]}]}}"#)])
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
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"hazir","sorular":[],"plan":{"bolumler":[{"sira":1,"karakter":"Örnek","onerilen_yayin_tarihi":null,"dogrulanamayan":[]}]}}"#)])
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
        #expect(oturum.bolum?.metin.sha == yeniSha)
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
                            SahteProtokol.json(200, #"{"durum":"hazir","oneriler":[{"etkinlik":"Örnek","tarih":null,"tarih_kesin":false,"kaynaklar":[],"neden":"Örnek"}]}"#),
                            SahteProtokol.json(202, #"{"seri":"seri-1","durum":"sirada","sorular":[],"plan":null}"#),
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"calisiyor","sorular":[],"plan":null}"#),
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"soru_bekliyor","sorular":["Hangi karakter?"],"plan":null}"#),
                            SahteProtokol.json(202, #"{"seri":"seri-1","durum":"sirada","sorular":[],"plan":null}"#),
                            SahteProtokol.json(200, #"{"seri":"seri-1","durum":"hazir","sorular":[],"plan":{"bolumler":[{"sira":1,"karakter":"Karakter 1","onerilen_yayin_tarihi":null,"dogrulanamayan":[]}]}}"#)])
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

struct AnimasyonOkunusTestleri {
    private func metin(_ ek: String) throws -> AnimasyonMetni {
        let sha = String(repeating: "a", count: 64)
        let json = #"{"narration":{"baslik":"B","lines":[{"id":"hook","text":"Ekran","say":null,"facts":[]}]},"sha":"\#(sha)","ucret":{"ucretli_karakter":10,"onbellek_karakter":0,"tahmini_tutar":null}\#(ek)}"#
        return try StudyoJSON.coz(AnimasyonMetni.self, Data(json.utf8))
    }

    @Test func okunusDuzMetinVeNesneCozulur() throws {
        let m = try metin(#","okunus":{"hook":"Okunuş","origin":{"say":"Söyleyiş","speed":0.95,"emotion":"neutral"}},"sha_girdileri":["script/narration.json","script/say.json"]"#)
        #expect(m.okunus?["hook"] == .init(say: "Okunuş"))
        #expect(m.okunus?["origin"] == .init(say: "Söyleyiş", speed: 0.95, emotion: "neutral"))
        #expect(m.shaGirdileri.count == 2)
        #expect(m.okunusTam)
        #expect(m.guncelUcretVar)
    }

    @Test func okunusShaGirdisiyseAmaYoksaOnayKapali() throws {
        let m = try metin(#","okunus":null,"sha_girdileri":["script/narration.json","script/say.json"]"#)
        #expect(!m.okunusTam)
        #expect(!m.guncelUcretVar)
    }

    @Test func okunusAlanlariYoksaEskiDavranis() throws {
        let m = try metin("")
        #expect(m.okunus == nil && m.shaGirdileri.isEmpty && m.okunusTam && m.guncelUcretVar)
    }
}

struct AnimasyonSoylenenMetinTestleri {
    @Test func seslendirmeAraciylaAyniOncelik() throws {
        let sha = String(repeating: "a", count: 64)
        let json = #"{"narration":{"baslik":"B","lines":[{"id":"a","text":"Ekran A","say":"Anlatım A","facts":[]},{"id":"b","text":"Ekran B","say":"Anlatım B","facts":[]},{"id":"c","text":"Ekran C","say":null,"facts":[]}]},"okunus":{"a":"Okunuş A","b":{"speed":0.9}},"sha":"\#(sha)","sha_girdileri":["script/narration.json","script/say.json"],"ucret":null}"#
        let m = try StudyoJSON.coz(AnimasyonMetni.self, Data(json.utf8))
        let satirlar = try #require(m.narration?.lines)
        #expect(m.soylenenMetin(satirlar[0]) == "Okunuş A")      // say.json say önce
        #expect(m.soylenenMetin(satirlar[1]) == "Anlatım B")     // yalnız hız varsa anlatımın say'i (gizlenmemeli)
        #expect(m.soylenenMetin(satirlar[2]) == "Ekran C")
    }
}
