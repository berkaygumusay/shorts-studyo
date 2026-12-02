@MainActor
public final class AyarlarB6Oturumu {
    public let oncelik: YetenekliOkuma<OncelikDurumu>
    public let uretim: YetenekliOkuma<UretimAyari>
    public let oncelikKaydi = TekIstek()
    public let uretimKaydi = TekIstek()

    public var oncelikVar: Bool { model.yetenek("oncelik") }
    public var uretimVar: Bool { model.yetenek("ayni_konu_coklu") }
    public var paralelUretimVar: Bool { model.yetenek("paralel_uretim") }
    public var kilitli: Bool { model.kilitli }
    public var bekliyor: Bool { oncelikKaydi.bekliyor || uretimKaydi.bekliyor }

    private let api: any StudyoAPI
    private let model: StudyoModeli
    private var kayitSurumu = 0

    init(api: any StudyoAPI, model: StudyoModeli) {
        self.api = api
        self.model = model
        oncelik = YetenekliOkuma(yetenek: "oncelik", model: model) { await api.oncelik() }
        uretim = YetenekliOkuma(yetenekVar: { model.yetenek("ayni_konu_coklu") || model.yetenek("paralel_uretim") }) {
            await api.uretimAyari()
        }
    }

    public func baslat() {
        if !oncelikKaydi.bekliyor { oncelik.baslat(oncekiVeriyiKoru: false) }
        if !uretimKaydi.bekliyor { uretim.baslat(oncekiVeriyiKoru: false) }
    }

    public func durdur() {
        oncelik.durdur()
        uretim.durdur()
    }

    public func oncelikAyarla(kip: String) {
        guard oncelikVar, !kilitli, !bekliyor,
              let mevcut = oncelik.deger, mevcut.sessiz != nil,
              kip == "normal" || kip == "sessiz", kip != mevcut.kip else { return }
        oncelikKaydi.gonder({ [api] in await api.oncelikAyarla(kip: kip) }) { [weak self] veri in
            guard let self else { return }
            oncelik.uygula(veri)
            kayitBitti(oncelikKaydi)
        }
    }

    public func uretimAyarla(ayniKonuEnCok: Int) {
        guard uretimVar, !kilitli, !bekliyor,
              let mevcut = uretim.deger, mevcut.ayniKonuEnCok != ayniKonuEnCok,
              (1...3).contains(ayniKonuEnCok) else { return }
        uretimDegistir(.ayniKonuEnCok(ayniKonuEnCok))
    }

    public func uretimAyarla(paralel: Bool) {
        guard paralelUretimVar, !kilitli, !bekliyor,
              let mevcut = uretim.deger?.paralel, mevcut != paralel else { return }
        uretimDegistir(.paralel(paralel))
    }

    private func uretimDegistir(_ degisiklik: UretimAyariDegisikligi) {
        uretimKaydi.gonder({ [api] in await api.uretimAyarla(degisiklik) }) { [weak self] veri in
            guard let self else { return }
            uretim.uygula(veri)
            model.uretimAyariSurumu += 1
            kayitBitti(uretimKaydi)
        }
    }

    private func kayitBitti(_ istek: TekIstek) {
        kayitSurumu += 1
        istek.anahtarDegisti(String(kayitSurumu))
    }
}
