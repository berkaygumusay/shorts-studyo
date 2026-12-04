import Darwin
import Foundation

/// Uygulama ucu. Okuma ve yazma tek iş parçacığında yapılır. Süreç bekleyicisi bağlantıyı kapatabilir.
final class SirSoketi: @unchecked Sendable {
    static let cocukFd: Int32 = 4
    static let ortamAnahtari = "STUDYO_SIR_FD"

    private let kilit = NSLock()
    private var fd: Int32?
    private var girdiCiktiSuruyor = false
    private var kapatildi = false

    private init(fd: Int32) { self.fd = fd }

    deinit { kapat() }

    /// Çağıran çocuk ucunu spawn sonrasında (başarır ya da düşerse) kapatır.
    static func ciftAc() -> (uygulama: SirSoketi, cocuk: Int32)? {
        var uc: [Int32] = [-1, -1]
        guard socketpair(AF_UNIX, SOCK_STREAM, 0, &uc) == 0 else { return nil }
        var acik: Int32 = 1
        guard fcntl(uc[0], F_SETFD, FD_CLOEXEC) != -1,
              fcntl(uc[1], F_SETFD, FD_CLOEXEC) != -1,
              setsockopt(uc[0], SOL_SOCKET, SO_NOSIGPIPE, &acik, socklen_t(MemoryLayout<Int32>.size)) == 0 else {
            close(uc[0])
            close(uc[1])
            return nil
        }
        return (SirSoketi(fd: uc[0]), uc[1])
    }

    func dongu(araci: SirAraci, islemDurumu: (Bool) -> Void = { _ in }) {
        defer { kapat() }
        var satir = Data()
        var tampon = [UInt8](repeating: 0, count: 4096)
        while true {
            let n = girdiCikti { fd in
                tampon.withUnsafeMutableBytes { bayt in
                    var n: Int
                    repeat { n = read(fd, bayt.baseAddress, bayt.count) } while n < 0 && errno == EINTR
                    return n
                }
            }
            guard n > 0 else { return }
            for bayt in tampon.prefix(n) {
                if bayt == 0x0A {
                    guard !kilit.withLock({ kapatildi }) else { return }
                    let yazildi = autoreleasepool {
                        islemDurumu(true)
                        defer { islemDurumu(false) }
                        guard let yanit = araci.yanitla(satir: satir) else { return false }
                        return yaz(yanit)
                    }
                    guard yazildi else { return }
                    satir.removeAll(keepingCapacity: true)
                } else {
                    satir.append(bayt)
                    if satir.count > SirAraciIstegi.satirSiniri {
                        _ = araci.yanitla(satir: satir)
                        return
                    }
                }
            }
        }
    }

    func kapat() {
        kilit.withLock {
            guard !kapatildi, let fd else { return }
            kapatildi = true
            if girdiCiktiSuruyor {
                // Bekleyen read/send uyanır. İş parçacığı fd'yi sistem çağrısından döndüğünde bırakır.
                shutdown(fd, SHUT_RDWR)
            } else {
                close(fd)
                self.fd = nil
            }
        }
    }

    private func girdiCikti(_ islem: (Int32) -> Int) -> Int {
        let kullanilan = kilit.withLock { () -> Int32? in
            guard !kapatildi, let fd else { return nil }
            girdiCiktiSuruyor = true
            return fd
        }
        guard let kullanilan else { return -1 }
        defer {
            kilit.withLock {
                girdiCiktiSuruyor = false
                if kapatildi {
                    close(kullanilan)
                    fd = nil
                }
            }
        }
        return islem(kullanilan)
    }

    private func yaz(_ veri: Data) -> Bool {
        let sonuc = girdiCikti { fd in
            veri.withUnsafeBytes { bayt in
                guard let bas = bayt.baseAddress else { return -1 }
                var konum = 0
                while konum < bayt.count {
                    let n = send(fd, bas.advanced(by: konum), bayt.count - konum, 0)
                    if n < 0 && errno == EINTR { continue }
                    guard n > 0 else { return -1 }
                    konum += n
                }
                return konum
            }
        }
        return sonuc == veri.count
    }
}
