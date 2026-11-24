import Foundation

/// Çocuk sürecin komutu. İkisi de `/bin/bash <depo>/masaustu/sunucu-bekcisi.sh <komut…>` çalıştırır;
/// `ortam` çocuğa verilen TAM ortamdır (bkz. `cocukOrtami`), başka hiçbir şey kalıtılmaz.
public struct SunucuKomutu: Sendable {
    public var calistirilabilir: URL
    public var argumanlar: [String]
    public var ortam: [String: String]
    public var dizin: URL

    public init(calistirilabilir: URL, argumanlar: [String], ortam: [String: String], dizin: URL) {
        self.calistirilabilir = calistirilabilir
        self.argumanlar = argumanlar
        self.ortam = ortam
        self.dizin = dizin
    }

    private static func bekciyle(depo: URL, komut: [String], ortam: [String: String]) -> Self {
        Self(calistirilabilir: URL(fileURLWithPath: "/bin/bash"),
             argumanlar: [depo.appendingPathComponent("masaustu/sunucu-bekcisi.sh").path] + komut,
             ortam: ortam, dizin: depo)
    }

    /// `<depo>/motor.sh arayuz` (gerçek motor).
    public static func motor(depo: URL, ortam: [String: String]) -> Self {
        bekciyle(depo: depo, komut: [depo.appendingPathComponent("motor.sh").path, "arayuz"], ortam: ortam)
    }

    /// `npm --prefix <depo>/arayuz run duman:sunucu` (yalnız `sunucuKipiCoz` izin verirse).
    public static func duman(depo: URL, ortam: [String: String]) -> Self {
        bekciyle(depo: depo, komut: ["npm", "--prefix", depo.appendingPathComponent("arayuz").path, "run", "duman:sunucu"], ortam: ortam)
    }
}

public enum SunucuOlayi: Sendable {
    case hazir(port: Int, belirtec: String)
    case cikti(kod: Int32, stderrKuyrugu: [String])
}

/// Sunucuyu (bekçi üstünden) kendi süreç grubunda çalıştırır.
/// Sinyal yalnız bu sınıfın başlattığı ve kaydettiği `pgid`'e gider (asla 0, 1, -1); grup boşaldığı görüldükten
/// sonra `pgid` bir daha kullanılmaz (pid yeniden kullanımına karşı). Okuma/bekleme ayrı iş parçacıklarındadır;
/// `durdur` yalnız `Task.sleep` ile yoklar (işbirlikçi havuzu bloklamaz).
public final class SunucuSureci: @unchecked Sendable {
    static let halkaBoyu = 50
    static let satirSiniri = 8192

    private let komut: SunucuKomutu
    private let acilisSiniri: Duration
    private let kibarSinir: Duration
    private let terminSinir: Duration

    private let kilit = NSLock()
    private var baslatildi = false
    private var _pgid: pid_t?
    private var pgidAktif = false
    private var stdinFd: Int32 = -1
    private var halka: [String] = []
    private var hazirVerildi = false
    private var cikisGozlendi = false
    /// `durdur()` başladı ya da açılış sınırı doldu: yapışkan; `.hazir` düşer, yeni spawn yapılmaz.
    private var durduruluyor = false
    private var aktifDurdur = 0
    private var zamanAsimiSatiri: String?
    private var bitti = false
    private var devam: AsyncStream<SunucuOlayi>.Continuation?
    private let okuyucular = DispatchGroup()

    /// `kibarSinir` (SIGINT → SIGTERM) ve `terminSinir` (SIGTERM → SIGKILL) üretimde 12 ve 3 sn'dir; testler kısaltabilir.
    public init(komut: SunucuKomutu, acilisSiniri: Duration = .seconds(60), kibarSinir: Duration = .seconds(12), terminSinir: Duration = .seconds(3)) {
        self.komut = komut
        self.acilisSiniri = acilisSiniri
        self.kibarSinir = kibarSinir
        self.terminSinir = terminSinir
    }

    public var pgid: pid_t? { kilit.withLock { _pgid } }

    // MARK: başlatma

    /// Tek kullanımlık: ikinci çağrı hemen biten boş bir akış döner.
    public func baslat() -> AsyncStream<SunucuOlayi> {
        AsyncStream(bufferingPolicy: .unbounded) { c in
            let ilk = kilit.withLock { () -> Bool in
                if baslatildi { return false }
                baslatildi = true
                devam = c
                return true
            }
            guard ilk else { c.finish(); return }
            spawnEt()
        }
    }

