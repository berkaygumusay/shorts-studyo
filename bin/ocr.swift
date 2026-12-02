import Foundation
import Vision

func kareyiOku(_ dosya: String) throws {
    let istek = VNRecognizeTextRequest()
    istek.recognitionLevel = .accurate
    istek.recognitionLanguages = ["en-US"]
    istek.usesLanguageCorrection = true

    let isleyici = VNImageRequestHandler(url: URL(fileURLWithPath: dosya))
    try isleyici.perform([istek])
    for gozlem in istek.results ?? [] {
        guard let aday = gozlem.topCandidates(1).first else { continue }
        let metin = aday.string.components(separatedBy: .newlines).joined(separator: " ")
        let kutu = gozlem.boundingBox
        // Vision uses a lower-left origin. The video profile uses the upper-left corner.
        print("\(dosya)\t\(aday.confidence)\t\(kutu.minX)\t\(1 - kutu.maxY)\t\(kutu.width)\t\(kutu.height)\t\(metin)")
    }
}

let dosyalar = CommandLine.arguments.dropFirst()
guard !dosyalar.isEmpty else {
    FileHandle.standardError.write(Data("Kullanım: ocr <PNG/JPEG> [...]\n".utf8))
    exit(2)
}

for dosya in dosyalar {
    do {
        try autoreleasepool {
            try kareyiOku(dosya)
        }
    } catch {
        FileHandle.standardError.write(Data("OCR hatası (\(dosya)): \(error.localizedDescription)\n".utf8))
        exit(2)
    }
}
