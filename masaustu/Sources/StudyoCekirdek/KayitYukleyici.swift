import Foundation
import Observation

/// İlk okuma + SSE olayı / kenar listesi imzası değişince (en çok `enAz`'da bir) yeniden okuma (React `useKayit`).
/// Pencere içinde gelen tetik kaybolmaz: pencere dolunca bir kez okunur. Eski yanıt (sıra sayacı) yok sayılır.
/// Görevler yükleyiciyi sahiplenmez; bırakılınca iptal edilir.
@MainActor @Observable
public final class KayitYukleyici<T: Decodable & Sendable> {
    public private(set) var veri: T?
    public private(set) var hata: String?
    /// Kabul edilen (güncel) başarılı okuma sayısı: değişmeyen yanıt da sayılır (`veri` eşitken gözlem tetiklemez).
    public private(set) var okumaSayisi = 0
    /// Bir okuma sürüyor (ilk yükleme hatasından sonra "Yeniden oku" ilerleme gösterebilsin).
    public private(set) var okuyor = false
    public var olaylar: [Olay] { akis?.olaylar ?? [] }
    var canli: CanliSurec { akis?.canli ?? CanliSurec() }
    /// Kabul edilen kaydın okuma aralığı; kayıt canlı olayla karşılaştırılırken başlangıç kullanılır.
    private(set) var kayitOkumaBaslangici: Date?
    private(set) var kayitAlindi: Date?

    @ObservationIgnored private let oku: @Sendable () async -> ApiSonuc<T>
    @ObservationIgnored private let enAz: Duration
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored private let simdi: @Sendable () -> ContinuousClock.Instant
    @ObservationIgnored private let akis: OlayAkisi?
    @ObservationIgnored private var basladi = false
    @ObservationIgnored private var sayac = 0
    @ObservationIgnored private var zamanNo = 0
    @ObservationIgnored private var sonOkuma: ContinuousClock.Instant?
    /// İlk görülen imza temel çizgidir (React ile aynı): okuma tetiklemez; sonraki değişimler tetikler.
    @ObservationIgnored private var imza: String?
    @ObservationIgnored nonisolated(unsafe) private var zamanlayici: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var okumalar: [Int: Task<Void, Never>] = [:]

    public convenience init(oku: @escaping @Sendable () async -> ApiSonuc<T>, kaynak: OlayKaynagi?, enAz: Duration = .milliseconds(500),
                            uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
                            simdi: @escaping @Sendable () -> ContinuousClock.Instant = { .now }) {
        self.init(oku: oku, akis: kaynak.map { OlayAkisi(kaynak: $0, uyu: uyu) }, enAz: enAz, uyu: uyu, simdi: simdi)
    }

    init(oku: @escaping @Sendable () async -> ApiSonuc<T>, akis: OlayAkisi?, enAz: Duration = .milliseconds(500),
         uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
         simdi: @escaping @Sendable () -> ContinuousClock.Instant = { .now }) {
        self.oku = oku
        self.enAz = enAz
        self.uyu = uyu
        self.simdi = simdi
        self.akis = akis
        akis?.yeniOlay = { [weak self] olay in
            // Bu motor ekleri, numaralı yayımlansalar da kayıt değişikliği değildir.
            if olay.tur == .motor {
                switch olay.ek {
                case .bulunanVideo, .sesZarfi, .sonKare: return
                default: break
                }
            }
            self?.tetik()
        }
    }

    deinit {
        zamanlayici?.cancel()
        for g in okumalar.values { g.cancel() }
    }

    public func baslat() {
        guard !basladi else { return }
        basladi = true
        akis?.baslat()
        okuyup()
    }

    /// Durdurulduktan sonra sonuç, tetik ve elle yenileme etkisizdir.
    public func durdur() {
        basladi = false
        sayac += 1
        zamanNo += 1
        zamanlayici?.cancel(); zamanlayici = nil
        for g in okumalar.values { g.cancel() }
        okumalar = [:]
        okuyor = false
        akis?.durdur()
    }

    /// Kayıt imzası (kenar listesi satırı) değiştiyse okur; ilk çağrı yalnız temel çizgiyi kaydeder, aynı imza etkisizdir.
    public func imzaDegisti(_ yeni: String) {
        guard yeni != imza else { return }
        let ilk = imza == nil
        imza = yeni
        if !ilk { tetik() }
    }

    /// Elle yenileme: pencereyi beklemeden okur.
    public func yenile() {
        guard basladi else { return }
        okuyup()
    }

    private func tetik() {
        guard basladi, zamanlayici == nil else { return }   // bekleyen tetik zaten sondaki okumayı yapacak
        if let son = sonOkuma {
            let gecen = simdi() - son
            if gecen < enAz {
                zamanNo += 1
                let no = zamanNo, bekle = enAz - gecen
                let kutu = Zayif(self), uyu = self.uyu
                zamanlayici = Task {
                    await uyu(bekle)
                    guard !Task.isCancelled else { return }
                    kutu.nesne?.zamanDoldu(no)
                }
                return
            }
        }
        okuyup()
    }

    private func zamanDoldu(_ no: Int) {
        guard basladi, no == zamanNo else { return }
        zamanlayici = nil
        okuyup()
    }

    private func okuyup() {
        sayac += 1
        let no = sayac
        sonOkuma = simdi()
        okuyor = true
        let kutu = Zayif(self), oku = self.oku
        let baslangic = Date.now
        okumalar[no] = Task {
            let s = await oku()
            kutu.nesne?.bitti(s, no, baslangic: baslangic)
        }
    }

    private func bitti(_ s: ApiSonuc<T>, _ no: Int, baslangic: Date) {
        okumalar[no] = nil
        okuyor = !okumalar.isEmpty
        guard no == sayac, basladi else { return }
        switch s {
        case .tamam(_, let v):
            kayitOkumaBaslangici = baslangic
            kayitAlindi = .now
            veri = v
            hata = nil
            okumaSayisi += 1
        case .hata(_, let ileti):
            hata = ileti
        }
    }
}
