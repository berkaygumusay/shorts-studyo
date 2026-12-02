import Observation

@MainActor @Observable
public final class YetenekliOkuma<T: Sendable & Equatable> {
    public enum Durum: Equatable { case gizli, yukleniyor, hazir(T), hata(String) }
    public private(set) var durum: Durum = .gizli

    @ObservationIgnored private let yetenekVar: @MainActor () -> Bool
    @ObservationIgnored private let oku: @Sendable () async -> ApiSonuc<T>
    @ObservationIgnored private var nesil = 0
    @ObservationIgnored private var sonVeri: T?
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public convenience init(yetenek: String, model: StudyoModeli, oku: @escaping @Sendable () async -> ApiSonuc<T>) {
        self.init(yetenekVar: { model.yetenek(yetenek) }, oku: oku)
    }

    init(yetenekVar: @escaping @MainActor () -> Bool, oku: @escaping @Sendable () async -> ApiSonuc<T>) {
        self.yetenekVar = yetenekVar
        self.oku = oku
    }

    deinit { gorev?.cancel() }

    public func baslat() { baslat(oncekiVeriyiKoru: true) }

    public func baslat(oncekiVeriyiKoru: Bool) {
        if !oncekiVeriyiKoru { sonVeri = nil }
        yukle(veriyiKoru: false)
    }
    public func yenile() { yukle(veriyiKoru: true) }

    public func uygula(_ deger: T) {
        durdur()
        sonVeri = deger
        durum = .hazir(deger)
    }

    public func durdur() {
        nesil += 1
        gorev?.cancel()
        gorev = nil
    }

    public var deger: T? {
        if case .hazir(let veri) = durum { return veri }
        return nil
    }

    private func yukle(veriyiKoru: Bool) {
        durdur()
        guard yetenekVar() else {
            sonVeri = nil
            durum = .gizli
            return
        }
        if veriyiKoru, let sonVeri {
            if deger == nil { durum = .hazir(sonVeri) }
        } else {
            durum = .yukleniyor
        }
        let benim = nesil, kutu = Zayif(self), oku = self.oku
        gorev = Task {
            guard !Task.isCancelled else { return }
            let sonuc = await oku()
            kutu.nesne?.bitti(sonuc, nesil: benim)
        }
    }

    private func bitti(_ sonuc: ApiSonuc<T>, nesil benim: Int) {
        guard nesil == benim else { return }
        gorev = nil
        switch sonuc {
        case .tamam(_, let veri):
            sonVeri = veri
            durum = .hazir(veri)
        case .hata(404, _):
            sonVeri = nil
            durum = .gizli
        case .hata(let durumKodu, let ileti):
            // Kayıt artık yoksa önceki başarılı okuma gösterilmez.
            if durumKodu == 410 { sonVeri = nil }
            if let sonVeri {
                if deger == nil { durum = .hazir(sonVeri) }
            } else {
                durum = .hata(ileti)
            }
        }
    }
}
