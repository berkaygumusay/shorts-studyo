import Foundation
import Testing
@testable import StudyoCekirdek

extension IstemciTestleri {
    @Test func youtubeUclariSozlesmedekiIstekleriGonderir() async throws {
        let durum = #"{"durum":"yeni_durum","yuzde":null,"hata":null,"yukleme":null,"ek":true}"#
        let i = kur([
            SahteProtokol.json(200, metin(ornek("v3/youtube.json"))),
            SahteProtokol.json(200, #"{"istemci_var":true}"#),
            SahteProtokol.json(200, #"{"yetki_url":"https://accounts.google.com/o/oauth2/v2/auth"}"#),
            SahteProtokol.json(200, #"{"durum":"sonra_eklenen","hata":null,"ek":true}"#),
            SahteProtokol.json(200, #"{"kaldirildi":true}"#),
            SahteProtokol.json(202, durum),
            SahteProtokol.json(200, durum),
            SahteProtokol.json(202, durum)
        ])
        #expect(await i.youtube().veri?.kota.yuklemeMaliyeti == 1600)
        #expect(await i.youtubeIstemciYaz(json: "{}").veri?.istemciVar == true)
        #expect(await i.youtubeBagla().veri?.yetkiURL.hasPrefix("https://accounts.google.com/") == true)
        #expect(await i.youtubeBaglaDurumu().veri?.durum == "sonra_eklenen")
        #expect(await i.youtubeKanalKaldir(kimlik: "UC_a-9", onay: "UC_a-9").veri?.kaldirildi == true)
        guard case .tamam(202, let yanit) = await i.isYukle(ad: "is-9", onay: "is-9", kanalKimligi: "UC_a-9", yeniden: true)
        else { Issue.record("202 bekleniyordu"); return }
        #expect(yanit.durum == "yeni_durum")
        #expect(await i.isYuklemeDurumu(ad: "is-9").veri?.durum == "yeni_durum")
        _ = await i.isYukle(ad: "is-9", onay: "is-9", kanalKimligi: nil, yeniden: nil)
        #expect(istekler.map(\.metot) == ["GET", "POST", "POST", "GET", "POST", "POST", "GET", "POST"])
        #expect(istekler.map { $0.url.path } == [
            "/api/youtube", "/api/youtube/istemci", "/api/youtube/bagla", "/api/youtube/bagla",
            "/api/youtube/kanal/UC_a-9/kaldir", "/api/is/is-9/yukle", "/api/is/is-9/yukleme", "/api/is/is-9/yukle"
        ])
        #expect(istekler.map { metin($0.govde) } == [
            "", #"{"istemci_json":"{}"}"#, "{}", "", #"{"onay":"UC_a-9"}"#,
            #"{"kanal_kimligi":"UC_a-9","onay":"is-9","yeniden":true}"#, "", #"{"onay":"is-9"}"#
        ])
    }

