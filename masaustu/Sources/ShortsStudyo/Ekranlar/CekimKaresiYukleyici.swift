@preconcurrency import AVFoundation
import Foundation
import Observation
import StudyoCekirdek

/// Bir video için kareleri sıraya alır. Her üreteç yalnız bir çekimden sorumludur.
@MainActor @Observable
final class CekimKaresiYukleyici {
    struct Zaman: Equatable, Sendable {
        let sira: Int
        let saniye: Double
    }

    struct Istek: Equatable {
        let isAdi: String
        let videoURL: URL
        let sha: String?
        let zamanlar: [Zaman]

        func anahtar(_ zaman: Zaman) -> String {
            // Kurgu değişirse aynı iş ve sıranın eski karesi kullanılmaz.
            "\(videoURL.absoluteString)|\(isAdi)|\(zaman.sira)|\(sha ?? "")|\(zaman.saniye)"
        }
    }

    struct VideoIstegi: Equatable {
        let url: URL
        let guncelleme: String
    }

    private static let enCokEszamanli = 4
    private static let onbellek: NSCache<NSString, CGImage> = {
        let depo = NSCache<NSString, CGImage>()
        depo.countLimit = 128
        return depo
    }()

    /// Stil kartlarının paylaştığı tek kare. Görünümün görevi iptal edilince üreteç de durur.
    static func videoKaresi(_ istek: VideoIstegi, oran: Double, cerez: HTTPCookie?, okuyucu: KanalMedyaOkuyucu? = nil) async -> CGImage? {
        let anahtar = "\(okuyucu?.kimlik ?? "")|video|\(istek.url.absoluteString)|\(istek.guncelleme)|\(oran)" as NSString
        if let kare = onbellek.object(forKey: anahtar) { return kare }
        let video = VideoVarligi(url: istek.url, cerez: cerez, okuyucu: okuyucu)
        defer { withExtendedLifetime(video) {} }
        let varlik = video.varlik
        let uretici = kareUreticisi(varlik, enCokBoyut: Tema.Boy.kitaplikKareCozunurlugu)
        let sonuc: CGImage? = await withTaskCancellationHandler {
            guard !Task.isCancelled, let sure = try? await varlik.load(.duration),
                  sure.seconds.isFinite, sure.seconds > 0, !Task.isCancelled else { return nil }
            let zaman = CMTimeMultiplyByFloat64(sure, multiplier: oran)
            return try? await uretici.image(at: zaman).image
        } onCancel: {
            varlik.cancelLoading()
            uretici.cancelAllCGImageGeneration()
        }
        guard !Task.isCancelled, let sonuc else { return nil }
        onbellek.setObject(sonuc, forKey: anahtar)
        return sonuc
    }

    private(set) var kareler: [Int: CGImage] = [:]
    @ObservationIgnored private var istek: Istek?
    @ObservationIgnored private var varlik: VideoVarligi?
    @ObservationIgnored private var kanalKimligi = ""
    @ObservationIgnored private var bekleyen: ArraySlice<Zaman> = []
    @ObservationIgnored private var calisanlar: [UUID: AVAssetImageGenerator] = [:]
    @ObservationIgnored private var nesil = 0

    func yukle(_ yeni: Istek?, cerez: HTTPCookie?, okuyucu: KanalMedyaOkuyucu? = nil) {
        durdur()
        guard let yeni, !yeni.zamanlar.isEmpty else { return }
        istek = yeni
        kanalKimligi = okuyucu?.kimlik ?? ""
        varlik = VideoVarligi(url: yeni.videoURL, cerez: cerez, okuyucu: okuyucu)
        var eksikler: [Zaman] = []
        for zaman in yeni.zamanlar {
            if let kare = Self.onbellek.object(forKey: "\(kanalKimligi)|\(yeni.anahtar(zaman))" as NSString) {
                kareler[zaman.sira] = kare
            } else {
                eksikler.append(zaman)
            }
        }
        bekleyen = eksikler[...]
        siradakileriBaslat()
    }

    func durdur() {
        nesil += 1
        bekleyen = []
        istek = nil
        varlik = nil
        kareler = [:]
        // İptal edilenler de geri çağrıları gelene kadar dört yerden birini tutar.
        for uretici in calisanlar.values { uretici.cancelAllCGImageGeneration() }
    }

    private func siradakileriBaslat() {
        guard let varlik, let istek else { return }
        let nesil = self.nesil
        while calisanlar.count < Self.enCokEszamanli, let zaman = bekleyen.popFirst() {
            let kod = CMTime(seconds: zaman.saniye, preferredTimescale: 600)
            guard kod.isNumeric else { continue }
            let uretici = Self.kareUreticisi(varlik.varlik, enCokBoyut: 320)

            let kimlik = UUID()
            let anahtar = "\(kanalKimligi)|\(istek.anahtar(zaman))"
            calisanlar[kimlik] = uretici
            uretici.generateCGImagesAsynchronously(forTimes: [NSValue(time: kod)]) { @Sendable [weak self] _, kare, _, sonuc, _ in
                let gorsel = sonuc == .succeeded ? kare : nil
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    self.calisanlar.removeValue(forKey: kimlik)
                    if nesil == self.nesil, let gorsel {
                        Self.onbellek.setObject(gorsel, forKey: anahtar as NSString)
                        self.kareler[zaman.sira] = gorsel
                    }
                    self.siradakileriBaslat()
                }
            }
        }
    }

    private static func kareUreticisi(_ varlik: AVURLAsset, enCokBoyut: CGFloat) -> AVAssetImageGenerator {
        let uretici = AVAssetImageGenerator(asset: varlik)
        uretici.appliesPreferredTrackTransform = true
        uretici.maximumSize = CGSize(width: enCokBoyut, height: enCokBoyut)
        uretici.requestedTimeToleranceBefore = .zero
        uretici.requestedTimeToleranceAfter = .zero
        return uretici
    }
}
