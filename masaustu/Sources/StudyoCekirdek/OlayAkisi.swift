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

/// URLSession baytları satır satır verir. Art arda gelen satırlar kısa bir aralıkta birleştirilir,
/// tek gelen satır da bir sonrakini beklemeden iletilir.
private actor OlayParcasiTamponu {
    private let devam: AsyncThrowingStream<[UInt8], Error>.Continuation
    private var baytlar: [UInt8] = []
    private var zamanlayici: Task<Void, Never>?

    init(_ devam: AsyncThrowingStream<[UInt8], Error>.Continuation) { self.devam = devam }

    func ekle(_ satir: [UInt8]) {
        baytlar += satir
        if baytlar.count >= 64 * 1024 {
            bosalt()
        } else if zamanlayici == nil {
            zamanlayici = Task { [weak self] in
                try? await Task.sleep(for: .milliseconds(25))
                await self?.zamanDoldu()
            }
        }
    }

    private func zamanDoldu() {
        guard !Task.isCancelled else { return }
        bosalt()
    }

    private func bosalt() {
        zamanlayici?.cancel()
        zamanlayici = nil
        guard !baytlar.isEmpty else { return }
        devam.yield(baytlar)
        baytlar.removeAll(keepingCapacity: true)
    }

    func bitir(hata: Error? = nil) {
        bosalt()
        devam.finish(throwing: hata)
    }
}

/// `Istemci`nin sertleştirilmiş yapılandırması ve yönlendirme engeliyle, her akış için ayrı bir `URLSession`.
public struct URLOlayKaynagi: OlayKaynagi {
    let istemci: Istemci
    let yol: OlayYolu

    private let kanalNesli: Int

    public init(istemci: Istemci, yol: OlayYolu) {
        self.istemci = istemci
        self.yol = yol
        self.kanalNesli = istemci.secimNesli
    }

