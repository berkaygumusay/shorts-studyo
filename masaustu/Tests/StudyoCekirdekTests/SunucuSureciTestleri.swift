import Foundation
import Testing
@testable import StudyoCekirdek

/// Olayları toplayan kutu (testler akışı ayrı bir görevde tüketir; bekleme sınırlı yoklamayla yapılır).
final class OlayKutusu: @unchecked Sendable {
    private let kilit = NSLock()
    private var _olaylar: [SunucuOlayi] = []
    private var _bitti = false
    var olaylar: [SunucuOlayi] { kilit.withLock { _olaylar } }
    var bitti: Bool { kilit.withLock { _bitti } }
    var cikti: (kod: Int32, kuyruk: [String])? {
        for o in olaylar { if case .cikti(let k, let q) = o { return (k, q) } }
        return nil
    }
    var hazir: (port: Int, belirtec: String)? {
        for o in olaylar { if case .hazir(let p, let b) = o { return (p, b) } }
        return nil
    }
    func tuket(_ akis: AsyncStream<SunucuOlayi>) {
        Task.detached { [self] in
            for await o in akis { kilit.withLock { _olaylar.append(o) } }
            kilit.withLock { _bitti = true }
        }
    }
    /// Koşul sağlanana ya da süre dolana dek yoklar; koşulun sonucunu döner.
    func bekle(_ sn: Double, _ kosul: @Sendable () -> Bool) async -> Bool {
        let son = Date().addingTimeInterval(sn)
        while Date() < son {
            if kosul() { return true }
            if Task.isCancelled { break }            // iptalde yoklama döngüsü hemen çıkar (uyku iptalde anında döner)
            try? await Task.sleep(for: .milliseconds(25))
        }
        return kosul()
    }
}

func sahteYolu(_ ad: String) -> String {
    URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        .appendingPathComponent("Sahte").appendingPathComponent(ad).path
}

func bekciYolu() -> String {
    URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("sunucu-bekcisi.sh").path
}

func sahteKomut(_ betik: String, _ args: [String], yorumlayici: String = "/bin/bash", ekOrtam: [String: String] = [:]) -> SunucuKomutu {
    SunucuKomutu(
        calistirilabilir: URL(fileURLWithPath: "/bin/bash"),
        argumanlar: [bekciYolu(), yorumlayici, sahteYolu(betik)] + args,
        ortam: ["PATH": "/usr/bin:/bin", "HOME": NSHomeDirectory()].merging(ekOrtam) { $1 },
        dizin: URL(fileURLWithPath: NSTemporaryDirectory()))
}

func grupBos(_ pgid: pid_t) -> Bool {
    precondition(pgid > 1)
    return kill(-pgid, 0) == -1 && errno == ESRCH
}

/// Gövdeyi çalıştırır; ne olursa olsun sürecin grubunu durdurur (sızıntı yok).
func temizlikliCalistir(_ sunucu: SunucuSureci, _ govde: () async throws -> Void) async rethrows {
    do { try await govde() } catch { await sunucu.durdur(); throw error }
    await sunucu.durdur()
}

func gecici(_ ad: String) -> String {
    NSTemporaryDirectory() + "studyo-test-\(UUID().uuidString)-\(ad)"
}

@Suite(.serialized) struct SunucuSureciTestleri {
    static let belirtec = String(repeating: "0123456789abcdef", count: 4)

