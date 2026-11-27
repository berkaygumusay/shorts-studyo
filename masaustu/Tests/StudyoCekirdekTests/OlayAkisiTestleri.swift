import Foundation
import Observation
import Testing
@testable import StudyoCekirdek

/// Betikli sahte kaynak: her `ac` bir sonraki adımı tüketir; betik bitince iptal edilene dek bekler.
final class SahteKaynak: OlayKaynagi, @unchecked Sendable {
    enum Adim {
        case hata
        /// Parçaları verir, sonra akışı hatayla (ya da `hataIle` false ise temiz) bitirir.
        case parcalar([[UInt8]], hataIle: Bool)
        case akis(AsyncThrowingStream<[UInt8], Error>)
    }
    struct Hata: Error {}

    private let kilit = NSLock()
    private var adimlar: [Adim]
    private var _sonralar: [Int] = []

    init(_ adimlar: [Adim]) { self.adimlar = adimlar }

    var sonralar: [Int] { kilit.lock(); defer { kilit.unlock() }; return _sonralar }

    func ac(sonra: Int) async throws -> AsyncThrowingStream<[UInt8], Error> {
        let adim: Adim? = {
            kilit.lock(); defer { kilit.unlock() }
            _sonralar.append(sonra)
            return adimlar.isEmpty ? nil : adimlar.removeFirst()
        }()
        switch adim {
        case nil:
            try await Task.sleep(for: .seconds(3600))
            throw Hata()
        case .hata?:
            throw Hata()
        case .akis(let a)?:
            return a
        case .parcalar(let p, let hataIle)?:
            return AsyncThrowingStream { k in
                for x in p { k.yield(x) }
                k.finish(throwing: hataIle ? Hata() : nil)
            }
        }
    }
}

final class Sureler: @unchecked Sendable {
    private let kilit = NSLock()
    private var _liste: [Int] = []
    var liste: [Int] { kilit.lock(); defer { kilit.unlock() }; return _liste }
    func ekle(_ d: Duration) { kilit.lock(); _liste.append(Int(d.components.seconds)); kilit.unlock() }
}

final class Sayac: @unchecked Sendable {
    private let kilit = NSLock()
    private var n = 0
    var deger: Int { kilit.lock(); defer { kilit.unlock() }; return n }
    func artir() { kilit.lock(); n += 1; kilit.unlock() }
}

func olayBlogu(_ sira: Int, tur: String = "olay") -> [UInt8] {
    let json = #"{"sira":\#(sira),"zaman":"2026-11-23T10:00:00.000Z","tur":"motor","ileti":"o\#(sira)"}"#
    return Array("id: \(sira)\nevent: \(tur)\ndata: \(json)\n\n".utf8)
}

@MainActor
func bekle(_ kosul: @MainActor () -> Bool) async -> Bool {
    for _ in 0..<2000 {
        if kosul() { return true }
        try? await Task.sleep(for: .milliseconds(2))
    }
    return kosul()
}

@MainActor
struct OlayAkisiTestleri {
    func kur(_ adimlar: [SahteKaynak.Adim]) -> (OlayAkisi, SahteKaynak, Sureler) {
        let k = SahteKaynak(adimlar)
        let s = Sureler()
        return (OlayAkisi(kaynak: k, uyu: { s.ekle($0) }), k, s)
    }

    @Test func yeniden_baglanir_sonra_ile() async {
        let (a, k, _) = kur([.parcalar([olayBlogu(1), olayBlogu(2), olayBlogu(3)], hataIle: true), .parcalar([olayBlogu(4)], hataIle: false)])
        a.baslat()
        #expect(await bekle { a.olaylar.count == 4 })
        a.durdur()
        #expect(Array(k.sonralar.prefix(2)) == [0, 3])
        #expect(a.olaylar.map(\.sira) == [1, 2, 3, 4])
    }

