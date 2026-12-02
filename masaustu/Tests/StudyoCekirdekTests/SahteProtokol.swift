import Foundation

/// Kayıtlı yanıtları döndüren, gelen istekleri saklayan `URLProtocol` (ağ yok).
final class SahteProtokol: URLProtocol, @unchecked Sendable {
    enum Cevap {
        case yanit(durum: Int, basliklar: [String: String], govde: Data)
        case hata(URLError.Code)
        /// Başlıklar ve ilk parça gider, bağlantı hiç kapanmaz (`stopLoading` sayılır).
        case sonsuz(durum: Int, basliklar: [String: String], ilk: Data)
    }

    struct Kayit {
        var metot: String
        var url: URL
        var basliklar: [String: String]
        var govde: Data
        var zamanAsimi: TimeInterval
    }

    /// İstemci başına durum: yapılandırmadaki `X-Sahte-Anahtar` başlığıyla seçilir, paralel testler birbirini görmez.
    static let anahtarBasligi = "X-Sahte-Anahtar"

    private struct Durum {
        var kuyruk: [Cevap]
        var yollaraGore: [String: [Cevap]]
        var gelenler: [Kayit] = []
        var durdurulan: [URL] = []

        init(kuyruk: [Cevap] = [], yollaraGore: [String: [Cevap]] = [:]) {
            self.kuyruk = kuyruk
            self.yollaraGore = yollaraGore
        }

        mutating func cevap(yol: String) -> Cevap {
            if var cevaplar = yollaraGore[yol], let ilk = cevaplar.first {
                if cevaplar.count > 1 {
                    cevaplar.removeFirst()
                    yollaraGore[yol] = cevaplar
                }
                return ilk
            }
            return kuyruk.count > 1 ? kuyruk.removeFirst() : (kuyruk.first ?? .hata(.cannotConnectToHost))
        }
    }
    private static let kilit = NSLock()
    private static var durumlar: [String: Durum] = [:]

    /// Yanıtları sırayla verir (sonuncusu tükenince yinelenir) ve bu anahtara bağlı yeni bir yapılandırma döndürür.
    static func yapilandirma(anahtar: String, _ cevaplar: [Cevap], yollaraGore: [String: [Cevap]] = [:]) -> URLSessionConfiguration {
        kilit.lock()
        durumlar[anahtar] = Durum(kuyruk: cevaplar, yollaraGore: yollaraGore)
        kilit.unlock()
        let y = URLSessionConfiguration.ephemeral
        y.protocolClasses = [SahteProtokol.self]
        y.httpAdditionalHeaders = [anahtarBasligi: anahtar]
        return y
    }

    /// Bağlantısı `stopLoading` ile kapatılan istek sayısı (sonlanan ve iptal edilenler dahil).
    static func durdurulan(_ anahtar: String, yol: String) -> Int {
        kilit.lock(); defer { kilit.unlock() }
        return durumlar[anahtar]?.durdurulan.filter { $0.path == yol }.count ?? 0
    }

    static func istekler(_ anahtar: String) -> [Kayit] {
        kilit.lock(); defer { kilit.unlock() }
        return durumlar[anahtar]?.gelenler ?? []
    }

    static func json(_ durum: Int = 200, _ metin: String, basliklar: [String: String] = [:]) -> Cevap {
        .yanit(durum: durum, basliklar: basliklar.merging(["Content-Type": "application/json; charset=utf-8"]) { a, _ in a }, govde: Data(metin.utf8))
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    private var anahtar = ""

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
        var basliklar = request.allHTTPHeaderFields ?? [:]
        let anahtar = basliklar.removeValue(forKey: Self.anahtarBasligi) ?? ""
        self.anahtar = anahtar
        let kayit = Kayit(metot: request.httpMethod ?? "GET", url: request.url!, basliklar: basliklar,
                          govde: govde, zamanAsimi: request.timeoutInterval)
        let cevap: Cevap
        do {
            Self.kilit.lock(); defer { Self.kilit.unlock() }
            var d = Self.durumlar[anahtar] ?? Durum()
            d.gelenler.append(kayit)
            cevap = d.cevap(yol: kayit.url.path)
            Self.durumlar[anahtar] = d
        }
        switch cevap {
        case .hata(let kod):
            client?.urlProtocol(self, didFailWithError: URLError(kod))
        case .sonsuz(let durum, let b, let ilk):
            let r = HTTPURLResponse(url: request.url!, statusCode: durum, httpVersion: "HTTP/1.1", headerFields: b)!
            client?.urlProtocol(self, didReceive: r, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: ilk)
        case .yanit(let durum, let yanitBasliklari, let veri):
            let r = HTTPURLResponse(url: request.url!, statusCode: durum, httpVersion: "HTTP/1.1", headerFields: yanitBasliklari)!
            if (300..<400).contains(durum), let l = yanitBasliklari["Location"], let hedef = URL(string: l) {
                // Gerçek URLSession gibi: yönlendirme delegeye sorulur; izin verilirse yeni istek bu protokole gelir.
                client?.urlProtocol(self, wasRedirectedTo: URLRequest(url: hedef), redirectResponse: r)
            }
            client?.urlProtocol(self, didReceive: r, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: veri)
            client?.urlProtocolDidFinishLoading(self)
        }
    }

    override func stopLoading() {
        Self.kilit.lock(); defer { Self.kilit.unlock() }
        if let u = request.url { Self.durumlar[anahtar, default: Durum()].durdurulan.append(u) }
    }
}