    @Test(arguments: [true, false]) func bekci_yalniz_bagli_sir_soketini_cocuga_gecirir(araciVar: Bool) async {
        let betik = araciVar ? #"""
        [ "$STUDYO_SIR_FD" = 4 ] || exit 40
        printf '%s\n' '{"v":1,"kimlik":"bekci","islem":"oku","sir":"claude"}' >&4 || exit 41
        IFS= read -r -t 3 yanit <&4 || exit 42
        [[ "$yanit" == *'"yok"'* && "$yanit" == *'"bekci"'* ]] || exit 43
        """# : #"""
        [ -z "${STUDYO_SIR_FD+x}" ] || exit 44
        if ( : <&4 ) 2>/dev/null; then exit 45; fi
        """#
        let komut = SunucuKomutu(calistirilabilir: URL(fileURLWithPath: "/bin/bash"),
                                 argumanlar: [bekciYolu(), "/bin/bash", "-c", betik],
                                 ortam: ["STUDYO_SIR_FD": "9"], dizin: URL(fileURLWithPath: NSTemporaryDirectory()))
        let araci = araciVar ? SirAraci(depo: BellekSirDeposu()) : nil
        let sunucu = SunucuSureci(komut: komut, kibarSinir: .seconds(1), terminSinir: .seconds(1), sirAraci: araci)
        let kutu = OlayKutusu()
        kutu.tuket(sunucu.baslat())
        await temizlikliCalistir(sunucu) {
            #expect(await kutu.bekle(6) { kutu.bitti })
            #expect(kutu.cikti?.kod == 0)
        }
    }

    @Test func bekci_izleyicisinin_uykusu_sir_kanalini_devralmaz() async throws {
        let dizin = URL(fileURLWithPath: gecici("bekci-izleyici"), isDirectory: true)
        try FileManager.default.createDirectory(at: dizin, withIntermediateDirectories: false)
        defer { try? FileManager.default.removeItem(at: dizin) }
        let uyku = dizin.appendingPathComponent("sleep")
        let sonuc = dizin.appendingPathComponent("sonuc")
        try Data(#"""
        #!/bin/bash
        if ( : <&4 ) 2>/dev/null || [ -n "${STUDYO_SIR_FD+x}" ]; then
          printf 'sizinti' > "$BEKCI_TEST_SONUC"
        else
          printf 'temiz' > "$BEKCI_TEST_SONUC"
        fi
        exec /bin/sleep "$@"
        """#.utf8).write(to: uyku)
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: uyku.path)
        let betik = """
        trap '' TERM
        echo http://127.0.0.1:4317/?b=\(Self.belirtec)
        while :; do /bin/sleep 0.2; done
        """
        let komut = SunucuKomutu(calistirilabilir: URL(fileURLWithPath: "/bin/bash"),
                                 argumanlar: [bekciYolu(), "/bin/bash", "-c", betik],
                                 ortam: ["PATH": "\(dizin.path):/usr/bin:/bin", "BEKCI_TEST_SONUC": sonuc.path,
                                         "STUDYO_BEKCI_KILL_SN": "1"], dizin: dizin)
        let sunucu = SunucuSureci(komut: komut, kibarSinir: .seconds(1), terminSinir: .seconds(1),
                                  sirAraci: SirAraci(depo: BellekSirDeposu()))
        let kutu = OlayKutusu()
        kutu.tuket(sunucu.baslat())
        try await temizlikliCalistir(sunucu) {
            try #require(await kutu.bekle(6) { kutu.hazir != nil })
            sunucu.stdinKapat()
            try #require(await kutu.bekle(6) { kutu.bitti })
            #expect(try String(contentsOf: sonuc, encoding: .utf8) == "temiz")
        }
    }

    @Test func hazir_olayi_ve_belirtec_tutulmaz() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["hazir"]), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            #expect(kutu.hazir?.port == 4317)
            #expect(kutu.hazir?.belirtec == Self.belirtec)
            // stderr halkası dolsun diye durdur; çıkış olayında halka belirteç içermemeli
            await s.durdur()
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            let kuyruk = kutu.cikti?.kuyruk ?? []
            #expect(kuyruk.contains("stderr satiri"))
            #expect(kuyruk.allSatisfy { !$0.contains(Self.belirtec) })
            #expect(kutu.olaylar.filter { if case .hazir = $0 { return true }; return false }.count == 1)
        }
    }

    @Test func stderrdeki_belirtec_satiri_halkaya_girmez() async throws {
        // Savunma: stderr'e yanlışlıkla belirteç satırı yazılsa bile halkada tutulmaz.
        let s = SunucuSureci(komut: SunucuKomutu(
            calistirilabilir: URL(fileURLWithPath: "/bin/bash"),
            argumanlar: [bekciYolu(), "/bin/bash", "-c", "echo http://127.0.0.1:4317/?b=\(Self.belirtec) >&2; echo diger >&2; exit 3"],
            ortam: ["PATH": "/usr/bin:/bin"], dizin: URL(fileURLWithPath: "/tmp")))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            #expect(kutu.cikti?.kod == 3)
            let kuyruk = kutu.cikti?.kuyruk ?? []
            #expect(kuyruk.contains("diger"))
            #expect(kuyruk.allSatisfy { !$0.contains(Self.belirtec) })
        }
    }

    @Test func durdur_temiz_kapanis() async throws {
        let isaret = gecici("isaret")
        defer { try? FileManager.default.removeItem(atPath: isaret) }
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["temiz", isaret]))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            let pgid = try #require(s.pgid)
            let t0 = Date()
            await s.durdur()
            #expect(Date().timeIntervalSince(t0) <= 16)   // kibarSinir 12 + SIGTERM sonrası
            #expect(FileManager.default.fileExists(atPath: isaret))
            #expect(grupBos(pgid))
            #expect(kutu.cikti != nil)
        }
    }

    @Test func durdur_inatciyi_oldurur() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["inatci"]))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            let pgid = try #require(s.pgid)
            let t0 = Date()
            await s.durdur()
            #expect(Date().timeIntervalSince(t0) <= 17)   // 12 + 3 + SIGKILL payı
            #expect(grupBos(pgid))
        }
    }

    @Test func cokme_bekci_grubu_sonlandirir() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["hazir"]), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            let pgid = try #require(s.pgid)
            s.stdinKapat()
            #expect(await kutu.bekle(5) { grupBos(pgid) })
        }
    }

    @Test func cokme_inatci_sunucuyu_kisa_gecikmeyle_kill_eder() async throws {
        // Uygulama çöktü (stdin EOF): grup TERM'i inatçı çocuk yok sayar; STUDYO_BEKCI_KILL_SN sonra grup SIGKILL alır.
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["inatci"], ekOrtam: ["STUDYO_BEKCI_KILL_SN": "1"]), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            let pgid = try #require(s.pgid)
            s.stdinKapat()
            #expect(await kutu.bekle(8) { grupBos(pgid) })
            #expect(await kutu.bekle(5) { kutu.cikti != nil })
        }
    }

    @Test func kendiliginden_cikan_sunucu_bekleyen_surec_birakmaz() async throws {
        // Normal yol: çocuk erken çıkar; bekçi (ve izleyicisi) hemen kapanır, grupta uyuyan süreç kalmaz.
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["erken"], ekOrtam: ["STUDYO_BEKCI_KILL_SN": "30"]), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            let pgid = try #require(s.pgid)
            s.stdinKapat()   // bekçinin EOF yolu da çalışsın: çocuk gitmiş olsa da grupta bekleyen süreç kalmamalı
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            #expect(await kutu.bekle(3) { grupBos(pgid) })
        }
    }

    @Test func torun_grupta_olur() async throws {
        let pidDosyasi = gecici("torun")
        defer { try? FileManager.default.removeItem(atPath: pidDosyasi) }
        let s = SunucuSureci(komut: sahteKomut("torun-tutan-sunucu.sh", [pidDosyasi]), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            let ham = try String(contentsOfFile: pidDosyasi, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
            let torun = try #require(pid_t(ham))
            #expect(kill(torun, 0) == 0)
            await s.durdur()
            #expect(await kutu.bekle(3) { kill(torun, 0) == -1 && errno == ESRCH })
        }
    }

    @Test func erken_cikis_stderr_kuyrugu() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["erken"]))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            let c = try #require(kutu.cikti)
            #expect(c.kod == 1)
            #expect(c.kuyruk.count == 50)
            #expect(c.kuyruk.last == "hata satiri 60")
            #expect(c.kuyruk.first == "hata satiri 11")
            #expect(kutu.hazir == nil)
            #expect(await kutu.bekle(5) { kutu.bitti })
        }
    }

    @Test func acilis_zaman_asimi() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["sessiz"]), acilisSiniri: .seconds(1), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(15) { kutu.cikti != nil })
            #expect(kutu.hazir == nil)
            let pgid = try #require(s.pgid)
            #expect(await kutu.bekle(5) { grupBos(pgid) })
            let h = acilisHatasiSiniflandir(kod: kutu.cikti?.kod ?? 0, stderr: kutu.cikti?.kuyruk ?? [])
            #expect(h.tur == .zamanAsimi)
            #expect(h.ileti == "sunucu 1 sn içinde açılmadı")
        }
    }

    @Test func baslatilamayan_komut_cikti_verir() async throws {
        let s = SunucuSureci(komut: SunucuKomutu(
            calistirilabilir: URL(fileURLWithPath: "/yok/bash"), argumanlar: [], ortam: [:], dizin: URL(fileURLWithPath: "/tmp")))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(5) { kutu.cikti != nil })
            #expect(kutu.cikti?.kod == 127)
            #expect(s.pgid == nil)
        }
    }

    @Test func sigpipe_cocukta_varsayilan() async throws {
        let s = SunucuSureci(komut: SunucuKomutu(
            calistirilabilir: URL(fileURLWithPath: "/bin/bash"),
            argumanlar: [bekciYolu(), "/bin/bash", "-c", "kill -PIPE $$; sleep 5"],
            ortam: ["PATH": "/usr/bin:/bin"], dizin: URL(fileURLWithPath: "/tmp")))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            #expect(kutu.cikti?.kod == 128 + SIGPIPE)
        }
    }

    @Test func lider_cikinca_artik_temizlenir() async throws {
        let pidDosyasi = gecici("artik")
        defer { try? FileManager.default.removeItem(atPath: pidDosyasi) }
        let s = SunucuSureci(komut: SunucuKomutu(
            calistirilabilir: URL(fileURLWithPath: "/bin/bash"),
            argumanlar: [bekciYolu(), "/bin/bash", "-c", "sleep 300 & echo $! > \"$0\"; exit 3", pidDosyasi],
            ortam: ["PATH": "/usr/bin:/bin"], dizin: URL(fileURLWithPath: "/tmp")), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            #expect(kutu.cikti?.kod == 3)
            let ham = try String(contentsOfFile: pidDosyasi, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
            let artik = try #require(pid_t(ham))
            // durdur() çağrılmadan artık ölmeli ve akış bitmeli
            #expect(await kutu.bekle(8) { kill(artik, 0) == -1 && errno == ESRCH })
            #expect(await kutu.bekle(5) { kutu.bitti })
            let pgid = try #require(s.pgid)
            #expect(await kutu.bekle(3) { grupBos(pgid) })
        }
    }

    @Test func term_bir_kez_gelir_grup_sinyali() async throws {
        let isaret = gecici("sayac")
        defer { try? FileManager.default.removeItem(atPath: isaret) }
        let s = SunucuSureci(komut: sahteKomut("sayac-sunucu.pl", [isaret], yorumlayici: "/usr/bin/perl"), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            let pgid = try #require(s.pgid)
            #expect(kill(-pgid, SIGTERM) == 0)
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            #expect(kutu.cikti?.kod == 0)
            let satirlar = ((try? String(contentsOfFile: isaret, encoding: .utf8)) ?? "").split(separator: "\n")
            #expect(satirlar.count == 1)
        }
    }

    @Test func term_bir_kez_gelir_stdin_eof() async throws {
        let isaret = gecici("sayac")
        defer { try? FileManager.default.removeItem(atPath: isaret) }
        let s = SunucuSureci(komut: sahteKomut("sayac-sunucu.pl", [isaret], yorumlayici: "/usr/bin/perl"), kibarSinir: .seconds(1), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(10) { kutu.hazir != nil })
            s.stdinKapat()
            #expect(await kutu.bekle(10) { kutu.cikti != nil })
            #expect(kutu.cikti?.kod == 0)
            let satirlar = ((try? String(contentsOfFile: isaret, encoding: .utf8)) ?? "").split(separator: "\n")
            #expect(satirlar.count == 1)
        }
    }

    @Test func zaman_asimindan_sonraki_belirtec_hazir_vermez() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["gec"]), acilisSiniri: .seconds(1), kibarSinir: .seconds(3), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(15) { kutu.cikti != nil })
            #expect(kutu.hazir == nil)
            #expect(kutu.olaylar.count == 1)
        }
    }

    @Test func durdur_baslayinca_hazir_vermez() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["gec"]), kibarSinir: .seconds(3), terminSinir: .seconds(1))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(5) { s.pgid != nil })
            await s.durdur()
            #expect(await kutu.bekle(5) { kutu.cikti != nil })
            #expect(kutu.hazir == nil)
        }
    }

    @Test func durdur_baslattan_once_surec_baslatmaz() async throws {
        let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["hazir"]))
        await s.durdur()
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(5) { kutu.cikti != nil })
            #expect(s.pgid == nil)
            #expect(kutu.hazir == nil)
        }
    }

    @Test func durdur_baslatla_yarisinca_surec_kalmaz() async throws {
        for _ in 0..<5 {
            let s = SunucuSureci(komut: sahteKomut("sahte-sunucu.sh", ["hazir"]), kibarSinir: .seconds(1), terminSinir: .seconds(1))
            let kutu = OlayKutusu()
            await withTaskGroup(of: Void.self) { g in
                g.addTask { kutu.tuket(s.baslat()) }
                g.addTask { await s.durdur() }
            }
            try await temizlikliCalistir(s) {
                #expect(await kutu.bekle(10) { kutu.cikti != nil })
                if let pgid = s.pgid {
                    // spawn durdur'dan önce olduysa grup durdurulmuş olmalı; sonra olduysa hiç başlamamış (pgid nil)
                    #expect(await kutu.bekle(8) { grupBos(pgid) })
                }
            }
        }
    }

    @Test func eksik_bekci_betigi_depoYok() async throws {
        let s = SunucuSureci(komut: SunucuKomutu(
            calistirilabilir: URL(fileURLWithPath: "/bin/bash"), argumanlar: ["/yok/sunucu-bekcisi.sh", "x"], ortam: [:], dizin: URL(fileURLWithPath: "/tmp")))
        let kutu = OlayKutusu()
        kutu.tuket(s.baslat())
        try await temizlikliCalistir(s) {
            #expect(await kutu.bekle(5) { kutu.cikti != nil })
            #expect(kutu.cikti?.kod == 127)
            let h = acilisHatasiSiniflandir(kod: 127, stderr: kutu.cikti?.kuyruk ?? [])
            #expect(h.tur == .depoYok)
        }
    }
}
