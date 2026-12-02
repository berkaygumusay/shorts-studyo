import Foundation

public func tepeDegerleri(_ ornekler: [Float], kova: Int) -> [Float] {
    guard !ornekler.isEmpty, kova > 0 else { return [] }
    var tepeler = [Float](repeating: 0, count: kova)
    for (sira, ornek) in ornekler.enumerated() where ornek.isFinite {
        let kutu = sira * kova / ornekler.count
        tepeler[kutu] = max(tepeler[kutu], abs(ornek))
    }
    guard let enBuyuk = tepeler.max(), enBuyuk > 0 else { return tepeler }
    return tepeler.map { $0 / enBuyuk }
}

public func gelenDosyaAdi(_ istenen: String, mevcut: Set<String>) -> String {
    // macOS'un büyük/küçük harf duyarsız birimlerinde de ayrı bir ad seç.
    let dolu = Set(mevcut.map { $0.lowercased() })
    guard dolu.contains(istenen.lowercased()) else { return istenen }

    let dosya = istenen as NSString
    let uzanti = dosya.pathExtension
    let govde = dosya.deletingPathExtension
    let son = uzanti.isEmpty ? "" : ".\(uzanti)"
    var ek = 2
    while dolu.contains("\(govde)-\(ek)\(son)".lowercased()) { ek += 1 }
    return "\(govde)-\(ek)\(son)"
}

public func muzikDosyasiUygunMu(uzanti: String, boyut: Int64) -> Bool {
    (0 ... 100_000_000).contains(boyut) && ["wav", "mp3", "m4a", "aiff", "flac"].contains(uzanti.lowercased())
}
