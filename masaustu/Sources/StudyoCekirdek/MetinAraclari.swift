import Foundation

// React `metin-araclari.ts` karşılığı. JS `\s` ile aynı boşluk kümesi kullanılır.

public struct MetinParcasi: Equatable, Sendable {
    public var metin: String
    public var uyari: Bool
    public init(metin: String, uyari: Bool) { self.metin = metin; self.uyari = uyari }
}

func bosluk(_ s: Unicode.Scalar) -> Bool {
    switch s.value {
    case 0x09...0x0D, 0x20, 0xA0, 0x1680, 0x2000...0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF: return true
    default: return false
    }
}

private func basBosluguSonu(_ metin: String) -> String.Index {
    var i = metin.unicodeScalars.startIndex
    while i < metin.unicodeScalars.endIndex, bosluk(metin.unicodeScalars[i]) { i = metin.unicodeScalars.index(after: i) }
    return i
}

/// JS `String.prototype.trim` karşılığı (`\s` kümesiyle baştan ve sondan).
public func jsKirp(_ metin: String) -> String {
    let u = metin.unicodeScalars
    var bas = u.startIndex
    while bas < u.endIndex, bosluk(u[bas]) { bas = u.index(after: bas) }
    var son = u.endIndex
    while son > bas, bosluk(u[u.index(before: son)]) { son = u.index(before: son) }
    return String(u[bas..<son])
}

/// Dondurma satır sonlarını eşitler ve JS boşluklarını kırpar. Motor, Cartesia'ya göndermeden önce Python `strip()` uygular.
public func seslendirmeKarakterSayisi(_ metin: String?) -> Int? {
    guard let metin else { return nil }
    let donmus = jsKirp(metin.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n"))
    let karakterler = donmus.unicodeScalars
    let dolu: (Unicode.Scalar) -> Bool = { !$0.properties.isWhitespace && !(0x1C...0x1F).contains($0.value) }
    guard let bas = karakterler.firstIndex(where: dolu), let son = karakterler.lastIndex(where: dolu) else { return nil }
    return karakterler[bas...son].count
}

/// Metnin ilk cümlesi (işaret dahil; baştaki boşluk atılır). Cümle sonu yoksa tüm metin.
public func ilkCumle(_ metin: String) -> String {
    let m = String(metin.unicodeScalars[basBosluguSonu(metin)...])
    let u = m.unicodeScalars
    var i = u.startIndex
    while i < u.endIndex {
        let sonraki = u.index(after: i)
        if [".", "!", "?", "…"].contains(u[i]), sonraki == u.endIndex || bosluk(u[sonraki]) {
            return String(u[u.startIndex..<sonraki])
        }
        i = sonraki
    }
    return m
}

/// İlk cümleyi `yeni` ile değiştirir; baştaki boşluk ve kalan metin korunur.
public func ilkCumleyiDegistir(_ metin: String, _ yeni: String) -> String {
    let bas = basBosluguSonu(metin)
    let kalan = metin.unicodeScalars[bas...].dropFirst(ilkCumle(metin).unicodeScalars.count)
    return String(metin.unicodeScalars[metin.unicodeScalars.startIndex..<bas]) + yeni + String(kalan)
}

/// Her cümlenin ilk geçtiği yer; çakışmasız, sıralı. Bulunmayan ya da boş cümle yok sayılır.
public func vurgula(_ metin: String, _ cumleler: [String]) -> [MetinParcasi] {
    let aralik: [Range<String.Index>] = cumleler
        .compactMap { $0.isEmpty ? nil : metin.range(of: $0, options: .literal) }
        .sorted { $0.lowerBound < $1.lowerBound }
    var parcalar: [MetinParcasi] = []
    var imlec = metin.startIndex
    for a in aralik {
        if a.lowerBound < imlec { continue }
        if a.lowerBound > imlec { parcalar.append(MetinParcasi(metin: String(metin[imlec..<a.lowerBound]), uyari: false)) }
        parcalar.append(MetinParcasi(metin: String(metin[a]), uyari: true))
        imlec = a.upperBound
    }
    if imlec < metin.endIndex || parcalar.isEmpty { parcalar.append(MetinParcasi(metin: String(metin[imlec...]), uyari: false)) }
    return parcalar
}

public func kelimeSayisi(_ metin: String) -> Int {
    metin.unicodeScalars.split(whereSeparator: bosluk).count
}

/// 2,8 kelime/sn; en yakın tam sayıya yuvarlanır.
public func tahminiSaniye(_ metin: String) -> Int {
    Int((Double(kelimeSayisi(metin)) / 2.8).rounded())
}

// MARK: Uzunluk sınırı (JS `length` = UTF-16 birimi; sunucu ile aynı sayım)

/// En çok `enCok` UTF-16 birimi; bir karakter (grafem) asla ortadan bölünmez.
public func utf16Sinirla(_ metin: String, enCok: Int) -> String {
    guard metin.utf16.count > enCok else { return metin }
    var sonuc = ""
    var sayi = 0
    for k in metin {
        let n = String(k).utf16.count
        if sayi + n > enCok { break }
        sonuc.append(k)
        sayi += n
    }
    return sonuc
}

/// Bir düzenleme (yapıştırma dahil) sınırı aşacaksa eklenecek metnin sığan kısmı: sonuç `enCok`'u geçmez.
/// `mevcut` ve `silinen` UTF-16 birimi sayısıdır (değiştirilen aralığın uzunluğu).
public func sinirliEkleme(mevcut: Int, silinen: Int, yeni: String, enCok: Int) -> String {
    let yer = enCok - (mevcut - silinen)
    return yer <= 0 ? "" : utf16Sinirla(yeni, enCok: yer)
}

/// m:ss (saniye aşağı yuvarlanır; negatif ya da sonsuz değer 0:00).
public func dakikaSaniye(_ saniye: Double) -> String {
    let s = saniye.isFinite && saniye > 0 ? Int(saniye.rounded(.down)) : 0
    return "\(s / 60):\(s % 60 < 10 ? "0" : "")\(s % 60)"
}
