import SwiftUI
import AppKit
import StudyoCekirdek

// `ShortsStudyo --onizleme <ad> <png>`: bir ekranı fikstürle ekran dışı pencerede çizip PNG'ye yazar.
// Gerçek sunucu, `Istemci` ya da `UserDefaults.standard` yoktur; fikstür `<depo>/masaustu/Ornekler`'den okunur.

/// Önizleme sahte süreci: hemen `.hazir` (ya da verilen çıktıyla `.cikti`) olayı verir.
private final class OnizlemeSureci: SunucuSureciArayuzu, @unchecked Sendable {
    let stderr: [String]?
    init(stderr: [String]? = nil) { self.stderr = stderr }
    func baslat() -> AsyncStream<SunucuOlayi> {
        let (akis, c) = AsyncStream.makeStream(of: SunucuOlayi.self)
        if let stderr {
            c.yield(.cikti(kod: 1, stderrKuyrugu: stderr))
        } else {
            c.yield(.hazir(port: 4317, belirtec: String(repeating: "0", count: 64)))
        }
        return akis
    }
    func durdur() async {}
}

/// Fikstürden okuyan sahte API; ağ yok. Ek kayıtlar (hatalı iş, ikinci keşif) kodda eklenir ki kenar listesi gerçekçi dolsun.
private final class OnizlemeAPI: StudyoAPI, @unchecked Sendable {
    let klasor: URL
    let kilitli: Bool
    let diskGb: Double
    /// Keşif ekranı senaryosu: nil/"konu" (konu_bekliyor), "tur", "calisiyor" (taraniyor + olaylar), "hata".
    let senaryo: String?

    init(klasor: URL, kilitli: Bool = false, diskGb: Double = 42.5, senaryo: String? = nil) {
        self.klasor = klasor; self.kilitli = kilitli; self.diskGb = diskGb; self.senaryo = senaryo
    }

    private var senaryoDurumu: KesifDurumu {
        switch senaryo {
        case "tur": return .turBekliyor
        case "calisiyor": return .taraniyor
        case "hata": return .hata
        default: return .konuBekliyor
        }
    }

    private func oku<T: Decodable & Sendable>(_ ad: String, _ t: T.Type) -> ApiSonuc<T> {
        do {
            let v = try Data(contentsOf: klasor.appendingPathComponent(ad))
            return .tamam(durum: 200, veri: try StudyoJSON.coz(t, v))
        } catch { return .hata(durum: 500, ileti: "önizleme fikstürü okunamadı: \(ad)") }
    }

    private static let yok = "önizlemede bu istek yok"

    func oturumAc(belirtec: String) async -> ApiSonuc<Bos> { .tamam(durum: 200, veri: Bos()) }

    func durum() async -> ApiSonuc<DurumYaniti> {
        guard case .tamam(_, var d) = oku("durum.json", DurumYaniti.self) else { return oku("durum.json", DurumYaniti.self) }
        let rdr2 = Oyun(ad: "Red Dead Redemption 2", kisaAd: "RDR2", takmaAdlar: [], yayinci: nil)
        let gta = Oyun(ad: "Grand Theft Auto VI", kisaAd: "GTA 6", takmaAdlar: [], yayinci: "Rockstar Games")
        d.kesifler.append(KesifOzeti(kimlik: "kesif-20261123-b2", girdi: "gta 6", durum: .turBekliyor, oyun: gta, olusturma: "2026-11-23T09:00:00.000Z"))
        d.isler.append(IsOzeti(ad: "is-gta6-ufo", aday: "aday-2", baslik: "GTA 6 UFO", tur: "ufo", oyun: gta, kesif: "kesif-20261123-b2",
                               asama: .bitti, durum: .bitti, guncelleme: "2026-11-23T09:30:00.000Z"))
        d.isler.append(IsOzeti(ad: "is-rdr2-kanit", aday: "aday-3", baslik: "RDR2 ayak izi", tur: "gizem", oyun: rdr2, kesif: "kesif-20261123-a1",
                               asama: .uretim, durum: .hata, guncelleme: "2026-11-23T10:10:00.000Z"))
        if !d.kesifler.isEmpty { d.kesifler[0].durum = senaryoDurumu }
        d.diskBosGb = diskGb
        d.kilitli = kilitli
        d.kilitNedeni = kilitli ? "korunan dosyalar değişti: isler/is-rdr2-gizem/metin.json" : nil
        return .tamam(durum: 200, veri: d)
    }

