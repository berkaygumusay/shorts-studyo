import AppKit
import CoreGraphics
import StudyoCekirdek

enum OnizlemeKanallari {
    static let kenarGorunumleri: [String: KenarGorunumu] = [
        "ana-kanallar": .sutun, "ana-animasyon": .sutun, "kenar-kanal-sabit": .sutun,
        "kenar-kanal-gizli": .gizli, "kenar-kanal-ustte": .ustte, "kenar-kanal-menu": .sutun,
    ]
    static let sahneler = kenarGorunumleri.keys.sorted()
    static let kesit = "ornek-a"
    static let animasyon = "ornek-b"
    static let liste = KanalListesi(varsayilan: kesit, kanallar: [
        Kanal(kimlik: kesit, ad: "Örnek kanal A", kullaniciAdi: "ornek_a", platformlar: ["youtube-shorts"],
              dil: "en", diller: ["en"], uretimTuru: "kesit", logo: "/api/kanal/\(kesit)/logo", renkler: [:]),
        Kanal(kimlik: animasyon, ad: "Örnek kanal B", kullaniciAdi: nil, platformlar: ["youtube-shorts", "instagram-reels"],
              dil: "tr", diller: ["tr", "en"], uretimTuru: "animasyon", logo: nil, renkler: ["vurgu": "#8BAABD"]),
    ])

    static func logo(_ anahtar: String) -> NSImage? {
        guard let yol = liste.kanallar.first?.logo, anahtar == "kanal:\(yol)",
              let c = CGContext(data: nil, width: 96, height: 96, bitsPerComponent: 8, bytesPerRow: 0,
                                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return nil }
        c.setFillColor(CGColor(gray: 0.12, alpha: 1))
        c.fill(CGRect(x: 0, y: 0, width: 96, height: 96))
        c.setStrokeColor(CGColor(gray: 0.85, alpha: 1))
        c.setLineWidth(5)
        c.strokeEllipse(in: CGRect(x: 20, y: 20, width: 56, height: 56))
        c.setFillColor(CGColor(gray: 0.93, alpha: 1))
        c.move(to: CGPoint(x: 42, y: 35))
        c.addLine(to: CGPoint(x: 62, y: 48))
        c.addLine(to: CGPoint(x: 42, y: 61))
        c.closePath()
        c.fillPath()
        return c.makeImage().map { NSImage(cgImage: $0, size: NSSize(width: 96, height: 96)) }
    }
}
