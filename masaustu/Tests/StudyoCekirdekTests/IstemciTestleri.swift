import Foundation
import Testing
@testable import StudyoCekirdek

@Suite(.serialized)
struct IstemciTestleri {
    static let taban = URL(string: "http://127.0.0.1:4317")!
    static let cerez = String(repeating: "ab", count: 32)

    func kur(_ cevaplar: [SahteProtokol.Cevap]) -> Istemci {
        SahteProtokol.sifirla(cevaplar)
        let y = URLSessionConfiguration.ephemeral
        y.protocolClasses = [SahteProtokol.self]
        return Istemci(taban: Self.taban, yapilandirma: y)
    }

    func oturumlu(_ cevaplar: [SahteProtokol.Cevap]) async -> Istemci {
        let i = kur([SahteProtokol.json(200, #"{"oturum":true}"#, basliklar: ["Set-Cookie": "arayuz_oturum=\(Self.cerez); HttpOnly; SameSite=Strict; Path=/"])] + cevaplar)
        _ = await i.oturumAc(belirtec: "bel")
        return i
    }

    func metin(_ d: Data) -> String { String(decoding: d, as: UTF8.self) }

    @Test func post_basliklari() async throws {
        let i = kur([SahteProtokol.json(202, String(decoding: ornek("is-bitti.json"), as: UTF8.self).replacingOccurrences(of: "\n", with: " ").extractKayit())])
        let s = await i.metinOnayla(ad: "x-1", metin: "m", taslakSha: "s", uyarilariKabul: false)
        #expect(s.veri != nil)
        let r = try #require(SahteProtokol.istekler.first)
        #expect(r.metot == "POST")
        #expect(r.url.path == "/api/is/x-1/metin-onayla")
        #expect(r.basliklar["X-Arayuz"] == "1")
        #expect(r.basliklar["Content-Type"] == "application/json")
        #expect(metin(r.govde) == #"{"metin":"m","taslak_sha":"s"}"#)
        #expect(r.zamanAsimi == 10)

        _ = await i.metinOnayla(ad: "x-1", metin: "m", taslakSha: "s", uyarilariKabul: true)
        #expect(metin(SahteProtokol.istekler[1].govde) == #"{"metin":"m","taslak_sha":"s","uyarilari_kabul":true}"#)
    }

    @Test func bos_post_govdesi() async throws {
        let i = kur([SahteProtokol.json(200, "{}")])
        _ = await i.durdur(ad: "x-1")
        let r = try #require(SahteProtokol.istekler.first)
        #expect(r.url.path == "/api/is/x-1/durdur")
        #expect(metin(r.govde) == "{}")
        #expect(r.basliklar["X-Arayuz"] == "1")
        #expect(r.basliklar["Content-Type"] == "application/json")
    }

    @Test func get_istegi_basliksiz_govdesiz() async throws {
        let i = kur([SahteProtokol.json(200, String(decoding: ornek("turler.json"), as: UTF8.self))])
        let s = await i.turler()
        #expect(s.veri?.count == 2)
        let r = try #require(SahteProtokol.istekler.first)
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
        let ist = SahteProtokol.istekler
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
        #expect(m == "sunucu kilitli: korunan dosyalar değişti; isler/.arayuz.kilitli dosyasını incele, sil, sonra aç")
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
        #expect(SahteProtokol.istekler.isEmpty)
        #expect(Istemci.GECERSIZ_AD == "geçersiz ad")
    }

    @Test func gecerli_ad_sinirlari() async {
        let i = kur([SahteProtokol.json(404, #"{"hata":"yok"}"#)])
        _ = await i.isOku(ad: "a")
        _ = await i.isOku(ad: "0-a")
        _ = await i.isOku(ad: String(repeating: "a", count: 64))
        #expect(SahteProtokol.istekler.count == 3)
    }

    @Test func ajan_modelleri_kismi_govde() async throws {
        let i = kur([SahteProtokol.json(200, String(decoding: ornek("ajan-modeller.json"), as: UTF8.self))])
        let s = await i.ajanModelleriKaydet(genel: nil, asamalar: ["metin": nil])
        #expect(s.veri?.genel == "claude-opus-5-5")
        let r = try #require(SahteProtokol.istekler.first)
        #expect(r.metot == "POST")
        #expect(r.url.path == "/api/ajan/modeller")
        #expect(metin(r.govde) == #"{"asamalar":{"metin":null}}"#)
        _ = await i.ajanModelleriKaydet(genel: "g", asamalar: nil)
        #expect(metin(SahteProtokol.istekler[1].govde) == #"{"genel":"g"}"#)
    }

    @Test func ajan_modelleri_404() async {
        let i = kur([SahteProtokol.json(404, #"{"hata":"bulunamadı"}"#)])
        let s = await i.ajanModelleri()
        guard case .hata(let d, _) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 404)
        #expect(SahteProtokol.istekler[0].url.path == "/api/ajan/modeller")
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
        let k = i.olayIstegi(yol: .kesif("kesif-1"), sonra: 0)
        #expect(k.url?.absoluteString == "http://127.0.0.1:4317/api/kesif/kesif-1/olaylar?sonra=0")
    }

    @Test func medya_url_ve_veri() async throws {
        let i = await oturumlu([.yanit(durum: 200, basliklar: ["Content-Type": "image/png"], govde: Data([1, 2, 3]))])
        #expect(i.medyaURL(ad: "x-1", anahtar: .kareler).absoluteString == "http://127.0.0.1:4317/api/is/x-1/medya/kareler")
        #expect(MedyaAnahtari.allCases.map(\.rawValue) == ["video", "paylas", "kareler", "kanca"])
        let s = await i.medya(ad: "x-1", anahtar: .kanca)
        #expect(s.veri == Data([1, 2, 3]))
        let r = try #require(SahteProtokol.istekler.last)
        #expect(r.url.path == "/api/is/x-1/medya/kanca")
        #expect(r.basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
    }

    @Test func yonlendirme_izlenmez() async {
        let i = await oturumlu([.yanit(durum: 302, basliklar: ["Location": "http://evil.example/"], govde: Data())])
        let s = await i.durum()
        guard case .hata(let d, _) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 302)
        #expect(SahteProtokol.istekler.count == 2)
        #expect(!SahteProtokol.istekler.contains { $0.url.host == "evil.example" })
    }

    @Test func yapilandirma_guvenli() {
        let y = URLSessionConfiguration.ephemeral
        _ = Istemci(taban: Self.taban, yapilandirma: y)
        let g = Istemci.guvenliYapilandirma(y)
        #expect(g.httpCookieAcceptPolicy == .never)
        #expect(g.httpShouldSetCookies == false)
        #expect(g.httpCookieStorage == nil)
        #expect(g.urlCache == nil)
        #expect(g.requestCachePolicy == .reloadIgnoringLocalCacheData)
    }

    @Test func hata_iletisi_cerezi_sizdirmaz() async {
        let i = await oturumlu([.hata(.timedOut), SahteProtokol.json(500, "arayuz_oturum=\(Self.cerez)")])
        let a = await i.durum()
        let b = await i.durum()
        #expect(!(a.hataIletisi ?? "").contains(Self.cerez))
        #expect(!(b.hataIletisi ?? "").contains(Self.cerez))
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
        let g = SahteProtokol.istekler.map { "\($0.metot) \($0.url.path) \(metin($0.govde))" }
        #expect(g == [
            #"POST /api/kesif {"oyun_adi":"RDR2"}"#,
            "GET /api/kesif/k-1 ",
            #"POST /api/kesif/k-1/oyun {"ad":"RDR2"}"#,
            #"POST /api/kesif/k-1/tur {"anahtar":"gizem"}"#,
            #"POST /api/kesif/k-1/konu {"aday":"aday-1"}"#,
            "POST /api/kesif/k-1/iptal {}",
            "GET /api/is/x-1 ",
            #"POST /api/is/x-1/metin-duzelt {"not":"n"}"#,
            "POST /api/is/x-1/surdur {}",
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
