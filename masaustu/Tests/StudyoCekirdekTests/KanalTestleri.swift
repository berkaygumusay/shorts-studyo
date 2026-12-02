import Foundation
import Testing
@testable import StudyoCekirdek

struct KanalTestleri {
    static let katalog = """
    {"varsayilan":"ornek-a","kanallar":[
      {"kimlik":"ornek-a","ad":"Örnek kanal A","kullanici_adi":null,"platformlar":["youtube-shorts"],
       "dil":"en","diller":["en"],"uretim_turu":"kesit","logo":null,"renkler":{}},
      {"kimlik":"ornek-b","ad":"Örnek kanal B","kullanici_adi":"ornek-b","platformlar":["instagram-reels"],
       "dil":"tr","diller":["tr","en"],"uretim_turu":"yeni-tur","logo":"/api/kanal/ornek-b/logo",
       "renkler":{"vurgu":"#AABBCC"},"yeni_alan":{"acik":true}}
    ]}
    """

    @Test(arguments: [
        "/api/oturum", "/api/yetenekler", "/api/kanallar", "/api/kanal/ornek-a/logo", "/api/oncelik",
        "/api/uretim", "/api/ajan/modeller", "/api/muzik", "/api/muzik/al", "/api/youtube", "/api/youtube/bagla",
        "/api/muzik-kitapligi", "/api/youtube-ayar",
    ])
    func ortakUclar(yol: String) {
        #expect(kanaldanBagimsizMi(yol: yol))
    }

    @Test(arguments: [
        "/api/durum", "/api/is/x", "/api/kesif", "/api/galeri", "/api/paket/x", "/api/kuyruk",
        "/api/todolar", "/api/marka", "/api/stiller", "/api/bakim", "/api/is/x/olaylar",
        "/api/kesif/x/olaylar", "/api/kanallar-baska", "/api/uretim-isleri",
    ])
    func kanalUclari(yol: String) {
        #expect(!kanaldanBagimsizMi(yol: yol))
    }

    @Test func kanalListesiAcikTurVeBosAlanlariCozuyor() throws {
        let liste = try StudyoJSON.coz(KanalListesi.self, Data(Self.katalog.utf8))
        #expect(liste.varsayilan == "ornek-a")
        let ilk = try #require(liste.kanallar.first)
        #expect(ilk.logo == nil)
        #expect(ilk.kullaniciAdi == nil)
        let ikinci = try #require(liste.kanallar.last)
        #expect(ikinci.kullaniciAdi == "ornek-b")
        #expect(ikinci.uretimTuru == "yeni-tur")
        #expect(ikinci.renkler == ["vurgu": "#AABBCC"])
        #expect(ikinci.diller == ["tr", "en"])
        #expect(ikinci.logo == "/api/kanal/ornek-b/logo")
    }

