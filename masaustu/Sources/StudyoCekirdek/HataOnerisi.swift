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
    if adim == .kontrol, let kontrol, kontrol.varMi {
        let maddeler = kontrol.maddeler.filter { $0.tur == .hayir }.map(\.madde)
        let dusen = maddeler.isEmpty ? kontrol.dusen : maddeler
        if !dusen.isEmpty {
            return HataOnerisi(aciklama: "Kontrol şu maddelerde geçmedi: \(dusen.joined(separator: ", "))",
                               eylemler: [.kontrolRaporu, .surdur])
        }
    }
    switch adim {
    case .kurgu, .kur:
        return HataOnerisi(aciklama: "Kurgu ya da render sırasında hata; Sürdür aynı adımdan yeniden dener.",
                           eylemler: [.surdur, .gunlugeBak])
    default:
        return HataOnerisi(aciklama: "Günlüğe bak; Sürdür aynı adımdan yeniden dener.",
                           eylemler: [.surdur, .gunlugeBak])
    }
}