    @Test func geri_cekilme_30_ustu_olmaz() async {
        let (a, _, s) = kur(Array(repeating: .hata, count: 7))
        a.baslat()
        #expect(await bekle { s.liste.count >= 7 })
        a.durdur()
        #expect(Array(s.liste.prefix(7)) == [1, 2, 4, 8, 16, 30, 30])
    }

    @Test func basarili_acilis_geri_cekilmeyi_sifirlar() async {
        let (a, _, s) = kur([.hata, .hata, .hata, .parcalar([olayBlogu(1)], hataIle: true), .hata])
        a.baslat()
        #expect(await bekle { s.liste.count >= 5 })
        a.durdur()
        #expect(Array(s.liste.prefix(5)) == [1, 2, 4, 1, 2])
    }

    @Test func yinelenen_sira_ayiklanir() async {
        var gelen: [Int] = []
        let (a, _, _) = kur([.parcalar([olayBlogu(1), olayBlogu(2), olayBlogu(2), olayBlogu(1), olayBlogu(3, tur: "ping"), olayBlogu(4)], hataIle: false)])
        a.yeniOlay = { gelen.append($0.sira) }
        a.baslat()
        #expect(await bekle { a.olaylar.count == 3 })
        a.durdur()
        #expect(a.olaylar.map(\.sira) == [1, 2, 4])   // "ping" bloğu Olay'a çözülmez
        #expect(gelen == [1, 2, 4])
    }

    @Test func bozuk_veri_atlanir() async {
        let bozuk = Array("event: olay\ndata: {degil json}\n\n".utf8)
        let (a, _, _) = kur([.parcalar([bozuk, olayBlogu(1)], hataIle: false)])
        a.baslat()
        #expect(await bekle { a.olaylar.count == 1 })
        a.durdur()
    }

    @Test func en_cok_500_olay() async {
        let tek = (1...650).flatMap { olayBlogu($0) }
        let (a, k, _) = kur([.parcalar([tek], hataIle: true), .parcalar([olayBlogu(651)], hataIle: false)])
        a.baslat()
        #expect(await bekle { a.olaylar.last?.sira == 651 })
        a.durdur()
        #expect(a.olaylar.count == 500)
        #expect(a.olaylar.first?.sira == 152)
        #expect(k.sonralar.prefix(2).last == 650)
    }

    @Test func tek_parca_tek_guncelleme_yapar_ve_kuyrugu_sinirlar() async {
        let tek = (1...650).flatMap { olayBlogu($0) + olayBlogu($0) }
        let (a, _, _) = kur([.parcalar([tek], hataIle: false)])
        let guncellemeler = Sayac()
        var gelen: [Int] = []
        var izlenen = 0
        func izle() {
            withObservationTracking { _ = a.olaylar } onChange: { guncellemeler.artir() }
        }
        izle()
        a.yeniOlay = { o in
            gelen.append(o.sira)
            // Gözlem tek kullanımlık: olay başına atama varsa sıradaki atamayı da say.
            if guncellemeler.deger > izlenen {
                izlenen = guncellemeler.deger
                izle()
            }
        }
        a.baslat()
        defer {
            a.yeniOlay = nil
            a.durdur()
        }
        #expect(await bekle { a.olaylar.last?.sira == 650 })
        #expect(guncellemeler.deger == 1)
        #expect(a.olaylar.map(\.sira) == Array(151...650))
        #expect(gelen == Array(1...650))
    }

    @Test func durdur_sonrasi_olay_yok() async {
        var k: AsyncThrowingStream<[UInt8], Error>.Continuation!
        let akis = AsyncThrowingStream<[UInt8], Error> { k = $0 }
        let (a, _, _) = kur([.akis(akis)])
        a.baslat()
        #expect(await bekle { a.bagli })
        // Aynı eşzamanlı bölümde: olay yolla, hemen durdur. Döngü ancak sonra uyanır.
        k.yield(olayBlogu(1))
        a.durdur()
        k.yield(olayBlogu(2))
        k.finish()
        try? await Task.sleep(for: .milliseconds(100))
        #expect(a.olaylar.isEmpty)
        #expect(a.bagli == false)
    }

