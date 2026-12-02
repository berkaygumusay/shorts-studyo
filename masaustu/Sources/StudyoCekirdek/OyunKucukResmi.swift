import CoreGraphics
import Foundation
import Observation

public let OYUN_KUCUK_RESMI_YETENEGI = "oyun_kucuk_resmi"
let oyunKucukResmiOneki = "/api/oyun/"
private let yolParcasiKarakterleri = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

public func oyunKucukResimYolu(oyun: Oyun?, kisaAd: String, yetenek: Bool) -> String? {
    guard yetenek, !kisaAd.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
    if let oyun, oyun.kucukResimBelirtilmis {
        guard let yol = oyun.kucukResim, yol.hasPrefix(oyunKucukResmiOneki) else { return nil }
        return yol
    }
    guard let parca = kisaAd.addingPercentEncoding(withAllowedCharacters: yolParcasiKarakterleri) else { return nil }
    return "\(oyunKucukResmiOneki)\(parca)/kucuk-resim"
}

@MainActor @Observable
public final class OyunKucukResmiYukleyici {
    private typealias Bekleyenler = [UUID: CheckedContinuation<CGImage?, Never>]
    private struct Yukleme {
        let gorev: Task<Void, Never>
        var bekleyenler: Bekleyenler
    }

    private let api: StudyoAPI
    private let olumlu = NSCache<NSString, CGImage>()
    @ObservationIgnored private var olumsuz: Set<String> = []
    @ObservationIgnored private var yuklemeler: [String: Yukleme] = [:]

    public init(api: StudyoAPI) {
        self.api = api
        olumlu.countLimit = 64
    }

    public func resim(yol: String?, yetenek: Bool) async -> CGImage? {
        guard yetenek, let yol, yol.hasPrefix(oyunKucukResmiOneki), !Task.isCancelled, !olumsuz.contains(yol) else { return nil }
        if let resim = olumlu.object(forKey: yol as NSString) { return resim }

        let kimlik = UUID()
        let resim: CGImage? = await withTaskCancellationHandler {
            await withCheckedContinuation { devam in
                guard !Task.isCancelled else { devam.resume(returning: nil); return }
                if yuklemeler[yol] != nil {
                    yuklemeler[yol]?.bekleyenler[kimlik] = devam
                } else {
                    baslat(yol: yol, bekleyenler: [kimlik: devam])
                }
            }
        } onCancel: {
            Task { @MainActor in self.iptalEt(yol: yol, kimlik: kimlik) }
        }
        return Task.isCancelled ? nil : resim
    }

    private func baslat(yol: String, bekleyenler: Bekleyenler) {
        let gorev = Task { [api] in
            guard !Task.isCancelled else { bitir(yol: yol, resim: nil, bulunamadi: false, iptal: true); return }
            var resim: CGImage?
            var bulunamadi = false
            switch await api.oyunKucukResmi(yol: yol) {
            case .tamam(_, let veri):
                if !Task.isCancelled {
                    let cozme = Task.detached(priority: .userInitiated) { () -> CGImage? in
                        guard !Task.isCancelled else { return nil }
                        return gorselCoz(veri, enCokPiksel: 400)
                    }
                    resim = await withTaskCancellationHandler { await cozme.value } onCancel: { cozme.cancel() }
                    bulunamadi = resim == nil
                }
            case .hata(let durum, _):
                bulunamadi = durum == 404 || (200..<300).contains(durum)
            }
            bitir(yol: yol, resim: resim, bulunamadi: bulunamadi, iptal: Task.isCancelled)
        }
        yuklemeler[yol] = Yukleme(gorev: gorev, bekleyenler: bekleyenler)
    }

    private func iptalEt(yol: String, kimlik: UUID) {
        guard let devam = yuklemeler[yol]?.bekleyenler.removeValue(forKey: kimlik) else { return }
        if let yukleme = yuklemeler[yol], yukleme.bekleyenler.isEmpty { yukleme.gorev.cancel() }
        devam.resume(returning: nil)
    }

    private func bitir(yol: String, resim: CGImage?, bulunamadi: Bool, iptal: Bool) {
        guard let yukleme = yuklemeler.removeValue(forKey: yol) else { return }
        if iptal {
            if !yukleme.bekleyenler.isEmpty { baslat(yol: yol, bekleyenler: yukleme.bekleyenler) }
            return
        }
        if let resim { olumlu.setObject(resim, forKey: yol as NSString) }
        if bulunamadi { olumsuz.insert(yol) }
        for devam in yukleme.bekleyenler.values { devam.resume(returning: resim) }
    }
}
