import Foundation

/// Kayıtlı yanıtları döndüren, gelen istekleri saklayan `URLProtocol` (ağ yok).
final class SahteProtokol: URLProtocol, @unchecked Sendable {
    enum Cevap {
        case yanit(durum: Int, basliklar: [String: String], govde: Data)
        case hata(URLError.Code)
    }

    struct Kayit {
        var metot: String
        var url: URL
        var basliklar: [String: String]
        var govde: Data
        var zamanAsimi: TimeInterval
    }

    private static let kilit = NSLock()
    private static var kuyruk: [Cevap] = []
    private static var gelenler: [Kayit] = []

    /// Yanıtları sırayla verir; sonuncusu tükenince yinelenir.
    static func sifirla(_ cevaplar: [Cevap]) {
        kilit.lock(); defer { kilit.unlock() }
        kuyruk = cevaplar
        gelenler = []
    }

    static var istekler: [Kayit] {
        kilit.lock(); defer { kilit.unlock() }
        return gelenler
    }

    static func json(_ durum: Int = 200, _ metin: String, basliklar: [String: String] = [:]) -> Cevap {
        .yanit(durum: durum, basliklar: basliklar.merging(["Content-Type": "application/json; charset=utf-8"]) { a, _ in a }, govde: Data(metin.utf8))
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        var govde = Data()
        if let akis = request.httpBodyStream {
            akis.open()
            var tampon = [UInt8](repeating: 0, count: 4096)
            while akis.hasBytesAvailable {
                let n = akis.read(&tampon, maxLength: tampon.count)
                if n <= 0 { break }
                govde.append(tampon, count: n)
            }
            akis.close()
        } else if let b = request.httpBody {
            govde = b
        }
        let kayit = Kayit(metot: request.httpMethod ?? "GET", url: request.url!, basliklar: request.allHTTPHeaderFields ?? [:],
                          govde: govde, zamanAsimi: request.timeoutInterval)
        let cevap: Cevap
        do {
            Self.kilit.lock(); defer { Self.kilit.unlock() }
            Self.gelenler.append(kayit)
            cevap = Self.kuyruk.count > 1 ? Self.kuyruk.removeFirst() : (Self.kuyruk.first ?? .hata(.cannotConnectToHost))
        }
        switch cevap {
        case .hata(let kod):
            client?.urlProtocol(self, didFailWithError: URLError(kod))
        case .yanit(let durum, let basliklar, let veri):
            let r = HTTPURLResponse(url: request.url!, statusCode: durum, httpVersion: "HTTP/1.1", headerFields: basliklar)!
            if (300..<400).contains(durum), let l = basliklar["Location"], let hedef = URL(string: l) {
                // Gerçek URLSession gibi: yönlendirme delegeye sorulur; izin verilirse yeni istek bu protokole gelir.
                client?.urlProtocol(self, wasRedirectedTo: URLRequest(url: hedef), redirectResponse: r)
            }
            client?.urlProtocol(self, didReceive: r, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: veri)
            client?.urlProtocolDidFinishLoading(self)
        }
    }

    override func stopLoading() {}
}