    @Test func youtubeBaglamaIptaliBosNesneGonderir() async {
        let i = kur([SahteProtokol.json(200, #"{"durum":"yok"}"#)])
        i.seciliKanal = "ornek-a"
        #expect(await i.youtubeBaglaIptal().veri?.durum == "yok")
        #expect(istekler.first?.metot == "POST")
        #expect(istekler.first?.url.path == "/api/youtube/bagla/iptal")
        #expect(istekler.first?.basliklar["X-Kanal"] == nil)
        #expect(istekler.first.map { metin($0.govde) } == "{}")
    }

    @MainActor
    @Test(arguments: [200, 404])
    func ayarlardaVazgecYoklamayiDurdururVeSunucuyaGider(http: Int) async throws {
        let i = kur([
            SahteProtokol.json(200, String(decoding: ornek("v3/youtube.json"), as: UTF8.self)),
            SahteProtokol.json(200, #"{"yetki_url":"https://accounts.google.com/o/oauth2/v2/auth"}"#),
            SahteProtokol.json(http, http == 200 ? #"{"durum":"yok"}"# : "{}")
        ])
        let sahte = SahteAPI()
        sahte.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        sahte.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["uygulamadan_yukle"])))
        let saat = SahteSaat()
        let model = StudyoModeli(api: sahte, uyu: saat.uyu)
        model.baslat()
        defer { model.durdur() }
        try #require(await bekle { model.yetenek("uygulamadan_yukle") })
        let oturum = YoutubeAyarOturumu(api: i, model: model)
        oturum.baslat()
        defer { oturum.durdur() }
        try #require(await bekle { oturum.yazabilir })
        oturum.bagla(adresiAc: { _ in true })
        try #require(await bekle { oturum.izinBekleniyor })
        oturum.vazgec()
        #expect(!oturum.izinBekleniyor)
        try #require(await bekle { !oturum.gonderiyor })
        #expect(istekler.map { $0.url.path } == ["/api/youtube", "/api/youtube/bagla", "/api/youtube/bagla/iptal"])
        #expect(oturum.hata == nil)
    }

    @Test func youtubeYollariGuvenilmeyenBilesenleriReddeder() async {
        let i = kur([])
        for parca in ["../bagla", "a/b", "a%2Fb", "a?b", "a#b", " a", "a\n"] {
            _ = await i.youtubeKanalKaldir(kimlik: parca, onay: parca)
            _ = await i.isYukle(ad: parca, onay: parca, kanalKimligi: nil, yeniden: nil)
            _ = await i.isYuklemeDurumu(ad: parca)
        }
        #expect(istekler.isEmpty)
    }

    @Test func youtubeBos202YanitindaIzlemeyeGecer() async {
        let i = kur([.yanit(durum: 202, basliklar: [:], govde: Data())])
        guard case .tamam(202, let yanit) = await i.isYukle(ad: "x", onay: "x", kanalKimligi: nil, yeniden: nil)
        else { Issue.record("202 bekleniyordu"); return }
        #expect(yanit.suruyor)
    }

    @Test func youtubeYuklemeHttpHatasininKodunuKorur() async {
        let i = kur([
            SahteProtokol.json(409, #"{"hata":"Türkçe ileti","kod":"zaten_yuklendi"}"#),
            SahteProtokol.json(400, #"{"hata":"gizli veri içerebilir"}"#)
        ])
        guard case .hata(409, _, let kod) = await i.isYukle(ad: "x", onay: "x", kanalKimligi: nil, yeniden: nil)
        else { Issue.record("409 bekleniyordu"); return }
        #expect(kod == "zaten_yuklendi")
        #expect(await i.youtubeIstemciYaz(json: "{}").hataIletisi == "Geçerli bir Google Cloud masaüstü istemci dosyası seç.")
    }

    @Test func youtubeSirAracisiYokIletisi() async {
        let araciYok = SahteProtokol.json(503, #"{"hata":"ham ileti","kod":"sir_araci_yok"}"#)
        let i = kur([araciYok, araciYok, araciYok,
                     SahteProtokol.json(503, #"{"hata":"ham ileti","kod":"baska_hata"}"#)])
        let ileti = "Sır aracısı yok; Shorts Stüdyo uygulamasından aç."
        #expect(await i.youtube().hataIletisi == ileti)
        #expect(await i.youtubeIstemciYaz(json: "{}").hataIletisi == ileti)
        guard case .hata(503, let yuklemeIletisi, let kod) = await i.isYukle(ad: "x", onay: "x", kanalKimligi: nil, yeniden: nil)
        else { Issue.record("503 bekleniyordu"); return }
        #expect(yuklemeIletisi == ileti && kod == "sir_araci_yok")
        #expect(await i.youtubeIstemciYaz(json: "{}").hataIletisi == "İstemci dosyası kaydedilemedi.")
    }
}

@MainActor
struct YuklemeOturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let aralik = Duration.milliseconds(1500)

    private func oturum(kilitli: @escaping @MainActor () -> Bool = { false }) -> YuklemeOturumu {
        YuklemeOturumu(ad: "x", api: api, yetenekVar: { true }, kilitli: kilitli, uyu: saat.uyu)
    }

    private func durum(_ durum: String) -> YuklemeDurumu { .init(durum: durum) }

    @Test(arguments: ["bitti", "hata"])
    func kabuldenSonraHemenYoklarVeSonDurumdaDurur(son: String) async throws {
        let o = oturum()
        defer { o.durdur() }
        api.ekle("isYuklemeDurumu", .tamam(durum: 200, veri: durum("yok")))
        api.ekle("isYuklemeDurumu", .tamam(durum: 200, veri: durum("yukleniyor")))
        api.ekle("isYuklemeDurumu", .tamam(durum: 200, veri: durum(son)))
        api.ekle("isYukle", .tamam(durum: 202, veri: durum("sirada")))
        o.baslat()
        try #require(await bekle { o.durum?.durum == "yok" })
        o.yukle(onay: "x", kanalKimligi: "UC_a", yeniden: false)
        try #require(await bekle { o.durum?.durum == "yukleniyor" && saat.bekleyen(aralik) == 1 })
        #expect(api.cagri("isYuklemeDurumu") == 2)
        saat.birak(aralik)
        try #require(await bekle { o.durum?.durum == son })
        #expect(saat.kayitSayisi(aralik) == 1)
        #expect(api.cagri("isYuklemeDurumu") == 3)
    }

    @Test func kilitYanlisOnayVeUcustakiIstekYeniGonderimiEngeller() async throws {
        var kilitli = true
        let o = oturum(kilitli: { kilitli })
        let kapi = Kapi()
        defer { o.durdur(); kapi.ac() }
        api.ekle("isYuklemeDurumu", .tamam(durum: 200, veri: durum("yok")))
        api.ekle("isYukle", .tamam(durum: 202, veri: durum("sirada")), kapi: kapi)
        o.baslat()
        try #require(await bekle { o.durum?.durum == "yok" })
        o.yukle(onay: "x", kanalKimligi: "UC_a", yeniden: false)
        kilitli = false
        for onay in ["X", " x", "x ", "x\n", ""] {
            o.yukle(onay: onay, kanalKimligi: "UC_a", yeniden: false)
        }
        await yarat()
        #expect(api.cagri("isYukle") == 0)
        o.yukle(onay: "x", kanalKimligi: "UC_a", yeniden: false)
        o.yukle(onay: "x", kanalKimligi: "UC_a", yeniden: false)
        try #require(await bekle { api.cagri("isYukle") == 1 && o.gonderiyor })
        o.durdur()
        kapi.ac()
        try #require(await bekle { !o.gonderiyor })
        #expect(api.cagri("isYuklemeDurumu") == 1)
    }

    @Test func tekrarYuklemeCakismasiYeniOnayIster() async throws {
        let test = IstemciTestleri()
        let istemci = test.kur([
            SahteProtokol.json(200, #"{"durum":"yok"}"#),
            SahteProtokol.json(409, #"{"hata":"iş daha önce YouTube'a yüklendi","kod":"zaten_yuklendi"}"#)
        ])
        let o = YuklemeOturumu(ad: "x", api: istemci, yetenekVar: { true }, kilitli: { false }, uyu: saat.uyu)
        defer { o.durdur() }
        o.baslat()
        try #require(await bekle { o.durum?.durum == "yok" })
        o.yukle(onay: "x", kanalKimligi: "UC_a", yeniden: false)
        try #require(await bekle { o.yenidenGerekli && !o.gonderiyor })
        o.yukle(onay: "x", kanalKimligi: "UC_a", yeniden: false)
        await yarat()
        #expect(test.istekler.map(\.metot) == ["GET", "POST"])
    }

    @Test func sunucuHatasindaYoklamaDurur() async throws {
        let o = oturum()
        defer { o.durdur() }
        api.ekle("isYuklemeDurumu", .tamam(durum: 200, veri: durum("isleniyor")))
        api.ekle("isYuklemeDurumu", ApiSonuc<YuklemeDurumu>.hata(durum: 404, ileti: "iş bulunamadı"))
        o.baslat()
        try #require(await bekle { saat.bekleyen(aralik) == 1 })
        saat.birak(aralik)
        try #require(await bekle { api.cagri("isYuklemeDurumu") == 2 && o.okumaHatasi != nil })
        try await Task.sleep(for: .milliseconds(50))
        #expect(saat.bekleyen(aralik) == 0)
        #expect(api.cagri("isYuklemeDurumu") == 2)
    }

    @Test func sayfaKapanincaYoklamaDurur() async throws {
        let o = oturum()
        defer { o.durdur() }
        api.ekle("isYuklemeDurumu", .tamam(durum: 200, veri: durum("isleniyor")))
        o.baslat()
        try #require(await bekle { saat.bekleyen(aralik) == 1 })
        o.durdur()
        try #require(await bekle { saat.bekleyen(aralik) == 0 })
        #expect(api.cagri("isYuklemeDurumu") == 1)
    }
}

struct YoutubeSafTestleri {
    @Test func adBoslukKirilmazVeHarfDuyarlidir() {
        #expect(yuklemeOnayiTutar(yazilan: "is-1", ad: "is-1"))
        for yanlis in ["İs-1", "IS-1", " is-1", "is-1 ", "is-1\n"] {
            #expect(!yuklemeOnayiTutar(yazilan: yanlis, ad: "is-1"))
        }
    }

    @Test func adreslerSikiDogrulanir() {
        #expect(studioAdresi(videoId: "aBcd-E_1234")?.absoluteString == "https://studio.youtube.com/video/aBcd-E_1234/edit")
        for kimlik in ["aBcd-E_123", "aBcd-E_12345", "aBcd/E_1234", "aBcd.E_1234", "aBcd-E_1234\n"] {
            #expect(studioAdresi(videoId: kimlik) == nil)
        }
        #expect(yetkiAdresiGuvenli("https://accounts.google.com/o/oauth2/v2/auth?a=1") != nil)
        for adres in ["http://accounts.google.com/a", "https://accounts.google.com", "https://accounts.google.com.evil.invalid/a",
                      "https://accounts.google.com@evil.invalid/a", "https://evil.invalid/https://accounts.google.com/a"] {
            #expect(yetkiAdresiGuvenli(adres) == nil)
        }
    }

    @Test(arguments: [
        ("istemci_yok", "Google Cloud istemci dosyası eksik."),
        ("yetki_gerekli", "Kanalın YouTube izni yenilenmeli."),
        ("kota_doldu", "YouTube kotası doldu. Pasifik saatiyle gece yarısında yenilenir."),
        ("yukleme_siniri", "Kanalın günlük YouTube yükleme sınırı doldu."),
        ("youtube_reddetti", "Sunucu iletisi"),
        ("ag_hatasi", "YouTube bağlantısı tamamlanamadı."),
        ("zaten_yuklendi", "Bu video daha önce yüklendi."),
        ("kayit_yazilamadi", "Video yüklendi, yerel kayıt yazılamadı."),
        ("onay_tutmadi", "Yazılan ad iş adıyla eşleşmiyor."),
        ("yeni_kod", "Sunucu iletisi")
    ])
    func hataMetinleri(kod: String, metin: String) {
        #expect(yuklemeHataMetni(kod: kod, ileti: "Sunucu iletisi") == metin)
    }
}