    @Test func durdur_parca_ortasinda_kalanlari_atar() async {
        let (a, _, _) = kur([.parcalar([olayBlogu(1) + olayBlogu(2) + olayBlogu(3)], hataIle: false)])
        var gelen: [Int] = []
        a.yeniOlay = { [unowned a] o in gelen.append(o.sira); a.durdur() }
        a.baslat()
        #expect(await bekle { !gelen.isEmpty })
        try? await Task.sleep(for: .milliseconds(50))
        #expect(gelen == [1])
        #expect(a.olaylar.map(\.sira) == [1])
    }

    @Test func birakilan_akis_baglantiyi_kapatir() async {
        let kapandi = Sayac()
        let akis = AsyncThrowingStream<[UInt8], Error> { k in k.onTermination = { _ in kapandi.artir() } }
        weak var zayif: OlayAkisi?
        do {
            let (a, _, _) = kur([.akis(akis)])
            zayif = a
            a.baslat()
            #expect(await bekle { a.bagli })
        }
        #expect(await bekle { kapandi.deger == 1 })
        #expect(await bekle { zayif == nil })
    }

    @Test func durdur_akisi_kapatir() async {
        let kapandi = Sayac()
        let akis = AsyncThrowingStream<[UInt8], Error> { k in k.onTermination = { _ in kapandi.artir() } }
        let (a, _, _) = kur([.akis(akis)])
        a.baslat()
        #expect(await bekle { a.bagli })
        a.durdur()
        #expect(await bekle { kapandi.deger == 1 })
    }

    @Test func bagli_durumu() async {
        var k: AsyncThrowingStream<[UInt8], Error>.Continuation!
        let akis = AsyncThrowingStream<[UInt8], Error> { k = $0 }
        let (a, _, _) = kur([.akis(akis)])
        #expect(a.bagli == false)
        a.baslat()
        #expect(await bekle { a.bagli })
        k.finish(throwing: SahteKaynak.Hata())
        #expect(await bekle { !a.bagli })
        a.durdur()
    }

    @Test func baslat_iki_kez_tek_akis() async {
        let (a, k, _) = kur([])
        a.baslat(); a.baslat()
        #expect(await bekle { k.sonralar == [0] })     // akış gerçekten bir kez açıldı (sabit uyku yok)
        a.durdur()
        #expect(k.sonralar == [0])
    }
}

struct URLOlayKaynagiTestleri {
    static let taban = URL(string: "http://127.0.0.1:4317")!
    static let cerez = String(repeating: "cd", count: 32)
    let anahtar = UUID().uuidString
    var istekler: [SahteProtokol.Kayit] { SahteProtokol.istekler(anahtar) }

