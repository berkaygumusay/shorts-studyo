import Foundation
import ImageIO
import Observation

/// Tek işin canlı JPEG'i. Meşgulken yalnız en yeni bildirim saklanır.
@MainActor @Observable
public final class SonKareYukleyici {
    public private(set) var gorsel: CGImage?
    public private(set) var gosterilen: SonKare?
    public var yukleniyor: Bool { gorev != nil }

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let ad: String
    @ObservationIgnored private var sonBildirim: SonKare?
    @ObservationIgnored private var bekleyen: SonKare?
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public init(api: StudyoAPI, ad: String) {
        self.api = api; self.ad = ad
    }

    deinit { gorev?.cancel() }

    public func yukle(_ kare: SonKare) {
        guard medyaAnahtariGecerli(kare.anahtar), kare != sonBildirim else { return }
        if let onceki = sonBildirim, let oncekiZaman = isoTarih(onceki.zaman),
           let yeniZaman = isoTarih(kare.zaman), yeniZaman < oncekiZaman { return }
        sonBildirim = kare
        if yukleniyor {
            bekleyen = kare
        } else {
            iste(kare)
        }
    }

    private func iste(_ kare: SonKare) {
        let api = self.api, ad = self.ad
        gorev = Task { [weak self] in
            defer { self?.istekBitti() }
            guard !Task.isCancelled else { return }
            let sonuc = await api.isMedyasi(ad: ad, anahtar: kare.anahtar)
            guard !Task.isCancelled, let self, let veri = sonuc.veri, gorselVerisiGecerli(veri),
                  veri.starts(with: [0xFF, 0xD8, 0xFF]),
                  let gorsel = gorselCoz(veri, enCokPiksel: 960) else { return }
            self.gorsel = gorsel
            self.gosterilen = kare
        }
    }

    private func istekBitti() {
        gorev = nil
        if let sonraki = bekleyen {
            bekleyen = nil
            iste(sonraki)
        }
    }

    public func durdur() {
        bekleyen = nil
        sonBildirim = nil
        // İptali işleyen istek dönene kadar ikinci bir istek başlatılmaz.
        gorev?.cancel()
    }
}
