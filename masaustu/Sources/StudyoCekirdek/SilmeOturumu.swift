import Foundation
import Observation

@MainActor @Observable
public final class SilmeOturumu {
    public let hedef: SilmeHedefi
    public let onizleme: YetenekliOkuma<SilmeOnizlemesi>
    public var onayMetni = ""
    public let silme = TekIstek()
    public var hata: String? { silme.hata }
    private var kismiSilindi = false

    public var engel: String? {
        guard case .is(let ad, _) = hedef else { return nil }
        return isSilmeUygunlugu(ad: ad, durum: model?.durum).neden
    }

    public var silinebilir: Bool {
        onizleme.deger != nil && tamEsit(onayMetni, hedef.kimlik) && !silme.bekliyor
            && !kismiSilindi && engel == nil
            && model?.kilitli == false && model?.yetenek(hedef.yetenek) == true
    }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private weak var model: StudyoModeli?

    init(hedef: SilmeHedefi, api: any StudyoAPI, model: StudyoModeli) {
        self.hedef = hedef
        self.api = api
        self.model = model
        onizleme = YetenekliOkuma(yetenekVar: { [weak model] in
            model?.kilitli == false && model?.yetenek(hedef.yetenek) == true
        }, oku: { [weak model] in
            let sonuc: ApiSonuc<SilmeOnizlemesi>
            switch hedef {
            case .is(let ad, _): sonuc = await api.isSilmeOnizlemesi(ad: ad)
            case .paket(let kimlik, _): sonuc = await api.paketSilmeOnizlemesi(kimlik: kimlik)
            }
            if case .hata(404, _) = sonuc {
                await MainActor.run { [weak model] in
                    guard !Task.isCancelled else { return }
                    model?.yenile()
                    model?.paketListesi.yenile()
                }
                return .hata(durum: 410, ileti: "Bu kayıt artık yok; silinmiş olabilir.")
            }
            return sonuc
        })
    }

    public func sil() {
        guard silinebilir else { return }
        let api = self.api, hedef = self.hedef, onay = onayMetni, kanal = model?.kanalNesli
        silme.gonder({ [weak self, weak model = self.model] () async -> ApiSonuc<SilmeYaniti> in
            let sonuc: ApiSonuc<SilmeYaniti>
            switch hedef {
            case .is(let ad, _): sonuc = await api.isSil(ad: ad, onay: onay)
            case .paket(let kimlik, _): sonuc = await api.paketSil(kimlik: kimlik, onay: onay)
            }
            switch sonuc {
            case .hata(let durum, let ileti) where durum == 500 || durum == 404:
                self?.kismiSilindi = true
                if model?.kanalNesli == kanal { model?.silindi(hedef) }
                let hata = durum == 500
                    ? "Silmenin bir kısmı yapılamadı: \(ileti). Kalanları Finder'da denetle."
                    : "Bu kayıt artık yok."
                return .hata(durum: durum, ileti: hata)
            case .tamam(let durum, let yanit) where !yanit.silindi:
                return .hata(durum: durum, ileti: "Sunucu silmeyi onaylamadı.")
            default:
                return sonuc
            }
        }) { [weak self, weak model = self.model] (_: SilmeYaniti) in
            guard let model, model.kanalNesli == kanal else { return }
            model.silindi(hedef)
            if let self, model.silmeOnayi === self { model.silmeyiKapat() }
        }
    }
}

@MainActor @Observable
public final class BaslikOturumu {
    public let ad: String
    public let kayit = TekIstek()
    public var hata: String? { dogrulamaHatasi ?? kayit.hata }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private weak var model: StudyoModeli?
    private var dogrulamaHatasi: String?

    init(ad: String, api: any StudyoAPI, model: StudyoModeli) {
        self.ad = ad
        self.api = api
        self.model = model
    }

    public func kaydet(_ baslik: String) {
        guard let model, !model.kilitli, model.yetenek("is_yeniden_adlandir"), !kayit.bekliyor else { return }
        let kirpilmis = baslik.trimmingCharacters(in: .whitespacesAndNewlines)
        dogrulamaHatasi = Istemci.baslikHatasi(kirpilmis)
        guard dogrulamaHatasi == nil else { return }
        if model.durum?.isler.first(where: { $0.ad == ad })?.baslik == kirpilmis {
            kayit.hatayiTemizle()
            if model.basligiDuzenlenen == ad { model.baslikDuzenlemeyiKapat() }
            return
        }

        let api = self.api, isAdi = self.ad, kanal = model.kanalNesli
        kayit.gonder({ () async -> ApiSonuc<BaslikYaniti> in
            await api.isBasligiDegistir(ad: isAdi, baslik: kirpilmis)
        }) { [weak model, weak self] (yanit: BaslikYaniti) in
            guard model?.kanalNesli == kanal else { return }
            model?.basligiGuncellendi(ad: isAdi, baslik: yanit.baslik)
            if model?.basligiDuzenlenen == isAdi { model?.baslikDuzenlemeyiKapat() }
            self?.kayit.anahtarDegisti(UUID().uuidString)
        }
    }
}
