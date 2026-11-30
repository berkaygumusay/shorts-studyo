import Foundation

public func cumleAraliklari(metin: String, cumleler: [String]) -> [Int: NSRange] {
    let kaynak = metin as NSString
    var konum = 0
    var araliklar: [Int: NSRange] = [:]
    for (dizin, cumle) in cumleler.enumerated() where !cumle.isEmpty && konum < kaynak.length {
        let arama = NSRange(location: konum, length: kaynak.length - konum)
        let bulunan = kaynak.range(of: cumle, options: .literal, range: arama)
        guard bulunan.location != NSNotFound else { continue }
        araliklar[dizin] = bulunan
        konum = NSMaxRange(bulunan)
    }
    return araliklar
}
