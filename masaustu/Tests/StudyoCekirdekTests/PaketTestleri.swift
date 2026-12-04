import Foundation
import Testing
@testable import StudyoCekirdek

/// Önceki videolar: sözleşme çözümü, kimlik/tarih yardımcıları, istemci uçları, rota ve palet kuralları.
struct PaketTestleri {
    let anahtar = UUID().uuidString
    var istekler: [SahteProtokol.Kayit] { SahteProtokol.istekler(anahtar) }
    static let taban = URL(string: "http://127.0.0.1:4317")!
    static let cerez = String(repeating: "ab", count: 32)
    static let uzunKimlik = "2026-11-21-" + String(repeating: "a", count: 64)

    func kur(_ cevaplar: [SahteProtokol.Cevap], sinir: Int = GORSEL_EN_COK) async -> Istemci {
        let i = Istemci(taban: Self.taban, yapilandirma: SahteProtokol.yapilandirma(anahtar: anahtar, [
            SahteProtokol.json(200, #"{"oturum":true}"#, basliklar: ["Set-Cookie": "arayuz_oturum=\(Self.cerez); Path=/"])] + cevaplar), medyaSiniri: sinir)
        _ = await i.oturumAc(belirtec: "bel")
        return i
    }

    // MARK: sözleşme

    @Test func fiksturler_cozulur() throws {
        let l = try StudyoJSON.coz(PaketListesi.self, ornek("paketler.json"))
        #expect(l.paketler.map(\.kimlik) == ["2026-11-21-bigfoot", "2026-11-14-ufo-ornek"])
        #expect(l.paketler[0] == PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21"))
        let p = try StudyoJSON.coz(PaketAyrintisi.self, ornek("paket.json"))
        #expect(p.kimlik == "2026-11-21-bigfoot" && p.ad == "bigfoot" && p.tarih == "2026-11-21")
        #expect(p.dizin.hasSuffix("/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot"))
        #expect(p.yayin?.basliklar.count == 3)
        #expect(p.yayin?.sabitYorum == "Sence bu bir gönderme mi, yoksa tesadüf mü?")
        #expect(p.kontrolRaporu?.hasPrefix("Kontrol turu") == true)
        #expect(p.medya == PaketMedya(video: true, paylas: true, kareler: true, kanca: true))
    }

    @Test func eksik_bolumler_nil_uydurma_yok() throws {
        let j = #"{"kimlik":"2026-11-21-x","ad":"x","tarih":"2026-11-21","dizin":"/d","yayin":null,"kontrol_raporu":null,"medya":{"video":true,"paylas":false,"kareler":false,"kanca":false}}"#
        let p = try StudyoJSON.coz(PaketAyrintisi.self, Data(j.utf8))
        #expect(p.yayin == nil && p.kontrolRaporu == nil)
        #expect(p.medya == PaketMedya(video: true, paylas: false, kareler: false, kanca: false))
        // Alanlar tümüyle yoksa da çözülür (eski/eksik sunucu): yine nil.
        let k = #"{"kimlik":"2026-11-21-x","ad":"x","tarih":"2026-11-21","dizin":"/d","medya":{"video":true,"paylas":false,"kareler":false,"kanca":false}}"#
        let q = try StudyoJSON.coz(PaketAyrintisi.self, Data(k.utf8))
        #expect(q.yayin == nil && q.kontrolRaporu == nil)
    }

    // MARK: kimlik ve tarih

    @Test func kimlik_gecerliligi() {
        #expect(paketKimligiGecerli("2026-11-21-bigfoot"))
        #expect(paketKimligiGecerli("2026-11-21-a"))
        #expect(paketKimligiGecerli("2026-11-21-0-a"))
        #expect(paketKimligiGecerli(Self.uzunKimlik))            // 75 bayt: iş adı sınırını (64) aşar, geçerlidir
        #expect(Self.uzunKimlik.utf8.count == 75)
        for kotu in ["", "..", "2026-11-21", "2026-11-21-", "2026-11-21--x", "2026-11-21-X", "2026-11-21-a/b", "2026-11-21-a b", "2026-11-21-é",
                     "26-11-21-x", "2026-1-21-x", "bigfoot", "../2026-11-21-x", "2026-11-21-x/..", "%2e%2e", "2026-11-21-" + String(repeating: "a", count: 65),
                     "２０２６-11-21-x", "2026-11-21-x\n"] {
            #expect(!paketKimligiGecerli(kotu), "\(kotu.debugDescription)")
        }
    }

    @Test func ad_ve_tarih_bicimi_dizgeden() {
        #expect(paketAdi(kimlik: "2026-11-21-bigfoot") == "bigfoot")
        #expect(paketAdi(kimlik: "2026-11-21-a-b-1") == "a-b-1")
        #expect(paketAdi(kimlik: "bozuk") == "bozuk")
        #expect(paketTarihiBicimi("2026-11-21") == "21.11.2026")
        #expect(paketTarihiBicimi("2026-01-05") == "05.01.2026")
        #expect(paketTarihiBicimi("bozuk") == "bozuk")
        #expect(paketTarihiBicimi("2026-11-21T22:30:00Z") == "2026-11-21T22:30:00Z")   // yalnız takvim günü; saat dilimiyle kaymaz
    }

    // MARK: istemci

    @Test func paketler_ve_paketOku_yollari_salt_okunur() async throws {
        let i = await kur([SahteProtokol.json(200, String(decoding: ornek("paketler.json"), as: UTF8.self)),
                           SahteProtokol.json(200, String(decoding: ornek("paket.json"), as: UTF8.self))])
        let l = await i.paketler()
        #expect(l.veri?.paketler.count == 2)
        let p = await i.paketOku(kimlik: "2026-11-21-bigfoot")
        #expect(p.veri?.ad == "bigfoot")
        let g = istekler.dropFirst()   // oturum
        #expect(g.map { "\($0.metot) \($0.url.path)" } == ["GET /api/paketler", "GET /api/paket/2026-11-21-bigfoot"])
        for r in g {
            #expect(r.basliklar["X-Arayuz"] == nil && r.govde.isEmpty)
            #expect(r.basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
            #expect(r.zamanAsimi == 10)
        }
    }

    @Test func uzun_kimlik_gider_gecersiz_gitmez() async {
        let i = await kur([SahteProtokol.json(404, #"{"hata":"paket bulunamadı"}"#)])
        let a = await i.paketOku(kimlik: Self.uzunKimlik)
        guard case .hata(let d, let m) = a else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 404 && m == "paket bulunamadı")      // 400 değil: istek sunucuya gitti
        #expect(istekler.last?.url.path == "/api/paket/\(Self.uzunKimlik)")
        let sayi = istekler.count
        for kotu in ["../x", "", "2026-11-21", "2026-11-21-A", "x/y", "2026-11-21-é", "%2e%2e"] {
            guard case .hata(let d, let m) = await i.paketOku(kimlik: kotu) else { Issue.record("hata bekleniyordu: \(kotu)"); continue }
            #expect(d == 400 && m == Istemci.GECERSIZ_AD)
            guard case .hata(let d2, _) = await i.paketMedya(kimlik: kotu, anahtar: .video) else { Issue.record("hata bekleniyordu"); continue }
            #expect(d2 == 400)
        }
        #expect(istekler.count == sayi)   // geçersiz kimlik hiç istek atmaz
    }

    @Test func medya_url_gecersiz_adrese_giremez() {
        let i = Istemci(taban: Self.taban)
        #expect(i.paketMedyaURL(kimlik: "2026-11-21-bigfoot", anahtar: .video).absoluteString == "http://127.0.0.1:4317/api/paket/2026-11-21-bigfoot/medya/video")
        #expect(i.paketMedyaURL(kimlik: Self.uzunKimlik, anahtar: .kanca).path == "/api/paket/\(Self.uzunKimlik)/medya/kanca")
        for kotu in ["..", ".", "../x", "x/../y", "", "A", "2026-11-21", "%2e%2e", "x?y", "2026-11-21-x/.."] {
            let u = i.paketMedyaURL(kimlik: kotu, anahtar: .video)
            let parcalar = u.path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
            #expect(!parcalar.contains("."), "\(kotu)")
            #expect(!parcalar.contains(".."), "\(kotu)")
            #expect(parcalar.contains(Istemci.gecersizParca), "\(kotu) -> \(u)")
            #expect(u.host == "127.0.0.1" && u.query == nil)
        }
        // İş medyası adresi değişmedi.
        #expect(i.medyaURL(ad: "x-1", anahtar: .kareler).absoluteString == "http://127.0.0.1:4317/api/is/x-1/medya/kareler")
    }

    @Test func paket_medyasi_is_medyasiyla_ayni_akis() async throws {
        // Tavan (Content-Length ve akış), 404 iletisi, çerez: iş medyasıyla aynı kod yolu.
        var i = await kur([.yanit(durum: 200, basliklar: ["Content-Length": "20"], govde: Data(count: 20))], sinir: 10)
        guard case .hata(_, let m1) = await i.paketMedya(kimlik: "2026-11-21-x", anahtar: .kareler) else { Issue.record("hata bekleniyordu"); return }
        #expect(m1 == Istemci.MEDYA_COK_BUYUK)
        i = await kur([.yanit(durum: 200, basliklar: [:], govde: Data(count: 20))], sinir: 10)
        guard case .hata(_, let m2) = await i.paketMedya(kimlik: "2026-11-21-x", anahtar: .kareler) else { Issue.record("hata bekleniyordu"); return }
        #expect(m2 == Istemci.MEDYA_COK_BUYUK)
        i = await kur([.yanit(durum: 200, basliklar: [:], govde: Data(count: 10))], sinir: 10)
        #expect(await i.paketMedya(kimlik: "2026-11-21-x", anahtar: .kanca).veri == Data(count: 10))
        let r = try #require(istekler.last)
        #expect(r.url.path == "/api/paket/2026-11-21-x/medya/kanca")
        #expect(r.metot == "GET" && r.basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
        i = await kur([SahteProtokol.json(404, #"{"hata":"medya bulunamadı"}"#)])
        guard case .hata(let d, let m) = await i.paketMedya(kimlik: "2026-11-21-x", anahtar: .video) else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 404 && m == "medya bulunamadı")
    }

    @Test func paket_yonlendirmesi_izlenmez() async {
        let i = await kur([.yanit(durum: 302, basliklar: ["Location": "http://evil.example/"], govde: Data())])
        let s = await i.paketOku(kimlik: "2026-11-21-x")
        guard case .hata(let d, _) = s else { Issue.record("hata bekleniyordu"); return }
        #expect(d == 302)
        #expect(!istekler.contains { $0.url.host == "evil.example" })
    }

    // MARK: rota, şerit, başlık

    @Test func rota_ekran_serit_baslik() {
        let r = Rota.paket("2026-11-21-bigfoot")
        #expect(ekranSec(rota: r, kesif: nil, is: nil) == .paket)
        #expect(!adimSeridiGorunur(rota: r))
        #expect(adimSeridiGorunur(rota: .yeni(oyun: nil)) && adimSeridiGorunur(rota: .kesif("k")) && adimSeridiGorunur(rota: .isKaydi("x")))
        #expect(!adimSeridiGorunur(rota: .ana))
        // Başlık yalnız kimlikten: liste henüz yüklenmeden de çalışır.
        #expect(konumBasligi(rota: r, durum: nil) == "bigfoot")
        #expect(konumBasligi(rota: .paket("bozuk"), durum: nil) == "bozuk")
        #expect(seritKonumuOzetten(rota: r, durum: nil) == 5)
        #expect(adimSeridiKonumu(rota: r, kesif: nil, is: nil) == 5)
    }

    @Test func palet_paketleri_gezinme_komutu_olarak_listeler() {
        let paketler = [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")]
        let k = paletKomutlari(durum: durumOrnegi(), isPaketi: nil, paketler: paketler, paketDizini: nil)
        let paket = k.filter { if case .git(.paket) = $0.eylem { return true } else { return false } }
        #expect(paket.count == 1)
        #expect(paket[0].eylem == .git(.paket("2026-11-21-bigfoot")))
        #expect(paket[0].baslik.contains("bigfoot"))
        #expect(!k.contains { $0.baslik == "Finder'da göster" })
        // Eski çağrı biçimi aynen çalışır; paket yoksa komut eklenmez.
        #expect(paletKomutlari(durum: durumOrnegi(), isPaketi: nil).count == paletKomutlari(durum: durumOrnegi(), isPaketi: nil, paketler: [], paketDizini: nil).count)
    }

    @Test func palet_finder_paket_ekraninda_calisir_is_dali_degismedi() {
        let d = "/Users/ornek/depo/kanallar/easter-egg-lab/inceleme/2026-11-21-bigfoot"
        let k = paletKomutlari(durum: durumOrnegi(), isPaketi: nil, paketler: [], paketDizini: d)
        #expect(k.contains { $0.baslik == "Finder'da göster" && $0.eylem == .finderdaGoster(d) })
        // Boş dizin Finder komutu vermez.
        #expect(!paletKomutlari(durum: durumOrnegi(), isPaketi: nil, paketler: [], paketDizini: "").contains { $0.baslik == "Finder'da göster" })
        // İş dalı: bitmiş iş adı durumda yoksa (paket adı bir iş değildir) Finder yok.
        let i = paletKomutlari(durum: durumOrnegi(), isPaketi: (ad: "bigfoot", paket: d))
        #expect(!i.contains { $0.baslik == "Finder'da göster" })
    }
}
