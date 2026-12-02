import Foundation
import ImageIO
import Observation

/// Tek işin canlı JPEG'i. Meşgulken gelen kareler kuyruğa alınmaz.
@MainActor @Observable
public final class SonKareYukleyici {
    public private(set) var gorsel: CGImage?
    public private(set) var gosterilen: SonKare?
    public var yukleniyor: Bool { gorev != nil }

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let ad: String
    @ObservationIgnored private var sonBildirim: SonKare?
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public init(api: StudyoAPI, ad: String) {
        self.api = api; self.ad = ad
    }

    deinit { gorev?.cancel() }

    public func yukle(_ kare: SonKare) {
        guard medyaAnahtariGecerli(kare.anahtar), kare != sonBildirim else { return }
        sonBildirim = kare
        guard !yukleniyor else { return }
        let api = self.api, ad = self.ad
        gorev = Task { [weak self] in
            defer { self?.gorev = nil }
            guard !Task.isCancelled else { return }
            let sonuc = await api.isMedyasi(ad: ad, anahtar: kare.anahtar)
            guard !Task.isCancelled, let self, let veri = sonuc.veri, gorselVerisiGecerli(veri),
                  veri.starts(with: [0xFF, 0xD8, 0xFF]),
                  let gorsel = gorselCoz(veri, enCokPiksel: 960) else { return }
            self.gorsel = gorsel
            self.gosterilen = kare
        }
    }

    public func durdur() { gorev?.cancel() }
}
