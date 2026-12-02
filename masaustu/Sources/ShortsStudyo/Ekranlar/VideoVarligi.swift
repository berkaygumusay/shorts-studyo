@preconcurrency import AVFoundation
import SwiftUI
import UniformTypeIdentifiers
import StudyoCekirdek

private struct KanalMedyaAnahtari: EnvironmentKey {
    static let defaultValue: KanalMedyaOkuyucu? = nil
}

extension EnvironmentValues {
    var kanalMedyaOkuyucu: KanalMedyaOkuyucu? {
        get { self[KanalMedyaAnahtari.self] }
        set { self[KanalMedyaAnahtari.self] = newValue }
    }
}

/// Kanallı sunucuda AVFoundation'ın HTTP yerine kaynak yükleyiciyi çağırması için özel şema kullanılır.
/// Asıl URL ve byte aralıkları yönlendirmesiz, oturumlu API istemcisinden okunur.
@MainActor
final class VideoVarligi {
    let varlik: AVURLAsset
    private let yukleyici: VideoAralikYukleyici?   // AVAssetResourceLoader temsilciyi zayıf tutar.

    init(url: URL, cerez: HTTPCookie?, okuyucu: KanalMedyaOkuyucu?) {
        if let okuyucu, var bilesenler = URLComponents(url: url, resolvingAgainstBaseURL: false) {
            bilesenler.scheme = "studyo-video"
            if let yerel = bilesenler.url {
                let yukleyici = VideoAralikYukleyici(url: url, okuyucu: okuyucu)
                self.yukleyici = yukleyici
                varlik = AVURLAsset(url: yerel)
                varlik.resourceLoader.setDelegate(yukleyici, queue: .main)
                return
            }
        }
        yukleyici = nil
        let secenekler: [String: Any]? = cerez.map { [AVURLAssetHTTPCookiesKey: [$0]] }
        varlik = AVURLAsset(url: url, options: secenekler)
    }
}

private final class VideoAralikYukleyici: NSObject, AVAssetResourceLoaderDelegate {
    private let url: URL
    private let okuyucu: KanalMedyaOkuyucu
    private var gorevler: [ObjectIdentifier: Task<Void, Never>] = [:]

    init(url: URL, okuyucu: KanalMedyaOkuyucu) {
        self.url = url
        self.okuyucu = okuyucu
    }

    deinit { for gorev in gorevler.values { gorev.cancel() } }

    // Her iki temsilci çağrısı da varlığın ana kuyruğunda çalışır.
    func resourceLoader(_ resourceLoader: AVAssetResourceLoader,
                        shouldWaitForLoadingOfRequestedResource istek: AVAssetResourceLoadingRequest) -> Bool {
        let kimlik = ObjectIdentifier(istek)
        gorevler[kimlik] = Task { @MainActor [weak self, url, okuyucu] in
            do {
                try await Self.yukle(istek, url: url, okuyucu: okuyucu)
                if !Task.isCancelled { istek.finishLoading() }
            } catch {
                if !Task.isCancelled { istek.finishLoading(with: error) }
            }
            self?.gorevler.removeValue(forKey: kimlik)
        }
        return true
    }

    func resourceLoader(_ resourceLoader: AVAssetResourceLoader, didCancel istek: AVAssetResourceLoadingRequest) {
        gorevler.removeValue(forKey: ObjectIdentifier(istek))?.cancel()
    }

    @MainActor
    private static func yukle(_ istek: AVAssetResourceLoadingRequest, url: URL, okuyucu: KanalMedyaOkuyucu) async throws {
        let bilgi = istek.contentInformationRequest
        let veri = istek.dataRequest
        guard bilgi != nil || veri != nil else { throw URLError(.badServerResponse) }
        var ofset = veri.map { max($0.currentOffset, $0.requestedOffset) } ?? 0
        let (son, tasma) = (veri?.requestedOffset ?? 0).addingReportingOverflow(Int64(veri?.requestedLength ?? 1))
        guard !tasma, ofset >= 0, son >= ofset else { throw URLError(.badServerResponse) }
        var sinir = veri?.requestsAllDataToEndOfResource == true ? Int64.max : son
        guard bilgi != nil || ofset < sinir else { return }
        repeat {
            let parcaBoyu = max(1, min(sinir - ofset, 1024 * 1024))
            let parca = try await okuyucu.parca(url: url, baslangic: ofset, son: ofset + (parcaBoyu - 1))
            if let bilgi, bilgi.contentType == nil {
                bilgi.contentType = UTType(mimeType: parca.mimeTuru)?.identifier ?? UTType.mpeg4Movie.identifier
                bilgi.contentLength = parca.uzunluk
                bilgi.isByteRangeAccessSupported = true
            }
            veri?.respond(with: parca.veri)
            ofset += Int64(parca.veri.count)
            sinir = min(sinir, parca.uzunluk)
        } while veri != nil && ofset < sinir
    }
}