    func kur(_ cevaplar: [SahteProtokol.Cevap], yol: OlayYolu = .isKaydi("x-1")) async -> URLOlayKaynagi {
        let giris = SahteProtokol.json(200, #"{"oturum":true}"#, basliklar: ["Set-Cookie": "arayuz_oturum=\(Self.cerez); Path=/"])
        let i = Istemci(taban: Self.taban, yapilandirma: SahteProtokol.yapilandirma(anahtar: anahtar, [giris] + cevaplar))
        _ = await i.oturumAc(belirtec: "b")
        return URLOlayKaynagi(istemci: i, yol: yol)
    }

    func topla(_ a: AsyncThrowingStream<[UInt8], Error>) async throws -> [UInt8] {
        var t: [UInt8] = []
        for try await p in a { t += p }
        return t
    }

    func kapanmayiBekle(once: Int) async throws -> Bool {
        for _ in 0..<500 {
            if SahteProtokol.durdurulan(anahtar, yol: "/api/is/x-1/olaylar") > once { return true }
            try await Task.sleep(for: .milliseconds(4))
        }
        return false
    }

    @Test func akar_ve_istek_dogru() async throws {
        let govde = Data(ornek("olaylar.sse"))
        let k = await kur([.yanit(durum: 200, basliklar: ["Content-Type": "text/event-stream"], govde: govde)])
        let a = try await k.ac(sonra: 7)
        let t = try await topla(a)
        #expect(t == Array(govde))
        var ay = SSEAyristirici()
        #expect(ay.besle(t).count == 3)
        let r = try #require(istekler.last)
        #expect(r.url.absoluteString == "http://127.0.0.1:4317/api/is/x-1/olaylar?sonra=7")
        #expect(r.basliklar["Cookie"] == "arayuz_oturum=\(Self.cerez)")
        #expect(r.basliklar["Accept"] == "text/event-stream")
    }

    @Test func baytlar_gecikmeden_gelir() async throws {
        // Bağlantı kapanmadan gelen ilk blok akışa hemen düşmeli (satır sınırında boşaltma).
        let k = await kur([.sonsuz(durum: 200, basliklar: ["Content-Type": "text/event-stream"], ilk: Data(olayBlogu(1)))])
        let a = try await k.ac(sonra: 0)
        var olaylar: [SSEOlayi] = []
        // Sınırlı bekleme: akış hiç blok vermezse test asılı kalmaz.
        let okuma = Task { () -> [SSEOlayi] in
            var ay = SSEAyristirici()
            var sonuc: [SSEOlayi] = []
            for try await p in a { sonuc += ay.besle(p); if !sonuc.isEmpty { break } }
            return sonuc
        }
        let zamanAsimi = Task { try? await Task.sleep(for: .seconds(10)); okuma.cancel() }
        olaylar = (try? await okuma.value) ?? []
        zamanAsimi.cancel()
        #expect(olaylar.first?.id == "1")
    }

    @Test func iki_yuz_degilse_hata() async {
        let k = await kur([SahteProtokol.json(404, #"{"hata":"yok"}"#)])
        await #expect(throws: OlayAkisiHatasi(durum: 404)) { _ = try await k.ac(sonra: 0) }
        let k2 = await kur([SahteProtokol.json(403, #"{"hata":"oturum gerekli"}"#)])
        await #expect(throws: OlayAkisiHatasi(durum: 403)) { _ = try await k2.ac(sonra: 0) }
    }

    @Test func yonlendirme_izlenmez() async {
        let k = await kur([.yanit(durum: 302, basliklar: ["Location": "http://evil.example/x"], govde: Data())])
        await #expect(throws: OlayAkisiHatasi(durum: 302)) { _ = try await k.ac(sonra: 0) }
        #expect(!istekler.contains { $0.url.host == "evil.example" })
    }

    @Test func iptal_baglantiyi_kapatir() async throws {
        let k = await kur([.sonsuz(durum: 200, basliklar: ["Content-Type": "text/event-stream"], ilk: Data(olayBlogu(1)))])
        let a = try await k.ac(sonra: 0)
        let t = Task { for try await _ in a {} }
        try await Task.sleep(for: .milliseconds(50))
        let once = SahteProtokol.durdurulan(anahtar, yol: "/api/is/x-1/olaylar")
        t.cancel()
        _ = try? await t.value
        #expect(try await kapanmayiBekle(once: once))
    }

    @Test func tuketici_birakinca_baglanti_kapanir() async throws {
        let k = await kur([.sonsuz(durum: 200, basliklar: ["Content-Type": "text/event-stream"], ilk: Data(olayBlogu(1)))])
        let once = SahteProtokol.durdurulan(anahtar, yol: "/api/is/x-1/olaylar")
        do {
            let a = try await k.ac(sonra: 0)
            for try await _ in a { break }
        }
        #expect(try await kapanmayiBekle(once: once))
    }
}
