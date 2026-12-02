public func kuyrukRotasi(_ oge: KuyrukOgesi) -> Rota? {
    if oge.tur == "varyant" {
        let parcalar = oge.etiket.split(separator: ":", omittingEmptySubsequences: false)
        if parcalar.count == 3, parcalar[0] == "varyant", !parcalar[1].isEmpty, !parcalar[2].isEmpty {
            return .isKaydi(String(parcalar[1]))
        }
    }
    guard let ad = oge.ad else { return nil }
    return switch oge.tur {
    case "is", "muzik-degisim", "cekim-yeniden": .isKaydi(ad)
    case "taslak", "varyant": ad.isEmpty ? nil : .isKaydi(ad)
    case "kesif": .kesif(ad)
    default: nil
    }
}

public func kuyrukTurAdi(_ tur: String) -> String {
    switch tur {
    case "is": "Video"
    case "kesif": "Keşif"
    case "taslak": "Taslak"
    case "muzik": "Müzik"
    case "muzik-degisim": "Müzik değişimi"
    case "cekim-yeniden": "Çekim yeniden"
    case "varyant": "Varyant"
    case "bakim": "Bakım temizliği"
    case "baslangic": "Başlangıç"
    default: tur
    }
}

public func kuyrukCalisani(_ calisan: SiraCalisani) -> KuyrukOgesi {
    let parcalar = calisan.etiket.split(separator: ":", maxSplits: 2, omittingEmptySubsequences: false)
    let tur = parcalar.first.map { String($0) } ?? ""
    let ad = parcalar.dropFirst().first.flatMap { $0.isEmpty ? nil : String($0) }
    return KuyrukOgesi(etiket: calisan.etiket, tur: tur, ad: ad, baslik: nil, sira: 0,
                      asama: nil, tahminMs: nil, serit: calisan.serit)
}

public func kuyrukSeritAdi(_ serit: String) -> String {
    switch serit {
    case "ajan": "Ajan"
    case "motor": "Motor"
    case "ag": "İndirme"
    default: serit
    }
}

/// Bekleyen etiketlerin tam kümesini koruyarak bir öğeyi hedefin yanına taşır.
public func suruklenmisSira(_ etiketler: [String], tasinan: String, hedef: String, sonrasina: Bool) -> [String]? {
    guard tasinan != hedef, let kaynak = etiketler.firstIndex(of: tasinan) else { return nil }
    var yeni = etiketler
    yeni.remove(at: kaynak)
    guard let hedef = yeni.firstIndex(of: hedef) else { return nil }
    yeni.insert(tasinan, at: hedef + (sonrasina ? 1 : 0))
    return yeni == etiketler ? nil : yeni
}