    func turler() async -> ApiSonuc<[TurBilgisi]> { oku("turler.json", [TurBilgisi].self) }
    func kesifBaslat(oyunAdi: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func kesifOku(kimlik: String) async -> ApiSonuc<Kesif> {
        switch senaryo {
        case "tur", "calisiyor", "hata":
            guard case .tamam(let d, var k) = oku("kesif-tur-bekliyor.json", Kesif.self) else { return oku("kesif-tur-bekliyor.json", Kesif.self) }
            k.turler.insert(KesifTuru(anahtar: "easter-egg", ad: "Easter egg", aciklama: "Gizli göndermeler ve saklı ayrıntılar", kilitli: false), at: 0)
            k.turler.append(KesifTuru(anahtar: "hata", ad: "Hata / glitch", aciklama: "Oyunun garip davrandığı anlar", kilitli: true))
            if senaryo != "tur" {
                k.secilenTur = "gizem"
                k.durum = senaryoDurumu
                if senaryo == "hata" { k.hata = "Ajan 120 sn içinde yanıt vermedi; keşif yarıda kaldı" }
            }
            return .tamam(durum: d, veri: k)
        default:
            return oku("kesif-konu-bekliyor.json", Kesif.self)
        }
    }
    func oyunSec(kimlik: String, ad: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func turSec(kimlik: String, anahtar: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func konuSec(kimlik: String, aday: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func kesifIptal(kimlik: String) async -> ApiSonuc<IptalYaniti> { .hata(durum: 400, ileti: Self.yok) }
    func isOku(ad: String) async -> ApiSonuc<IsYaniti> { oku("is-uretim.json", IsYaniti.self) }
    func metinDuzelt(ad: String, not: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func metinOnayla(ad: String, metin: String, taslakSha: String, uyarilariKabul: Bool) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func durdur(ad: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func surdur(ad: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func medya(ad: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: Self.yok) }
    func ajanModelleri() async -> ApiSonuc<AjanModelleri> { oku("ajan-modeller.json", AjanModelleri.self) }
    func ajanModelleriKaydet(genel: String?, asamalar: [String: String?]?) async -> ApiSonuc<AjanModelleri> { .hata(durum: 400, ileti: Self.yok) }
    func olayIstegi(yol: OlayYolu, sonra: Int) -> URLRequest { URLRequest(url: URL(string: "http://127.0.0.1:1/")!) }
    func medyaURL(ad: String, anahtar: MedyaAnahtari) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func medyaCerezi() -> HTTPCookie? { nil }
    func olayKaynagi(yol: OlayYolu) -> OlayKaynagi? { senaryo == "calisiyor" ? OnizlemeOlayKaynagi() : nil }
}

/// Taranırken akan olaylar (yalnız önizleme): bir kez akar, sonra biter.
private struct OnizlemeOlayKaynagi: OlayKaynagi {
    static let ilet = [
        "Oyun doğrulandı: Red Dead Redemption 2",
        "Kaynaklar taranıyor: video aramaları",
        "18 aday video bulundu",
        "Başlıklar ve kanallar eleniyor",
        "Gizem konuları kümeleniyor",
    ]
    func ac(sonra: Int) async throws -> AsyncThrowingStream<[UInt8], Error> {
        AsyncThrowingStream { k in
            for (i, m) in Self.ilet.enumerated() where i + 1 > sonra {
                let json = #"{"sira":\#(i + 1),"zaman":"2026-11-23T10:00:0\#(i).000Z","tur":"motor","ileti":"\#(m)"}"#
                k.yield(Array("id: \(i + 1)\nevent: olay\ndata: \(json)\n\n".utf8))
            }
            k.finish()
        }
    }
}

enum Onizleme {
    static let ekranlar = ["kabuk", "kilit", "acilamadi", "ayarlar", "uyari", "palet", "yeni-kesif", "tur", "konu", "kesif-calisiyor", "kesif-hata"]

    /// Dönmez: PNG yazılınca 0, hatada 1 ile çıkar.
    static func calistir(ad: String, cikti: String) -> Never {
        guard ekranlar.contains(ad) else {
            FileHandle.standardError.write(Data("bilinmeyen ekran: \(ad) (\(ekranlar.joined(separator: ", ")))\n".utf8))
            exit(2)
        }
        _ = NSApplication.shared
        NSApp.setActivationPolicy(.prohibited)
        Task { @MainActor in
            do {
                try await uret(ad: ad, cikti: cikti)
                exit(0)
            } catch {
                FileHandle.standardError.write(Data("önizleme başarısız: \(error)\n".utf8))
                exit(1)
            }
        }
        RunLoop.main.run()
        exit(1)
    }

    struct Hata: Error, CustomStringConvertible { let description: String }

    /// Fikstür klasörü: `STUDYO_DEPO` ya da çalışma dizini + `masaustu/Ornekler`.
    static func fikstur() throws -> URL {
        let kok = ProcessInfo.processInfo.environment["STUDYO_DEPO"].flatMap { $0.isEmpty ? nil : $0 } ?? FileManager.default.currentDirectoryPath
        let k = URL(fileURLWithPath: kok).appendingPathComponent("masaustu/Ornekler")
        guard FileManager.default.fileExists(atPath: k.appendingPathComponent("durum.json").path) else {
            throw Hata(description: "fikstür bulunamadı: \(k.path) (STUDYO_DEPO ya da depo kökünde çalıştır)")
        }
        return k
    }

    @MainActor
    static func uret(ad: String, cikti: String) async throws {
        let klasor = try fikstur()
        let senaryo: String? = ["tur": "tur", "kesif-calisiyor": "calisiyor", "kesif-hata": "hata"][ad]
        let api = OnizlemeAPI(klasor: klasor, kilitli: ad == "kilit", diskGb: ad == "uyari" ? 1.2 : 42.5, senaryo: senaryo)
        let surec = OnizlemeSureci(stderr: ad == "acilamadi" ? [
            "> shorts-arayuz@0.1.0 duman:sunucu",
            "Error: listen EADDRINUSE: address already in use 127.0.0.1:4317",
            "    at Server.setupListenHandle [as _listen2] (node:net:1908:16)",
            "arayuz: 4317 portu kullanımda",
        ] : nil)
        // Ayar önizlemesi `UserDefaults.standard`'a yazmaz: geçici bir alan.
        let alan = "studyo.onizleme.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: alan)!
        defer { defaults.removePersistentDomain(forName: alan) }
        let ortam = ad == "ayarlar" ? ["ARAYUZ_PORT": "4317"] : [:]
        let akis = AcilisAkisi(depo: klasor.deletingLastPathComponent().deletingLastPathComponent(), ortam: [:], ayarlar: StudyoAyarlari(),
                               surecUret: { _ in surec }, istemciUret: { _ in api })
        let uyg = UygulamaModeli(acilis: akis, ayarlar: AyarlarModeli(ortam: ortam, defaults: defaults, depo: URL(fileURLWithPath: "/Users/ornek/depo")))
        await akis.baslat()

        let boyut: CGSize
        let govde: AnyView
        switch ad {
        case "ayarlar":
            await akis.ajanModelleri?.yukle()
            boyut = CGSize(width: 560, height: 700)
            govde = AnyView(AyarlarSahnesi(uygulama: uyg))
        case "acilamadi":
            boyut = CGSize(width: 1200, height: 800)
            govde = AnyView(AnaPencere(uygulama: uyg))
        default:
            guard let m = akis.model else { throw Hata(description: "sunucu hazır olmadı: \(akis.asama)") }
            m.rota = ad == "yeni-kesif" ? .yeni(oyun: "Red Dead Redemption 2") : .kesif("kesif-20261123-a1")
            try await bekle("durum") { m.durum != nil }
            if ad == "palet" { uyg.palet.ac() }
            boyut = CGSize(width: 1200, height: 800)
            govde = AnyView(AnaPencere(uygulama: uyg))
        }
        // Önizlemede kenar malzemesi yok (ekran dışı çizimde yakalanmaz): düz Tema.kenar.
        // Ağa çıkılmaz (küçük resimler yer tutucu); seçim ve açık kaynaklar mockup'taki gibi kurulur.
        let kanca: (@MainActor (KesifOturumu) -> Void)? = {
            switch ad {
            case "tur": return { o in if let t = o.veri?.turler.first(where: { !$0.kilitli }) { o.turIsaretle(t.anahtar) } }
            case "konu": return { o in if let k = o.veri?.konular.first(where: \.tiklanabilir) { o.konuIsaretle(k) } }
            default: return nil
            }
        }()
        let tam = AnyView(govde.environment(\.kenarMalzemeli, false).environment(\.gorselYukle, false)
            .environment(\.kaynaklarAcik, ad == "konu").environment(\.kesifKancasi, kanca))
        try await yaz(tam, boyut: boyut, cikti: cikti)
        await akis.kapat()
    }

    @MainActor
    static func bekle(_ ne: String, _ kosul: () -> Bool) async throws {
        for _ in 0..<500 {
            if kosul() { return }
            try await Task.sleep(for: .milliseconds(10))
        }
        throw Hata(description: "beklenen koşul gerçekleşmedi: \(ne)")
    }

    @MainActor
    static func yaz(_ gorunum: AnyView, boyut: CGSize, cikti: String) async throws {
        let pencere = NSWindow(contentRect: CGRect(x: -30000, y: -30000, width: boyut.width, height: boyut.height),
                               styleMask: [.titled, .fullSizeContentView], backing: .buffered, defer: false)
        pencere.appearance = NSAppearance(named: .darkAqua)
        pencere.backgroundColor = Tema.zeminNS
        pencere.titlebarAppearsTransparent = true
        pencere.titleVisibility = .hidden
        pencere.setContentSize(boyut)
        let host = NSHostingView(rootView: gorunum.preferredColorScheme(.dark))
        host.frame = CGRect(origin: .zero, size: boyut)
        pencere.contentView = host
        pencere.orderBack(nil)
        // Düzen ve asenkron görev sonuçları için birkaç çizim turu.
        for _ in 0..<12 {
            try await Task.sleep(for: .milliseconds(50))
            host.layoutSubtreeIfNeeded()
            host.displayIfNeeded()
        }
        guard let rep = host.bitmapImageRepForCachingDisplay(in: host.bounds) else { throw Hata(description: "bitmap açılamadı") }
        host.cacheDisplay(in: host.bounds, to: rep)
        guard let png = rep.representation(using: .png, properties: [:]) else { throw Hata(description: "PNG üretilemedi") }
        let hedef = URL(fileURLWithPath: cikti)
        try FileManager.default.createDirectory(at: hedef.deletingLastPathComponent(), withIntermediateDirectories: true)
        try png.write(to: hedef)
        pencere.orderOut(nil)
    }
}