    private func spawnEt() {
        signal(SIGPIPE, SIG_IGN)   // uygulama SIGPIPE'ı yok sayar; çocuğa SETSIGDEF ile varsayılan olarak verilir
        if let ilk = komut.argumanlar.first, ilk.hasPrefix("/"), !FileManager.default.fileExists(atPath: ilk) {
            baslatilamadi(baslatilamadiSatiri, kod: 127)
            return
        }
        var stdinBoru: [Int32] = [-1, -1], stdoutBoru: [Int32] = [-1, -1], stderrBoru: [Int32] = [-1, -1]
        func hepsiniKapat() { for fd in stdinBoru + stdoutBoru + stderrBoru where fd >= 0 { close(fd) } }
        guard pipe(&stdinBoru) == 0, pipe(&stdoutBoru) == 0, pipe(&stderrBoru) == 0 else {
            hepsiniKapat()
            baslatilamadi("sunucu başlatılamadı (boru açılamadı)", kod: 127)
            return
        }
        // Eşzamanlı başka spawn'lar bu uçları miras almasın (özellikle stdin'in yazma ucu: EOF bekçiyi tetikler).
        for fd in stdinBoru + stdoutBoru + stderrBoru { _ = fcntl(fd, F_SETFD, FD_CLOEXEC) }

        var eylemler: posix_spawn_file_actions_t?
        posix_spawn_file_actions_init(&eylemler)
        defer { posix_spawn_file_actions_destroy(&eylemler) }
        posix_spawn_file_actions_adddup2(&eylemler, stdinBoru[0], 0)
        posix_spawn_file_actions_adddup2(&eylemler, stdoutBoru[1], 1)
        posix_spawn_file_actions_adddup2(&eylemler, stderrBoru[1], 2)
        let dizinSonucu = posix_spawn_file_actions_addchdir_np(&eylemler, komut.dizin.path)

        var nitelik: posix_spawnattr_t?
        posix_spawnattr_init(&nitelik)
        defer { posix_spawnattr_destroy(&nitelik) }
        var varsayilan = sigset_t()
        sigemptyset(&varsayilan)
        for s in [SIGINT, SIGTERM, SIGPIPE] { sigaddset(&varsayilan, s) }
        var maske = sigset_t()
        sigemptyset(&maske)
        posix_spawnattr_setsigdefault(&nitelik, &varsayilan)
        posix_spawnattr_setsigmask(&nitelik, &maske)
        posix_spawnattr_setpgroup(&nitelik, 0)
        let bayraklar = POSIX_SPAWN_SETPGROUP | POSIX_SPAWN_SETSIGDEF | POSIX_SPAWN_SETSIGMASK | POSIX_SPAWN_CLOEXEC_DEFAULT
        posix_spawnattr_setflags(&nitelik, Int16(truncatingIfNeeded: bayraklar))

        let yol = komut.calistirilabilir.path
        var argv: [UnsafeMutablePointer<CChar>?] = ([yol] + komut.argumanlar).map { strdup($0) }
        argv.append(nil)
        var envp: [UnsafeMutablePointer<CChar>?] = komut.ortam.sorted { $0.key < $1.key }.map { strdup("\($0.key)=\($0.value)") }
        envp.append(nil)
        defer { for p in argv + envp { free(p) } }

        // Denetim, spawn ve pgid yayımı tek kilit altında: eşzamanlı `durdur()` ya spawn'dan önce (yeni süreç yok)
        // ya da pgid yayımlandıktan sonra (grubu durdurur) çalışır; arada kalan süreç olmaz.
        var pid: pid_t = 0
        var sonuc: Int32 = 0
        let durdurulmus = kilit.withLock { () -> Bool in
            if durduruluyor { return true }
            sonuc = dizinSonucu == 0 ? posix_spawn(&pid, yol, &eylemler, &nitelik, argv, envp) : dizinSonucu
            if sonuc == 0, pid > 1 {
                _pgid = pid
                pgidAktif = true
                stdinFd = stdinBoru[1]
            }
            return false
        }
        if durdurulmus {
            hepsiniKapat()
            baslatilamadi("sunucu başlatılmadan durduruldu", kod: 143)
            return
        }
        guard sonuc == 0, pid > 1 else {
            hepsiniKapat()
            let satir = (sonuc == ENOENT || sonuc == ENOTDIR) ? baslatilamadiSatiri : "sunucu başlatılamadı (hata \(sonuc))"
            baslatilamadi(satir, kod: 127)
            return
        }
        // Çocuğun uçlarını kapat; bizimkiler kalır.
        close(stdinBoru[0]); close(stdoutBoru[1]); close(stderrBoru[1])

        okuyucular.enter(); okuyucular.enter()
        let stdoutFd = stdoutBoru[0], stderrFd = stderrBoru[0]
        Thread.detachNewThread { [self] in
            var coz = SatirAyirici()
            okuDongusu(fd: stdoutFd) { bayt in coz.besle(bayt) { satir in stdoutSatiri(satir) } }
            coz.bitir { satir in stdoutSatiri(satir) }
            okuyucular.leave()
        }
        Thread.detachNewThread { [self] in
            var coz = SatirAyirici()
            okuDongusu(fd: stderrFd) { bayt in coz.besle(bayt) { satir in stderrSatiri(satir) } }
            coz.bitir { satir in stderrSatiri(satir) }
            okuyucular.leave()
        }
        Thread.detachNewThread { [self] in bekle(pid: pid) }

        let sn = acilisSiniri.saniye
        DispatchQueue.global().asyncAfter(deadline: .now() + sn) { [self] in acilisSiniriDoldu(sn: sn) }
    }

