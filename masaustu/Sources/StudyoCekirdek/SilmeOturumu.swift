import Foundation
import Observation

@MainActor @Observable
public final class SilmeOturumu {
    public let hedef: SilmeHedefi
    public let onizleme: YetenekliOkuma<SilmeOnizlemesi>
    public var onayMetni = ""
    public let silme = TekIstek()
    public var hata: String? { silme.hata }

    public var silinebilir: Bool {
        onizleme.deger != nil && onayMetni == hedef.kimlik && !silme.bekliyor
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
        }, oku: {
            switch hedef {
            case .is(let ad, _): return await api.isSilmeOnizlemesi(ad: ad)
            case .paket(let kimlik, _): return await api.paketSilmeOnizlemesi(kimlik: kimlik)
            }
        })
    }

    public func sil() {
        guard silinebilir else { return }
        let api = self.api, hedef = self.hedef, onay = onayMetni
        silme.gonder({
            let sonuc: ApiSonuc<SilmeYaniti>
            switch hedef {
            case .is(let ad, _): sonuc = await api.isSil(ad: ad, onay: onay)
            case .paket(let kimlik, _): sonuc = await api.paketSil(kimlik: kimlik, onay: onay)
            }
            if case .tamam(let durum, let yanit) = sonuc, !yanit.silindi {
                return .hata(durum: durum, ileti: "Sunucu silmeyi onaylamadı.")
            }
            return sonuc
        }) { [weak self, weak model = self.model] _ in
            guard let model else { return }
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

        let api = self.api, ad = self.ad
        kayit.gonder({ await api.isBasligiDegistir(ad: ad, baslik: kirpilmis) }) { [weak model, weak self] yanit in
            model?.basligiGuncellendi(ad: ad, baslik: yanit.baslik)
            if model?.basligiDuzenlenen == ad { model?.baslikDuzenlemeyiKapat() }
            self?.kayit.anahtarDegisti(UUID().uuidString)
        }
    }
}
