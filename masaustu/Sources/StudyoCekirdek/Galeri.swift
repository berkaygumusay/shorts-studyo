import Foundation

public func galeriSutunSayisi(genislik: CGFloat, enAzKart: CGFloat, oluk: CGFloat) -> Int {
    guard genislik > 0, enAzKart > 0, oluk >= 0 else { return 4 }
    let sigan = ((genislik + oluk) / (enAzKart + oluk)).rounded(.down)
    return max(4, Int(exactly: sigan) ?? 4)
}

public struct GaleriOgesi: Equatable, Sendable, Identifiable {
    public let id: Rota
    public let rota: Rota
    public let baslik: String
    public let oyun: String?
    public let altBilgi: String
    public let tarih: Date?
    public let kare: MedyaKaynagi?
    public let uygulamaninMi: Bool

    init(rota: Rota, baslik: String, oyun: String?, altBilgi: String, tarih: Date?, kare: MedyaKaynagi?, uygulamaninMi: Bool) {
        self.id = rota
        self.rota = rota
        self.baslik = baslik
        self.oyun = oyun
        self.altBilgi = altBilgi
        self.tarih = tarih
        self.kare = kare
        self.uygulamaninMi = uygulamaninMi
    }
}

public func galeriOgeleri(_ b: KenarBolumleri) -> [GaleriOgesi] {
    b.kayitlar(.video).map { kayit in
        let uygulamaninMi: Bool
        if case .isKaydi = kayit.rota { uygulamaninMi = true } else { uygulamaninMi = false }
        return GaleriOgesi(rota: kayit.rota, baslik: kayit.ad, oyun: kayit.oyunTamAd ?? kayit.oyunAdi,
                          altBilgi: kayit.durum, tarih: kayit.zaman, kare: kayit.kare, uygulamaninMi: uygulamaninMi)
    }
}

public enum GaleriKaynagi: String, CaseIterable, Sendable {
    case hepsi, uygulama, onceki

    public var baslik: String {
        switch self {
        case .hepsi: return "Hepsi"
        case .uygulama: return "Bu uygulama"
        case .onceki: return "Önceki videolar"
        }
    }
}

public enum GaleriSiralamasi: String, CaseIterable, Sendable {
    case yeni, eski, ad

    public var baslik: String {
        switch self {
        case .yeni: return "En yeni"
        case .eski: return "En eski"
        case .ad: return "Ada göre"
        }
    }
}

public func galeriListesi(_ ogeler: [GaleriOgesi], sorgu: String, oyun: String?, kaynak: GaleriKaynagi, siralama: GaleriSiralamasi) -> [GaleriOgesi] {
    let yerel = Locale(identifier: "tr")
    func aramaAnahtari(_ metin: String) -> String {
        metin.lowercased(with: yerel)
            .folding(options: [.diacriticInsensitive], locale: yerel)
            .replacingOccurrences(of: "ı", with: "i")
    }

    let aranan = aramaAnahtari(sorgu.trimmingCharacters(in: .whitespacesAndNewlines))
    let suzulen = ogeler.enumerated().filter { _, oge in
        if let oyun, oge.oyun != oyun { return false }
        if kaynak == .uygulama && !oge.uygulamaninMi { return false }
        if kaynak == .onceki && oge.uygulamaninMi { return false }
        return aranan.isEmpty
            || aramaAnahtari(oge.baslik).contains(aranan)
            || oge.oyun.map { aramaAnahtari($0).contains(aranan) } == true
            || aramaAnahtari(oge.altBilgi).contains(aranan)
    }

    return suzulen.sorted { a, b in
        if siralama == .ad {
            let sonuc = a.element.baslik.localizedStandardCompare(b.element.baslik)
            if sonuc != .orderedSame { return sonuc == .orderedAscending }
        } else {
            switch (a.element.tarih, b.element.tarih) {
            case let (sol?, sag?) where sol != sag: return siralama == .yeni ? sol > sag : sol < sag
            case (_?, nil): return true
            case (nil, _?): return false
            default: break
            }
        }
        return a.offset < b.offset
    }.map { $0.element }
}

public func galeriOyunlari(_ ogeler: [GaleriOgesi]) -> [String] {
    Set(ogeler.compactMap(\.oyun)).sorted { $0.localizedStandardCompare($1) == .orderedAscending }
}

public struct KarsilastirmaSecimi: Equatable, Sendable {
    public static let enCok = 3
    public private(set) var secili: [Rota] = []

    public init() {}

    public mutating func degistir(_ r: Rota) -> Bool {
        if let indeks = secili.firstIndex(of: r) {
            secili.remove(at: indeks)
            return true
        }
        guard secili.count < Self.enCok else { return false }
        secili.append(r)
        return true
    }

    public var karsilastirilabilir: Bool { secili.count >= 2 }

    public mutating func temizle() { secili.removeAll() }

    public mutating func esitle(gecerli: [Rota]) {
        secili.removeAll { !gecerli.contains($0) }
    }
}
