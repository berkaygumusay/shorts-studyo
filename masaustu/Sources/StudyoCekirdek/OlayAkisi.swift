import Foundation
import Observation

// Sunucunun SSE akışı (arayuz/src/sunucu.ts): `id: n\nevent: olay\ndata: {json}\n\n` blokları ve
// `: kalp atışı\n\n` yorumları. Ayrıştırma ham bayttan yapılır; `?sonra=<son sira>` ile sürdürülür.

public struct SSEOlayi: Equatable, Sendable {
    public var id: String?
    public var olay: String
    public var veri: String
    public init(id: String?, olay: String, veri: String) { self.id = id; self.olay = olay; self.veri = veri }
}

/// Parça parça beslenen SSE ayrıştırıcı. Satır sonu `\n`, `\r\n` ya da `\r`; satırlar ham bayt olarak
/// tamponlanır ve satır bitince UTF-8 çözülür (parçalar arasında bölünen çok baytlı karakterler bozulmaz).
public struct SSEAyristirici {
    private var satir: [UInt8] = []
    private var oncekiCR = false
    private var id: String?
    private var olay: String?
    private var veri: [String] = []

    public init() {}

    public mutating func besle(_ baytlar: some Sequence<UInt8>) -> [SSEOlayi] {
        var cikan: [SSEOlayi] = []
        for b in baytlar {
            if oncekiCR {
                oncekiCR = false
                if b == 0x0A { continue }   // `\r\n` çiftinin ikinci yarısı
            }
            if b == 0x0A || b == 0x0D {
                oncekiCR = b == 0x0D
                if let o = satiriIsle() { cikan.append(o) }
            } else {
                satir.append(b)
            }
        }
        return cikan
    }

    private mutating func satiriIsle() -> SSEOlayi? {
        defer { satir.removeAll(keepingCapacity: true) }
        if satir.isEmpty {
            defer { id = nil; olay = nil; veri = [] }
            let birlesik = veri.joined(separator: "\n")
            guard !birlesik.isEmpty else { return nil }
            return SSEOlayi(id: id, olay: olay ?? "message", veri: birlesik)
        }
        if satir[0] == 0x3A { return nil }   // yorum
        let ayrac = satir.firstIndex(of: 0x3A)
        let alan = String(decoding: satir[..<(ayrac ?? satir.endIndex)], as: UTF8.self)
        var deger: ArraySlice<UInt8> = ayrac.map { satir[satir.index(after: $0)...] } ?? []
        if deger.first == 0x20 { deger = deger.dropFirst() }
        let metin = String(decoding: deger, as: UTF8.self)
        switch alan {
        case "data": veri.append(metin)
        case "event": olay = metin
        case "id": id = metin
        default: break
        }
        return nil
    }
}

public protocol OlayKaynagi: Sendable {
    /// Akışı `sonra`'dan sonraki olaylar için açar; 200 değilse hata fırlatır. Akış tüketilmeyi bırakınca ya da
    /// çağıran görev iptal edilince bağlantı kapanır.
    func ac(sonra: Int) async throws -> AsyncThrowingStream<[UInt8], Error>
}

public struct OlayAkisiHatasi: Error, Equatable, Sendable {
    public var durum: Int
}

/// `Istemci`nin sertleştirilmiş yapılandırması ve yönlendirme engeliyle, her akış için ayrı bir `URLSession`.
public struct URLOlayKaynagi: OlayKaynagi {
    let istemci: Istemci
    let yol: OlayYolu

    public init(istemci: Istemci, yol: OlayYolu) { self.istemci = istemci; self.yol = yol }

