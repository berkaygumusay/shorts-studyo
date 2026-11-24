import Foundation
import Testing
@testable import StudyoCekirdek

/// Gerçek duman sunucusuna (`npm run duman:sunucu`, sahte ajan) karşı API düzeyinde uçtan uca.
/// Yalnız `STUDYO_BIRLESIM=1` ile çalışır; ağ ve ücretli çağrı yok (`ARAYUZ_TEST=1`, `UV_OFFLINE=1`).
@Suite(.enabled(if: ProcessInfo.processInfo.environment["STUDYO_BIRLESIM"] == "1"), .serialized)
struct BirlesimTestleri {
    static let depo = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    /// Keşif olay akışından ayrıştırılan SSE olaylarını toplayan kutu.
    final class OlayKutusuSSE: @unchecked Sendable {
        private let kilit = NSLock()
        private var _olaylar: [SSEOlayi] = []
        var olaylar: [SSEOlayi] { kilit.withLock { _olaylar } }
        func ekle(_ o: [SSEOlayi]) { kilit.withLock { _olaylar += o } }
    }

    static func bosPort() -> Int? {
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { return nil }
        defer { close(fd) }
        var a = sockaddr_in()
        a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        a.sin_family = sa_family_t(AF_INET)
        a.sin_addr.s_addr = inet_addr("127.0.0.1")
        a.sin_port = 0
        let b = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) } }
        guard b == 0 else { return nil }
        var uzunluk = socklen_t(MemoryLayout<sockaddr_in>.size)
        let g = withUnsafeMutablePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(fd, $0, &uzunluk) } }
        guard g == 0 else { return nil }
        return Int(UInt16(bigEndian: a.sin_port))
    }

    /// Bütün testin ortak son tarihi (`.timeLimit(.minutes(5))`in altında kalır): her bekleme kalan süreyle sınırlanır.
    struct Sinir: Sendable {
        let son: Date
        init(sn: Double = 270) { son = Date().addingTimeInterval(sn) }
        var kalan: Double { son.timeIntervalSinceNow }
    }

    /// Koşul sağlanana, kendi süresi / ortak sınır dolana ya da görev iptal edilene dek yoklar (iptal yutulmaz).
    static func yokla<T>(_ sinir: Sinir, _ sn: Double, _ al: () async -> T?) async -> T? {
        let son = min(Date().addingTimeInterval(sn), sinir.son)
        while !Task.isCancelled {
            if let d = await al() { return d }
            if Date() >= son { return nil }
            try? await Task.sleep(for: .milliseconds(250))
        }
        return nil
    }

    @Test(.timeLimit(.minutes(5)))
    func duman_sunucusunda_oyundan_videoya() async throws {
        let fm = FileManager.default
        let taban = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("birlesim-\(UUID().uuidString)")
        let cocukTmp = taban.appendingPathComponent("tmp")
        try fm.createDirectory(at: cocukTmp, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: taban) }
        let port = try #require(Self.bosPort())
        let sinir = Sinir()

        let ortam = cocukOrtami(
            surec: ["ARAYUZ_TEST": "1", "UV_OFFLINE": "1", "ARAYUZ_PORT": String(port), "HOME": NSHomeDirectory(), "TMPDIR": cocukTmp.path + "/"]
                .merging(ProcessInfo.processInfo.environment["UV_CACHE_DIR"].map { ["UV_CACHE_DIR": $0] } ?? [:]) { $1 },
            ayarlar: StudyoAyarlari(), depo: Self.depo, ev: NSHomeDirectory(), kip: .duman)
        let sunucu = SunucuSureci(komut: .duman(depo: Self.depo, ortam: ortam))
        let kutu = OlayKutusu()
        kutu.tuket(sunucu.baslat())

        // Başarısız da olsa sunucu her zaman durdurulur.
        await govde(sunucu: sunucu, kutu: kutu, port: port, cocukTmp: cocukTmp, sinir: sinir)
        // İptal edilmiş (zaman sınırı) görevde de durdurma tam çalışsın diye ayrı görevde.
        let pgid = sunucu.pgid
        await Task.detached { await sunucu.durdur() }.value
        if let g = pgid { #expect(grupBos(g), "sunucu süreç grubu boşalmadı") } else { Issue.record("sunucu hiç başlamadı (pgid yok)") }
        #expect(await kutu.bekle(10) { kutu.cikti != nil })
        let kalan = try fm.contentsOfDirectory(atPath: cocukTmp.path).filter { $0.hasPrefix("duman-") }
        #expect(kalan.isEmpty, "sunucunun geçici dizini kaldı: \(kalan)")
    }

    func govde(sunucu: SunucuSureci, kutu: OlayKutusu, port: Int, cocukTmp: URL, sinir: Sinir) async {
        guard await kutu.bekle(min(90, max(sinir.kalan, 0)), { kutu.hazir != nil || kutu.cikti != nil }), let hazir = kutu.hazir else {
            Issue.record("sunucu hazır olmadı: \(kutu.cikti?.kuyruk.suffix(10).joined(separator: " | ") ?? "zaman aşımı")")
            return
        }
        #expect(hazir.port == port)
        // TMPDIR denetimi boş geçmesin: sunucu kendi geçici dizinini tam olarak bizim TMPDIR'ımızın altında açmış olmalı.
        let acik = ((try? FileManager.default.contentsOfDirectory(atPath: cocukTmp.path)) ?? []).filter { $0.hasPrefix("duman-") }
        #expect(acik.count == 1, "TMPDIR altında tam bir duman-* beklenirdi: \(acik)")
        let taban = URL(string: "http://127.0.0.1:\(port)")!
        let api = Istemci(taban: taban)

        // Oturum: ilk açış 200, aynı belirteçle ikincisi 403 (tek kullanımlık).
        guard case .tamam(200, _) = await api.oturumAc(belirtec: hazir.belirtec) else { Issue.record("oturumAc 200 değil"); return }
        let ikinci = Istemci(taban: taban)
        if case .hata(let d, _) = await ikinci.oturumAc(belirtec: hazir.belirtec) { #expect(d == 403) } else { Issue.record("ikinci oturumAc 403 değil") }

        guard case .tamam(_, let durum0) = await api.durum() else { Issue.record("durum çözülemedi"); return }
        #expect(!durum0.kilitli)
        guard case .tamam(_, let turler) = await api.turler() else { Issue.record("turler çözülemedi"); return }
        #expect(turler.contains { $0.anahtar == "gizem" })

        // Keşif.
        guard case .tamam(_, let k0) = await api.kesifBaslat(oyunAdi: "Red Dead Redemption 2") else { Issue.record("kesifBaslat başarısız"); return }
        let akis = OlayKutusuSSE()
        let akisGorevi = Task {
            guard let akim = try? await URLOlayKaynagi(istemci: api, yol: .kesif(k0.kimlik)).ac(sonra: 0) else { return }
            var ayr = SSEAyristirici()
            do { for try await parca in akim { akis.ekle(ayr.besle(parca)) } } catch {}
        }
        defer { akisGorevi.cancel() }

        func kesif(_ d: KesifDurumu) async -> Kesif? {
            var hataVar = false
            let k = await Self.yokla(sinir, 60) { () async -> Kesif? in
                if case .tamam(_, let k) = await api.kesifOku(kimlik: k0.kimlik) {
                    if k.durum == d { return k }
                    if k.durum == .hata { hataVar = true; Issue.record("keşif hata verdi (\(d.rawValue) beklenirken): \(k.hata ?? "?")"); return k }
                }
                return nil
            }
            return hataVar ? nil : k
        }
        guard let tur = await kesif(.turBekliyor) else { Issue.record("tur_bekliyor'a ulaşılamadı"); return }
        #expect(tur.turler.contains { $0.anahtar == "gizem" })
        guard case .tamam(_, let tursec) = await api.turSec(kimlik: k0.kimlik, anahtar: "gizem") else { Issue.record("turSec başarısız"); return }
        #expect(tursec.kimlik == k0.kimlik)
        guard let konular = await kesif(.konuBekliyor) else { Issue.record("konu_bekliyor'a ulaşılamadı"); return }
        let tiklanabilir = konular.konular.filter(\.tiklanabilir)
        #expect(tiklanabilir.map(\.baslik) == ["The Ghost Train"])
        guard let konu = tiklanabilir.first else { Issue.record("tıklanabilir konu yok"); return }
        #expect(await Self.yokla(sinir, 20) { akis.olaylar.isEmpty ? nil : true } != nil, "keşif akışından olay gelmedi")

        // Konu seçimi -> iş.
        guard case .tamam(202, _) = await api.konuSec(kimlik: k0.kimlik, aday: konu.aday) else { Issue.record("konuSec 202 değil"); return }
        let ad = await Self.yokla(sinir, 30) { () async -> String? in
            if case .tamam(_, let d) = await api.durum() { return isAdiBul(durum: d, kesif: k0.kimlik, aday: konu.aday) }
            return nil
        }
        guard let isAdi = ad else { Issue.record("iş adı bulunamadı"); return }

        // Metin onayı kapısı.
        let onayYaniti = await Self.yokla(sinir, 120) { () async -> IsYaniti? in
            if case .tamam(_, let y) = await api.isOku(ad: isAdi) {
                if y.kayit.durum == .hata { return y }
                if y.kayit.asama == .metinOnayi, y.kayit.durum == .bekliyor, y.taslak != nil { return y }
            }
            return nil
        }
        guard let yanit = onayYaniti else { Issue.record("metin_onayi + bekliyor'a ulaşılamadı"); return }
        guard yanit.kayit.durum != .hata else { Issue.record("iş hata verdi (metin onayından önce): \(yanit.kayit.hata?.ileti ?? "?")"); return }
        var onay = MetinOnayiDurumu(yanit: yanit, kayitli: nil)
        #expect(!onay.onaylaEtkin(kilitli: false, bekliyor: false))   // kutular işaretlenmeden etkin değil
        onay.okudum = true
        if onay.uyariKutusuGerekli { onay.uyariyiGordum = true }
        #expect(onay.onaylaEtkin(kilitli: false, bekliyor: false))
        let istek = onay.onayIstegi()
        guard case .tamam(202, _) = await api.metinOnayla(ad: isAdi, metin: istek.metin, taslakSha: istek.taslakSha, uyarilariKabul: istek.uyarilariKabul)
        else { Issue.record("metinOnayla 202 değil"); return }

        // Üretim: bitti'ye dek.
        let sonuc = await Self.yokla(sinir, 240) { () async -> (IsYaniti?, String?)? in
            if case .tamam(_, let y) = await api.isOku(ad: isAdi) {
                if y.kayit.durum == .bitti || y.kayit.durum == .hata || y.kayit.durum == .goruntuYetersiz { return (y, nil) }
            }
            if case .tamam(_, let d) = await api.durum(), d.kilitli { return (nil, d.kilitNedeni ?? "?") }
            return nil
        }
        guard let sonuc else { Issue.record("üretim bitmedi (zaman aşımı)"); return }
        if let kilit = sonuc.1 { Issue.record("sunucu kilitlendi: \(kilit)"); return }
        guard let bitis = sonuc.0 else { Issue.record("üretim sonucu yok"); return }
        guard bitis.kayit.durum == .bitti else {
            Issue.record("iş bitmedi: durum=\(bitis.kayit.durum) hata=\(bitis.kayit.hata?.ileti ?? "-") adim=\(bitis.kayit.hata?.adim.map { $0.rawValue } ?? "-")")
            return
        }

        if case .tamam(_, let d) = await api.durum() { #expect(!d.kilitli, "iş bittikten sonra sunucu kilitli: \(d.kilitNedeni ?? "?")") } else { Issue.record("bitişte durum okunamadı") }

        // Medya.
        if case .tamam(200, let v) = await api.medya(ad: isAdi, anahtar: .video) { #expect(!v.isEmpty) } else { Issue.record("medya(video) 200 değil") }
        if let cerez = api.medyaCerezi() {
            var r = URLRequest(url: api.medyaURL(ad: isAdi, anahtar: .video))
            r.setValue("\(cerez.name)=\(cerez.value)", forHTTPHeaderField: "Cookie")
            r.setValue("bytes=0-99", forHTTPHeaderField: "Range")
            let c = URLSessionConfiguration.ephemeral
            c.httpShouldSetCookies = false; c.httpCookieStorage = nil
            let oturum = URLSession(configuration: c)
            defer { oturum.invalidateAndCancel() }
            do {
                let (veri, y) = try await oturum.data(for: r)
                guard let h = y as? HTTPURLResponse else { Issue.record("Range yanıtı HTTP değil"); return }
                #expect(h.statusCode == 206)
                #expect(veri.count == 100)
            } catch { Issue.record("Range isteği başarısız: \(error)") }
        } else { Issue.record("medyaCerezi yok") }

        // Önceki videolar: sunucunun geçici inceleme/ dizinindeki tek sahte paket listelenir; biten işin paketi (uygulamanın işi) listelenmez.
        guard case .tamam(200, let paketler) = await api.paketler() else { Issue.record("paketler 200 değil"); return }
        #expect(paketler.paketler.map(\.kimlik) == ["2026-11-21-onceki-ornek"])
        #expect(!paketler.paketler.contains { $0.kimlik.hasSuffix("-\(isAdi)") }, "biten işin paketi önceki videolarda görünmemeli")
        guard case .tamam(200, let paket) = await api.paketOku(kimlik: "2026-11-21-onceki-ornek") else { Issue.record("paketOku 200 değil"); return }
        #expect(paket.ad == "onceki-ornek" && paket.tarih == "2026-11-21" && paket.medya.video && !paket.medya.kareler)
        #expect(paket.yayin?.basliklar.count == 3 && paket.kontrolRaporu?.contains("SAHTE") == true)
        // Biten işin kendi kimliğiyle paket ucu 404 (iş ekranı onu gösterir).
        if let bitenKimlik = bitis.kayit.paket.map({ URL(fileURLWithPath: $0).lastPathComponent }) {
            if case .hata(let d, _) = await api.paketOku(kimlik: bitenKimlik) { #expect(d == 404) } else { Issue.record("iş paketi önceki videolarda açılabildi") }
        } else { Issue.record("biten işin paketi yok") }
        if let cerez = api.medyaCerezi() {
            var r = URLRequest(url: api.paketMedyaURL(kimlik: "2026-11-21-onceki-ornek", anahtar: .video))
            r.setValue("\(cerez.name)=\(cerez.value)", forHTTPHeaderField: "Cookie")
            r.setValue("bytes=0-99", forHTTPHeaderField: "Range")
            let c = URLSessionConfiguration.ephemeral
            c.httpShouldSetCookies = false; c.httpCookieStorage = nil
            let oturum = URLSession(configuration: c)
            defer { oturum.invalidateAndCancel() }
            do {
                let (veri, y) = try await oturum.data(for: r)
                guard let h = y as? HTTPURLResponse else { Issue.record("paket Range yanıtı HTTP değil"); return }
                #expect(h.statusCode == 206)
                #expect(veri.count == 100)
            } catch { Issue.record("paket Range isteği başarısız: \(error)") }
        } else { Issue.record("medyaCerezi yok (paket)") }
        // Var olmayan görsel 404 (bilinmeyen görsel hata değil: istemci yükleyici kurmaz).
        if case .hata(let d, _) = await api.paketMedya(kimlik: "2026-11-21-onceki-ornek", anahtar: .kareler) { #expect(d == 404) } else { Issue.record("paket kareler 404 değil") }

        // Ajan modelleri: sahte kipte de 200 (kayıt yok: genel model + 8 aşama, hepsi genele düşer).
        guard case .tamam(200, let m) = await api.ajanModelleri() else { Issue.record("ajanModelleri 200 değil"); return }
        let asamalar = ["tur", "konu", "metin", "metin_duzelt", "metin_denetle", "kurgu", "kurgu_duzelt", "kurgu_bak"]
        #expect(m.modeller.map(\.kimlik) == ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"])
        #expect(m.genel == "claude-opus-5-5")
        #expect(Set(m.asamalar.keys) == Set(asamalar) && Set(m.asamaAdlari.keys) == Set(asamalar) && m.asamaAdlari.count == 8)
        #expect(m.asamaAdlari["kurgu_bak"] == "Son bakış")
        #expect(m.asamalar.values.allSatisfy { $0 == nil }, "kayıt yokken hiçbir aşama kendi modelini seçmemiş olmalı")
        #expect(m.gecerli.map { Set($0.keys) } == Set(asamalar) && m.gecerli?.values.allSatisfy { $0 == "claude-opus-5-5" } == true)
    }
}
