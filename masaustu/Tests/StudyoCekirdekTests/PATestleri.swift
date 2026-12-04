import Foundation
import Testing
@testable import StudyoCekirdek

struct PATestleri {
    static let sha = String(repeating: "a", count: 64)
    static let stilOnerileri = ##"""
    [{"id":"plak","ad":"Örnek","lemo_stil":"plak","gerekce":"Örnek gerekçe","yazi_tipi":"Yeni yazı tipi",
      "ornek":"/api/bolum/s005-ornek/medya/stil-plak",
      "palet":{"zemin":"#111111","murekkep":"#eeeeee","vurgu":"#777777"}}]
    """##
    static let liste = """
    {"bolumler":[
      {"bolum":"s005-ornek","asama":"ucret","durum":"hazir","guncelleme":"2026-12-04","eski":false,
       "sarki":{"ad":"Örnek","sanatci":"Sanatçı","yil":1976},"yayin_no":null},
      {"bolum":"s002","asama":"paket","durum":"bitti","guncelleme":"2026-12-04","eski":true,
       "sarki":null,"yayin_no":2}]}
    """

    static func json(asama: String = "ucret", durum: String = "hazir", eski: Bool = false,
                     dosya: String = "null", gecici: Bool? = false, sigiyor: Bool = true,
                     kaynak: Int = 2, dogrulama: String = "gecti", tur: String = "tarihce",
                     olgu: String = "f1", shaVar: Bool = true, okunusEksik: Bool = false,
                     metinVar: Bool = true, kontrol: String = "gecti", ses: String = "bekliyor",
                     sha: String = PATestleri.sha, cumleKimligi: String = "c_1", oneriShaVar: Bool = true,
                     yerelMedyaVar: Bool = true, stilOnerileri: String = "[]", stilMedya: String? = nil,
                     sesSn: String? = nil, paket: String? = nil) -> String {
        let vurus = gecici.map {
            """
            {"gecici":\($0),"tempo":"degisken","bpm":null,"olcu_sayisi":8,"vokal_giris_sn":null,
             "segment":{"bas_sn":0,"son_sn":17.5,"ad":"Giriş"},"vuruslar":[{"t":0,"olcu_basi":true}]}
            """
        } ?? "null"
        let metin = """
        {"narration":{"baslik":"Örnek","lines":[{"id":"c_1","text":"Bir cümle.","facts":["\(olgu)"]}]},
         "sha":\(shaVar ? "\"\(sha)\"" : "null"),"okunus":null,
         "sha_girdileri":\(okunusEksik ? #"["script/narration.json","script/say.json"]"# : #"["script/narration.json"]"#),
         "ucret":{"ucretli_karakter":9,"onbellek_karakter":0,"tahmini_tutar":null},
         "ekranlar":[{"bolum":"baslik","ekran":1,"olcu_bas":1,"olcu_sayisi":3,"cumleler":[
           {"id":"\(cumleKimligi)","metin":"Bir cümle.","kelime":2,"sure_sn":3,"gereken_sn":1.75,"sigiyor":\(sigiyor),
            "olgular":["\(olgu)"],"dogrulama":{"durum":"oneri","oneri":"Önerilen cümle."\(oneriShaVar ? ",\"oneri_sha256\":\"\(Self.sha)\"" : "")}\(sesSn.map { ",\"ses_sn\":\($0)" } ?? "")}]}]}
        """
        return """
        {"bolum":"s005-ornek","kanal":"ornek-pa","akis":"pa","eski":\(eski),"asama":"\(asama)","durum":"\(durum)",
         "adimlar":[{"asama":"gelecek"},{"asama":"ses","durum":"\(ses)"}],
         "stil":{"oneriler":\(stilOnerileri),"secim":null},"sarki":{"ad":"Örnek","sanatci":"Sanatçı","yil":1976,"dosya":\(dosya)},
         "kunye":{"yayin_no":null,"onerilen":6},"vurus":\(vurus),
         "olgular":[{"id":"f1","metin":"Olgu","tur":"\(tur)","kaynaklar":[{"url":"https://example.org","alan":"example.org"}],
                    "bagimsiz_kaynak":\(kaynak),"dogrulama":{"durum":"\(dogrulama)"}}],
         "kontroller":[{"ad":"beatcheck","durum":"\(kontrol)","ileti":"Örnek kontrol"}],
         "metin":\(metinVar ? metin : "null"),"yerel_medya":\(yerelMedyaVar ? #"["onizleme","vurus-tik","kapak"]"# : #"["kapak"]"#),"medya":{
            "final":"/api/bolum/s005-ornek/medya/final","kapak":"/api/bolum/s005-ornek/medya/kapak",
            "contact":"/api/bolum/baska/medya/contact","onizleme":"/api/bolum/s005-ornek/medya/onizleme",
            "vurus-tik":"/api/bolum/s005-ornek/medya/vurus-tik",
            "youtube":"/api/bolum/s005-ornek/medya/youtube","kare-1.5":"/api/bolum/s005-ornek/medya/kare-1.5"\(stilMedya.map { ",\"stil-plak\":\"\($0)\"" } ?? "")},
         "ileride_eklenen":true\(paket.map { ",\"paket\":\($0)" } ?? "")}
        """
    }

    static func coz(_ json: String) throws -> PABolumu {
        try StudyoJSON.coz(PABolumu.self, Data(json.utf8))
    }

    @Test func listeVeBolumSozlesmesi() throws {
        let liste = try StudyoJSON.coz(PABolumListesi.self, Data(Self.liste.utf8))
        #expect(liste.bolumler.map(\.eski) == [false, true])
        #expect(liste.bolumler.first?.sarki?.yil == 1976)
        #expect(liste.bolumler.last?.sarki == nil && liste.bolumler.last?.yayinNo == 2)
        let bos = try Self.coz(Self.json(gecici: nil, metinVar: false))
        #expect(bos.sarki?.dosya == nil && bos.vurus == nil && bos.metin == nil)
        let dolu = try Self.coz(Self.json(
            dosya: #"{"ad":"song.mp3","tur":"mp3","boyut_bayt":2000,"sure_sn":181.2,"ornekleme_hz":48000,"kanal_sayisi":2}"#,
            gecici: true))
        #expect(dolu.adimlar.map(\.asama) == ["ses"])
        #expect(dolu.sarki?.dosya?.sureSn == 181.2 && dolu.sarki?.dosya?.orneklemeHz == 48_000)
        #expect(dolu.vurus?.gecici == true && dolu.vurus?.tempo == "degisken" && dolu.vurus?.bpm == nil)
        #expect(dolu.vurus?.vuruslar.first?.olcuBasi == true)
        #expect(dolu.olgular.first?.kaynaklar.first?.alan == "example.org")
        #expect(dolu.kontroller.first?.durum == "gecti")
        #expect(dolu.metin?.ekranlar?.first?.olcuBas == 1)
        #expect(dolu.metin?.ekranlar?.first?.ekran == 1)
        #expect(dolu.cumleler.first?.dogrulama?.oneriSha256 == Self.sha)
        #expect(dolu.medyaVar("final") && dolu.medyaVar("onizleme") && dolu.yerelMi("onizleme"))
        #expect(!dolu.medyaVar("contact") && !dolu.medyaVar("youtube"))
        #expect(dolu.teslimMedyasiVar("final") && !dolu.teslimMedyasiVar("onizleme"))
        #expect(!dolu.teslimMedyasiVar("kapak") && !dolu.teslimMedyasiVar("kare-1.5"))
        let bid = try StudyoJSON.coz(AnimasyonBolumu.self, Data(AnimasyonTestleri.bolum().utf8))
        #expect(bid.sinif == "ornek" && bid.metin.ekranlar == nil)
    }

    @Test func metinOnayiEngelleri() throws {
        let ornekler: [(String, String?)] = [
            (Self.json(), nil),
            (Self.json(kaynak: 0, dogrulama: "bekliyor", tur: "sarki_icerigi"), nil),
            (Self.json(asama: "metin"), "onay aşamasında"),
            (Self.json(eski: true), "salt okunur"),
            (Self.json(gecici: nil), "Gerçek vuruş"),
            (Self.json(gecici: true), "Geçici vuruş"),
            (Self.json(sigiyor: false), "Sığmayan cümleler · c_1"),
            (Self.json(kaynak: 1), "Doğrulanmamış olgu içeren cümleler · c_1"),
            (Self.json(dogrulama: "ret"), "Doğrulanmamış olgu"),
            (Self.json(olgu: "eksik"), "Doğrulanmamış olgu"),
            (Self.json(shaVar: false), "özeti"),
            (Self.json(okunusEksik: true), "Okunuş"),
            (Self.json(metinVar: false), "cümleleri"),
        ]
        for (json, engel) in ornekler {
            let bolum = try Self.coz(json)
            #expect(bolum.metinOnaylanabilir == (engel == nil))
            if let engel { #expect(bolum.metinOnayEngelleri.contains { $0.contains(engel) }) }
        }
    }

    @Test func paketKontrolleri() throws {
        #expect(try Self.coz(Self.json(asama: "paket", durum: "bitti", kontrol: "uyari")).paketHazir)
        #expect(try !Self.coz(Self.json(asama: "paket", durum: "bitti", kontrol: "kaldi")).paketHazir)
        #expect(try !Self.coz(Self.json(asama: "paket", durum: "hazir")).paketHazir)
    }

    @Test(arguments: [false, true], ["gecti", "ret", "bekliyor", "oneri"])
    func olguEkrandaVeAciklamayaUygun(ekranda: Bool, durum: String) throws {
        for kaynak in [1, 2] {
            for tur in ["sarki_icerigi", "tarihce", "yorum"] {
                let bolum = try Self.coz(Self.json(kaynak: kaynak, dogrulama: durum, tur: tur,
                                                   olgu: ekranda ? "f1" : "diger"))
                let olgu = try #require(bolum.olgular.first)
                #expect(bolum.olguEkranda(olgu) == ekranda)
                #expect(bolum.olguAciklamayaGirer(olgu) == (durum == "gecti" && kaynak == 2))
            }
        }
    }

    @Test func ekranDisiRetMetinOnayiniEngellemez() throws {
        let json = Self.json().replacingOccurrences(of: #""olgular":[{"id":"f1""#,
            with: #""olgular":[{"id":"ret","metin":"Ekran dışı","tur":"tarihce","kaynaklar":[],"bagimsiz_kaynak":1,"dogrulama":{"durum":"ret"}},{"id":"f1""#)
        let bolum = try Self.coz(json)
        #expect(bolum.olgular.first?.dogrulama.durum == "ret")
        #expect(bolum.dogrulanmamisCumleler.isEmpty)
        #expect(bolum.metinOnayEngelleri.isEmpty)
    }

    @Test func paStilOrnegiTamAdresEslesmesiIster() throws {
        let adres = "/api/bolum/s005-ornek/medya/stil-plak"
        let bolum = try Self.coz(Self.json(stilOnerileri: Self.stilOnerileri, stilMedya: adres))
        let stil = try #require(bolum.stil.oneriler.first)
        #expect(stil.yaziTipi == "Yeni yazı tipi" && stil.ornek == adres)
        #expect(bolum.stilOrnekAnahtari(stil) == "stil-plak")

        let yanlisAdres = adres + "?v=1"
        let yanlisOrnek = try Self.coz(Self.json(
            stilOnerileri: Self.stilOnerileri.replacingOccurrences(of: adres, with: yanlisAdres), stilMedya: adres))
        #expect(yanlisOrnek.medyaVar("stil-plak"))
        #expect(yanlisOrnek.stilOrnekAnahtari(try #require(yanlisOrnek.stil.oneriler.first)) == nil)

        let yanlisMedya = try Self.coz(Self.json(
            stilOnerileri: Self.stilOnerileri.replacingOccurrences(of: adres, with: yanlisAdres), stilMedya: yanlisAdres))
        #expect(yanlisMedya.stilOrnekAnahtari(try #require(yanlisMedya.stil.oneriler.first)) == nil)
        #expect(try Self.coz(Self.json(stilOnerileri: Self.stilOnerileri)).stilOrnekAnahtari(stil) == nil)
        #expect(try Self.coz(Self.json(eski: true, stilOnerileri: Self.stilOnerileri, stilMedya: adres)).stilOrnekAnahtari(stil) == nil)

        let eksik = Self.stilOnerileri.replacingOccurrences(
            of: #""yazi_tipi":"Yeni yazı tipi","#, with: "").replacingOccurrences(
            of: #""ornek":"/api/bolum/s005-ornek/medya/stil-plak","#, with: "")
        let bosAlanlar = ["", #""yazi_tipi":null,"ornek":null,"#, #""yazi_tipi":null,"ornek":null,"ornek_kare_t":"yok say","#]
        for alanlar in bosAlanlar {
            let oneriler = eksik.replacingOccurrences(of: #""palet":"#, with: alanlar + #""palet":"#)
            let bolum = try Self.coz(Self.json(stilOnerileri: oneriler, stilMedya: adres))
            let stil = try #require(bolum.stil.oneriler.first)
            #expect(stil.yaziTipi == nil && stil.ornek == nil && bolum.stilOrnekAnahtari(stil) == nil)
        }
        #expect(throws: DecodingError.self) {
            try StudyoJSON.coz([AnimasyonStilOnerisi].self, Data(Self.stilOnerileri.utf8))
        }
        let bid = eksik.replacingOccurrences(of: #""palet":"#, with: #""ornek_kare_t":2.5,"palet":"#)
        #expect(try StudyoJSON.coz([AnimasyonStilOnerisi].self, Data(bid.utf8)).first?.ornekKareT == 2.5)
    }

    @Test(arguments: [nil, "null", "2.5"] as [String?])
    func cumleSesSuresiIstegeBagli(sesSn: String?) throws {
        let cumle = try #require(Self.coz(Self.json(sigiyor: false, sesSn: sesSn)).cumleler.first)
        #expect(cumle.sesSn == sesSn.flatMap { Double($0) })
        #expect(!cumle.sigiyor)
    }

    @Test func paketMetniVeUyarilari() throws {
        let govde = #"{"caption":"Birinci satır\nİkinci satır","alt_text":"Kapak tarifi","yayin_no":5,"eski":false}"#
        for alan in [nil, "null"] as [String?] {
            let bolum = try Self.coz(Self.json(asama: "paket", durum: "bitti", paket: alan))
            #expect(bolum.paket == nil && bolum.gorunenPaket == nil)
        }
        let hazir = Self.json(asama: "paket", durum: "bitti", paket: govde)
            .replacingOccurrences(of: #""yayin_no":null"#, with: #""yayin_no":5"#)
        let bolum = try Self.coz(hazir)
        let paket = try #require(bolum.gorunenPaket)
        #expect(paket.caption == "Birinci satır\nİkinci satır" && paket.altText == "Kapak tarifi")
        #expect(paket.yayinNo == 5 && paket.eskiUyarisi == nil && bolum.paketYayinNoUyarisi == nil)
        #expect(bolum.paketMetniKopyalanabilir)
        let bayat = try Self.coz(hazir.replacingOccurrences(of: #""yayin_no":5,"onerilen""#, with: #""yayin_no":6,"onerilen""#)
            .replacingOccurrences(of: #""yayin_no":5,"eski":false"#, with: #""yayin_no":5,"eski":true"#))
        #expect(bayat.gorunenPaket?.eskiUyarisi?.contains("Paketi yeniden yap") == true)
        #expect(!bayat.paketHazir && !bayat.paketMetniKopyalanabilir)
        #expect(bayat.paketYayinNoUyarisi == "Künye No. 006 · Paket No. 005")
        let eski = try Self.coz(Self.json(asama: "paket", durum: "bitti", eski: true, paket: govde))
        #expect(eski.paket != nil && eski.gorunenPaket == nil && eski.paketYayinNoUyarisi == nil && !eski.paketMetniKopyalanabilir)
        let kaldi = try Self.coz(Self.json(asama: "paket", durum: "bitti", kontrol: "kaldi", paket: govde))
        #expect(kaldi.paket != nil && kaldi.gorunenPaket == nil)
        #expect(try Self.coz(Self.json(asama: "paket", durum: "bitti", paket: govde)).paketYayinNoUyarisi == nil)
        #expect(try Self.coz(Self.json(paket: govde)).gorunenPaket == nil)
    }

    @Test(arguments: ["paket", "kunye"])
    func eskiPaketMetniGorunurVeKopyalanamaz(asama: String) throws {
        let paket = #"{"caption":"Eski açıklama","alt_text":"Eski alternatif metin","yayin_no":5,"eski":true}"#
        let bolum = try Self.coz(Self.json(asama: asama, durum: "hata", ses: "bitti", paket: paket))
        #expect(bolum.gorunenPaket?.caption == "Eski açıklama" && bolum.gorunenPaket?.altText == "Eski alternatif metin")
        #expect(bolum.gorunenPaket?.eskiUyarisi != nil)
        #expect(!bolum.paketHazir && !bolum.paketMetniKopyalanabilir)
    }

    @Test(arguments: ["metin", "dogrulama", "ucret", "ses"], ["hazir", "hata", "onayli", "calisiyor", "gelecek"])
    func metinOnayiAsamaVeDurumdanBelirlenir(asama: String, durum: String) throws {
        let bolum = try Self.coz(Self.json(asama: asama, durum: durum, ses: "bitti"))
        #expect(bolum.metinOnayli == (asama == "ses" || (asama == "ucret" && durum == "onayli")))
        #expect(bolum.metinOnayiBekliyor == (asama == "ucret" && durum == "hazir"))
    }

    @MainActor @Test(arguments: ["metin", "dogrulama", "ucret"])
    func onayaDonenAsamaEskiSesKaydiniYokSayar(asama: String) async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json(asama: "ses", ses: "bitti")),
                            SahteProtokol.json(200, Self.json(asama: asama, ses: "bitti"))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        try #require(oturum.bolum?.metinOnayli == true)
        #expect(!oturum.sesDosyasiDegisebilir)
        await oturum.yenile()
        let bolum = try #require(oturum.bolum)
        #expect(bolum.adimDurumu("ses") == "bitti")
        #expect(!bolum.metinOnayli)
        #expect(oturum.sesDosyasiDegisebilir)
        #expect(oturum.metinSecilebilir == (asama == "ucret"))
        #expect(test.istekler.map(\.metot) == ["GET", "GET"])
    }
}

extension PATestleri {
    @Test func uclarGecerliSozlesmeyiGonderir() async throws {
        let test = IstemciTestleri()
        let kimlik = "s005-ornek", kok = "/api/bolum/\(kimlik)"
        let kabul = SahteProtokol.json(202, #"{"kabul":true}"#)
        let api = test.kur([
            SahteProtokol.json(200, Self.liste), SahteProtokol.json(200, Self.json()),
            SahteProtokol.json(201, #"{"bolum":"s005-ornek"}"#),
            SahteProtokol.json(200, "{}"), SahteProtokol.json(200, "{}"),
            kabul, kabul, kabul, kabul, kabul, kabul,
            SahteProtokol.json(200, ##"{"secim":{"id":"plak","ad":"Örnek","lemo_stil":"plak","palet":{"zemin":"#111111","murekkep":"#eeeeee","vurgu":"#777777"},"yazi_tipi":"Cinzel","secen":"kullanici","tarih":"2026-12-04"}}"##),
            kabul, kabul, SahteProtokol.json(200, #"{"kabul":true}"#), SahteProtokol.json(200, #"{"kabul":true}"#),
            .yanit(durum: 200, basliklar: ["Content-Type": "audio/wav"], govde: Data([1, 2])),
            .yanit(durum: 200, basliklar: ["Content-Type": "text/event-stream"], govde: Data("event: durum\ndata: {}\n\n".utf8)),
        ])
        api.seciliKanal = "ornek-pa"
        #expect(await api.paBolumleri().veri?.bolumler.count == 2)
        #expect(await api.paBolumOku(bolum: kimlik).veri?.akis == "pa")
        #expect(await api.paBolumAc(sarkiAdi: "Örnek", sanatci: "Sanatçı", yil: 1976).veri?.bolum == kimlik)
        #expect(await api.paKunye(bolum: kimlik, yayinNo: 6).veri != nil)
        #expect(await api.paSarki(bolum: kimlik, yol: "/ornek.m4a").veri != nil)
        #expect(await api.paVurus(bolum: kimlik, olcu: nil, baslangic: nil).veri != nil)
        #expect(await api.paVurus(bolum: kimlik, olcu: 12, baslangic: .otomatik).veri != nil)
        #expect(await api.paVurus(bolum: kimlik, olcu: nil, baslangic: .saniye(1.5)).veri != nil)
        #expect(await api.paGeciciVurus(bolum: kimlik, bpm: 74, olcu: 16).veri != nil)
        #expect(await api.paArastir(bolum: kimlik).veri != nil)
        #expect(await api.paDogrula(bolum: kimlik).veri != nil)
        let stil = await api.paStilSec(bolum: kimlik, id: "plak").veri?.secim
        #expect(stil?.id == "plak" && stil?.yaziTipi == "Cinzel")
        #expect(await api.paOneriUygula(bolum: kimlik, cumle: "c_1", sha: Self.sha).veri != nil)
        #expect(await api.animasyonMetinDuzelt(bolum: kimlik, not: "Düzelt").veri?.kabul == true)
        for sha in [nil, Self.sha] as [String?] {
            guard case .sonuc(let sonuc) = await api.paSurdur(bolum: kimlik, sha: sha) else {
                Issue.record("Sürdürme kabul yanıtı okunamadı.")
                return
            }
            #expect(sonuc.veri?.kabul == true)
        }
        #expect(await api.paMedya(bolum: kimlik, anahtar: "vurus-tik").veri == Data([1, 2]))
        let kaynak = try #require(api.olayKaynagi(yol: .bolum(kimlik)))
        let akis = try await kaynak.ac(sonra: 3)
        for try await _ in akis {}
        #expect(test.istekler.last?.url.query == "sonra=3")
        let beklenen = [
            ("GET", "/api/bolumler", ""), ("GET", kok, ""),
            ("POST", "/api/bolum", #"{"sanatci":"Sanatçı","sarki_adi":"Örnek","yil":1976}"#),
            ("POST", kok + "/kunye", #"{"yayin_no":6}"#),
            ("POST", kok + "/sarki", #"{"yol":"\/ornek.m4a"}"#),
            ("POST", kok + "/vurus", "{}"),
            ("POST", kok + "/vurus", #"{"baslangic":"auto","olcu":12}"#),
            ("POST", kok + "/vurus", #"{"baslangic":1.5}"#),
            ("POST", kok + "/vurus", #"{"gecici_bpm":74,"olcu":16}"#),
            ("POST", kok + "/arastir", "{}"),
            ("POST", kok + "/dogrula", "{}"),
            ("POST", kok + "/stil", #"{"id":"plak"}"#),
            ("POST", kok + "/oneri/c_1/uygula", #"{"oneri_sha256":"\#(Self.sha)"}"#),
            ("POST", kok + "/metin-duzelt", #"{"not":"Düzelt"}"#),
            ("POST", kok + "/surdur", ""),
            ("POST", kok + "/surdur", #"{"metin_sha256":"\#(Self.sha)","ucretli_onay":true}"#),
            ("GET", kok + "/medya/vurus-tik", ""),
            ("GET", kok + "/olaylar", ""),
        ]
        try #require(test.istekler.count == beklenen.count)
        for (istek, (metot, yol, govde)) in zip(test.istekler, beklenen) {
            #expect(istek.metot == metot && istek.url.path == yol)
            #expect(istek.basliklar["X-Kanal"] == "ornek-pa")
            if govde.isEmpty { #expect(istek.govde.isEmpty) }
            else {
                let gercek = try #require(JSONSerialization.jsonObject(with: istek.govde) as? NSDictionary)
                let istenen = try #require(JSONSerialization.jsonObject(with: Data(govde.utf8)) as? NSDictionary)
                #expect(gercek == istenen)
            }
        }
    }

    @Test func gecersizEylemlerIstekGondermez() async {
        let test = IstemciTestleri()
        let api = test.kur([])
        api.seciliKanal = "ornek-pa"
        for id in ["", "../c", "c%2F1", "_c", "c/c", "C-1", "c\n", String(repeating: "a", count: 65)] {
            _ = await api.paOneriUygula(bolum: "s005-ornek", cumle: id, sha: Self.sha)
        }
        _ = await api.paOneriUygula(bolum: "s005-ornek", cumle: "c_1", sha: "bilinmiyor")
        _ = await api.paKunye(bolum: "s005-ornek", yayinNo: 1000)
        _ = await api.paSarki(bolum: "s005-ornek", yol: "ornek/wav")
        _ = await api.paGeciciVurus(bolum: "s005-ornek", bpm: 39, olcu: 16)
        _ = await api.paVurus(bolum: "s005-ornek", olcu: 33, baslangic: nil)
        _ = await api.paBolumAc(sarkiAdi: "Örnek", sanatci: " ", yil: 1976)
        _ = await api.paBolumAc(sarkiAdi: "Örnek", sanatci: "Sanatçı", yil: 1899)
        _ = await api.paMedya(bolum: "s005-ornek", anahtar: "instagram")
        _ = await api.paMedya(bolum: "s005-ornek", anahtar: "youtube")
        #expect(test.istekler.isEmpty)
    }

    @MainActor @Test func onayHatalariYenidenOkur() async throws {
        let ornekler = [
            ("sarki_gecersiz", 422, "Şarkı dosyası kabul edilmedi"), ("onayli", 409, "Metin ve ücret onaylandığı"),
            ("kunye_kullanimda", 409, "başka bir bölümde kullanılıyor"), ("kunye_yok", 409, "yayın numarasını kaydet"),
            ("vurus_gecici", 409, "gerçek harita gerekir"), ("olgu_dogrulanmadi", 409, "c_1"),
            ("sigmiyor", 409, "okuma süresine"), ("oneri_degisti", 409, "Öneri değişti"),
            ("eski_bolum", 409, "salt okunur"), ("ucretli_onay_gerekli", 422, "açık onay istiyor"),
            ("metin_degisti", 409, "Metin değişti"), ("yeni_kod", 409, "Sunucu iletisi c_1"),
        ]
        for (kod, durum, ileti) in ornekler {
            try await onayHatasiVeYenidenOkuma(kod: kod, durum: durum, ileti: ileti)
        }
    }

    @MainActor @Test func onayliUcretDurumuUcretliVeyaUcretsizIstekAcmaz() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json(durum: "onayli", ses: "bitti"))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        #expect(oturum.bolum?.metinOnayli == true)
        #expect(!oturum.sesDosyasiDegisebilir && !oturum.metinSecilebilir)
        #expect(!oturum.sesTekrarOnayiAcilabilir && !oturum.ucretsizSurdurulebilir)
        oturum.metinOnayiniAc()
        oturum.sesTekrarOnayiniAc()
        await oturum.metinOnayiniGonder()
        await oturum.sesTekrarOnayiniGonder()
        await oturum.ucretsizSurdur()
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    @MainActor @Test(arguments: ["sirada", "calisiyor"])
    func metinOnayindanSonraIstemciSurdurmez(durum: String) async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json()), SahteProtokol.json(202, #"{"kabul":true}"#),
                            SahteProtokol.json(200, Self.json(asama: "ses", durum: durum))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        oturum.metinOnayiniAc()
        await oturum.metinOnayiniGonder()
        #expect(oturum.bolum?.metinOnayli == true && oturum.bolum?.durum == durum)
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        #expect(test.istekler.filter { $0.metot == "POST" }.map { $0.url.lastPathComponent } == ["metin-onayla"])
    }

    @MainActor @Test(arguments: ["bitti", "hazir", "onayli"])
    func paketHataDisindaSurdurulemez(durum: String) async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json(asama: "paket", durum: durum, kontrol: "kaldi", ses: "bitti"))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        #expect(!oturum.ucretsizSurdurulebilir && !oturum.sesTekrarOnayiAcilabilir)
        await oturum.ucretsizSurdur()
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    @MainActor @Test(arguments: [false, true], [false, true])
    func sesSigmiyorsaGecerliCumleleriVurgularVeYenidenOkur(tekrar: Bool, metinDegissin: Bool) async {
        let test = IstemciTestleri()
        let guncel = Self.json(asama: "metin", sigiyor: false, sesSn: "3.5")
        let sonraki = metinDegissin ? Self.json(asama: "dogrulama", cumleKimligi: "c_3") : guncel
        let hata = #"{"kod":"ses_sigmiyor","hata":"Sunucu iletisi","cumleler":["c_1","../yanlis",42,"c-2","c_1","c\n"]}"#
        var yanitlar = [
            SahteProtokol.json(200, tekrar ? Self.json(asama: "ses", durum: "hata", ses: "hata") : Self.json()),
            SahteProtokol.json(409, hata),
            SahteProtokol.json(200, guncel),
        ]
        if metinDegissin { yanitlar.append(SahteProtokol.json(202, #"{"kabul":true}"#)) }
        yanitlar.append(SahteProtokol.json(200, sonraki))
        let api = test.kur(yanitlar)
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        if tekrar {
            oturum.sesTekrarOnayiniAc()
            await oturum.sesTekrarOnayiniGonder()
        } else {
            oturum.metinOnayiniAc()
            await oturum.metinOnayiniGonder()
        }
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        #expect(oturum.hata == "Seslendirme bu cümlelerde ekrana sığmıyor: c_1, c-2. Metni kısaltıp yeniden onaylaman gerekir.")
        #expect(oturum.sorunluCumleler == ["c_1", "c-2"])
        #expect(oturum.bolum?.asama == "metin" && oturum.bolum?.cumleler.first?.sesSn == 3.5)
        if metinDegissin {
            await oturum.metinDuzelt(not: "Cümleyi kısalt.")
            #expect(oturum.bolum?.cumleler.first?.id == "c_3")
            #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET", "POST", "GET"])
        } else {
            await oturum.yenile()
            #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET", "GET"])
        }
        #expect(oturum.sorunluCumleler.isEmpty && oturum.hata == nil)
    }

    @MainActor private func onayHatasiVeYenidenOkuma(kod: String, durum: Int, ileti: String) async throws {
        let test = IstemciTestleri()
        let guncel = String(repeating: "b", count: 64)
        let govde = kod == "olgu_dogrulanmadi"
            ? #"{"kod":"olgu_dogrulanmadi","hata":"Doğrulama gerekli","cumleler":["c_1"]}"#
            : #"{"kod":"\#(kod)","hata":"Sunucu iletisi c_1"}"#
        let api = test.kur([SahteProtokol.json(200, Self.json()),
                            SahteProtokol.json(durum, govde),
                            SahteProtokol.json(200, Self.json(sha: guncel))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", kanal: "ornek-pa", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        await oturum.metinOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET"])
        oturum.metinOnayiniAc()
        #expect(test.istekler.map(\.metot) == ["GET"])
        await oturum.metinOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        let istek = try #require(test.istekler.dropFirst().first)
        #expect(istek.url.path == "/api/bolum/s005-ornek/metin-onayla")
        #expect(test.metin(istek.govde) == #"{"metin_sha256":"\#(Self.sha)","ucretli_onay":true}"#)
        #expect(oturum.hata?.contains(ileti) == true)
        #expect(oturum.bolum?.metin?.sha == guncel && oturum.metinOnayi == nil)
    }

    @MainActor @Test func ozetDegisirseOnayKapanirVeYeniOzetAcikOnayIster() async throws {
        let test = IstemciTestleri()
        let guncel = String(repeating: "b", count: 64)
        let api = test.kur([SahteProtokol.json(200, Self.json()), SahteProtokol.json(200, Self.json(sha: guncel)),
                            SahteProtokol.json(202, #"{"kabul":true}"#), SahteProtokol.json(200, Self.json(asama: "ses"))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        oturum.metinOnayiniAc()
        await oturum.yenile()
        #expect(oturum.metinOnayi == nil)
        await oturum.metinOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET", "GET"])
        oturum.metinOnayiniAc()
        await oturum.metinOnayiniGonder()
        let post = try #require(test.istekler.first { $0.metot == "POST" })
        #expect(test.metin(post.govde) == #"{"metin_sha256":"\#(guncel)","ucretli_onay":true}"#)
        #expect(!oturum.sesDosyasiDegisebilir)
    }

    @MainActor @Test func kunyeOnerisiKilitVeAcikKaydetme() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json()), SahteProtokol.json(200, "{}"),
                            SahteProtokol.json(200, Self.json().replacingOccurrences(of: #""yayin_no":null"#, with: #""yayin_no":6"#))])
        api.seciliKanal = "ornek-pa"
        var kilitli = true
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true }, kilit: { kilitli })
        defer { oturum.durdur() }
        await oturum.baslat()
        #expect(oturum.bolum?.kunye.onerilen == 6)
        await oturum.kunyeKaydet(6)
        #expect(test.istekler.map(\.metot) == ["GET"])
        kilitli = false
        await oturum.kunyeKaydet(6)
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        #expect(oturum.bolum?.kunye.yayinNo == 6)
        await oturum.kunyeKaydet(6)
        #expect(test.istekler.count == 3)
    }

    @MainActor @Test func eskiBolumYazilamazVeYerelMedyaIstenmez() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json(asama: "paket", durum: "bitti", eski: true))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        await oturum.kunyeKaydet(6)
        await oturum.sarkiEkle(URL(fileURLWithPath: "/ornek.wav"))
        await oturum.vurusYenile()
        await oturum.geciciVurus(bpm: 74, olcu: 16)
        await oturum.arastir()
        await oturum.dogrula()
        await oturum.metinDuzelt(not: "Örnek")
        await oturum.metinOnayiniGonder()
        await oturum.ucretsizSurdur()
        #expect(await oturum.medya("onizleme") == nil)
        #expect(oturum.videoURL("onizleme") == nil)
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    @MainActor @Test(arguments: [
        ("paket", "hata", true, true, .paketiYenidenYap, nil),
        ("kunye", "hata", true, true, .paketiYenidenYap, nil),
        ("kunye", "hata", true, false, .paketiYenidenYap, nil),
        ("paket", "hata", true, false, .surdur, nil),
        ("yapim", "hata", true, false, .surdur, nil),
        ("yapim", "hata", true, true, .surdur, nil),
        ("kontroller", "hata", true, false, .surdur, nil),
        ("kontroller", "hata", true, true, .surdur, nil),
        ("seslendir", "hata", true, false, .surdur, nil),
        ("ses", "hata", false, false, .ucretli, PATestleri.sha),
        ("paket", "hata", false, true, .ucretli, PATestleri.sha),
        ("kunye", "hata", false, true, .ucretli, PATestleri.sha),
        ("metin", "hata", true, true, nil, nil),
        ("paket", "bitti", true, true, nil, nil),
        ("kunye", "calisiyor", true, true, nil, nil),
        ("ses", "sirada", false, false, nil, nil),
    ] as [(String, String, Bool, Bool, PASurdurmeDugmesi?, String?)])
    func surdurmeDugmesiVeGovdesi(asama: String, durum: String, sesHazir: Bool, paketEski: Bool,
                                 dugme: PASurdurmeDugmesi?, gonderilenSha: String?) async throws {
        let test = IstemciTestleri()
        let paket = #"{"caption":"Açıklama","alt_text":"Alternatif metin","yayin_no":5,"eski":\#(paketEski)}"#
        let api = test.kur([SahteProtokol.json(200, Self.json(asama: asama, durum: durum,
                                                            ses: sesHazir ? "bitti" : "hata", paket: paket)),
                            SahteProtokol.json(200, #"{"kabul":true}"#),
                            SahteProtokol.json(200, Self.json(asama: "ses", durum: "calisiyor"))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        #expect(oturum.surdurmeDugmesi == dugme)
        #expect(test.istekler.map(\.metot) == ["GET"])

        await oturum.sesTekrarOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET"])
        switch dugme {
        case nil:
            await oturum.ucretsizSurdur()
            oturum.sesTekrarOnayiniAc()
            await oturum.sesTekrarOnayiniGonder()
            #expect(oturum.sesTekrarOnayi == nil)
            #expect(test.istekler.map(\.metot) == ["GET"])
            return
        case .surdur, .paketiYenidenYap:
            oturum.sesTekrarOnayiniAc()
            #expect(oturum.sesTekrarOnayi == nil)
            await oturum.ucretsizSurdur()
        case .ucretli:
            await oturum.ucretsizSurdur()
            oturum.sesTekrarOnayiniAc()
            #expect(oturum.sesTekrarOnayi?.sha == gonderilenSha)
            #expect(test.istekler.map(\.metot) == ["GET"])
            await oturum.sesTekrarOnayiniGonder()
        }
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        let istek = try #require(test.istekler.first { $0.metot == "POST" })
        #expect(istek.url.path == "/api/bolum/s005-ornek/surdur")
        if let gonderilenSha {
            #expect(test.metin(istek.govde) == #"{"metin_sha256":"\#(gonderilenSha)","ucretli_onay":true}"#)
        } else {
            #expect(istek.govde.isEmpty)
        }
    }

    @MainActor @Test func bolumAcmaVeSeciliDosyaAyniKanalaGider() async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(201, #"{"bolum":"s005-ornek"}"#),
                            SahteProtokol.json(422, #"{"kod":"sarki_gecersiz","hata":"Ses biçimi geçersiz"}"#)])
        api.seciliKanal = "ornek-pa"
        let oturum = PAAnaOturumu(api: api, etkin: { true })
        #expect(test.istekler.isEmpty)
        let acilan = try #require(await oturum.bolumAc(sarkiAdi: "Örnek", sanatci: "Sanatçı", yil: 1976,
                                                     dosya: URL(fileURLWithPath: "/ornek.wav")))
        #expect(acilan.kimlik == "s005-ornek" && acilan.dosyaHatasi?.contains("kabul edilmedi") == true)
        #expect(test.istekler.map { $0.url.path } == ["/api/bolum", "/api/bolum/s005-ornek/sarki"])
        #expect(test.istekler.allSatisfy { $0.basliklar["X-Kanal"] == "ornek-pa" })
    }

    @MainActor @Test(arguments: ["pa", "bid", nil as String?], [0, 1, 2, 3])
    func kanalKapilari(akis: String?, bitler: Int) async throws {
        let test = IstemciTestleri()
        let paYetenegi = bitler & 1 != 0, bidYetenegi = bitler & 2 != 0
        let pa = akis == "pa" && paYetenegi
        let bid = akis != "pa" && bidYetenegi
        let akisAlani = akis.map { ",\"akis\":\"\($0)\"" } ?? ""
        let kanal = """
        {"varsayilan":"ornek-pa","kanallar":[{"kimlik":"ornek-pa","ad":"Örnek","kullanici_adi":null,
          "platformlar":[],"dil":"tr","diller":["tr"],"uretim_turu":"animasyon","logo":null,"renkler":{}\(akisAlani)}]}
        """
        let ozellikler = ["kanallar"] + (paYetenegi ? ["plak_arkasi"] : []) + (bidYetenegi ? ["animasyon_hatti"] : [])
        let yetenekler = try JSONSerialization.data(withJSONObject: ["surum": 3, "ozellikler": ozellikler])
        let ayarlar = SahteProtokol.yapilandirma(anahtar: test.anahtar, [], yollaraGore: [
            "/api/durum": [.yanit(durum: 200, basliklar: ["Content-Type": "application/json"], govde: ornek("durum.json"))],
            "/api/yetenekler": [SahteProtokol.json(200, String(decoding: yetenekler, as: UTF8.self))],
            "/api/kanallar": [SahteProtokol.json(200, kanal)],
            "/api/bolumler": [SahteProtokol.json(200, pa ? Self.liste :
                #"{"bolumler":[{"bolum":"bid-ornek","sinif":"ornek","asama":"metin","durum":"bekliyor","guncelleme":"2026-12-04"}]}"#)],
        ])
        let api = Istemci(taban: IstemciTestleri.taban, yapilandirma: ayarlar)
        let saat = SahteSaat()
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        model.baslat()
        defer { model.durdur() }
        try #require(await bekle { model.animasyonKanali && !model.okumaSurerken })
        #expect(model.seciliKanal?.akis == akis)
        #expect(model.paKanali == (akis == "pa"))
        #expect(model.paAkisi == pa && model.animasyonAkisi == bid)
        #expect(model.rotaKullanilabilir(.bolum("s005-ornek")) == (pa || bid))
        #expect(model.rotaKullanilabilir(.seri("seri-1")) == bid)
        if !bid {
            await model.animasyonAnaOturumu().baslat()
            await model.bolumOturumu("s005-ornek").baslat()
        }
        if !pa {
            _ = await model.paAnaOturumu().bolumAc(sarkiAdi: "Örnek", sanatci: "Sanatçı", yil: 1976, dosya: nil)
            await model.paBolumOturumu("s005-ornek").baslat()
        }
        let ilgili = test.istekler.filter { $0.url.path.hasPrefix("/api/bolum") || $0.url.path.hasPrefix("/api/animasyon") }
        #expect(ilgili.map { $0.url.path } == (pa || bid ? ["/api/bolumler"] : []))
        #expect(model.paBolumleri.isEmpty == !pa && model.animasyonBolumleri.isEmpty == !bid)
    }

    @MainActor @Test func kanalNesliOncekiPAOturumlariniGecersizKilar() async throws {
        let test = IstemciTestleri()
        let liste = """
        {"varsayilan":"ornek-pa","kanallar":[
          {"kimlik":"ornek-pa","ad":"A","akis":"pa","platformlar":[],"dil":"tr","diller":["tr"],"uretim_turu":"animasyon","renkler":{}},
          {"kimlik":"ornek-b","ad":"B","akis":"pa","platformlar":[],"dil":"tr","diller":["tr"],"uretim_turu":"animasyon","renkler":{}}]}
        """
        let ayarlar = SahteProtokol.yapilandirma(anahtar: test.anahtar, [], yollaraGore: [
            "/api/durum": [.yanit(durum: 200, basliklar: ["Content-Type": "application/json"], govde: ornek("durum.json"))],
            "/api/yetenekler": [SahteProtokol.json(200, #"{"surum":3,"ozellikler":["kanallar","plak_arkasi"]}"#)],
            "/api/kanallar": [SahteProtokol.json(200, liste)],
            "/api/bolumler": [SahteProtokol.json(200, Self.liste)],
        ])
        let api = Istemci(taban: IstemciTestleri.taban, yapilandirma: ayarlar)
        let saat = SahteSaat()
        let model = StudyoModeli(api: api, uyu: saat.uyu)
        model.baslat()
        defer { model.durdur() }
        try #require(await bekle { !model.paBolumleri.isEmpty })
        let ana = model.paAnaOturumu(), bolum = model.paBolumOturumu("s005-ornek")
        let nesil = model.kanalNesli
        model.rota = .bolum("s005-ornek")
        model.kanalSec("ornek-b")
        #expect(model.kanalNesli != nesil && model.rota == .ana && model.paBolumleri.isEmpty)
        await bolum.baslat()
        _ = await ana.bolumAc(sarkiAdi: "Örnek", sanatci: "Sanatçı", yil: 1976, dosya: nil)
        try #require(await bekle { !model.paBolumleri.isEmpty })
        let bolumIstekleri = test.istekler.filter { $0.url.path.hasPrefix("/api/bolum") }
        #expect(bolumIstekleri.map { $0.url.path } == ["/api/bolumler", "/api/bolumler"])
        #expect(bolumIstekleri.last?.basliklar["X-Kanal"] == "ornek-b")
    }
}

extension PATestleri {
    @MainActor @Test func yenidenOkumadaKaybolanCumleninOnerisiGonderilmez() async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json()),
                            SahteProtokol.json(200, Self.json(asama: "dogrulama", metinVar: false))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        let cumle = try #require(oturum.bolum?.cumleler.first)
        try #require(cumle.oneriUygulanabilir)
        await oturum.yenile()
        try #require(oturum.yazilabilir && oturum.bolum?.cumleler.isEmpty == true)
        await oturum.oneriUygula(cumle)
        #expect(test.istekler.map(\.metot) == ["GET", "GET"])
    }

    @MainActor @Test(arguments: ["c_1", "c/1"])
    func ozetYoksaVeyaKimlikGecersizseOneriGonderilmez(kimlik: String) async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json(cumleKimligi: kimlik, oneriShaVar: kimlik != "c_1"))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        try #require(oturum.metinDuzeltilebilir)
        let cumle = try #require(oturum.bolum?.cumleler.first)
        #expect(cumle.id == kimlik)
        #expect(!cumle.oneriUygulanabilir)
        await oturum.oneriUygula(cumle)
        #expect(test.istekler.map(\.metot) == ["GET"])
        #expect(oturum.hata == nil)
    }

    @MainActor @Test(arguments: [202, 409])
    func gecerliOneriTekPostGonderirVeBolumuYenidenOkur(durum: Int) async throws {
        let test = IstemciTestleri()
        let yanit = durum == 202 ? "{}" : #"{"kod":"oneri_degisti","hata":"Sunucu iletisi"}"#
        let api = test.kur([SahteProtokol.json(200, Self.json()),
                            SahteProtokol.json(durum, yanit),
                            SahteProtokol.json(200, Self.json(asama: "dogrulama"))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        let cumle = try #require(oturum.bolum?.cumleler.first)
        await oturum.oneriUygula(cumle)
        let kok = "/api/bolum/s005-ornek"
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        #expect(test.istekler.map { $0.url.path } == [kok, kok + "/oneri/c_1/uygula", kok])
        let post = try #require(test.istekler.first { $0.metot == "POST" })
        #expect(test.metin(post.govde) == #"{"oneri_sha256":"\#(Self.sha)"}"#)
        #expect(post.basliklar["X-Kanal"] == "ornek-pa")
        #expect(oturum.bolum?.asama == "dogrulama")
        #expect(oturum.hata == (durum == 409 ? "Öneri değişti. Uygulamadan önce güncel öneriyi incele." : nil))
    }

    @MainActor @Test func stilAcikOnayIsterVeCiftGonderimTekPostUretir() async throws {
        let test = IstemciTestleri()
        let bolum = SahteProtokol.json(200, Self.json(asama: "stil", durum: "bekliyor", stilOnerileri: Self.stilOnerileri))
        let secim = ##"""
        {"secim":{"id":"plak","ad":"Örnek","lemo_stil":"plak","secen":"kullanici","tarih":"2026-12-04",
                  "palet":{"zemin":"#111111","murekkep":"#eeeeee","vurgu":"#777777"}}}
        """##
        let api = test.kur([bolum, SahteProtokol.json(200, secim), bolum])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        let stil = try #require(oturum.bolum?.stil.oneriler.first)
        #expect(oturum.bolum?.stilOrnekAnahtari(stil) == nil)
        try #require(oturum.stilSecilebilir)
        await oturum.stilOnayiniGonder()
        #expect(test.istekler.map(\.metot) == ["GET"])
        oturum.stilOnayiniAc(stil)
        #expect(oturum.stilOnayi == stil)
        #expect(test.istekler.map(\.metot) == ["GET"])
        async let ilk: Void = oturum.stilOnayiniGonder()
        async let ikinci: Void = oturum.stilOnayiniGonder()
        _ = await (ilk, ikinci)
        #expect(test.istekler.map(\.metot) == ["GET", "POST", "GET"])
        let post = try #require(test.istekler.first { $0.metot == "POST" })
        #expect(post.url.path == "/api/bolum/s005-ornek/stil")
        #expect(test.metin(post.govde) == #"{"id":"plak"}"#)
        #expect(oturum.stilOnayi == nil && !oturum.stilSecilebilir)
    }

    @MainActor @Test(arguments: ["vurus-tik", "onizleme"])
    func yerelListedeOlmayanMedyaIstenmez(anahtar: String) async throws {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(200, Self.json(yerelMedyaVar: false))])
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false, etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        let bolum = try #require(oturum.bolum)
        try #require(bolum.medyaVar(anahtar) && !bolum.yerelMi(anahtar))
        #expect(await oturum.medya(anahtar) == nil)
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    enum OnayKesintisi: CaseIterable, Sendable { case kilit, kanal }

    @MainActor @Test(arguments: ["stil", "ucret", "ses"], OnayKesintisi.allCases)
    func kilitVeyaKanalDegisimiAcikOnayiKapatir(asama: String, kesinti: OnayKesintisi) async throws {
        let test = IstemciTestleri()
        let durum = asama == "stil" ? "bekliyor" : (asama == "ses" ? "hata" : "hazir")
        let api = test.kur([SahteProtokol.json(200, Self.json(asama: asama, durum: durum, stilOnerileri: Self.stilOnerileri))])
        api.seciliKanal = "ornek-pa"
        let nesil = api.secimNesli
        var kilitli = false
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", akisAcik: false,
                                   etkin: { api.secimNesli == nesil }, kilit: { kilitli })
        defer { oturum.durdur() }
        await oturum.baslat()
        let gonder: @MainActor () async -> Void
        switch asama {
        case "stil":
            oturum.stilOnayiniAc(try #require(oturum.bolum?.stil.oneriler.first))
            try #require(oturum.stilOnayi != nil)
            gonder = oturum.stilOnayiniGonder
        case "ses":
            oturum.sesTekrarOnayiniAc()
            try #require(oturum.sesTekrarOnayi != nil)
            gonder = oturum.sesTekrarOnayiniGonder
        default:
            oturum.metinOnayiniAc()
            try #require(oturum.metinOnayi != nil)
            gonder = oturum.metinOnayiniGonder
        }

        // Bölüm ekranı kilit değişiminde onayları kapatır, kanal değişiminde eski oturumu durdurur.
        switch kesinti {
        case .kilit:
            kilitli = true
            await gonder()
            oturum.onaylariKapat()
            kilitli = false
            try #require(oturum.yazilabilir)
        case .kanal:
            api.seciliKanal = "ornek-b"
            await gonder()
            oturum.durdur()
        }
        #expect(oturum.stilOnayi == nil && oturum.metinOnayi == nil && oturum.sesTekrarOnayi == nil)
        await gonder()
        #expect(test.istekler.map(\.metot) == ["GET"])
    }

    @MainActor @Test func dosyasizBolumAcildigindaYalnizOlusturmaIstegiGider() async {
        let test = IstemciTestleri()
        let api = test.kur([SahteProtokol.json(201, #"{"bolum":"s005-ornek"}"#)])
        api.seciliKanal = "ornek-pa"
        let oturum = PAAnaOturumu(api: api, etkin: { true })
        let acilan = await oturum.bolumAc(sarkiAdi: "Örnek", sanatci: "Sanatçı", yil: 1976, dosya: nil)
        #expect(acilan?.kimlik == "s005-ornek" && acilan?.dosyaHatasi == nil)
        #expect(test.istekler.map { $0.url.path } == ["/api/bolum"])
    }

    @MainActor @Test func olayAkisiBolumuYenidenOkurAmaOnayGondermez() async throws {
        let test = IstemciTestleri()
        let kok = "/api/bolum/s005-ornek"
        let olay = #"{"sira":1,"zaman":"2026-12-04T12:00:00Z","tur":"durum","adim":"dogrulama","ileti":"Doğrulama tamamlandı"}"#
        let ayarlar = SahteProtokol.yapilandirma(anahtar: test.anahtar, [], yollaraGore: [
            kok: [SahteProtokol.json(200, Self.json(asama: "dogrulama")), SahteProtokol.json(200, Self.json())],
            kok + "/olaylar": [.sonsuz(durum: 200, basliklar: ["Content-Type": "text/event-stream"],
                                     ilk: Data("id: 1\nevent: olay\ndata: \(olay)\n\n".utf8))],
        ])
        let api = Istemci(taban: IstemciTestleri.taban, yapilandirma: ayarlar)
        api.seciliKanal = "ornek-pa"
        let oturum = PABolumOturumu(api: api, kimlik: "s005-ornek", etkin: { true })
        defer { oturum.durdur() }
        await oturum.baslat()
        try #require(await bekle { oturum.bolum?.asama == "ucret" })
        #expect(oturum.olaylar.map(\.ileti) == ["Doğrulama tamamlandı"])
        #expect(test.istekler.filter { $0.url.path == kok }.count == 2)
        #expect(test.istekler.allSatisfy { $0.metot == "GET" && $0.basliklar["X-Kanal"] == "ornek-pa" })
        #expect(oturum.metinOnayi == nil)
    }
}
