import Foundation
import Vision

func kutuSutunlari(_ kutu: CGRect) -> String {
    // Vision uses a lower-left origin. The video profile uses the upper-left corner.
    "\(kutu.minX)\t\(1 - kutu.maxY)\t\(kutu.width)\t\(kutu.height)"
}

func kareyiOku(_ dosya: String, diller: [String]) throws {
    let istek = VNRecognizeTextRequest()
    istek.recognitionLevel = .accurate
    istek.recognitionLanguages = diller
    istek.usesLanguageCorrection = true

    let isleyici = VNImageRequestHandler(url: URL(fileURLWithPath: dosya))
    try isleyici.perform([istek])
    let harfVeyaRakam: (Character) -> Bool = { $0.isLetter || $0.isNumber }
    for gozlem in istek.results ?? [] {
        guard let aday = gozlem.topCandidates(1).first else { continue }
        let ozgunMetin = aday.string
        let satirKutusu = gozlem.boundingBox
        var yaziKutusu = satirKutusu
        if let ilk = ozgunMetin.firstIndex(where: harfVeyaRakam),
           let son = ozgunMetin.lastIndex(where: harfVeyaRakam),
           let aralik = try? aday.boundingBox(for: ilk..<ozgunMetin.index(after: son)) {
            yaziKutusu = aralik.boundingBox
        }
        let metin = ozgunMetin.components(separatedBy: .newlines).joined(separator: " ")
        print("\(dosya)\t\(aday.confidence)\t\(kutuSutunlari(satirKutusu))\t\(kutuSutunlari(yaziKutusu))\t\(metin)")
    }
}

var dosyalar = CommandLine.arguments.dropFirst()
var diller = ["en-US"]
if dosyalar.prefix(2).elementsEqual(["--dil", "tr-TR"]) {
    diller.append("tr-TR")
    dosyalar = dosyalar.dropFirst(2)
}
guard !dosyalar.isEmpty else {
    FileHandle.standardError.write(Data("Kullanım: ocr [--dil tr-TR] <PNG/JPEG> [...]\n".utf8))
    exit(2)
}

print("OCR\t2")
for dosya in dosyalar {
    do {
        try autoreleasepool {
            try kareyiOku(dosya, diller: diller)
        }
    } catch {
        FileHandle.standardError.write(Data("OCR hatası (\(dosya)): \(error.localizedDescription)\n".utf8))
        exit(2)
    }
}
