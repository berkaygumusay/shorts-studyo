import Foundation
import Observation

@MainActor @Observable
public final class BakimOturumu {
    public let okuma: YetenekliOkuma<BakimOzeti>
    public var temizlemeVar: Bool { model.yetenek("bakim_temizle") }
    public private(set) var bekliyor = false
    public private(set) var hata: String?
    public private(set) var kabulEdildi = false

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public init(api: any StudyoAPI, model: StudyoModeli) {
        self.api = api
        self.model = model
        okuma = model.bakimOkuma()
    }

    deinit { gorev?.cancel() }

    public func temizle(anahtarlar: [String], isler: [String]) {
        guard temizlemeVar, !bekliyor, !anahtarlar.isEmpty, !isler.isEmpty,
              anahtarlar.allSatisfy(BakimKalemi.temizlemeAnahtariGecerli) else { return }
        bekliyor = true
        hata = nil
        kabulEdildi = false
        gorev = Task { [weak self, api] in
            guard !Task.isCancelled else { return }
            let sonuc = await api.bakimTemizle(anahtarlar: anahtarlar, isler: isler)
            guard !Task.isCancelled else { return }
            switch sonuc {
            case .tamam(_, let yanit) where yanit.kabul:
                self?.kabulEdildi = true
                do { try await Task.sleep(for: .seconds(2)) } catch { return }
                guard !Task.isCancelled else { return }
                self?.okuma.yenile()
            case .tamam:
                self?.hata = "Temizlik sıraya alınamadı."
            case .hata(423, _):
                self?.hata = "Sunucu kilitli; temizlik yapılamadı"
            case .hata(_, let ileti):
                self?.hata = ileti
            }
            self?.bekliyor = false
            self?.gorev = nil
        }
    }

    public func durdur() {
        gorev?.cancel()
        gorev = nil
        bekliyor = false
        okuma.durdur()
    }
}
