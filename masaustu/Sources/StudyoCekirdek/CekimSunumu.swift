import Foundation

public func cekimOrtaZamani(_ cekim: Cekim) -> Double? {
    guard let aralik = cekimZamanAraligi(cekim), aralik.lowerBound < aralik.upperBound else { return nil }
    return aralik.lowerBound + (aralik.upperBound - aralik.lowerBound) / 2
}

public func cekimSureYazisi(_ cekim: Cekim) -> String {
    guard let aralik = cekimZamanAraligi(cekim) else { return "Süre bilinmiyor" }
    return "\(cekimOndaligi(aralik.upperBound - aralik.lowerBound)) sn"
}

public func teknikAyrintilar(_ cekim: Cekim) -> [String] {
    let kaynakZamani = cekim.kt.flatMap { saniye -> String? in
        guard saniye.isFinite, saniye >= 0 else { return nil }
        return "Kaynak videosunda başlangıç \(cekimOndaligi(saniye)) sn"
    } ?? "Kaynak videosunda başlangıç bilinmiyor"
    let hiz: String
    if !cekim.hiz.isFinite || cekim.hiz <= 0 {
        hiz = "Hız bilinmiyor"
    } else if cekim.hiz == 1 {
        hiz = "Normal hız"
    } else {
        let sayi = cekim.hiz.formatted(.number.precision(.fractionLength(1...2)).locale(Locale(identifier: "tr_TR")))
        hiz = "Hız \(sayi)x"
    }
    let katmanlar = cekim.katmanlar.map { katman -> String in
        switch katman {
        case "panel", "ok", "kart": katman
        case "pin": "konum işareti"
        case "isaret": "işaret"
        case "bulanik": "bulanıklaştırma"
        default: "bilinmeyen katman"
        }
    }.joined(separator: ", ")
    return [
        kaynakZamani,
        cekim.altyazi ? "Altyazı var" : "Altyazı yok",
        hiz,
        katmanlar.isEmpty ? "Katman yok" : "Katmanlar: \(katmanlar)",
        cekim.kadraj.isEmpty ? "Kadraj bilgisi yok" : "Kadraj için \(cekim.kadraj.count) ayar noktası var",
    ]
}

private func cekimZamanAraligi(_ cekim: Cekim) -> ClosedRange<Double>? {
    guard let bas = cekim.bas, let son = cekim.son,
          bas.isFinite, son.isFinite, bas >= 0, son >= bas else { return nil }
    return bas...son
}

private func cekimOndaligi(_ sayi: Double) -> String {
    sayi.formatted(.number.precision(.fractionLength(1)).locale(Locale(identifier: "tr_TR")))
}