    public func ac(sonra: Int) async throws -> AsyncThrowingStream<[UInt8], Error> {
        let istek = istemci.olayIstegi(yol: yol, sonra: sonra)
        let oturum = istemci.olayOturumuYap()
        let baytlar: URLSession.AsyncBytes
        do {
            let (b, y) = try await oturum.bytes(for: istek)
            guard let h = y as? HTTPURLResponse, h.statusCode == 200 else {
                oturum.invalidateAndCancel()
                throw OlayAkisiHatasi(durum: (y as? HTTPURLResponse)?.statusCode ?? 0)
            }
            baytlar = b
        } catch {
            oturum.invalidateAndCancel()
            throw error
        }
        return AsyncThrowingStream { k in
            let okuma = Task {
                // `.lines` yok: satır sınırında boşaltılan ham bayt parçaları verilir (olay gecikmez).
                var tampon: [UInt8] = []
                do {
                    for try await b in baytlar {
                        tampon.append(b)
                        if b == 0x0A || b == 0x0D { k.yield(tampon); tampon.removeAll(keepingCapacity: true) }
                    }
                    if !tampon.isEmpty { k.yield(tampon) }
                    k.finish()
                } catch {
                    k.finish(throwing: error)
                }
                oturum.invalidateAndCancel()
            }
            k.onTermination = { _ in
                okuma.cancel()
                oturum.invalidateAndCancel()
            }
        }
    }
}

/// Döngünün `OlayAkisi`ni sahiplenmemesi için zayıf referans.
final class ZayifKutu: @unchecked Sendable {
    weak var nesne: OlayAkisi?
    init(_ n: OlayAkisi) { nesne = n }
}

@MainActor @Observable
public final class OlayAkisi {
    public private(set) var olaylar: [Olay] = []
    public private(set) var bagli = false
    public var yeniOlay: ((Olay) -> Void)?

    static let enCok = 500
    static let enUzunBekleme = 30

    @ObservationIgnored private let kaynak: OlayKaynagi
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?
    @ObservationIgnored private var nesil = 0
    @ObservationIgnored private var enBuyuk = 0

    public init(kaynak: OlayKaynagi, uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) }) {
        self.kaynak = kaynak
        self.uyu = uyu
    }

    deinit { gorev?.cancel() }

    public func baslat() {
        guard gorev == nil else { return }
        nesil += 1
        let benim = nesil
        let kaynak = self.kaynak, uyu = self.uyu
        // Döngü `self`i sahiplenmez: nesne bırakılınca görev biter (deinit iptal eder).
        let kutu = ZayifKutu(self)
        gorev = Task { await Self.dongu(kutu: kutu, kaynak: kaynak, uyu: uyu, benim: benim) }
    }

    public func durdur() {
        nesil += 1
        gorev?.cancel()
        gorev = nil
        bagli = false
    }

    private func gecerli(_ n: Int) -> Bool { n == nesil && !Task.isCancelled }

    private static func dongu(kutu: ZayifKutu, kaynak: OlayKaynagi, uyu: @Sendable (Duration) async -> Void, benim: Int) async {
        var sahip: OlayAkisi? { kutu.nesne }
        var bekleme = 1
        while sahip?.gecerli(benim) == true {
            do {
                guard let sonra = sahip?.enBuyuk else { return }
                let akis = try await kaynak.ac(sonra: sonra)
                // Güçlü referans askıya almaların (await) üstünden taşınmaz.
                guard acildi(sahip, benim) else { return }
                bekleme = 1
                var ayristirici = SSEAyristirici()
                for try await parca in akis {
                    for o in ayristirici.besle(parca) {
                        // Olay başına denetim: `yeniOlay` içinde `durdur()` çağrılırsa kalan olaylar atılır.
                        guard let s = sahip, s.gecerli(benim) else { return }
                        s.isle(o)
                    }
                }
            } catch {}
            guard kapandi(sahip, benim) else { return }
            await uyu(.seconds(bekleme))
            bekleme = min(bekleme * 2, Self.enUzunBekleme)
        }
    }

    private static func acildi(_ s: OlayAkisi?, _ benim: Int) -> Bool {
        guard let s, s.gecerli(benim) else { return false }
        s.bagli = true
        return true
    }

    private static func kapandi(_ s: OlayAkisi?, _ benim: Int) -> Bool {
        guard let s, s.gecerli(benim) else { return false }
        s.bagli = false
        return true
    }

    private func isle(_ s: SSEOlayi) {
        guard s.olay == "olay",
              let olay = try? StudyoJSON.coz(Olay.self, Data(s.veri.utf8)),
              olay.sira > enBuyuk else { return }
        enBuyuk = olay.sira
        olaylar.append(olay)
        if olaylar.count > Self.enCok { olaylar.removeFirst(olaylar.count - Self.enCok) }
        yeniOlay?(olay)
    }
}
