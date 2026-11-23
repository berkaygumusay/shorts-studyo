import Foundation
import Observation

/// Tek istek kuralı: bir tıklama yığını en çok bir POST üretir. Hata olursa kapı açılır ve ileti görünür; başarıda
/// kayıt (`anahtar`) değişene dek kapalı kalır, böylece henüz eski durumdayken ikinci POST gitmez.
@MainActor @Observable
public final class TekIstek {
    public private(set) var bekliyor = false
    public private(set) var hata: String?
    public private(set) var hataDurumu: Int?

    @ObservationIgnored private var kapali = false
    @ObservationIgnored private var anahtar: String?
    /// Her `gonder` ve her anahtar değişimi sayacı artırır; yalnız en son isteğin hatası kapıyı açar.
    @ObservationIgnored private var sira = 0
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public init() {}

    deinit { gorev?.cancel() }

    public func gonder<T: Sendable>(_ istek: @escaping () async -> ApiSonuc<T>, basari: @escaping (T) -> Void) {
        guard !kapali else { return }
        kapali = true
        bekliyor = true
        hata = nil
        hataDurumu = nil
        sira += 1
        let benim = sira
        let kutu = Zayif(self)
        gorev = Task {
            let s = await istek()
            guard !Task.isCancelled else { return }   // model bırakıldı
            switch s {
            case .tamam(_, let v):
                // Anahtar bu arada değişmiş olsa da sunucu işi yaptı: çağıran haberdar edilir.
                basari(v)
            case .hata(let durum, let ileti):
                kutu.nesne?.basarisiz(durum: durum, ileti: ileti, sira: benim)
            }
        }
    }

    private func basarisiz(durum: Int, ileti: String, sira benim: Int) {
        guard benim == sira else { return }
        kapali = false
        bekliyor = false
        hata = ileti
        hataDurumu = durum
    }

    /// Kayıt değişti: kapı açılır. Aynı anahtarla yinelenen çağrı kapıyı açmaz.
    public func anahtarDegisti(_ yeni: String) {
        guard yeni != anahtar else { return }
        anahtar = yeni
        sira += 1
        kapali = false
        bekliyor = false
    }
}