    private func baslatilamadi(_ satir: String, kod: Int32) {
        let c = kilit.withLock { () -> AsyncStream<SunucuOlayi>.Continuation? in
            bitti = true
            return devam
        }
        c?.yield(.cikti(kod: kod, stderrKuyrugu: [satir]))
        c?.finish()
    }

    // MARK: okuma

    private func okuDongusu(fd: Int32, _ isle: (UnsafeBufferPointer<UInt8>) -> Void) {
        let boy = 16384
        let tampon = UnsafeMutablePointer<UInt8>.allocate(capacity: boy)
        defer { tampon.deallocate(); close(fd) }
        while true {
            let n = read(fd, tampon, boy)
            if n > 0 { isle(UnsafeBufferPointer(start: tampon, count: n)); continue }
            if n < 0 && errno == EINTR { continue }
            break
        }
    }

    private func stdoutSatiri(_ satir: String) {
        // Satır yalnız belirteç için taranır ve hiçbir yerde tutulmaz.
        guard let b = belirtecSatiriCoz(satir) else { return }
        let c = kilit.withLock { () -> AsyncStream<SunucuOlayi>.Continuation? in
            if hazirVerildi || cikisGozlendi || durduruluyor { return nil }
            hazirVerildi = true
            return devam
        }
        c?.yield(.hazir(port: b.port, belirtec: b.belirtec))
    }

    private func stderrSatiri(_ satir: String) {
        // Savunma: belirteç satırı stderr'e düşse bile halkaya girmez.
        let satir = satir.hasSuffix("\r") ? String(satir.dropLast()) : satir
        let tutulacak = (belirtecSatiriCoz(satir) != nil || satir.contains("?b=")) ? "[belirteç satırı gizlendi]" : satir
        kilit.withLock {
            halka.append(tutulacak)
            if halka.count > Self.halkaBoyu { halka.removeFirst(halka.count - Self.halkaBoyu) }
        }
    }

    // MARK: bekleme / bitiş

    private func bekle(pid: pid_t) {
        // Önce toplamadan bekle (WNOWAIT): lider zombi iken pid yeniden kullanılamaz. Toplama ve "grup boş mu"
        // denetimi, sinyal gönderenlerle aynı kilit altında yapılır.
        var bilgi = siginfo_t()
        while waitid(P_PID, id_t(pid), &bilgi, WEXITED | WNOWAIT) == -1 && errno == EINTR {}
        var durum: Int32 = 0
        let artikVar = kilit.withLock { () -> Bool in
            while true {
                let r = waitpid(pid, &durum, 0)
                if r == -1 && errno == EINTR { continue }
                if r != pid { durum = 0 }
                break
            }
            cikisGozlendi = true
            if kill(-pid, 0) == -1 && errno == ESRCH { pgidAktif = false }
            return pgidAktif
        }
        let kod: Int32 = (durum & 0x7f) == 0 ? (durum >> 8) & 0xff : 128 + (durum & 0x7f)
        // Grupta artık varsa (sunucu zaten gitti) temizlenir; pgid canlı bırakılmaz.
        if artikVar { Task { await self.artiklariTemizle() } }
        // Torunlar boruları tutuyorsa sonsuza dek beklemeyiz.
        _ = okuyucular.wait(timeout: .now() + 2)
        let (c, kuyruk, fd) = kilit.withLock { () -> (AsyncStream<SunucuOlayi>.Continuation?, [String], Int32) in
            let f = stdinFd
            stdinFd = -1
            var k = halka
            if let z = zamanAsimiSatiri {
                k.append(z)
                if k.count > Self.halkaBoyu { k.removeFirst(k.count - Self.halkaBoyu) }
            }
            return (devam, k, f)
        }
        if fd >= 0 { close(fd) }
        c?.yield(.cikti(kod: kod, stderrKuyrugu: kuyruk))
        kilit.withLock { bitti = true }
        c?.finish()
    }