    @Test func varsayilanKanalNullCozulur() throws {
        let liste = try StudyoJSON.coz(KanalListesi.self, Data(#"{"varsayilan":null,"kanallar":[]}"#.utf8))
        #expect(liste.varsayilan == nil)
    }

    @Test func durumKanaliEskiGovdedeEksikOlabilir() throws {
        let eski = ornek("durum.json")
        #expect(try StudyoJSON.coz(DurumYaniti.self, eski).kanal == nil)
        let sozluk = try #require(try JSONSerialization.jsonObject(with: eski) as? [String: Any])
        var yeni = sozluk
        yeni["kanal"] = "ornek-b"
        #expect(try StudyoJSON.coz(DurumYaniti.self, JSONSerialization.data(withJSONObject: yeni)).kanal == "ornek-b")
    }

    @Test func secimYalnizKanalIstegineVeAkisaEklenir() async throws {
        let t = IstemciTestleri()
        let i = t.kur([SahteProtokol.json(200, "{}")])
        for secim in [nil, "ornek-b", "-ornek", "Ornek", "ornek\n", "ornek/2", String(repeating: "a", count: 65)] {
            i.seciliKanal = secim
            _ = await i.durum()
            _ = await i.kanallar()
            let beklenen = secim == "ornek-b" ? secim : nil
            let son = Array(t.istekler.suffix(2))
            try #require(son.count == 2)
            #expect(son[0].basliklar["X-Kanal"] == beklenen)
            #expect(son[1].basliklar["X-Kanal"] == nil)
            #expect(i.olayIstegi(yol: .isKaydi("x"), sonra: 2).value(forHTTPHeaderField: "X-Kanal") == beklenen)
            #expect(i.olayIstegi(yol: .kesif("x"), sonra: 0).value(forHTTPHeaderField: "X-Kanal") == beklenen)
        }
    }

    @Test func olayAkisiGercekIstekteKanalBasliginiTasiyor() async throws {
        let t = IstemciTestleri()
        let i = t.kur([.yanit(durum: 200, basliklar: ["Content-Type": "text/event-stream"],
                              govde: Data("event: durum\ndata: {}\n\n".utf8))])
        i.seciliKanal = "ornek-a"
        let kaynak = try #require(i.olayKaynagi(yol: .isKaydi("x")))
        let akis = try await kaynak.ac(sonra: 3)
        for try await _ in akis {}
        let istek = try #require(t.istekler.first)
        #expect(istek.url.path == "/api/is/x/olaylar")
        #expect(istek.url.query == "sonra=3")
        #expect(istek.basliklar["X-Kanal"] == "ornek-a")
    }

    @Test func videoAraligiKanalBasligiIleOkunurVeEskiSecimYenidenKullanilmaz() async throws {
        let t = IstemciTestleri()
        let veri = Data([1, 2])
        let i = await t.oturumlu([.yanit(durum: 206, basliklar: [
            "Content-Range": "bytes 3-4/12", "Content-Type": "video/mp4",
        ], govde: veri)])
        i.seciliKanal = "ornek-a"
        let okuyucu = try #require(i.kanalMedyaOkuyucu())
        let url = i.medyaURL(ad: "x", anahtar: .video)
        let parca = try await okuyucu.parca(url: url, baslangic: 3, son: 4)
        #expect(parca.veri == veri && parca.uzunluk == 12 && parca.mimeTuru == "video/mp4")
        let istek = try #require(t.istekler.last)
        #expect(istek.basliklar["Range"] == "bytes=3-4")
        #expect(istek.basliklar["X-Kanal"] == "ornek-a")
        #expect(istek.basliklar["Cookie"] == "arayuz_oturum=\(IstemciTestleri.cerez)")

        i.seciliKanal = "ornek-b"
        i.seciliKanal = "ornek-a"
        await #expect(throws: CancellationError.self) {
            try await okuyucu.parca(url: url, baslangic: 3, son: 4)
        }
        #expect(t.istekler.count == 2)
    }

    @Test func logoYalnizGuvenliYerelYoldanOkunur() async throws {
        let t = IstemciTestleri()
        let veri = Data("<svg/>".utf8)
        let i = await t.oturumlu([.yanit(durum: 200, basliklar: ["Content-Type": "image/svg+xml"], govde: veri)])
        i.seciliKanal = "ornek-a"
        let yol = "/api/kanal/ornek-b/logo"
        #expect(await i.kanalLogosu(yol: yol).veri == veri)
        for gecersiz in [
            "https://example.invalid/api/kanal/ornek-b/logo", "/api/kanallar/logo", "/api/kanal/b/../logo",
            "/api/kanal/b%2f%2e%2e/logo", "/api/kanal/b/logo?x=1", "/api/kanal/b/logo#x", "/api/kanal/a..b/logo",
        ] {
            #expect(await i.kanalLogosu(yol: gecersiz).veri == nil)
        }
        let istek = try #require(t.istekler.last)
        #expect(t.istekler.count == 2)
        #expect(istek.url.path == yol && istek.basliklar["X-Kanal"] == nil)
        #expect(istek.basliklar["Cookie"] == "arayuz_oturum=\(IstemciTestleri.cerez)")
    }
}

@MainActor
struct KanalSecimiTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()

