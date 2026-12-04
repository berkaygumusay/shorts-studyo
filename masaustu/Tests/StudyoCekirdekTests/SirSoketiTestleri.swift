import Darwin
import Foundation
import os
import Testing
@testable import StudyoCekirdek

@Suite struct SirSoketiTestleri {
    @Test func iki_istek_sirayla_ve_eof_ile_bitis() throws {
        let cift = try #require(SirSoketi.ciftAc())
        defer { close(cift.cocuk); cift.uygulama.kapat() }
        try zamanAsimiAyarla(cift.cocuk)
        let araci = SirAraci(depo: BellekSirDeposu())
        let bitti = DispatchSemaphore(value: 0)
        let durumlar = OSAllocatedUnfairLock(initialState: [Bool]())
        Thread.detachNewThread {
            cift.uygulama.dongu(araci: araci) { isleniyor in
                durumlar.withLock { $0.append(isleniyor) }
            }
            bitti.signal()
        }

        let yaz = #"{"v":1,"kimlik":"bir","islem":"yaz","sir":"youtube:istemci","deger":"test\nUTF-8: ç"}"#
        let oku = #"{"v":1,"kimlik":"iki","islem":"oku","sir":"youtube:istemci"}"#
        let ilk = Data(yaz.utf8)
        try gonder(Data(ilk.prefix(21)), fd: cift.cocuk)
        var kalan = Data(ilk.dropFirst(21))
        kalan.append(contentsOf: ("\n" + oku + "\n").utf8)
        try gonder(kalan, fd: cift.cocuk)

        let bir = try yanitOku(cift.cocuk)
        let iki = try yanitOku(cift.cocuk)
        #expect(bir["kimlik"] as? String == "bir" && bir["tamam"] as? Bool == true)
        #expect(iki["kimlik"] as? String == "iki" && iki["tamam"] as? Bool == true)
        let ayni = iki["deger"] as? String == "test\nUTF-8: ç"
        #expect(ayni)
        #expect(shutdown(cift.cocuk, SHUT_WR) == 0)
        #expect(bitti.wait(timeout: .now() + 5) == .success)
        #expect(durumlar.withLock { $0 } == [true, false, true, false])
        var bayt: UInt8 = 0
        #expect(read(cift.cocuk, &bayt, 1) == 0)
    }

    @Test func azami_satiri_asinca_yanit_vermeden_kapanir() throws {
        let cift = try #require(SirSoketi.ciftAc())
        defer { close(cift.cocuk); cift.uygulama.kapat() }
        try zamanAsimiAyarla(cift.cocuk)
        let bitti = DispatchSemaphore(value: 0)
        Thread.detachNewThread {
            cift.uygulama.dongu(araci: SirAraci(depo: BellekSirDeposu()))
            bitti.signal()
        }

        try gonder(Data(repeating: 0x20, count: 64 * 1024 + 1), fd: cift.cocuk)
        #expect(bitti.wait(timeout: .now() + 5) == .success)
        var bayt: UInt8 = 0
        #expect(read(cift.cocuk, &bayt, 1) == 0)
    }

    private func zamanAsimiAyarla(_ fd: Int32) throws {
        var sure = timeval(tv_sec: 5, tv_usec: 0)
        var acik: Int32 = 1
        for ayar in [SO_RCVTIMEO, SO_SNDTIMEO] {
            try #require(setsockopt(fd, SOL_SOCKET, ayar, &sure, socklen_t(MemoryLayout<timeval>.size)) == 0)
        }
        try #require(setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &acik, socklen_t(MemoryLayout<Int32>.size)) == 0)
    }

    private func gonder(_ veri: Data, fd: Int32) throws {
        try veri.withUnsafeBytes { (bayt: UnsafeRawBufferPointer) in
            let bas = try #require(bayt.baseAddress)
            var konum = 0
            while konum < bayt.count {
                let n = send(fd, bas.advanced(by: konum), bayt.count - konum, 0)
                if n < 0 && errno == EINTR { continue }
                try #require(n > 0)
                konum += n
            }
        }
    }

    private func yanitOku(_ fd: Int32) throws -> [String: Any] {
        var veri = Data()
        var bayt: UInt8 = 0
        while veri.count <= 64 * 1024 {
            let n = read(fd, &bayt, 1)
            if n < 0 && errno == EINTR { continue }
            try #require(n == 1)
            if bayt == 0x0A { break }
            veri.append(bayt)
        }
        return try #require(try JSONSerialization.jsonObject(with: veri) as? [String: Any])
    }
}