    private func acilisSiniriDoldu(sn: Double) {
        let devamEt = kilit.withLock { () -> Bool in
            if hazirVerildi || cikisGozlendi || bitti || durduruluyor { return false }
            durduruluyor = true   // bundan sonra gelen belirteç satırı düşer
            zamanAsimiSatiri = "sunucu \(Int(sn.rounded())) sn \(zamanAsimiEki)"
            return true
        }
        guard devamEt else { return }
        Task { await self.durdur() }
    }

    // MARK: durdurma

    /// Uygulama ölümü benzetimi (testler): bekçinin stdin'inin yazma ucunu kapatır.
    func stdinKapat() {
        let fd = kilit.withLock { () -> Int32 in let f = stdinFd; stdinFd = -1; return f }
        if fd >= 0 { close(fd) }
    }

    /// Grup boşsa (ESRCH) `pgid` bir daha kullanılmaz.
    private func grupBos() -> Bool {
        kilit.withLock {
            guard pgidAktif, let g = _pgid, g > 1 else { return true }
            if kill(-g, 0) == -1 && errno == ESRCH { pgidAktif = false; return true }
            return false
        }
    }

    private func gruptaSinyalVer(_ sinyal: Int32) -> Bool {
        kilit.withLock {
            guard pgidAktif, let g = _pgid, g > 1 else { return false }
            if kill(-g, sinyal) == -1 && errno == ESRCH { pgidAktif = false; return false }
            return true
        }
    }

    private func bosalmayiBekle(_ sure: Duration) async -> Bool {
        let saat = ContinuousClock()
        let son = saat.now.advanced(by: sure)
        while true {
            if grupBos() { return true }
            if saat.now >= son { return false }
            try? await Task.sleep(for: .milliseconds(100))
        }
    }

    /// Lider (bekçi) çıktı ama grupta artık var: sunucu zaten gitti, bu yüzden SIGTERM → SIGKILL; grup boşalınca pgid bırakılır.
    private func artiklariTemizle() async {
        // Bir `durdur()` sürüyorsa merdiveni o yürütür; çift sinyal gitmez.
        func durdurSuruyor() -> Bool { kilit.withLock { aktifDurdur > 0 } }
        if durdurSuruyor() { return }
        for (sinyal, sinir) in [(SIGTERM, terminSinir), (SIGKILL, .seconds(2))] as [(Int32, Duration)] {
            if durdurSuruyor() { return }
            guard gruptaSinyalVer(sinyal) else { return }
            if await bosalmayiBekle(sinir) { return }
        }
    }

    /// SIGINT → grup boşalana dek en çok `kibarSinir` → SIGTERM `terminSinir` → SIGKILL; sonra stdin borusu kapanır.
    public func durdur() async {
        kilit.withLock { durduruluyor = true; aktifDurdur += 1 }
        defer { kilit.withLock { aktifDurdur -= 1 } }
        let sirasi: [(Int32, Duration)] = [(SIGINT, kibarSinir), (SIGTERM, terminSinir), (SIGKILL, .seconds(2))]
        for (sinyal, sinir) in sirasi {
            guard gruptaSinyalVer(sinyal) else { break }
            if await bosalmayiBekle(sinir) { break }
        }
        stdinKapat()
        // Çıkış olayının teslimini (bekleyici iş parçacığı) kısa süre bekle.
        let var_ = kilit.withLock { baslatildi && _pgid != nil }
        guard var_ else { return }
        for _ in 0..<150 {
            if kilit.withLock({ bitti }) { return }
            try? await Task.sleep(for: .milliseconds(20))
        }
    }
}

extension Duration {
    var saniye: Double { Double(components.seconds) + Double(components.attoseconds) / 1e18 }
}

/// Bayt akışını `\n` ile satırlara böler (`\r` kırpılmaz); çok uzun satırın fazlası atılır.
struct SatirAyirici {
    private var tampon: [UInt8] = []

    mutating func besle(_ baytlar: UnsafeBufferPointer<UInt8>, _ satir: (String) -> Void) {
        for b in baytlar {
            if b == 0x0A {
                yayinla(satir)
            } else if tampon.count < SunucuSureci.satirSiniri {
                tampon.append(b)
            }
        }
    }

    mutating func bitir(_ satir: (String) -> Void) {
        if !tampon.isEmpty { yayinla(satir) }
    }

    private mutating func yayinla(_ satir: (String) -> Void) {
        // `\r` kırpılmaz (belirteç satırı tam eşleşmelidir); stderr gösterimi için `stderrSatiri` kırpar.
        satir(String(decoding: tampon, as: UTF8.self))
        tampon.removeAll(keepingCapacity: true)
    }
}