    func hazirla() throws {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["kanallar"])))
        let liste = try StudyoJSON.coz(KanalListesi.self, Data(KanalTestleri.katalog.utf8))
        api.ekle("kanallar", .tamam(durum: 200, veri: liste))
    }

    func istemci(yetenekVar: Bool, ek: [String: [SahteProtokol.Cevap]] = [:]) -> (Istemci, String) {
        let anahtar = UUID().uuidString
        let ozellikler = yetenekVar ? #"["kanallar"]"# : "[]"
        let cevaplar: [String: [SahteProtokol.Cevap]] = [
            "/api/durum": [SahteProtokol.json(200, String(decoding: ornek("durum.json"), as: UTF8.self))],
            "/api/yetenekler": [SahteProtokol.json(200, #"{"surum":3,"ozellikler":\#(ozellikler)}"#)],
            "/api/kanallar": [SahteProtokol.json(200, KanalTestleri.katalog)],
            "/api/paketler": [SahteProtokol.json(200, #"{"paketler":[]}"#)],
            "/api/turler": [SahteProtokol.json(200, "[]")],
        ]
        let yapilandirma = SahteProtokol.yapilandirma(anahtar: anahtar, [], yollaraGore: cevaplar.merging(ek) { _, yeni in yeni })
        return (Istemci(taban: IstemciTestleri.taban, yapilandirma: yapilandirma), anahtar)
    }

    @Test func listedeOlmayanTercihVarsayilanaDoner() async throws {
        try hazirla()
        let ayarlar = AyarlarModeli(ortam: [:])
        ayarlar.seciliKanal = "eski"
        let m = StudyoModeli(api: api, uyu: saat.uyu, ayarlar: ayarlar)
        m.baslat()
        defer { m.durdur() }
        #expect(await bekle { m.seciliKanal?.kimlik == "ornek-a" })
        #expect(ayarlar.seciliKanal == "ornek-a")
    }

    @Test func yetenekYokkenListeOkunmazVeBaslikGonderilmez() async throws {
        let (i, anahtar) = istemci(yetenekVar: false)
        i.seciliKanal = "ornek-a"
        let ayarlar = AyarlarModeli(ortam: [:])
        ayarlar.seciliKanal = "ornek-b"
        let m = StudyoModeli(api: i, uyu: saat.uyu, ayarlar: ayarlar)
        m.baslat()
        defer { m.durdur() }
        try #require(await bekle { m.yetenekler.surum == 3 })
        m.yenile()
        try #require(await bekle { SahteProtokol.istekler(anahtar).filter { $0.url.path == "/api/durum" }.count == 2 })
        let istekler = SahteProtokol.istekler(anahtar)
        #expect(!istekler.contains { $0.url.path == "/api/kanallar" })
        #expect(istekler.allSatisfy { $0.basliklar["X-Kanal"] == nil })
        #expect(m.seciliKanal == nil && m.kesitAkisi)
        #expect(ayarlar.seciliKanal == "ornek-b")
    }

    @Test func kanalDegisinceRotaVeOkumalarSifirlanir() async throws {
        try hazirla()
        var ilk = durumYaniti()
        ilk.kanal = "ornek-a"
        api.ekle("durum", .tamam(durum: 200, veri: ilk))
        var yeni = durumYaniti(disk: 30)
        yeni.kanal = "ornek-b"
        api.ekle("durum", .tamam(durum: 200, veri: yeni))
        let ayarlar = AyarlarModeli(ortam: [:])
        let m = StudyoModeli(api: api, uyu: saat.uyu, ayarlar: ayarlar)
        m.baslat()
        defer { m.durdur() }
        try #require(await bekle { m.durum?.kanal == "ornek-a" })
        m.rota = .isKaydi("x")
        m.kanalSec("ornek-b")
        #expect(m.rota == .ana)
        #expect(!m.kesitAkisi)
        #expect(ayarlar.seciliKanal == "ornek-b")
        #expect(await bekle { m.durum?.kanal == "ornek-b" && api.cagri("paketler") >= 2 })
        #expect(api.cagri("yetenekler") == 1)
    }

    @Test func animasyonYetenekAnahtariOlmadanAkisAcilmazVeIstekGitmez() async throws {
        let (i, anahtar) = istemci(yetenekVar: true, ek: [
            "/api/kanallar": [SahteProtokol.json(200, KanalTestleri.katalog.replacingOccurrences(of: "yeni-tur", with: "animasyon"))],
            "/api/animasyon/siniflar": [SahteProtokol.json(200, #"{"siniflar":[]}"#)],
        ])
        let ayarlar = AyarlarModeli(ortam: [:])
        ayarlar.seciliKanal = "ornek-b"
        let m = StudyoModeli(api: i, uyu: saat.uyu, ayarlar: ayarlar)
        m.baslat()
        defer { m.durdur() }
        try #require(await bekle { m.animasyonKanali })
        try await Task.sleep(for: .milliseconds(100))
        #expect(!m.animasyonAkisi)
        let animasyonIstekleri = SahteProtokol.istekler(anahtar).filter { $0.url.path.hasPrefix("/api/animasyon") || $0.url.path.hasPrefix("/api/bolum") }
        #expect(animasyonIstekleri.isEmpty)
    }

    @Test func kanalYokSonrasiListeYenidenOkunurVeVarsayilanaDonulur() async throws {
        let (i, anahtar) = istemci(yetenekVar: true, ek: [
            "/api/is/x": [SahteProtokol.json(404, #"{"kod":"kanal_yok","hata":"Kanal bulunamadı"}"#)],
        ])
        let ayarlar = AyarlarModeli(ortam: [:])
        ayarlar.seciliKanal = "ornek-b"
        let m = StudyoModeli(api: i, uyu: saat.uyu, ayarlar: ayarlar)
        m.baslat()
        defer { m.durdur() }
        try #require(await bekle { m.seciliKanal?.kimlik == "ornek-b" })
        _ = await i.isOku(ad: "x")
        #expect(await bekle { m.seciliKanal?.kimlik == "ornek-a" && m.kanalIletisi != nil })
        #expect(m.rota == .ana && ayarlar.seciliKanal == "ornek-a")
        let istekler = SahteProtokol.istekler(anahtar)
        #expect(istekler.filter { $0.url.path == "/api/kanallar" }.count == 2)
        #expect(istekler.first { $0.url.path == "/api/is/x" }?.basliklar["X-Kanal"] == "ornek-b")
        #expect(await bekle {
            SahteProtokol.istekler(anahtar).contains { $0.url.path == "/api/durum" && $0.basliklar["X-Kanal"] == "ornek-a" }
        })
    }

    @Test func uretimTuruCakismasiAnaSayfayaDoner() async throws {
        let (i, _) = istemci(yetenekVar: true, ek: [
            "/api/is/x": [SahteProtokol.json(409, #"{"kod":"uretim_turu","hata":"Üretim türü"}"#)],
        ])
        let m = StudyoModeli(api: i, uyu: saat.uyu)
        m.baslat()
        defer { m.durdur() }
        try #require(await bekle { m.seciliKanal?.kimlik == "ornek-a" })
        m.rota = .isKaydi("x")
        _ = await i.isOku(ad: "x")
        #expect(m.rota == .ana && m.kanalIletisi != nil)
    }
}
