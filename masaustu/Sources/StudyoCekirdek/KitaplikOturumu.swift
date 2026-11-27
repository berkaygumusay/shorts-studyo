import Foundation
import Observation

@MainActor @Observable
public final class MarkaOturumu {
    public let okuma: YetenekliOkuma<MarkaSeti>
    public let kayit = TekIstek()
    public var hata: String? { dogrulamaHatasi ?? kayit.hata }

    @ObservationIgnored private let api: any StudyoAPI
    private var dogrulamaHatasi: String?

    public init(api: any StudyoAPI, model: StudyoModeli) {
        self.api = api
        okuma = model.markaOkuma()
    }

    public func kaydet(stil: String? = nil, vurgu: String? = nil, acilis: AlanDegeri<String> = .dokunma,
                       not: String? = nil, sfx: MarkaSfx? = nil) {
        guard !kayit.bekliyor else { return }
        if let vurgu, !renkGecerli(vurgu) {
            dogrulamaHatasi = "Renk #RRGGBB biçiminde olmalı"
            return
        }
        dogrulamaHatasi = nil
        let api = self.api
        let govde = MarkaGovdesi(stil: stil, vurgu: vurgu, acilis: acilis, not: not, sfx: sfx)
        kayit.gonder({ await api.markaKaydet(govde) }) { [weak self] marka in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.okuma.uygula(marka)
                self.okuma.yenile()
                self.kayit.anahtarDegisti(UUID().uuidString)
            }
        }
    }
}

@MainActor @Observable
public final class MuzikKitapligiOturumu {
    public let okuma: YetenekliOkuma<MuzikKitapligi>
    public let alma = TekIstek()
    public let silme = TekIstek()
    public var hata: String? { dogrulamaHatasi ?? alma.hata ?? silme.hata }

    @ObservationIgnored private let api: any StudyoAPI
    private var dogrulamaHatasi: String?

    public init(api: any StudyoAPI, model: StudyoModeli) {
        self.api = api
        okuma = model.muzikOkuma()
    }

    public func al(dosya: String, ad: String, sanatci: String, lisansTur: String, lisansKaynak: String, lisansNot: String) {
        guard !alma.bekliyor, !silme.bekliyor else { return }
        guard muzikAlGecerli(dosya: dosya, ad: ad, lisansTur: lisansTur, lisansKaynak: lisansKaynak) else {
            dogrulamaHatasi = "Ad, lisans türü ve lisans kaynağı gerekli"
            return
        }
        let api = self.api
        let lisans = MuzikLisansi(tur: lisansTur, kaynak: lisansKaynak, not: lisansNot)
        let govde = MuzikAlGovdesi(dosya: dosya, ad: ad, sanatci: sanatci, lisans: lisans)
        gonder(alma) { await api.muzikAl(govde) }
    }

    public func sil(kimlik: String) {
        guard !alma.bekliyor, !silme.bekliyor else { return }
        let api = self.api
        gonder(silme) { await api.muzikSil(kimlik: kimlik) }
    }

    private func gonder(_ kapi: TekIstek, _ istek: @escaping () async -> ApiSonuc<MuzikKitapligi>) {
        // İki yazma da bütün kitaplığı döndürür. Yazmaları sırayla uygula ki eski bir yanıt yeni durumu ezmesin.
        dogrulamaHatasi = nil
        alma.hatayiTemizle()
        silme.hatayiTemizle()
        kapi.gonder(istek) { [weak self, weak kapi] kitaplik in
            MainActor.assumeIsolated {
                self?.okuma.uygula(kitaplik)
                kapi?.anahtarDegisti(UUID().uuidString)
            }
        }
    }
}

@MainActor @Observable
public final class IsKitaplikSecimi {
    public let stilKaydi = TekIstek()
    public let muzikKaydi = TekIstek()
    public var hata: String? {
        let son = stilKaydi.hataNo > muzikKaydi.hataNo ? stilKaydi : muzikKaydi
        if let dogrulamaHatasi, dogrulamaHatasi.no > son.hataNo { return dogrulamaHatasi.ileti }
        return son.hata ?? stilKaydi.hata ?? muzikKaydi.hata
    }

    private var dogrulamaHatasi: (no: Int, ileti: String)?
    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private let ad: String
    @ObservationIgnored private let kaydiOku: @MainActor () -> (kayit: IsKaydi?, sayi: Int)
    @ObservationIgnored private let yenile: @MainActor () -> Void
    @ObservationIgnored private var sonYazma: (kayit: IsKaydi, okumaSayisi: Int)?

    public init(api: any StudyoAPI, model: StudyoModeli, ad: String,
                kaydiOku: @escaping @MainActor () -> (kayit: IsKaydi?, sayi: Int),
                yenile: @escaping @MainActor () -> Void) {
        self.api = api
        self.model = model
        self.ad = ad
        self.kaydiOku = kaydiOku
        self.yenile = yenile
    }

    private var guncelKayit: IsKaydi? {
        let okuma = kaydiOku()
        // Yenileme tamamlanana dek yazma yanıtındaki aşama ve adımlar geçerli.
        if let sonYazma, sonYazma.okumaSayisi == okuma.sayi { return sonYazma.kayit }
        return okuma.kayit
    }

    public func stilSec(_ kimlik: String?, sfx: IsSfxSecimi? = nil) {
        guard !stilKaydi.bekliyor, let kayit = guncelKayit, stilDegistirilebilir(kayit),
              sfx == nil || model.yetenek("sfx_otomatik") else { return }
        let api = self.api, ad = self.ad
        gonder(stilKaydi) { await api.isStiliSec(ad: ad, stil: kimlik, sfx: sfx) }
    }

    public func muzikSec(_ kimlik: String?, db: Double?, ofset: Double?) {
        muzikSec(kimlik, db: db, ofset: ofset, isteSecilebilir: true)
    }

    public func muzikSec(_ parca: MuzikParcasi, db: Double?, ofset: Double?) {
        muzikSec(parca.kimlik, db: db, ofset: ofset, isteSecilebilir: parca.isteSecilebilir)
    }

    private func muzikSec(_ kimlik: String?, db: Double?, ofset: Double?, isteSecilebilir: Bool) {
        guard !muzikKaydi.bekliyor, let kayit = guncelKayit, muzikDegistirilebilir(kayit) else { return }
        guard isteSecilebilir else {
            dogrulamaHatasi = (TekIstek.sonrakiHataNo(), MuzikParcasi.isteSecilemezIletisi)
            return
        }
        let api = self.api, ad = self.ad
        gonder(muzikKaydi) { await api.isMuzigiSec(ad: ad, muzik: kimlik, db: db, ofset: ofset) }
    }

    private func gonder(_ kapi: TekIstek, _ istek: @escaping () async -> ApiSonuc<IsKaydi>) {
        dogrulamaHatasi = nil
        stilKaydi.hatayiTemizle()
        muzikKaydi.hatayiTemizle()
        kapi.gonder(istek) { [model, yenile, weak self, weak kapi] kayit in
            MainActor.assumeIsolated {
                if let self { self.sonYazma = (kayit, self.kaydiOku().sayi) }
                model.yenile()
                yenile()
                kapi?.anahtarDegisti(UUID().uuidString)
            }
        }
    }
}
