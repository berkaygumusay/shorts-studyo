import Foundation

public func cumleAraliklari(metin: String, cumleler: [String]) -> [Int: NSRange] {
    let kaynak = metin as NSString
    func bosluk(_ konum: Int) -> Bool {
        UnicodeScalar(kaynak.character(at: konum)).map { CharacterSet.whitespacesAndNewlines.contains($0) } ?? false
    }
    let adaylar: [[NSRange]] = cumleler.map { cumle in
        guard !cumle.isEmpty else { return [] }
        var araliklar: [NSRange] = []
        var bas = 0
        while bas < kaynak.length {
            let arama = NSRange(location: bas, length: kaynak.length - bas)
            let bulunan = kaynak.range(of: cumle, options: .literal, range: arama)
            guard bulunan.location != NSNotFound else { break }
            let son = NSMaxRange(bulunan)
            if (bulunan.location == 0 || bosluk(bulunan.location - 1)) && (son == kaynak.length || bosluk(son)) {
                araliklar.append(bulunan)
            }
            bas = bulunan.location + 1
        }
        return araliklar
    }
    let tumAdaylar = adaylar.flatMap { $0 }
    var konum = 0
    var araliklar: [Int: NSRange] = [:]
    for (dizin, eslesmeler) in adaylar.enumerated() {
        guard let bulunan = eslesmeler.first(where: { eslesme in
            eslesme.location >= konum && !tumAdaylar.contains { diger in
                diger.length > eslesme.length && diger.location <= eslesme.location && NSMaxRange(diger) >= NSMaxRange(eslesme)
            }
        }) else { continue }
        araliklar[dizin] = bulunan
        konum = NSMaxRange(bulunan)
    }
    return araliklar
}
