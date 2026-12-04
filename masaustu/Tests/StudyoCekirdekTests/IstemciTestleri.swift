import Foundation
import Testing
@testable import StudyoCekirdek

struct IstemciTestleri {
    let anahtar = UUID().uuidString
    var istekler: [SahteProtokol.Kayit] { SahteProtokol.istekler(anahtar) }

    static let taban = URL(string: "http://127.0.0.1:4317")!
    static let cerez = String(repeating: "ab", count: 32)

    func kur(_ cevaplar: [SahteProtokol.Cevap]) -> Istemci {
        Istemci(taban: Self.taban, yapilandirma: SahteProtokol.yapilandirma(anahtar: anahtar, cevaplar))
    }

    func oturumlu(_ cevaplar: [SahteProtokol.Cevap]) async -> Istemci {
        let i = kur([SahteProtokol.json(200, #"{"oturum":true}"#, basliklar: ["Set-Cookie": "arayuz_oturum=\(Self.cerez); HttpOnly; SameSite=Strict; Path=/"])] + cevaplar)
        _ = await i.oturumAc(belirtec: "bel")
        return i
    }

    func metin(_ d: Data) -> String { String(decoding: d, as: UTF8.self) }

    @Test func dinamikMedyaAnahtariGecerliMi() {
        let tablo: [(String, Bool)] = [
            ("son-kare", true), ("0", true), (String(repeating: "a", count: 40), true),
            ("Son-kare", false), ("..", false), ("a/b", false), ("a%2Fb", false), ("", false),
            (String(repeating: "a", count: 41), false), ("son-kare\n", false),
        ]
        for (anahtar, beklenen) in tablo {
            #expect(medyaAnahtariGecerli(anahtar) == beklenen, "\(anahtar.debugDescription)")
        }
    }

    @Test func dinamikIsMedyasiYoluVeCerezi() async throws {
        let baytlar = Data([0xFF, 0xD8, 0xFF])
        let istemci = await oturumlu([.yanit(durum: 200, basliklar: ["Content-Type": "image/jpeg"], govde: baytlar)])
        #expect(await istemci.isMedyasi(ad: "is-1", anahtar: "son-kare").veri == baytlar)
        #expect(await istemci.isMedyasi(ad: "is-1", anahtar: "a%2Fb").veri == nil)
        #expect(await istemci.isMedyasi(ad: "../is-1", anahtar: "son-kare").veri == nil)
        #expect(istekler.count == 2)
        let istek = try #require(istekler.last)
        #expect(istek.metot == "GET")
        #expect(istek.url.absoluteString == Self.taban.absoluteString + "/api/is/is-1/medya/son-kare")
        #expect(istek.basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
    }

    @Test func oyunKucukResmiYerelAdresiVeOturumCereziniKullanir() async throws {
        let baytlar = Data([0xFF, 0xD8, 0xFF])
        let istemci = await oturumlu([.yanit(durum: 200, basliklar: ["Content-Type": "image/jpeg"], govde: baytlar)])
        let yol = "/api/oyun/A%2FB%20C/kucuk-resim"
        let sonuc = await istemci.oyunKucukResmi(yol: yol)
        #expect(sonuc.veri == baytlar)
        for gecersiz in ["https://example.invalid/api/oyun/x", "/api/oyun/%GG/kucuk-resim", "/api/oyun/../durum", "/api/oyun/x%2F..%2Fy/kucuk-resim", "/api/oyun/x%5C..%5Cy/kucuk-resim"] {
            let reddedilen = await istemci.oyunKucukResmi(yol: gecersiz)
            #expect(reddedilen.veri == nil)
        }
        #expect(istekler.count == 2)
        let istek = try #require(istekler.last)
        #expect(istek.metot == "GET")
        #expect(istek.url.absoluteString == Self.taban.absoluteString + yol)
        #expect(istek.basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
    }

    @Test func post_basliklari() async throws {
        let i = kur([SahteProtokol.json(202, String(decoding: ornek("is-bitti.json"), as: UTF8.self).replacingOccurrences(of: "\n", with: " ").extractKayit())])
        let s = await i.metinOnayla(ad: "x-1", metin: "m", taslakSha: "s", uyarilariKabul: false)
        #expect(s.veri != nil)
        let r = try #require(istekler.first)
        #expect(r.metot == "POST")
        #expect(r.url.path == "/api/is/x-1/metin-onayla")
        #expect(r.basliklar["X-Arayuz"] == "1")
        #expect(r.basliklar["Content-Type"] == "application/json")
        #expect(metin(r.govde) == #"{"metin":"m","taslak_sha":"s"}"#)
        #expect(r.zamanAsimi == 10)

        _ = await i.metinOnayla(ad: "x-1", metin: "m", taslakSha: "s", uyarilariKabul: true)
        #expect(metin(istekler[1].govde) == #"{"metin":"m","taslak_sha":"s","uyarilari_kabul":true}"#)
    }

    @Test func bos_post_govdesi() async throws {
        let i = kur([SahteProtokol.json(200, "{}")])
        _ = await i.durdur(ad: "x-1")
        let r = try #require(istekler.first)
        #expect(r.url.path == "/api/is/x-1/durdur")
        #expect(metin(r.govde) == "{}")
        #expect(r.basliklar["X-Arayuz"] == "1")
        #expect(r.basliklar["Content-Type"] == "application/json")
    }

    @Test func kanit_defteri_salt_okuma_ucu() async throws {
        let istemci = kur([SahteProtokol.json(200, #"{"iddialar":[],"cumleler":["İlk."]}"#)])
        let sonuc = await istemci.kanitDefteri(ad: "x-1")
        #expect(sonuc.veri?.cumleler == ["İlk."])
        let istek = try #require(istekler.first)
        #expect(istek.metot == "GET" && istek.url.path == "/api/is/x-1/kanit" && istek.govde.isEmpty)
    }

    @Test func yayinYazmalariSozlesmedekiYolVeGovdeyiKullanir() async throws {
        let istemci = kur([
            SahteProtokol.json(200, "{\"baslik\":\"Yeni\",\"aciklama\":\"Açıklama\",\"hashtag\":[\"#RDR2\"],\"kapak\":2}", basliklar: [:]),
            .yanit(durum: 202, basliklar: [:], govde: Data())
        ])
        let secim = await istemci.yayinSecim(ad: "x-1", govde: .init(baslik: "Yeni", hashtag: ["#RDR2"], kapak: 2))
        let oneri = await istemci.yayinOner(ad: "x-1")
        #expect(secim.veri?.baslik == "Yeni" && secim.veri?.kapak == 2)
        guard case .tamam(202, _) = oneri else { Issue.record("202 bekleniyordu"); return }
        try #require(istekler.count == 2)
        #expect(istekler.map(\.metot) == ["POST", "POST"])
        #expect(istekler.map { $0.url.path } == ["/api/is/x-1/yayin/secim", "/api/is/x-1/yayin/oner"])
        #expect(metin(istekler[0].govde) == "{\"baslik\":\"Yeni\",\"hashtag\":[\"#RDR2\"],\"kapak\":2}")
        #expect(metin(istekler[1].govde) == "{}")
    }

    @Test func get_istegi_basliksiz_govdesiz() async throws {
        let i = kur([SahteProtokol.json(200, String(decoding: ornek("turler.json"), as: UTF8.self))])
        let s = await i.turler()
        #expect(s.veri?.count == 2)
        let r = try #require(istekler.first)
        #expect(r.metot == "GET")
        #expect(r.basliklar["X-Arayuz"] == nil)
        #expect(r.govde.isEmpty)
        #expect(r.zamanAsimi == 10)
    }

    @Test func oturum_cerezi_bellekte() async throws {
        let i = kur([
            SahteProtokol.json(200, #"{"oturum":true}"#, basliklar: ["Set-Cookie": "arayuz_oturum=\(Self.cerez); HttpOnly; SameSite=Strict; Path=/"]),
            SahteProtokol.json(200, String(decoding: ornek("durum.json"), as: UTF8.self)),
        ])
        let o = await i.oturumAc(belirtec: "gizli-belirtec")
        #expect(o.veri != nil)
        let d = await i.durum()
        #expect(d.veri?.kesifler.count == 1)
        let ist = istekler
        #expect(metin(ist[0].govde) == #"{"belirtec":"gizli-belirtec"}"#)
        #expect(ist[0].url.path == "/api/oturum")
        #expect(ist[0].basliklar["Cookie"] == nil)
        #expect(ist[1].basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
        let paylasilan = HTTPCookieStorage.shared.cookies ?? []
        #expect(!paylasilan.contains { $0.domain.contains("127.0.0.1") || $0.name == "arayuz_oturum" })
        let c = try #require(i.medyaCerezi())
        #expect(c.name == "arayuz_oturum" && c.value == Self.cerez && c.domain == "127.0.0.1" && c.path == "/")
        #expect(!(HTTPCookieStorage.shared.cookies ?? []).contains { $0.name == "arayuz_oturum" })
    }

    @Test func oturum_oncesi_cerez_yok() {
        let i = kur([])
        #expect(i.medyaCerezi() == nil)
    }

    @Test func cerezsiz_oturum_yaniti_basari_degil() async {
        let i = kur([SahteProtokol.json(200, #"{"oturum":true}"#)])
        let o = await i.oturumAc(belirtec: "b")
        #expect(o.hataIletisi == Istemci.COZULEMEDI)
        #expect(i.medyaCerezi() == nil)
    }

    @Test func oturum_403_cerez_kaydetmez() async {
        let i = kur([SahteProtokol.json(403, #"{"hata":"geçersiz ya da kullanılmış belirteç"}"#, basliklar: ["Set-Cookie": "arayuz_oturum=\(Self.cerez); Path=/"])])
        let o = await i.oturumAc(belirtec: "b")
        #expect(o.hataIletisi == "geçersiz ya da kullanılmış belirteç")
        #expect(i.medyaCerezi() == nil)
    }

    @Test func hata_govdesi_gorunur() async {
        let i = kur([SahteProtokol.json(423, String(decoding: ornek("hata-423.json"), as: UTF8.self))])
        let s = await i.durum()
        guard case .hata(let d, let m) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 423)
        #expect(m == "sunucu kilitli: korunan dosyalar değişti; kanallar/easter-egg-lab/isler/.arayuz.kilitli dosyasını incele, sil, sonra aç")
    }

    @Test func json_olmayan_hata() async {
        let i = kur([.yanit(durum: 500, basliklar: ["Content-Type": "text/plain"], govde: Data("Internal Server Error".utf8))])
        let s = await i.durum()
        #expect(s.hataIletisi == "sunucu hatası (500)")
        guard case .hata(let d, _) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 500)
    }

    @Test func ag_hatasi() async {
        let i = kur([.hata(.cannotConnectToHost)])
        let s = await i.durum()
        guard case .hata(let d, let m) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 0)
        #expect(m == Istemci.ULASILAMIYOR)
        #expect(Istemci.ULASILAMIYOR == "sunucuya ulaşılamıyor")
    }

    @Test func oturum_gerekli_403() async {
        let i = kur([SahteProtokol.json(403, #"{"hata":"oturum gerekli"}"#), SahteProtokol.json(403, #"{"hata":"geçersiz Host"}"#)])
        let a = await i.durum()
        guard case .hata(let d, let m) = a else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 403)
        #expect(m == Istemci.OTURUM_YOK)
        #expect(Istemci.OTURUM_YOK == "oturum yok: uygulamayı kapatıp yeniden aç")
        let b = await i.durum()
        #expect(b.hataIletisi == "geçersiz Host")
    }

    @Test func cozulemeyen_2xx_basari_degil() async {
        let i = kur([SahteProtokol.json(200, #"{"x":1}"#)])
        let s = await i.durum()
        guard case .hata(let d, let m) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 200)
        #expect(m == Istemci.COZULEMEDI)
        #expect(Istemci.COZULEMEDI == "sunucu yanıtı çözülemedi")
        #expect(s.veri == nil)
    }

    @Test func gecersiz_ad_istek_atmaz() async {
        let i = kur([SahteProtokol.json(200, "{}")])
        for kotu in ["../x", "", "A", "-x", "x/y", "x y", String(repeating: "a", count: 65), "x?y=1", "é"] {
            let s = await i.isOku(ad: kotu)
            guard case .hata(let d, let m) = s else { Issue.record("hata bekleniyordu: \(kotu)"); continue }
            #expect(d == 400)
            #expect(m == Istemci.GECERSIZ_AD)
        }
        _ = await i.kesifOku(kimlik: "../x")
        _ = await i.durdur(ad: "x/../y")
        _ = await i.medya(ad: "../x", anahtar: .video)
        #expect(istekler.isEmpty)
        #expect(Istemci.GECERSIZ_AD == "geçersiz ad")
    }

    @Test func gecerli_ad_sinirlari() async {
        let i = kur([SahteProtokol.json(404, #"{"hata":"yok"}"#)])
        _ = await i.isOku(ad: "a")
        _ = await i.isOku(ad: "0-a")
        _ = await i.isOku(ad: String(repeating: "a", count: 64))
        #expect(istekler.count == 3)
    }

    @Test func uretim_taslagi_salt_okunur() async throws {
        let istemci = kur([SahteProtokol.json(200, #"{"durum":"hazir","uretim":"2026-11-25T18:00:00Z","cekimler_sha":"abc"}"#)])
        let sonuc = await istemci.taslakOnizlemeDurumu(ad: "x-1")
        #expect(sonuc.veri?.durum == "hazir" && sonuc.veri?.cekimlerSha == "abc")
        let istek = try #require(istekler.first)
        #expect(istek.metot == "GET" && istek.url.path == "/api/is/x-1/taslak" && istek.govde.isEmpty)
        #expect(istemci.taslakVideoURL(ad: "x-1")?.path == "/api/is/x-1/medya/taslak")
        _ = await istemci.taslakOnizlemeDurumu(ad: "../x")
        #expect(istekler.count == 1)
    }

    @Test func v3_okuma_uclari() async {
        let istemci = kur([
            SahteProtokol.json(200, metin(ornek("v3/is-sureler.json"))),
            SahteProtokol.json(200, metin(ornek("v3/kontrol.json"))),
            SahteProtokol.json(200, metin(ornek("v3/kontrol.json"))),
            SahteProtokol.json(200, metin(ornek("v3/cekimler.json"))),
        ])
        let sureler = await istemci.isSureleri(ad: "x-1")
        let isRaporu = await istemci.kontrolRaporu(kaynak: .isKaydi("x-1"))
        let paketRaporu = await istemci.kontrolRaporu(kaynak: .paket("2026-11-25-x-1"))
        let cekimler = await istemci.cekimler(ad: "x-1")
        #expect(sureler.veri?.toplamMs == 31_600)
        #expect(isRaporu.veri?.varMi == true && paketRaporu.veri?.varMi == true)
        #expect(cekimler.veri?.cekimler.count == 1)
        let kayitlar = istekler
        #expect(kayitlar.map { $0.url.path } == [
            "/api/is/x-1/sureler", "/api/is/x-1/kontrol", "/api/paket/2026-11-25-x-1/kontrol", "/api/is/x-1/cekimler",
        ])
        #expect(kayitlar.allSatisfy { $0.metot == "GET" && $0.govde.isEmpty })
    }

    @Test func b4_okuma_uclari() async {
        let i = kur([
            SahteProtokol.json(200, metin(ornek("v3/yayin.json"))),
            SahteProtokol.json(200, metin(ornek("v3/todolar.json"))),
            SahteProtokol.json(200, metin(ornek("v3/kuyruk.json"))),
            SahteProtokol.json(200, metin(ornek("v3/varyantlar.json"))),
        ])
        let yayin = await i.yayinPaketi(ad: "x-1")
        let todolar = await i.todolar()
        let kuyruk = await i.kuyruk()
        let varyantlar = await i.varyantlar(ad: "x-1")
        #expect(yayin.veri?.basliklar.count == 3)
        #expect(todolar.veri?.ogeler.count == 1)
        #expect(kuyruk.veri?.calisan != nil)
        #expect(varyantlar.veri?.ogeler.count == 1)
        #expect(istekler.map { $0.url.path } == ["/api/is/x-1/yayin", "/api/todolar", "/api/kuyruk", "/api/is/x-1/varyantlar"])
        #expect(istekler.allSatisfy { $0.metot == "GET" && $0.govde.isEmpty && $0.basliklar["X-Arayuz"] == nil })
    }

    @Test func b4_post_yollari_ve_govdeleri() async {
        let todo = SahteProtokol.json(200, metin(ornek("v3/todolar.json")))
        let i = kur([
            todo, todo, todo, todo,
            SahteProtokol.json(200, metin(ornek("v3/kuyruk.json"))),
            SahteProtokol.json(202, metin(ornek("v3/varyantlar.json"))),
            SahteProtokol.json(202, metin(ornek("is-bitti.json")).replacingOccurrences(of: "\n", with: " ").extractKayit()),
        ])
        let kanca = "  There's a strange cabin.\nListen to this.  "
        let ekle = await i.todoEkle(metin: "Not", is: nil)
        let iseEkle = await i.todoEkle(metin: "Not", is: "x-1")
        let guncelle = await i.todoGuncelle(kimlik: "t-ornek00001", metin: nil, bitti: false, sira: 0)
        let sil = await i.todoSil(kimlik: "t-ornek00001")
        let sirala = await i.kuyrukSirala(etiketler: ["kesif:k-1", "is:x-1"])
        let varyant = await i.varyantUret(ad: "x-1", kanca: kanca)
        let cekim = await i.cekimYeniden(ad: "x-1", sira: 2, not: "Yeni kadraj")
        #expect(ekle.veri != nil && iseEkle.veri != nil && guncelle.veri != nil && sil.veri != nil)
        #expect(sirala.veri != nil && varyant.veri != nil && cekim.veri != nil)

        let kayitlar = istekler
        #expect(kayitlar.map { $0.url.path } == [
            "/api/todolar", "/api/todolar", "/api/todolar/t-ornek00001", "/api/todolar/t-ornek00001/sil",
            "/api/kuyruk/sirala", "/api/is/x-1/varyant", "/api/is/x-1/cekim/2/yeniden",
        ])
        #expect(kayitlar.allSatisfy { $0.metot == "POST" && $0.basliklar["X-Arayuz"] == "1" })
        #expect(kayitlar.map { metin($0.govde) } == [
            #"{"metin":"Not"}"#, #"{"is":"x-1","metin":"Not"}"#, #"{"bitti":false,"sira":0}"#, "{}",
            #"{"etiketler":["kesif:k-1","is:x-1"]}"#,
            #"{"kanca":"  There's a strange cabin.\nListen to this.  ","ucretli_onay":true}"#,
            #"{"not":"Yeni kadraj"}"#,
        ])
    }

    @Test func b4_degisim_durumu_uclari() async {
        let i: any StudyoAPI = kur([
            SahteProtokol.json(200, metin(ornek("v3/muzik-degisim.json"))),
            SahteProtokol.json(200, metin(ornek("v3/cekim-yeniden.json"))),
        ])
        let muzik = await i.muzikDegisimi(ad: "x-1")
        let cekim = await i.cekimYenidenDurumu(ad: "x-1")
        #expect(muzik.veri?.durum == "bitti" && cekim.veri?.durum == "yok")
        #expect(istekler.map { $0.url.path } == ["/api/is/x-1/muzik-degisim", "/api/is/x-1/cekim-yeniden"])
        #expect(istekler.allSatisfy { $0.metot == "GET" && $0.govde.isEmpty })
    }

    @Test(arguments: [("kaynak_yok", "Ham kaynak videolar silindi; varyant üretilemez"),
                      ("kullanimda", "Bu işte başka bir değişiklik sürüyor"),
                      ("sinir", "En çok 3 varyant üretilebilir")])
    func varyant_cakisma_kodlari(ornek: (kod: String, ileti: String)) async {
        let (kod, ileti) = ornek
        let i = kur([SahteProtokol.json(409, #"{"hata":"çakışma","kod":"\#(kod)"}"#)])
        #expect(await i.varyantUret(ad: "x-1", kanca: "Kanca").hataIletisi == ileti)
    }

    @Test func varyant_ucretli_onay_hatasi_sunucu_iletisini_korur() async {
        let i = kur([SahteProtokol.json(422, #"{"hata":"ücretli seslendirme onayı gerekli","kod":"ucretli_onay_gerekli"}"#)])
        let sonuc = await i.varyantUret(ad: "x-1", kanca: "Kanca")
        if case .hata(let durum, let ileti) = sonuc {
            #expect(durum == 422 && ileti == "ücretli seslendirme onayı gerekli")
        } else {
            Issue.record("422 yanıtı bekleniyordu")
        }
    }

    @Test func durdur_yaniti_duz_kaydi_ve_iki_uyari_bicimini_okur() async throws {
        let kayit = metin(ornek("is-bitti.json")).extractKayit()
        let uyari = "çalışan varyant durdurulmadı; ücretli seslendirme başlamış olabilir"
        let i = kur([
            SahteProtokol.json(200, kayit),
            SahteProtokol.json(200, String(kayit.dropLast()) + #","uyari":"\#(uyari)"}"#),
            SahteProtokol.json(409, #"{"hata":"\#(uyari)","kod":"varyant_calisiyor"}"#),
            SahteProtokol.json(409, #"{"hata":"durdurulacak çalışan ya da bekleyen bir iş yok"}"#),
        ])
        #expect(await i.durdur(ad: "x-1").veri?.asama == .bitti)
        let beklenenKayit = try StudyoJSON.coz(IsKaydi.self, Data(kayit.utf8))
        #expect(await i.durdurSonucu(ad: "x-1") == .tamam(durum: 200, kayit: beklenenKayit, uyari: uyari))
        #expect(await i.durdurSonucu(ad: "x-1") == .varyantCalisiyor(uyari))
        #expect(await i.durdurSonucu(ad: "x-1") == .hata(durum: 409, ileti: "durdurulacak çalışan ya da bekleyen bir iş yok"))
        #expect(istekler.count == 4)
    }

    @Test func cekim_yeniden_gecersiz_sira_ve_notu_gondermez() async {
        let i = kur([])
        #expect(await i.cekimYeniden(ad: "x-1", sira: -1, not: "").veri == nil)
        #expect(await i.cekimYeniden(ad: "x-1", sira: 0, not: String(repeating: "😀", count: 251)).veri == nil)
        #expect(await i.cekimYeniden(ad: "x-1", sira: 0, not: "Çekim\nnotu").veri == nil)
        #expect(istekler.isEmpty)
    }

    @Test func b4_gecersiz_parametrelerle_istek_atmaz() async {
        let i = kur([])
        let yayin = await i.yayinPaketi(ad: "../x")
        let varyantlar = await i.varyantlar(ad: "../x")
        let varyant = await i.varyantUret(ad: "../x", kanca: "Kanca")
        let sil = await i.todoSil(kimlik: "../x")
        let guncelle = await i.todoGuncelle(kimlik: "t/x", metin: "Not", bitti: nil, sira: nil)
        let kisaTodo = await i.todoSil(kimlik: "t-kisa")
        let uzunTodo = await i.todoGuncelle(kimlik: "t-ornek000001", metin: nil, bitti: nil, sira: 0)
        #expect(yayin.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(varyantlar.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(varyant.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(sil.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(guncelle.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(kisaTodo.hataIletisi == Istemci.GECERSIZ_AD && uzunTodo.hataIletisi == Istemci.GECERSIZ_AD)
        let uzun = await i.cekimYeniden(ad: "x-1", sira: 0, not: String(repeating: "a", count: 501))
        guard case .hata(400, _) = uzun else { Issue.record("Yerel doğrulama bekleniyordu"); return }
        #expect(istekler.isEmpty)
    }

    @Test func b4_medya_yollari_ve_ad_dogrulamasi() {
        let i: any StudyoAPI = kur([])
        #expect(i.kapakURL(ad: "x-1").path == "/api/is/x-1/medya/kapak")
        #expect(i.kapakURL(ad: "../x").path == "/api/is/_gecersiz/medya/kapak")
        #expect(i.kapakAdayiURL(ad: "x-1", n: 1).path == "/api/is/x-1/medya/kapak-1")
        #expect(i.kapakAdayiURL(ad: "x-1", n: 7).path == "/api/is/x-1/medya/_gecersiz")
        #expect(i.varyantVideoURL(ad: "x-1", kimlik: "v-1").path == "/api/is/x-1/varyant/v-1/medya/video")
        #expect(i.varyantVideoURL(ad: "../x", kimlik: "../y").path == "/api/is/_gecersiz/varyant/_gecersiz/medya/video")
        #expect(i.varyantVideoURL(ad: "x-1", kimlik: "v-4").path == "/api/is/x-1/varyant/_gecersiz/medya/video")
    }

    @Test func kapak_adayi_mevcut_medya_yoluyla_okunur() async {
        let jpeg = Data([0xFF, 0xD8, 0xFF])
        let i = kur([
            .yanit(durum: 200, basliklar: ["Content-Type": "image/jpeg"], govde: jpeg),
            .yanit(durum: 200, basliklar: ["Content-Type": "image/jpeg"], govde: Data("bozuk".utf8)),
        ])
        let gecersiz = await i.kapakAdayi(ad: "x-1", n: 7)
        #expect(gecersiz.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(istekler.isEmpty)
        let kapak = await i.kapakAdayi(ad: "x-1", n: 1)
        let bozuk = await i.kapakAdayi(ad: "x-1", n: 2)
        #expect(kapak.veri == jpeg && bozuk.hataIletisi == GORSEL_YUKLENEMEDI)
        #expect(istekler.map { $0.url.path } == ["/api/is/x-1/medya/kapak-1", "/api/is/x-1/medya/kapak-2"])
    }

    @Test func b4_cakisma_kodlari() async {
        let i = kur([
            SahteProtokol.json(409, #"{"hata":"sınır","kod":"sinir"}"#),
            SahteProtokol.json(409, #"{"hata":"kaynak yok","kod":"kaynak_yok"}"#),
            SahteProtokol.json(409, #"{"hata":"iş bitmedi","kod":"is_bitmedi"}"#),
            SahteProtokol.json(409, #"{"hata":"sunucu iletisi","kod":"kullanimda"}"#),
            SahteProtokol.json(409, #"{"hata":"sunucu iletisi","kod":"kullanimda"}"#),
        ])
        let sinir = await i.todoEkle(metin: "Not", is: nil)
        let kaynakYok = await i.cekimYeniden(ad: "x-1", sira: 0, not: "")
        let isBitmedi = await i.cekimYeniden(ad: "x-1", sira: 0, not: "")
        let cekimKullanimda = await i.cekimYeniden(ad: "x-1", sira: 0, not: "")
        let muzikKullanimda = await i.isMuzigiSec(ad: "x-1", muzik: nil, db: nil, ofset: nil)
        #expect(sinir.hataIletisi == "En çok 500 yapılacak tutulabilir")
        #expect(kaynakYok.hataIletisi == "Ham kaynak videolar silindi; bu çekim yeniden üretilemez")
        #expect(isBitmedi.hataIletisi == "iş bitmedi")
        #expect(cekimKullanimda.hataIletisi == "Bu işte başka bir değişiklik sürüyor")
        #expect(muzikKullanimda.hataIletisi == "Bu işte başka bir değişiklik sürüyor")
    }

    @Test func kitaplik_okuma_uclari() async {
        let istemci = kur([
            SahteProtokol.json(200, metin(ornek("v3/stiller.json"))),
            SahteProtokol.json(200, metin(ornek("v3/marka.json"))),
            SahteProtokol.json(200, metin(ornek("v3/muzik.json"))),
        ])
        let stiller = await istemci.stiller()
        let marka = await istemci.marka()
        let muzik = await istemci.muzikKitapligi()
        #expect(stiller.veri?.ogeler.first?.kimlik == "klasik")
        #expect(marka.veri?.stil == "klasik")
        #expect(muzik.veri?.ogeler.first?.kimlik == "m-ornek00001")

        let kayitlar = istekler
        #expect(kayitlar.map { $0.url.path } == ["/api/stiller", "/api/marka", "/api/muzik"])
        #expect(kayitlar.allSatisfy { $0.metot == "GET" && $0.govde.isEmpty })
    }

    @Test func muzik_medya_url_kimligi_dogrular() {
        let istemci = kur([])
        #expect(istemci.muzikMedyaURL(kimlik: "m-ornek00001").absoluteString ==
                "http://127.0.0.1:4317/api/muzik/m-ornek00001/medya")
        for kimlik in ["../x", "", "A", "-x", "x?y", "ornek00001", "m-kisa", "m-ornek000001",
                       "m-Ornek00001", "m-ornek00001\n", String(repeating: "a", count: 65)] {
            let url = istemci.muzikMedyaURL(kimlik: kimlik)
            #expect(url.absoluteString == "http://127.0.0.1:4317/api/muzik/_gecersiz/medya")
        }
        #expect(istekler.isEmpty)
    }

    @Test func marka_kismi_govde_ve_acilis_null() async {
        let i = kur([SahteProtokol.json(200, metin(ornek("v3/marka.json")))])
        let yanit = await i.markaKaydet(MarkaGovdesi(vurgu: "#112233", acilis: .dokunma))
        #expect(yanit.veri?.stil == "klasik")
        _ = await i.markaKaydet(MarkaGovdesi(acilis: .bos))
        _ = await i.markaKaydet(MarkaGovdesi(stil: "klasik", acilis: .deger("soru-karti"), not: ""))

        let kayitlar = istekler
        #expect(kayitlar.map { $0.url.path } == ["/api/marka", "/api/marka", "/api/marka"])
        #expect(kayitlar.allSatisfy {
            $0.metot == "POST" && $0.basliklar["X-Arayuz"] == "1" && $0.basliklar["Content-Type"] == "application/json"
        })
        #expect(kayitlar.map { metin($0.govde) } == [
            ##"{"vurgu":"#112233"}"##,
            #"{"acilis":null}"#,
            #"{"acilis":"soru-karti","not":"","stil":"klasik"}"#,
        ])
    }

    @Test func marka_sfx_null_kimlik_ve_db_gonderir() async {
        let i = kur([SahteProtokol.json(200, metin(ornek("v3/marka.json")))])
        let yanit = await i.markaKaydet(MarkaGovdesi(sfx: MarkaSfx(kimlik: nil, db: -18)))
        #expect(yanit.veri?.sfx == MarkaSfx(kimlik: nil, db: -18))
        #expect(istekler.map { metin($0.govde) } == [#"{"sfx":{"db":-18,"kimlik":null}}"#])
    }

    @Test func is_stili_istege_bagli_sfx_gonderir() async {
        let kayit = SahteProtokol.json(200, metin(ornek("is-bitti.json")).extractKayit())
        let api: any StudyoAPI = kur([kayit, kayit, kayit, kayit])
        _ = await api.isStiliSec(ad: "x-1", stil: nil, sfx: nil)
        _ = await api.isStiliSec(ad: "x-1", stil: nil, sfx: IsSfxSecimi(kimlik: nil))
        _ = await api.isStiliSec(ad: "x-1", stil: "klasik", sfx: IsSfxSecimi(kimlik: "m-ornek00002"))
        _ = await api.isStiliSec(ad: "x-1", stil: "klasik", sfx: IsSfxSecimi(kimlik: "m-ornek00002", db: -18))
        #expect(istekler.allSatisfy { $0.metot == "POST" && $0.url.path == "/api/is/x-1/stil" })
        #expect(istekler.map { metin($0.govde) } == [
            #"{"stil":null}"#,
            #"{"sfx":{"kimlik":null},"stil":null}"#,
            #"{"sfx":{"kimlik":"m-ornek00002"},"stil":"klasik"}"#,
            #"{"sfx":{"db":-18,"kimlik":"m-ornek00002"},"stil":"klasik"}"#,
        ])
    }

    @Test func ayarlar_uclari_yol_yontem_ve_govdeyi_kullanir() async throws {
        let api: any StudyoAPI = kur([
            SahteProtokol.json(200, #"{"kip":"normal","aciklama":"İlk açıklama."}"#),
            SahteProtokol.json(200, #"{"kip":"sessiz","aciklama":"Yeni açıklama."}"#),
            SahteProtokol.json(200, #"{"ayni_konu_en_cok":1}"#),
            SahteProtokol.json(200, #"{"ayni_konu_en_cok":3}"#),
        ])
        let oncelik = await api.oncelik()
        let sessiz = await api.oncelikAyarla(kip: "sessiz")
        let uretim = await api.uretimAyari()
        let coklu = await api.uretimAyarla(ayniKonuEnCok: 3)
        #expect(oncelik.veri == OncelikDurumu(kip: "normal", aciklama: "İlk açıklama."))
        #expect(sessiz.veri == OncelikDurumu(kip: "sessiz", aciklama: "Yeni açıklama."))
        #expect(uretim.veri?.ayniKonuEnCok == 1)
        #expect(coklu.veri?.ayniKonuEnCok == 3)

        try #require(istekler.count == 4)
        #expect(istekler.map(\.metot) == ["GET", "POST", "GET", "POST"])
        #expect(istekler.map { $0.url.path } == ["/api/oncelik", "/api/oncelik", "/api/uretim", "/api/uretim"])
        #expect(istekler.map { metin($0.govde) } == ["", #"{"kip":"sessiz"}"#, "", #"{"ayni_konu_en_cok":3}"#])
    }

    @Test func paralel_ayari_yalniz_kendi_alanini_yazar() async {
        let api: any StudyoAPI = kur([
            SahteProtokol.json(200, #"{"ayni_konu_en_cok":2}"#),
            SahteProtokol.json(200, #"{"ayni_konu_en_cok":2,"paralel":true}"#),
            SahteProtokol.json(200, #"{"ayni_konu_en_cok":2,"paralel":false}"#),
        ])
        let eski = await api.uretimAyari()
        let acik = await api.uretimAyarla(paralel: true)
        let kapali = await api.uretimAyarla(paralel: false)
        #expect(eski.veri?.paralel == nil)
        #expect(acik.veri == UretimAyari(ayniKonuEnCok: 2, paralel: true))
        #expect(kapali.veri?.paralel == false)
        #expect(istekler.map { metin($0.govde) } == ["", #"{"paralel":true}"#, #"{"paralel":false}"#])
        #expect(istekler.map { $0.url.path } == Array(repeating: "/api/uretim", count: 3))
    }

    @Test func ek_konu_istegi_ve_sinir_hatasi() async {
        let api: any StudyoAPI = kur([
            SahteProtokol.json(409, #"{"kod":"sinir","hata":"bu konudan en çok 2 video açılabilir"}"#),
        ])
        let ek = await api.kesifKonuSec(kimlik: "k-1", aday: "aday-1", ek: true)
        _ = await api.kesifKonuSec(kimlik: "k-1", aday: "aday-1", ek: false)
        _ = await api.kesifKonuSec(kimlik: "k-1", aday: "aday-1")
        #expect(ek.hataIletisi == "Bu konudan en çok 2 video açılabilir")
        #expect(istekler.allSatisfy { $0.metot == "POST" && $0.url.path == "/api/kesif/k-1/konu" })
        #expect(istekler.map { metin($0.govde) } == [
            #"{"aday":"aday-1","ek":true}"#, #"{"aday":"aday-1"}"#, #"{"aday":"aday-1"}"#,
        ])
    }

    @Test func konu_karsilastirma_yolu_ve_acik_olcum_kumesi() async throws {
        let api: any StudyoAPI = kur([SahteProtokol.json(200, #"""
        {"grup":"x-1","isler":[{"ad":"x-1","baslik":"Konu","asama":"metin_onayi","durum":"bekliyor",
        "sure":null,"kanca":null,"kontrol":{"dusen":0,"uyari":0},"kaynak_ortusme":null,
        "ozgunluk":[{"ad":"yeni_olcum","deger":0.5,"birim":"oran"},{"ad":"muzik","deger":"parca-1","birim":"kimlik"}]}]}
        """#)])
        let sonuc = await api.konuKarsilastir(grup: "x-1")
        let oge = try #require(sonuc.veri?.isler.first)
        #expect(oge.kaynakOrtusme == nil)
        #expect(oge.ozgunluk.first?.ad == "yeni_olcum")
        #expect(oge.ozgunluk.map(\.deger) == [.sayi(0.5), .metin("parca-1")])
        _ = await api.konuKarsilastir(grup: "x-1/../?a#b")
        #expect(istekler.map { $0.url.path } == ["/api/konu/x-1/karsilastir"])
        #expect(istekler.first?.metot == "GET")
    }

    @Test func oncelik_bilinmeyen_kipi_cozer() async {
        let api = kur([SahteProtokol.json(200, #"{"kip":"yeni-kip","aciklama":"Sunucunun açıklaması."}"#)])
        let sonuc = await api.oncelik()
        #expect(sonuc.veri == OncelikDurumu(kip: "yeni-kip", aciklama: "Sunucunun açıklaması."))
    }

    @Test func bakim_temizleme_post_govdesi_ve_gecersiz_anahtar() async {
        let kabul = SahteProtokol.json(202, #"{"kabul":true}"#)
        let api: any StudyoAPI = kur([kabul, kabul])
        let gecersiz = await api.bakimTemizle(anahtarlar: ["ara", "paketler"], isler: nil)
        #expect(gecersiz.veri == nil)
        #expect(istekler.isEmpty)

        let tumu = await api.bakimTemizle(anahtarlar: ["kaynaklar"], isler: nil)
        let secili = await api.bakimTemizle(anahtarlar: ["ara"], isler: ["x-1"])
        #expect(tumu.veri?.kabul == true && secili.veri?.kabul == true)
        #expect(istekler.allSatisfy { $0.metot == "POST" && $0.url.path == "/api/bakim/temizle" })
        #expect(istekler.map { metin($0.govde) } == [
            #"{"anahtarlar":["kaynaklar"]}"#,
            #"{"anahtarlar":["ara"],"isler":["x-1"]}"#,
        ])
    }

    @Test func is_stil_ve_muzik_postlari() async {
        let kayit = metin(ornek("is-bitti.json")).extractKayit()
        let i = kur([SahteProtokol.json(200, kayit), SahteProtokol.json(202, kayit)])
        let stil = await i.isStiliSec(ad: "x-1", stil: "klasik")
        let muzik = await i.isMuzigiSec(ad: "x-1", muzik: nil, db: nil, ofset: 2.5)
        _ = await i.isMuzigiSec(ad: "x-1", muzik: "m-ornek00001", db: -18, ofset: nil)
        #expect(stil.veri != nil)
        guard case .tamam(202, _) = muzik else { Issue.record("202 iş kaydı bekleniyordu"); return }

        let kayitlar = istekler
        #expect(kayitlar.map { $0.url.path } == ["/api/is/x-1/stil", "/api/is/x-1/muzik", "/api/is/x-1/muzik"])
        #expect(kayitlar.allSatisfy {
            $0.metot == "POST" && $0.basliklar["X-Arayuz"] == "1" && $0.basliklar["Content-Type"] == "application/json"
        })
        #expect(kayitlar.map { metin($0.govde) } == [
            #"{"stil":"klasik"}"#,
            #"{"muzik":null,"ofset":2.5}"#,
            #"{"db":-18,"muzik":"m-ornek00001"}"#,
        ])
    }

    @Test func is_stili_nil_ile_temizlenir() async throws {
        let kayit = metin(ornek("is-bitti.json")).extractKayit()
        let api: any StudyoAPI = kur([SahteProtokol.json(200, kayit)])
        let sonuc = await api.isStiliSec(ad: "x-1", stil: nil)

        #expect(sonuc.veri != nil)
        #expect(istekler.count == 1)
        let istek = try #require(istekler.first)
        #expect(istek.metot == "POST")
        #expect(istek.url.path == "/api/is/x-1/stil")
        #expect(metin(istek.govde) == #"{"stil":null}"#)
    }

    @Test func is_muzigi_bilinen_sfxi_gondermez_bilinmeyen_kimligin_422sini_korur() async throws {
        let istemci = kur([SahteProtokol.json(422, #"{"hata":"sunucu iletisi"}"#)])
        let parca = MuzikParcasi(kimlik: "m-ornek00001", ad: "Ses efekti", sanatci: "", sureSn: 2,
                                lisans: MuzikLisansi(), bpm: nil, kullanim: 0, eklendi: "", tur: "sfx")
        let engellenen = await istemci.isMuzigiSec(ad: "x-1", muzik: parca, db: nil, ofset: nil)
        #expect(engellenen.hataIletisi == "Ses efekti işe müzik olarak seçilemez")
        #expect(istekler.isEmpty)

        let sonuc = await istemci.isMuzigiSec(ad: "x-1", muzik: parca.kimlik, db: nil, ofset: nil)
        guard case .hata(422, let ileti) = sonuc else { Issue.record("422 bekleniyordu"); return }
        #expect(ileti == "sunucu iletisi")
        #expect(istekler.count == 1)
        let istek = try #require(istekler.first)
        #expect(istek.url.path == "/api/is/x-1/muzik")
        #expect(metin(istek.govde) == #"{"muzik":"m-ornek00001"}"#)
    }

    @Test func muzik_al_ve_sil_postlari() async {
        let i = kur([SahteProtokol.json(200, metin(ornek("v3/muzik.json")))])
        let alinan = await i.muzikAl(MuzikAlGovdesi(dosya: "parca.wav", ad: "Parça", sanatci: "Sanatçı",
                                                  lisans: MuzikLisansi(tur: "CC BY", kaynak: "arşiv", not: "")))
        let silinen = await i.muzikSil(kimlik: "m-ornek00001")
        #expect(alinan.veri != nil)
        #expect(silinen.veri != nil)
        let kayitlar = istekler
        #expect(kayitlar.map { $0.url.path } == ["/api/muzik/al", "/api/muzik/m-ornek00001/sil"])
        #expect(kayitlar.allSatisfy {
            $0.metot == "POST" && $0.basliklar["X-Arayuz"] == "1" && $0.basliklar["Content-Type"] == "application/json"
        })
        #expect(kayitlar.map { metin($0.govde) } == [
            #"{"ad":"Parça","dosya":"parca.wav","lisans":{"kaynak":"arşiv","not":"","tur":"CC BY"},"sanatci":"Sanatçı"}"#,
            "{}",
        ])
    }

    @Test func kitaplik_postlari_gecersiz_adla_istek_atmaz() async {
        let i = kur([])
        for kimlik in ["../x", "klasik", "m-kisa", "m-ornek000001", "m-Ornek00001", "m-ornek00001\n"] {
            let sonuc = await i.muzikSil(kimlik: kimlik)
            guard case .hata(400, _) = sonuc else { Issue.record("400 bekleniyordu: \(kimlik)"); continue }
        }
        let stil = await i.isStiliSec(ad: "../x", stil: "klasik")
        let muzik = await i.isMuzigiSec(ad: "../x", muzik: nil, db: nil, ofset: nil)
        #expect(stil.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(muzik.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(istekler.isEmpty)
    }

    @Test func muzik_sil_yalniz_kullanimda_cakismasinin_iletisini_degistirir() async {
        let i = kur([
            SahteProtokol.json(409, #"{"hata":"parça kullanılıyor","kod":"kullanimda"}"#),
            SahteProtokol.json(409, #"{"hata":"başka çakışma","kod":"baska"}"#),
            SahteProtokol.json(422, #"{"hata":"sunucu iletisi","kod":"kullanimda"}"#),
        ])
        let kullanimda = await i.muzikSil(kimlik: "m-ornek00001")
        let baska = await i.muzikSil(kimlik: "m-ornek00001")
        let gecersiz = await i.muzikSil(kimlik: "m-ornek00001")
        guard case .hata(409, let ileti) = kullanimda else { Issue.record("409 bekleniyordu"); return }
        #expect(ileti == "Bu parça bir işte kullanılıyor; silinemez")
        #expect(baska.hataIletisi == "başka çakışma")
        #expect(gecersiz.hataIletisi == "sunucu iletisi")
    }

    @Test func v3_okuma_gecersiz_adla_istek_atmaz() async {
        let istemci = kur([])
        let sureler = await istemci.isSureleri(ad: "../x")
        let isRaporu = await istemci.kontrolRaporu(kaynak: .isKaydi("../x"))
        let paketRaporu = await istemci.kontrolRaporu(kaynak: .paket("../x"))
        let cekimler = await istemci.cekimler(ad: "../x")
        #expect(sureler.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(isRaporu.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(paketRaporu.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(cekimler.hataIletisi == Istemci.GECERSIZ_AD)
        #expect(istekler.isEmpty)
    }

    @Test func ajan_modelleri_kismi_govde() async throws {
        let i = kur([SahteProtokol.json(200, String(decoding: ornek("ajan-modeller.json"), as: UTF8.self))])
        let s = await i.ajanModelleriKaydet(genel: nil, asamalar: ["metin": nil])
        #expect(s.veri?.genel == "claude-opus-5-5")
        let r = try #require(istekler.first)
        #expect(r.metot == "POST")
        #expect(r.url.path == "/api/ajan/modeller")
        #expect(metin(r.govde) == #"{"asamalar":{"metin":null}}"#)
        _ = await i.ajanModelleriKaydet(genel: "g", asamalar: nil)
        #expect(metin(istekler[1].govde) == #"{"genel":"g"}"#)
    }

    @Test func ajan_modelleri_404() async {
        let i = kur([SahteProtokol.json(404, #"{"hata":"bulunamadı"}"#)])
        let s = await i.ajanModelleri()
        guard case .hata(let d, _) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 404)
        #expect(istekler[0].url.path == "/api/ajan/modeller")
    }

    @Test func olay_istegi() async throws {
        let i = await oturumlu([])
        let r = i.olayIstegi(yol: .isKaydi("x"), sonra: 7)
        #expect(r.url?.path == "/api/is/x/olaylar")
        #expect(r.url?.query == "sonra=7")
        #expect(r.url?.absoluteString == "http://127.0.0.1:4317/api/is/x/olaylar?sonra=7")
        #expect(r.value(forHTTPHeaderField: "Cookie") == "arayuz_oturum=\(Self.cerez)")
        #expect(r.timeoutInterval == 45)
        #expect(r.httpMethod == "GET")
        #expect(r.httpShouldHandleCookies == false)
        #expect(r.value(forHTTPHeaderField: "Accept") == "text/event-stream")
        let k = i.olayIstegi(yol: .kesif("kesif-1"), sonra: 0)
        #expect(k.url?.absoluteString == "http://127.0.0.1:4317/api/kesif/kesif-1/olaylar?sonra=0")
    }

    @Test func medya_url_ve_veri() async throws {
        let i = await oturumlu([.yanit(durum: 200, basliklar: ["Content-Type": "image/png"], govde: Data([1, 2, 3]))])
        #expect(i.medyaURL(ad: "x-1", anahtar: .kareler).absoluteString == "http://127.0.0.1:4317/api/is/x-1/medya/kareler")
        #expect(MedyaAnahtari.allCases.map(\.rawValue) == ["video", "paylas", "kareler", "kanca", "kapak"])
        let s = await i.medya(ad: "x-1", anahtar: .kanca)
        #expect(s.veri == Data([1, 2, 3]))
        let r = try #require(istekler.last)
        #expect(r.url.path == "/api/is/x-1/medya/kanca")
        #expect(r.basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
    }

    @Test func medya_siniri_content_length_ve_akis() async {
        func istemci(_ c: [SahteProtokol.Cevap]) async -> Istemci {
            let i = Istemci(taban: Self.taban, yapilandirma: SahteProtokol.yapilandirma(anahtar: anahtar, [
                SahteProtokol.json(200, #"{"oturum":true}"#, basliklar: ["Set-Cookie": "arayuz_oturum=\(Self.cerez); Path=/"])] + c), medyaSiniri: 10)
            _ = await i.oturumAc(belirtec: "bel")
            return i
        }
        // Content-Length biliniyor ve sınırı aşıyor.
        var i = await istemci([.yanit(durum: 200, basliklar: ["Content-Length": "20"], govde: Data(count: 20))])
        guard case .hata(_, let m1) = await i.medya(ad: "x-1", anahtar: .kareler) else { Issue.record("hata bekleniyordu"); return }
        #expect(m1 == Istemci.MEDYA_COK_BUYUK)
        // Content-Length yok: akış sınırı aşınca kesilir.
        i = await istemci([.yanit(durum: 200, basliklar: [:], govde: Data(count: 20))])
        guard case .hata(_, let m2) = await i.medya(ad: "x-1", anahtar: .kareler) else { Issue.record("hata bekleniyordu"); return }
        #expect(m2 == Istemci.MEDYA_COK_BUYUK)
        // Sınır içinde: tamam.
        i = await istemci([.yanit(durum: 200, basliklar: [:], govde: Data(count: 10))])
        #expect(await i.medya(ad: "x-1", anahtar: .kareler).veri == Data(count: 10))
    }

    @Test func medya_hata_govdesinin_hata_iletisi() async {
        let i = await oturumlu([SahteProtokol.json(404, #"{"hata":"medya bulunamadı"}"#)])
        let s = await i.medya(ad: "x-1", anahtar: .video)
        guard case .hata(let d, let m) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 404 && m == "medya bulunamadı")
    }

    @Test func yonlendirme_izlenmez() async {
        let i = await oturumlu([.yanit(durum: 302, basliklar: ["Location": "http://evil.example/"], govde: Data())])
        let s = await i.durum()
        guard case .hata(let d, _) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 302)
        #expect(istekler.count == 2)
        #expect(!istekler.contains { $0.url.host == "evil.example" })
    }

    @Test func yapilandirma_guvenli() {
        // .default çerez deposu, önbellek ve sistem vekili getirir: istemcinin GERÇEKTE kullandığı yapılandırma denetlenir.
        let y = URLSessionConfiguration.default
        y.connectionProxyDictionary = ["HTTPEnable": 1, "HTTPProxy": "evil.example", "HTTPPort": 8080]
        y.urlCache = URLCache(memoryCapacity: 1024, diskCapacity: 0)
        let i = Istemci(taban: Self.taban, yapilandirma: y)
        let g = i.kullanilanYapilandirma
        #expect(g.httpCookieAcceptPolicy == .never)
        #expect(g.httpShouldSetCookies == false)
        #expect(g.httpCookieStorage == nil)
        #expect(g.urlCache == nil)
        #expect(g.requestCachePolicy == .reloadIgnoringLocalCacheData)
        #expect(g.connectionProxyDictionary?.isEmpty == true)
        // Verilen yapılandırma değiştirilmez.
        #expect(y.httpCookieAcceptPolicy != .never)
    }

    @Test func gecersiz_ad_adrese_giremez() {
        let i = kur([])
        for kotu in ["..", ".", "../x", "x/../y", "", "A", "a/b", "%2e%2e", "x?y"] {
            for u in [i.olayIstegi(yol: .isKaydi(kotu), sonra: 1).url!, i.olayIstegi(yol: .kesif(kotu), sonra: 1).url!,
                      i.medyaURL(ad: kotu, anahtar: .video)] {
                let parcalar = u.path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
                #expect(!parcalar.contains(".") && !parcalar.contains(".."), "\(kotu) -> \(u)")
                #expect(parcalar.contains(Istemci.gecersizParca), "\(kotu) -> \(u)")
                #expect(u.host == "127.0.0.1" && u.query == (u.path.hasSuffix("/olaylar") ? "sonra=1" : nil))
            }
        }
        #expect(i.medyaURL(ad: "..", anahtar: .video).absoluteString == "http://127.0.0.1:4317/api/is/_gecersiz/medya/video")
        #expect(i.olayIstegi(yol: .isKaydi("x-1"), sonra: 2).url?.path == "/api/is/x-1/olaylar")
    }

    @Test func hata_iletisi_cerezi_sizdirmaz() async {
        let i = await oturumlu([.hata(.timedOut), SahteProtokol.json(500, "arayuz_oturum=\(Self.cerez)")])
        let a = await i.durum()
        let b = await i.durum()
        #expect(!(a.hataIletisi ?? "").contains(Self.cerez))
        #expect(!(b.hataIletisi ?? "").contains(Self.cerez))
    }

    @Test func ucretli_surdur_onay_ve_ozet_gonderir() async throws {
        let i = kur([SahteProtokol.json(422, #"{"hata":"Cartesia ücreti için açık onay gerekli","kod":"ucretli_onay_gerekli"}"#)])
        let sonuc = await i.surdur(ad: "x-1", metinSha: "guncel")

        let istek = try #require(istekler.first)
        #expect(istekler.count == 1)
        #expect(istek.metot == "POST")
        #expect(istek.url.path == "/api/is/x-1/surdur")
        #expect(metin(istek.govde) == #"{"metin_sha256":"guncel","ucretli_onay":true}"#)
        #expect(sonuc.hataIletisi == "Cartesia ücreti için açık onay gerekli")
    }

    @Test func ucretsiz_surdur_govde_gondermez() async throws {
        let kayit = isOrnegi(durum: .sirada)
        let i = kur([.yanit(durum: 200, basliklar: ["Content-Type": "application/json"], govde: try StudyoJSON.kodla(kayit))])
        let sonuc = await i.surdur(ad: "x-1")
        let istek = try #require(istekler.first)
        #expect(istek.metot == "POST" && istek.url.path == "/api/is/x-1/surdur")
        #expect(istek.govde.isEmpty)
        #expect(istek.basliklar["X-Arayuz"] == "1")
        #expect(sonuc.veri == kayit)
    }

    @Test func tum_yollar() async {
        let i = kur([SahteProtokol.json(200, "{}")])
        _ = await i.kesifBaslat(oyunAdi: "RDR2")
        _ = await i.kesifOku(kimlik: "k-1")
        _ = await i.oyunSec(kimlik: "k-1", ad: "RDR2")
        _ = await i.turSec(kimlik: "k-1", anahtar: "gizem")
        _ = await i.konuSec(kimlik: "k-1", aday: "aday-1")
        _ = await i.kesifIptal(kimlik: "k-1")
        _ = await i.isOku(ad: "x-1")
        _ = await i.metinDuzelt(ad: "x-1", not: "n")
        _ = await i.surdur(ad: "x-1")
        _ = await i.ajanModelleri()
        let g = istekler.map { "\($0.metot) \($0.url.path) \(metin($0.govde))" }
        #expect(g == [
            #"POST /api/kesif {"oyun_adi":"RDR2"}"#,
            "GET /api/kesif/k-1 ",
            #"POST /api/kesif/k-1/oyun {"ad":"RDR2"}"#,
            #"POST /api/kesif/k-1/tur {"anahtar":"gizem"}"#,
            #"POST /api/kesif/k-1/konu {"aday":"aday-1"}"#,
            "POST /api/kesif/k-1/iptal {}",
            "GET /api/is/x-1 ",
            #"POST /api/is/x-1/metin-duzelt {"not":"n"}"#,
            "POST /api/is/x-1/surdur ",
            "GET /api/ajan/modeller ",
        ])
    }
}

private extension String {
    /// `is-bitti.json` (`{kayit, ...}`) içinden `IsKaydi` gövdesini çıkarır: testte 202 yanıtı için kayıt nesnesi.
    func extractKayit() -> String {
        guard let d = data(using: .utf8),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let k = o["kayit"],
              let v = try? JSONSerialization.data(withJSONObject: k) else { return "{}" }
        return String(decoding: v, as: UTF8.self)
    }
}

extension IstemciTestleri {
    @Test func is_ve_paket_silme_onizlemeleri_ve_yazma_istekleri() async {
        let k = "2026-11-21-bigfoot"
        let i = kur([
            SahteProtokol.json(200, #"{"ad":"x"}"#),
            SahteProtokol.json(200, #"{"silindi":true,"ad":"x"}"#),
            SahteProtokol.json(200, #"{"ad":"x","baslik":"Yeni"}"#),
            SahteProtokol.json(200, #"{"kimlik":"2026-11-21-bigfoot"}"#),
            SahteProtokol.json(200, #"{"silindi":true,"kimlik":"2026-11-21-bigfoot"}"#),
        ])

        #expect(await i.isSilmeOnizlemesi(ad: "x").veri?.kimlik == "x")
        #expect(await i.isSil(ad: "x", onay: "x").veri?.silindi == true)
        let baslik = await i.isBasligiDegistir(ad: "x", baslik: "\t Yeni \n")
        #expect(baslik.veri?.ad == "x" && baslik.veri?.baslik == "Yeni")
        #expect(await i.paketSilmeOnizlemesi(kimlik: k).veri?.kimlik == k)
        #expect(await i.paketSil(kimlik: k, onay: k).veri?.silindi == true)

        let giden = istekler
        #expect(giden.map(\.metot) == ["GET", "POST", "POST", "GET", "POST"])
        #expect(giden.map { $0.url.path } == ["/api/is/x/silme-onizleme", "/api/is/x/sil", "/api/is/x/ad",
                                            "/api/paket/\(k)/silme-onizleme", "/api/paket/\(k)/sil"])
        #expect(giden.map { metin($0.govde) } == ["", #"{"onay":"x"}"#, #"{"baslik":"Yeni"}"#, "", #"{"onay":"2026-11-21-bigfoot"}"#])
    }

    private func yerel400<T: Sendable>(_ sonuc: ApiSonuc<T>, _ ileti: String) {
        guard case .hata(let durum, let mesaj) = sonuc else { Issue.record("Yerel 400 bekleniyordu"); return }
        #expect(durum == 400 && mesaj == ileti)
    }

    @Test func silme_ve_baslik_dogrulamasi_istek_gondermez() async {
        let i = kur([])
        let k = "2026-11-21-bigfoot"
        yerel400(await i.isSil(ad: "x", onay: " x"), Istemci.SILME_ONAYI_TUTMUYOR)
        yerel400(await i.paketSil(kimlik: k, onay: "\(k) "), Istemci.SILME_ONAYI_TUTMUYOR)
        yerel400(await i.isBasligiDegistir(ad: "x", baslik: " \t\n "), Istemci.BASLIK_BOS)
        yerel400(await i.isBasligiDegistir(ad: "x", baslik: "A\nB"), "Başlık tek satır olmalı ve denetim karakteri içermemeli")
        yerel400(await i.isBasligiDegistir(ad: "x", baslik: "a\u{0007}b"), "Başlık tek satır olmalı ve denetim karakteri içermemeli")
        yerel400(await i.isBasligiDegistir(ad: "x", baslik: String(repeating: "ş", count: 121)), "Başlık en çok 120 karakter olabilir")
        yerel400(await i.isSilmeOnizlemesi(ad: "../x"), Istemci.GECERSIZ_AD)
        yerel400(await i.isSil(ad: "../x", onay: "../x"), Istemci.GECERSIZ_AD)
        yerel400(await i.isBasligiDegistir(ad: "../x", baslik: "Yeni"), Istemci.GECERSIZ_AD)
        yerel400(await i.paketSilmeOnizlemesi(kimlik: "x"), Istemci.GECERSIZ_AD)
        yerel400(await i.paketSil(kimlik: "x", onay: "x"), Istemci.GECERSIZ_AD)
        #expect(istekler.isEmpty)
    }

    @Test func silme_409_kodlarini_cevirir_ve_423_iletisini_korur() async {
        let kimlik = "2026-11-21-bigfoot"
        let i = kur([
            SahteProtokol.json(409, #"{"kod":"calisiyor","hata":"çalışıyor"}"#),
            SahteProtokol.json(409, #"{"kod":"sirada","hata":"sırada"}"#),
            SahteProtokol.json(409, #"{"kod":"sira_mesgul","hata":"sıra meşgul"}"#),
            SahteProtokol.json(409, #"{"kod":"is_paketi","hata":"bir işe ait"}"#),
            SahteProtokol.json(423, #"{"kod":"sira_mesgul","hata":"bütünlük kilidi"}"#),
            SahteProtokol.json(409, #"{"kod":"yeni_kod","hata":"başka çakışma"}"#),
        ])
        let calisan = await i.isSil(ad: "x", onay: "x")
        let sirada = await i.isSil(ad: "x", onay: "x")
        let mesgul = await i.isSil(ad: "x", onay: "x")
        let isPaketi = await i.paketSil(kimlik: kimlik, onay: kimlik)
        let kilitli = await i.isSil(ad: "x", onay: "x")
        let bilinmeyen = await i.isSil(ad: "x", onay: "x")
        #expect(calisan.hataIletisi == "Bu iş şu an çalışıyor; bitince ya da durdurulunca silinebilir.")
        #expect(sirada.hataIletisi == "Bu iş kuyrukta bekliyor; önce kuyruktan çıkar.")
        #expect(mesgul.hataIletisi == "Başka bir iş sürüyor; bitince yeniden dene.")
        #expect(isPaketi.hataIletisi == "Bu video uygulamadaki bir işe ait; işi Videolar listesinden sil.")
        #expect(kilitli.hataIletisi == "bütünlük kilidi")
        #expect(bilinmeyen.hataIletisi == "başka çakışma")
    }

    @Test func sunucunun_silme_onayi_400_kodu_cevrilir() async {
        let kimlik = "2026-11-21-bigfoot"
        let hata = SahteProtokol.json(400, #"{"kod":"onay_tutmadi","hata":"sunucu onayı reddetti"}"#)
        let i = kur([hata, hata])
        let ileti = "Onay metni kimlikle aynı değil"
        #expect(Istemci.SILME_ONAYI_TUTMUYOR == ileti)
        yerel400(await i.isSil(ad: "x", onay: "x"), ileti)
        yerel400(await i.paketSil(kimlik: kimlik, onay: kimlik), ileti)
        #expect(istekler.count == 2)
    }

    @Test func baslikta_yuz_yirmi_swift_karakteri_gonderilir_ve_sunucu_400_iletisi_korunur() async throws {
        let baslik = String(repeating: "👩🏽‍💻", count: 120)
        let i = kur([SahteProtokol.json(400, #"{"hata":"sunucu başlığı reddetti"}"#)])
        yerel400(await i.isBasligiDegistir(ad: "x", baslik: " \(baslik) "), "sunucu başlığı reddetti")
        #expect(istekler.count == 1)
        let giden = try #require(istekler.first)
        #expect(try StudyoJSON.coz([String: String].self, giden.govde) == ["baslik": baslik])
    }
}
