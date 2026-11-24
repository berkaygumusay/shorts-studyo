import AppKit

/// Uygulama simgesi: siyah zemin, gümüş "S". `--simge-iconset <dizin>` 16…1024 PNG'lerini yazar (`iconutil` adlandırması).
enum Simge {
    static let boyutlar: [(ad: String, piksel: Int)] = [
        ("icon_16x16", 16), ("icon_16x16@2x", 32), ("icon_32x32", 32), ("icon_32x32@2x", 64),
        ("icon_128x128", 128), ("icon_128x128@2x", 256), ("icon_256x256", 256), ("icon_256x256@2x", 512),
        ("icon_512x512", 512), ("icon_512x512@2x", 1024),
    ]

    static func yaz(dizin: String) -> Bool {
        _ = NSApplication.shared
        let d = URL(fileURLWithPath: dizin)
        do {
            try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
            for (ad, px) in boyutlar {
                guard let png = ciz(piksel: px) else { return false }
                try png.write(to: d.appendingPathComponent("\(ad).png"))
            }
            return true
        } catch {
            FileHandle.standardError.write(Data("simge yazılamadı: \(error)\n".utf8))
            return false
        }
    }

    static func ciz(piksel: Int) -> Data? {
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: piksel, pixelsHigh: piksel, bitsPerSample: 8, samplesPerPixel: 4,
                                         hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0),
              let baglam = NSGraphicsContext(bitmapImageRep: rep) else { return nil }
        let s = CGFloat(piksel)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = baglam
        let kare = NSRect(x: 0, y: 0, width: s, height: s)
        Tema.simgeZeminNS.setFill()
        NSBezierPath(roundedRect: kare.insetBy(dx: s * 0.04, dy: s * 0.04), xRadius: s * 0.22, yRadius: s * 0.22).fill()
        // Gümüş geçiş: "S" harfinin yolu kırpma olur, üstten alta boyanır.
        let font = NSFont.systemFont(ofSize: s * 0.66, weight: .bold) as CTFont
        var glif = CTFontGetGlyphWithName(font, "S" as CFString)
        if glif == 0 {
            var karakter: UniChar = 0x53
            CTFontGetGlyphsForCharacters(font, &karakter, &glif, 1)
        }
        if let yol = CTFontCreatePathForGlyph(font, glif, nil) {
            let kutu = yol.boundingBoxOfPath
            var t = CGAffineTransform(translationX: (s - kutu.width) / 2 - kutu.minX, y: (s - kutu.height) / 2 - kutu.minY)
            if let yerlesik = yol.copy(using: &t) {
                let c = baglam.cgContext
                c.saveGState()
                c.addPath(yerlesik)
                c.clip()
                NSGradient(starting: Tema.simgeUstNS, ending: Tema.simgeAltNS)?.draw(in: kare, angle: -90)
                c.restoreGState()
            }
        }
        NSGraphicsContext.restoreGraphicsState()
        return rep.representation(using: .png, properties: [:])
    }
}
