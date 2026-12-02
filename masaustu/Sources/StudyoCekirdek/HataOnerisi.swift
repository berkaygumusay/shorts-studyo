public enum HataEylemi: Hashable, Sendable {
    case surdur, kontrolRaporu, gunlugeBak, finderdaGoster, yeniKesif
}

public struct HataOnerisi: Equatable, Sendable {
    public let aciklama: String
    public let eylemler: [HataEylemi]
}

/// Öneri yalnız kayıt alanlarına dayanır. Serbest hata iletisini ekran olduğu gibi gösterir.
public func hataOnerisi(adim: Adim?, durum: IsDurumu, hataIletisi _: String?, kontrol: KontrolRaporuV3?) -> HataOnerisi {
    if durum == .goruntuYetersiz {
        return HataOnerisi(
            aciklama: "Kaynak videolarda yeterli kullanılabilir görüntü yok; farklı bir konu seçmek ya da sürdürmek gerekebilir.",
            eylemler: [.surdur]
        )
    }
    let dusenVar = kontrol.map { rapor in
        rapor.varMi && (!rapor.dusen.isEmpty || rapor.maddeler.contains { $0.tur == .hayir })
    } ?? false
    switch adim {
    case .kontrol where dusenVar:
        return HataOnerisi(aciklama: "Kontrol bazı maddelerde geçmedi.",
                           eylemler: [.kontrolRaporu, .surdur])
    case .kurgu, .kur:
        return HataOnerisi(aciklama: "Sürdür aynı adımdan yeniden dener.",
                           eylemler: [.surdur, .gunlugeBak])
    default:
        return HataOnerisi(aciklama: "Günlüğe bak; Sürdür aynı adımdan yeniden dener.",
                           eylemler: [.surdur, .gunlugeBak])
    }
}