    public func ac(sonra: Int) async throws -> AsyncThrowingStream<[UInt8], Error> {
        if case .bolum(let kimlik) = yol, !Istemci.adGecerli(kimlik) { throw URLError(.badURL) }
        let istek = istemci.olayIstegi(yol: yol, sonra: sonra)
        guard istemci.secimNesli == kanalNesli else { throw CancellationError() }
        let oturum = istemci.olayOturumuYap()
        let baytlar: URLSession.AsyncBytes
        do {
            let (b, y) = try await oturum.bytes(for: istek)
            let durum = (y as? HTTPURLResponse)?.statusCode ?? 0
            guard durum == 200 else {
                if istek.value(forHTTPHeaderField: "X-Kanal") != nil, durum == 404 || durum == 409 {
                    var veri = Data()
                    for try await bayt in b {
                        veri.append(bayt)
                        if veri.count >= 64 * 1024 { break }
                    }
                    await istemci.kanalHatasiniBildir(durum: durum, veri: veri, istek: istek, nesil: kanalNesli)
                }
                throw OlayAkisiHatasi(durum: durum)
            }
            baytlar = b
        } catch {
            oturum.invalidateAndCancel()
            throw error
        }
        return AsyncThrowingStream { k in
            let parcalar = OlayParcasiTamponu(k)
            let okuma = Task {
                // Ham baytlar korunur. Tam satırlar, geriye dönük olayları toplu işlemek için birleştirilir.
                var satir: [UInt8] = []
                do {
                    for try await b in baytlar {
                        satir.append(b)
                        if b == 0x0A || b == 0x0D {
                            await parcalar.ekle(satir)
                            satir.removeAll(keepingCapacity: true)
                        }
                    }
                    if !satir.isEmpty { await parcalar.ekle(satir) }
                    await parcalar.bitir()
                } catch {
                    await parcalar.bitir(hata: error)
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

/// İş ekranları arasında saklanan veri. Akış ve geri çağrı her ekranın kendi yükleyicisine aittir.
@MainActor @Observable
final class OlayGecmisi {
    fileprivate var olaylar: [Olay] = []
    @ObservationIgnored fileprivate var sesZarfi: [Float]?
}

@MainActor @Observable
public final class OlayAkisi {
    public var olaylar: [Olay] { gecmis.olaylar }
    public private(set) var bagli = false
    private(set) var canli = CanliSurec()
    public var yeniOlay: ((Olay) -> Void)?

    static let enCok = 500
    static let enUzunBekleme = 30

    @ObservationIgnored private let kaynak: OlayKaynagi
    @ObservationIgnored private let olayCozucu: (Data) throws -> Olay
    @ObservationIgnored private let gecmis: OlayGecmisi
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?
    @ObservationIgnored private var nesil = 0
    @ObservationIgnored private var bekleyenCanli = CanliSurec()
    @ObservationIgnored private var sonCanliYayini: ContinuousClock.Instant?
    @ObservationIgnored nonisolated(unsafe) private var canliGorevi: Task<Void, Never>?
    private var sonSira: Int { olaylar.last?.sira ?? 0 }

    public convenience init(kaynak: OlayKaynagi, uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) }) {
        self.init(kaynak: kaynak, gecmis: OlayGecmisi(), uyu: uyu)
    }

    init(kaynak: OlayKaynagi, gecmis: OlayGecmisi,
         uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
         olayCozucu: @escaping (Data) throws -> Olay = { try StudyoJSON.coz(Olay.self, $0) }) {
        self.kaynak = kaynak
        self.gecmis = gecmis
        self.uyu = uyu
        self.olayCozucu = olayCozucu
    }

    deinit { gorev?.cancel(); canliGorevi?.cancel() }

    public func baslat() {
        guard gorev == nil else { return }
        // Sunucu ses zarfını numaralı yayımladıysa bu iş yeniden açıldığında imleç onu atlar.
        // Bu durumda yalnız mevcut bellek içi iş günlüğündeki zarfı geri al.
        if let sesZarfi = gecmis.sesZarfi {
            bekleyenCanli = CanliSurec(sesZarfi: sesZarfi)
            canliyiYayinla()
        }
        nesil += 1
        let benim = nesil
        let kaynak = self.kaynak, uyu = self.uyu
        // Döngü `self`i sahiplenmez: nesne bırakılınca görev biter (deinit iptal eder).
        let kutu = Zayif(self)
        gorev = Task { await Self.dongu(kutu: kutu, kaynak: kaynak, uyu: uyu, benim: benim) }
    }

    public func durdur() {
        nesil += 1
        gorev?.cancel()
        gorev = nil
        bagli = false
        canliGorevi?.cancel()
        canliGorevi = nil
        sonCanliYayini = nil
        bekleyenCanli = CanliSurec()
        if canli != bekleyenCanli { canli = bekleyenCanli }
    }

    private func gecerli(_ n: Int) -> Bool { n == nesil && !Task.isCancelled }

    private static func dongu(kutu: Zayif<OlayAkisi>, kaynak: OlayKaynagi, uyu: @Sendable (Duration) async -> Void, benim: Int) async {
        var sahip: OlayAkisi? { kutu.nesne }
        var bekleme = 1
        while sahip?.gecerli(benim) == true {
            do {
                guard let sonra = sahip?.sonSira else { return }
                let akis = try await kaynak.ac(sonra: sonra)
                // Güçlü referans askıya almaların (await) üstünden taşınmaz.
                guard acildi(sahip, benim) else { return }
                bekleme = 1
                var ayristirici = SSEAyristirici()
                for try await parca in akis {
                    guard let s = sahip, s.gecerli(benim) else { return }
                    s.isle(ayristirici.besle(parca), nesil: benim)
                    guard s.gecerli(benim) else { return }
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

    private func isle(_ parca: [SSEOlayi], nesil benim: Int) {
        var son = sonSira
        var yeni: [Olay] = []
        let alindi = Date.now
        for s in parca {
            // Geri çağrı akışı durdurabilir. O ana dek kabul edilenler bu parçanın güncellemesine girer.
            guard gecerli(benim) else { break }
            guard s.olay == "olay", let olay = try? olayCozucu(Data(s.veri.utf8)) else { continue }
            if olay.sira == 0 && s.id == nil {
                bekleyenCanli.uygula(olay, alindi: alindi)
                continue
            }
            guard olay.sira > son else { continue }
            son = olay.sira
            yeni.append(olay)
            if case .sesZarfi(_, let tepeler)? = olay.ek { gecmis.sesZarfi = tepeler }
            bekleyenCanli.uygula(olay, alindi: alindi)
            yeniOlay?(olay)
        }
        if !yeni.isEmpty { gecmis.olaylar = Array((gecmis.olaylar + yeni).suffix(Self.enCok)) }
        if gecerli(benim) { canliyiYayinla() }
    }

    /// Bir saniyelik pencereye gelen veriyi birleştirir. Video listesi tüm ekleri alır,
    /// kare ve ilerleme görünümü pencere başına en son durumu görür.
    private func canliyiYayinla() {
        guard canliGorevi == nil, bekleyenCanli != canli else { return }
        let simdi = ContinuousClock().now
        let kalan = sonCanliYayini.map { Duration.seconds(1) - (simdi - $0) } ?? .zero
        if kalan > .zero {
            let benim = nesil
            canliGorevi = Task { [weak self] in
                try? await Task.sleep(for: kalan)
                guard let self, self.gecerli(benim) else { return }
                self.canliGorevi = nil
                self.canliyiYayinla()
            }
            return
        }
        sonCanliYayini = simdi
        canli = bekleyenCanli
    }
}
