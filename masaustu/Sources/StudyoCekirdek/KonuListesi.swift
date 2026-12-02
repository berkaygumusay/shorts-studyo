import Foundation

public enum KonuSuzgeci: String, Sendable, CaseIterable, Equatable {
    case hepsi, secilebilir

    public var baslik: String {
        switch self {
        case .hepsi: return "Hepsi"
        case .secilebilir: return "Seçilebilir"
        }
    }
}

public enum KonuSiralamasi: String, Sendable, CaseIterable, Equatable {
    case onerilen, kaynak, sure

    public var baslik: String {
        switch self {
        case .onerilen: return "Önerilen sıra"
        case .kaynak: return "Kaynak sayısı"
        case .sure: return "Klip süresi"
        }
    }
}

public func toplamSaniye(_ videolar: [Video]) -> Double? {
    let sureler = videolar.compactMap(\.sure).filter { $0.isFinite && $0 >= 0 }
    let toplam = sureler.reduce(0, +)
    // Biçimlenen süreyle aynı geçerlilik sınırı.
    guard !sureler.isEmpty, toplam.isFinite, toplam < 1e12 else { return nil }
    return toplam
}

public func konuListesi(_ konular: [Konu], suzgec: KonuSuzgeci, siralama: KonuSiralamasi) -> [Konu] {
    let suzulen = suzgec == .secilebilir ? konular.filter { $0.tiklanabilir } : konular
    let numarali = suzulen.enumerated()
    switch siralama {
    case .onerilen:
        return suzulen
    case .kaynak:
        return numarali.sorted { sol, sag in
            let a = sol.element, b = sag.element
            if a.videoKaynak != b.videoKaynak { return a.videoKaynak > b.videoKaynak }
            if a.ekKaynaklar.count != b.ekKaynaklar.count { return a.ekKaynaklar.count > b.ekKaynaklar.count }
            return sol.offset < sag.offset
        }.map { $0.element }
    case .sure:
        let sureli = numarali.map {
            (sira: $0.offset, konu: $0.element, saniye: toplamSaniye($0.element.videolar) ?? -Double.infinity)
        }
        return sureli.sorted { sol, sag in
            if sol.saniye != sag.saniye { return sol.saniye > sag.saniye }
            return sol.sira < sag.sira
        }.map { $0.konu }
    }
}

public struct KonuKaniti: Equatable, Sendable {
    public var video: Int
    public var kanal: Int
    public var ekKaynak: Int
}

public func konuKaniti(_ k: Konu) -> KonuKaniti {
    KonuKaniti(video: k.videolar.count, kanal: k.videoKaynak, ekKaynak: k.ekKaynaklar.count)
}

public func kanitMetni(_ k: KonuKaniti) -> String {
    var parcalar = ["\(k.video) video", "\(k.kanal) kanal"]
    if k.ekKaynak > 0 { parcalar.append("\(k.ekKaynak) ek kaynak") }
    return parcalar.joined(separator: ", ")
}

public struct KonuKaresi: Equatable, Sendable, Identifiable {
    public var id: String
    public var url: URL

    public init(id: String, url: URL) {
        self.id = id; self.url = url
    }
}

public func konuKareleri(_ k: Konu, enCok: Int = 3) -> [KonuKaresi] {
    guard enCok > 0 else { return [] }
    var kareler: [KonuKaresi] = []
    var gorulen = Set<String>()
    for video in k.videolar {
        guard let url = kucukResim(video.id), gorulen.insert(video.id).inserted else { continue }
        kareler.append(KonuKaresi(id: video.id, url: url))
        if kareler.count == enCok { break }
    }
    return kareler
}

/// İki grup da sunucudan gelen sırayı korur.
public func konuGruplari(_ konular: [Konu]) -> (secilebilir: [Konu], secilemez: [Konu]) {
    var secilebilir: [Konu] = []
    var secilemez: [Konu] = []
    for konu in konular {
        if konu.tiklanabilir {
            secilebilir.append(konu)
        } else {
            secilemez.append(konu)
        }
    }
    return (secilebilir, secilemez)
}

/// Kullanıcı devam edeceği konunun ayrıntısını (kaynaklarını) görmeden devam edemez.
public func devamDugmesiEtkin(incelenen: String?, secili: String?, devamEtkin: Bool, ayrintiGorunur: Bool) -> Bool {
    devamEtkin && ayrintiGorunur && incelenen != nil && incelenen == secili
}
