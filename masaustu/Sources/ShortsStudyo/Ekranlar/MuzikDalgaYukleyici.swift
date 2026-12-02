import AudioToolbox
import AVFoundation
import CoreMedia
import Foundation
import Observation
import StudyoCekirdek

@MainActor @Observable
final class MuzikDalgaYukleyici {
    static let ortak = MuzikDalgaYukleyici()
    private static let kovaSayisi = 120
    private static let eszamanliSinir = 2
    private static let onbellek: NSCache<NSURL, NSArray> = {
        let depo = NSCache<NSURL, NSArray>()
        depo.countLimit = 128
        return depo
    }()

    private struct Istek {
        let kimlik: UUID
        let adres: URL
        let agIstegi: URLRequest
        let sonuc: CheckedContinuation<[Float], Never>
    }

    @ObservationIgnored private var bekleyenler: [Istek] = []
    @ObservationIgnored private var calisanlar: [UUID: Task<[Float], Never>] = [:]

    func yukle(url: URL, cerez: HTTPCookie?) async -> [Float] {
        guard !Task.isCancelled else { return [] }
        // Medya URL'si parça kimliğini ve yerel sunucuyu içerir.
        if let tepeler = Self.onbellek.object(forKey: url as NSURL) as? [Float] { return tepeler }

        var istek = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
        istek.httpShouldHandleCookies = false
        if let cerez {
            for (baslik, deger) in HTTPCookie.requestHeaderFields(with: [cerez]) {
                istek.setValue(deger, forHTTPHeaderField: baslik)
            }
        }
        let kimlik = UUID()
        return await withTaskCancellationHandler {
            await withCheckedContinuation { sonuc in
                guard !Task.isCancelled else { sonuc.resume(returning: []); return }
                bekleyenler.append(Istek(kimlik: kimlik, adres: url, agIstegi: istek, sonuc: sonuc))
                sirayiIlerle()
            }
        } onCancel: {
            Task { @MainActor in self.iptal(kimlik) }
        }
    }

    private func iptal(_ kimlik: UUID) {
        if let sira = bekleyenler.firstIndex(where: { $0.kimlik == kimlik }) {
            bekleyenler.remove(at: sira).sonuc.resume(returning: [])
        } else {
            // Okuyucu işini bırakana kadar yuvası dolu kalır.
            calisanlar[kimlik]?.cancel()
        }
    }

    private func sirayiIlerle() {
        while calisanlar.count < Self.eszamanliSinir, !bekleyenler.isEmpty {
            let istek = bekleyenler.removeFirst()
            if let tepeler = Self.onbellek.object(forKey: istek.adres as NSURL) as? [Float] {
                istek.sonuc.resume(returning: tepeler)
                continue
            }
            let agIstegi = istek.agIstegi
            let kovaSayisi = Self.kovaSayisi
            let gorev = Task.detached(priority: .utility) {
                (try? await Self.hesapla(agIstegi, kova: kovaSayisi)) ?? []
            }
            calisanlar[istek.kimlik] = gorev
            Task {
                let tepeler = await gorev.value
                calisanlar.removeValue(forKey: istek.kimlik)
                if !gorev.isCancelled, !tepeler.isEmpty {
                    Self.onbellek.setObject(tepeler as NSArray, forKey: istek.adres as NSURL)
                }
                istek.sonuc.resume(returning: gorev.isCancelled ? [] : tepeler)
                sirayiIlerle()
            }
        }
    }

    private nonisolated static func hesapla(_ istek: URLRequest, kova: Int) async throws -> [Float] {
        try Task.checkCancellation()
        let ayar = URLSessionConfiguration.ephemeral
        ayar.httpShouldSetCookies = false
        ayar.httpCookieAcceptPolicy = .never
        ayar.httpCookieStorage = nil
        ayar.urlCache = nil
        ayar.connectionProxyDictionary = [:]
        let oturum = URLSession(configuration: ayar, delegate: MuzikMedyaYonlendirmeEngeli(), delegateQueue: nil)
        defer { oturum.finishTasksAndInvalidate() }

        let (indirilen, yanit) = try await oturum.download(for: istek)
        let dosyalar = FileManager.default
        defer { try? dosyalar.removeItem(at: indirilen) }
        guard let http = yanit as? HTTPURLResponse, http.statusCode == 200, http.mimeType == "audio/wav" else { return [] }
        try Task.checkCancellation()

        let wav = dosyalar.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathExtension("wav")
        try dosyalar.moveItem(at: indirilen, to: wav)
        defer { try? dosyalar.removeItem(at: wav) }

        let varlik = AVURLAsset(url: wav, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
        guard let iz = try await varlik.loadTracks(withMediaType: .audio).first else { return [] }
        let aralik = try await iz.load(.timeRange)
        let sure = aralik.duration.seconds
        guard sure.isFinite, sure > 0 else { return [] }
        try Task.checkCancellation()

        let okur = try AVAssetReader(asset: varlik)
        let cikti = AVAssetReaderTrackOutput(track: iz, outputSettings: [
            AVFormatIDKey: kAudioFormatLinearPCM,
            AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 32,
            AVLinearPCMIsFloatKey: true,
            AVLinearPCMIsBigEndianKey: false,
            AVLinearPCMIsNonInterleaved: false
        ])
        cikti.alwaysCopiesSampleData = false
        guard okur.canAdd(cikti) else { return [] }
        okur.add(cikti)
        guard okur.startReading() else { return [] }
        defer { if okur.status == .reading { okur.cancelReading() } }

        var tepeler = [Float](repeating: 0, count: kova)
        var ornekGoruldu = false
        while let paket = cikti.copyNextSampleBuffer() {
            try Task.checkCancellation()
            let baslangic = CMTimeSubtract(CMSampleBufferGetPresentationTimeStamp(paket), aralik.start).seconds
            let adet = CMSampleBufferGetNumSamples(paket)
            guard baslangic.isFinite, adet > 0,
                  let bicim = CMSampleBufferGetFormatDescription(paket),
                  let ses = CMAudioFormatDescriptionGetStreamBasicDescription(bicim)?.pointee,
                  ses.mChannelsPerFrame == 1, ses.mBitsPerChannel == 32,
                  ses.mSampleRate.isFinite, ses.mSampleRate > 0,
                  let veri = CMSampleBufferGetDataBuffer(paket) else { return [] }

            var ornekler = [Float](repeating: 0, count: adet)
            let kopya = ornekler.withUnsafeMutableBytes { baytlar in
                CMBlockBufferCopyDataBytes(veri, atOffset: 0, dataLength: baytlar.count,
                                           destination: baytlar.baseAddress!)
            }
            guard kopya == kCMBlockBufferNoErr else { return [] }
            let baslangicKovasi = baslangic / sure * Double(kova)
            let adim = Double(kova) / (sure * ses.mSampleRate)
            for (sira, ornek) in ornekler.enumerated() where ornek.isFinite {
                let kutu = Int(min(Double(kova - 1), max(0, baslangicKovasi + Double(sira) * adim)))
                tepeler[kutu] = max(tepeler[kutu], abs(ornek))
            }
            ornekGoruldu = true
        }
        guard okur.status == .completed, ornekGoruldu else { return [] }
        return tepeDegerleri(tepeler, kova: kova)
    }
}

/// Yerel oturum çerezi başka bir adrese gönderilmez.
private final class MuzikMedyaYonlendirmeEngeli: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
