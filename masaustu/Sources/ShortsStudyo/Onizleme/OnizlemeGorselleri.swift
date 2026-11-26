import AppKit
import CoreGraphics

// Yalnız önizleme: kodla çizilen sentetik "oyun karesi"ler. Ağ yok, ikili dosya yok, gerçek videodan hiçbir şey yok.
// Aynı anahtar her zaman aynı kareyi verir. Bu dosyadaki renkler arayüz rengi değil, resmin kendisidir.

fileprivate struct Renk {
    var r: CGFloat, g: CGFloat, b: CGFloat
    static let uzay = CGColorSpace(name: CGColorSpace.sRGB)!
    func cg(_ a: CGFloat = 1) -> CGColor { CGColor(colorSpace: Renk.uzay, components: [r, g, b, a])! }
    func karis(_ o: Renk, _ t: CGFloat) -> Renk { Renk(r: r + (o.r - r) * t, g: g + (o.g - g) * t, b: b + (o.b - b) * t) }
}
fileprivate func rk(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> Renk { Renk(r: r, g: g, b: b) }

fileprivate struct Rastgele {
    var durum: UInt64
    mutating func ham() -> UInt64 {
        durum &+= 0x9E37_79B9_7F4A_7C15
        var z = durum
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
    mutating func bir() -> CGFloat { CGFloat(ham() >> 11) / CGFloat(UInt64(1) << 53) }
    mutating func aralik(_ a: CGFloat, _ b: CGFloat) -> CGFloat { a + (b - a) * bir() }
}

enum OnizlemeGorselleri {
    static let sahneAdlari = ["dağ ve göl gün batımı", "orman gece", "neon şehir", "sis içinde kabin", "mağara ışığı", "çöl yolu", "deniz feneri"]
    static var sahneSayisi: Int { sahneAdlari.count }

    private static let onbellek = NSCache<NSString, NSImage>()

    static func karma(_ s: String) -> UInt64 {
        var h: UInt64 = 0xCBF2_9CE4_8422_2325
        for b in s.utf8 { h = (h ^ UInt64(b)) &* 0x100_0000_01B3 }
        return h
    }

    /// Anahtardan sahne: sabit ve dağılımlı.
    static func sahneNo(_ anahtar: String) -> Int { Int((karma(anahtar) >> 24) % UInt64(sahneSayisi)) }

    /// Önizleme kancası: oran > 1 yatay (16:9), değilse dikey (9:16).
    static func resim(anahtar: String, oran: CGFloat) -> NSImage? {
        let yatay = oran > 1
        let k = "\(anahtar)|\(yatay)" as NSString
        if let r = onbellek.object(forKey: k) { return r }
        guard let r = ciz(sahne: sahneNo(anahtar), tohum: karma(anahtar), yatay: yatay) else { return nil }
        onbellek.setObject(r, forKey: k)
        return r
    }

    static func ciz(sahne: Int, tohum: UInt64, yatay: Bool) -> NSImage? {
        let g = yatay ? 800 : 450, y = yatay ? 450 : 800
        guard let t = Tuval(genislik: g, yukseklik: y, tohum: tohum) else { return nil }
        switch sahne % sahneSayisi {
        case 0: t.gunBatimi()
        case 1: t.ormanGece()
        case 2: t.neonSehir()
        case 3: t.sisKabin()
        case 4: t.magara()
        case 5: t.colYolu()
        default: t.denizFeneri()
        }
        t.vinyet(0.55)
        t.tane(9)
        guard let cg = t.c.makeImage() else { return nil }
        return NSImage(cgImage: cg, size: NSSize(width: g, height: y))
    }
}

fileprivate final class Tuval {
    let c: CGContext
    let w: CGFloat, h: CGFloat
    var rng: Rastgele
    var u: CGFloat { min(w, h) }

    init?(genislik: Int, yukseklik: Int, tohum: UInt64) {
        guard let c = CGContext(data: nil, width: genislik, height: yukseklik, bitsPerComponent: 8, bytesPerRow: genislik * 4,
                                space: Renk.uzay, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        self.c = c
        w = CGFloat(genislik); h = CGFloat(yukseklik)
        rng = Rastgele(durum: tohum)
        c.translateBy(x: 0, y: h)
        c.scaleBy(x: 1, y: -1)   // y aşağı doğru artar
        c.interpolationQuality = .high
    }

    func ra(_ a: CGFloat, _ b: CGFloat) -> CGFloat { rng.aralik(a, b) }

    // MARK: Temel çizim

    func gradyan(_ duraklar: [(CGFloat, Renk)], _ a: CGPoint, _ b: CGPoint) {
        let g = CGGradient(colorsSpace: Renk.uzay, colors: duraklar.map { $0.1.cg() } as CFArray, locations: duraklar.map { $0.0 })!
        c.drawLinearGradient(g, start: a, end: b, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    }

    /// y0..y1 bandını dikey gradyanla doldurur.
    func bant(_ y0: CGFloat, _ y1: CGFloat, _ duraklar: [(CGFloat, Renk)]) {
        c.saveGState()
        c.clip(to: CGRect(x: 0, y: y0, width: w, height: y1 - y0))
        gradyan(duraklar, CGPoint(x: 0, y: y0), CGPoint(x: 0, y: y1))
        c.restoreGState()
    }

    func dolgu(_ r: CGRect, _ renk: Renk, _ a: CGFloat = 1) {
        c.setFillColor(renk.cg(a)); c.fill(r)
    }

    func yol(_ p: [CGPoint]) -> CGPath {
        let y = CGMutablePath()
        guard let ilk = p.first else { return y }
        y.move(to: ilk)
        for n in p.dropFirst() { y.addLine(to: n) }
        y.closeSubpath()
        return y
    }

    func doldur(_ p: [CGPoint], _ renk: Renk, _ a: CGFloat = 1) {
        c.addPath(yol(p)); c.setFillColor(renk.cg(a)); c.fillPath()
    }

    func gradyanliYol(_ p: [CGPoint], _ y0: CGFloat, _ y1: CGFloat, _ ust: Renk, _ alt: Renk, _ a: CGFloat = 1) {
        c.saveGState()
        c.addPath(yol(p)); c.clip()
        c.setAlpha(a)
        gradyan([(0, ust), (1, alt)], CGPoint(x: 0, y: y0), CGPoint(x: 0, y: y1))
        c.restoreGState()
    }

    /// Yumuşak ışık lekesi; `olcek` dikey ezer (bulut, sis, ufuk ışığı).
    func isik(_ m: CGPoint, _ r: CGFloat, _ renk: Renk, _ a: CGFloat, olcek: CGFloat = 1, toplama: Bool = true) {
        let g = CGGradient(colorsSpace: Renk.uzay, colors: [renk.cg(a), renk.cg(a * 0.32), renk.cg(a * 0.08), renk.cg(0)] as CFArray,
                           locations: [0, 0.3, 0.65, 1])!
        c.saveGState()
        c.translateBy(x: m.x, y: m.y); c.scaleBy(x: 1, y: olcek)
        c.setBlendMode(toplama ? .plusLighter : .normal)
        c.drawRadialGradient(g, startCenter: .zero, startRadius: 0, endCenter: .zero, endRadius: r, options: [])
        c.restoreGState()
    }

    func daire(_ m: CGPoint, _ r: CGFloat, _ renk: Renk, _ a: CGFloat = 1) {
        c.setFillColor(renk.cg(a)); c.fillEllipse(in: CGRect(x: m.x - r, y: m.y - r, width: 2 * r, height: 2 * r))
    }

    func yildizlar(_ adet: Int, _ ustSinir: CGFloat) {
        for _ in 0..<adet {
            let p = CGPoint(x: ra(0, w), y: ra(0, ustSinir))
            daire(p, ra(0.4, 1.3), rk(0.9, 0.93, 1), ra(0.25, 0.9))
        }
    }

    // MARK: Arazi

    /// Orta nokta kaydırmayla sırt çizgisi (129 nokta, y değerleri).
    func tepe(taban: CGFloat, genlik: CGFloat, puruz: CGFloat) -> [CGFloat] {
        let n = 128
        var y = [CGFloat](repeating: taban, count: n + 1)
        y[0] = taban + ra(-genlik, genlik) * 0.5
        y[n] = taban + ra(-genlik, genlik) * 0.5
        var adim = n
        var amp = genlik
        while adim > 1 {
            let yarim = adim / 2
            var i = yarim
            while i < n {
                y[i] = (y[i - yarim] + y[i + yarim]) / 2 + ra(-amp, amp)
                i += adim
            }
            amp *= puruz
            adim = yarim
        }
        return y
    }

    func siluet(_ y: [CGFloat], alt: CGFloat, ust: Renk, dip: Renk, a: CGFloat = 1) {
        var p = [CGPoint(x: 0, y: alt)]
        for (i, v) in y.enumerated() { p.append(CGPoint(x: w * CGFloat(i) / CGFloat(y.count - 1), y: v)) }
        p.append(CGPoint(x: w, y: alt))
        gradyanliYol(p, y.min() ?? 0, alt, ust, dip, a)
    }

    /// Ibreli ağaç (zikzaklı üçgenler).
    func cam(_ x: CGFloat, _ taban: CGFloat, _ boy: CGFloat, _ renk: Renk, _ a: CGFloat = 1) {
        let kat = 4
        let ust = taban - boy
        var sag: [CGPoint] = []
        for k in 0..<kat {
            let oran = CGFloat(k + 1) / CGFloat(kat)
            let yk = ust + boy * 0.86 * oran
            let wk = boy * 0.30 * (oran * 0.8 + 0.2)
            sag.append(CGPoint(x: wk, y: yk))
            if k < kat - 1 { sag.append(CGPoint(x: wk * 0.5, y: yk - boy * 0.03)) }
        }
        var p = [CGPoint(x: x, y: ust)]
        p += sag.map { CGPoint(x: x + $0.x, y: $0.y) }
        let govde = boy * 0.03
        p += [CGPoint(x: x + govde, y: sag.last!.y), CGPoint(x: x + govde, y: taban), CGPoint(x: x - govde, y: taban), CGPoint(x: x - govde, y: sag.last!.y)]
        p += sag.reversed().map { CGPoint(x: x - $0.x, y: $0.y) }
        doldur(p, renk, a)
    }

    func camSirasi(_ taban: CGFloat, _ boy: ClosedRange<CGFloat>, _ aralik: CGFloat, _ renk: Renk, oynak: CGFloat = 0, x0: CGFloat = -20, x1: CGFloat? = nil, a: CGFloat = 1) {
        var x = x0
        let son = x1 ?? w + 20
        while x < son {
            cam(x, taban + ra(-oynak, oynak), ra(boy.lowerBound, boy.upperBound), renk, a)
            x += aralik * ra(0.6, 1.4)
        }
    }

    func sis(_ adet: Int, _ y0: CGFloat, _ y1: CGFloat, _ renk: Renk, _ a: CGFloat, _ r: CGFloat) {
        for _ in 0..<adet { isik(CGPoint(x: ra(-0.1 * w, 1.1 * w), y: ra(y0, y1)), ra(r * 0.6, r), renk, a, olcek: 0.35, toplama: false) }
    }

    // MARK: Son rötuşlar

    func vinyet(_ guc: CGFloat) {
        let g = CGGradient(colorsSpace: Renk.uzay, colors: [rk(0, 0, 0).cg(0), rk(0, 0, 0).cg(guc)] as CFArray, locations: [0.55, 1])!
        c.saveGState()
        c.drawRadialGradient(g, startCenter: CGPoint(x: w / 2, y: h / 2), startRadius: 0,
                             endCenter: CGPoint(x: w / 2, y: h / 2), endRadius: hypot(w, h) * 0.55, options: [.drawsAfterEndLocation])
        c.restoreGState()
    }

    func tane(_ guc: Int) {
        guard let d = c.data?.assumingMemoryBound(to: UInt8.self) else { return }
        let adet = Int(w) * Int(h)
        for i in 0..<adet {
            let n = Int(rng.ham() % UInt64(2 * guc + 1)) - guc
            let o = i * 4
            for k in 0..<3 { d[o + k] = UInt8(max(0, min(255, Int(d[o + k]) + n))) }
        }
    }

    // MARK: Sahneler

    func gunBatimi() {
        let ufuk = h * 0.60
        let gunX = w * ra(0.35, 0.65)
        let k1 = tepe(taban: ufuk - h * 0.20, genlik: h * 0.10, puruz: 0.52)
        let k2 = tepe(taban: ufuk - h * 0.11, genlik: h * 0.08, puruz: 0.55)
        let k3 = tepe(taban: ufuk - h * 0.03, genlik: h * 0.05, puruz: 0.58)
        var bulutlar: [(CGPoint, CGFloat)] = []
        for _ in 0..<7 { bulutlar.append((CGPoint(x: ra(0, w), y: ra(h * 0.08, ufuk * 0.62)), ra(u * 0.2, u * 0.45))) }
        let gunY = ufuk - h * 0.03
        let gok = {
            self.bant(0, ufuk, [(0, rk(0.07, 0.09, 0.27)), (0.35, rk(0.38, 0.20, 0.48)), (0.72, rk(0.93, 0.45, 0.30)), (1, rk(1, 0.78, 0.45))])
            self.isik(CGPoint(x: gunX, y: gunY), self.u * 0.95, rk(1, 0.55, 0.22), 0.95)
            for (p, r) in bulutlar { self.isik(p, r, rk(1, 0.55, 0.45), 0.35, olcek: 0.16) }
            self.isik(CGPoint(x: gunX, y: gunY), self.u * 0.16, rk(1, 0.92, 0.65), 1)
            self.siluet(k1, alt: ufuk + 1, ust: rk(0.42, 0.30, 0.52), dip: rk(0.82, 0.46, 0.42))
            self.siluet(k2, alt: ufuk + 1, ust: rk(0.25, 0.19, 0.40), dip: rk(0.58, 0.33, 0.42))
            self.siluet(k3, alt: ufuk + 1, ust: rk(0.08, 0.08, 0.18), dip: rk(0.22, 0.15, 0.27))
        }
        gok()
        c.saveGState()
        c.clip(to: CGRect(x: 0, y: ufuk, width: w, height: h - ufuk))
        c.translateBy(x: 0, y: 2 * ufuk); c.scaleBy(x: 1, y: -1)
        gok()
        c.restoreGState()
        bant(ufuk, h, [(0, rk(0.18, 0.13, 0.29)), (1, rk(0.02, 0.03, 0.09))])
        c.saveGState(); c.setAlpha(0.45)
        bant(ufuk, h, [(0, rk(0.15, 0.10, 0.28)), (1, rk(0.01, 0.02, 0.06))])
        c.restoreGState()
        for i in 0..<70 {
            let yy = ufuk + (h - ufuk) * pow(CGFloat(i) / 70, 1.6) + ra(0, 3)
            let yakin = max(0, 1 - abs(ra(-1, 1)))
            let gen = ra(0.04, 0.22) * w
            let x = gunX + ra(-0.5, 0.5) * w * (0.25 + CGFloat(i) / 90)
            dolgu(CGRect(x: x - gen / 2, y: yy, width: gen, height: 1 + CGFloat(i) / 40), rk(1, 0.7, 0.4), 0.10 + 0.35 * yakin * max(0, 1 - CGFloat(i) / 90))
        }
        dolgu(CGRect(x: 0, y: ufuk, width: w, height: 1.5), rk(1, 0.82, 0.55), 0.35)
        for yon in [CGFloat(0), 1] {
            var x: CGFloat = yon == 0 ? -10 : w * 0.72
            let son: CGFloat = yon == 0 ? w * 0.28 : w + 10
            while x < son {
                cam(x, ufuk + h * ra(0.02, 0.06), ra(h * 0.12, h * 0.30), rk(0.02, 0.03, 0.06))
                x += u * ra(0.03, 0.07)
            }
        }
        doldur([CGPoint(x: 0, y: h), CGPoint(x: 0, y: h * 0.86), CGPoint(x: w * 0.22, y: h * 0.93), CGPoint(x: w * 0.4, y: h)], rk(0.01, 0.015, 0.03))
        doldur([CGPoint(x: w, y: h), CGPoint(x: w, y: h * 0.9), CGPoint(x: w * 0.78, y: h * 0.96), CGPoint(x: w * 0.65, y: h)], rk(0.01, 0.015, 0.03))
    }

    func ormanGece() {
        let ay = CGPoint(x: w * ra(0.55, 0.75), y: h * 0.19)
        bant(0, h * 0.72, [(0, rk(0.01, 0.02, 0.07)), (0.55, rk(0.03, 0.10, 0.17)), (1, rk(0.12, 0.28, 0.31))])
        yildizlar(Int(w * h / 2200), h * 0.45)
        isik(ay, u * 0.85, rk(0.35, 0.55, 0.75), 0.55)
        daire(ay, u * 0.065, rk(0.93, 0.96, 1))
        for _ in 0..<5 { daire(CGPoint(x: ay.x + ra(-1, 1) * u * 0.04, y: ay.y + ra(-1, 1) * u * 0.04), ra(2, u * 0.012), rk(0.7, 0.78, 0.88), 0.35) }
        siluet(tepe(taban: h * 0.64, genlik: h * 0.05, puruz: 0.55), alt: h * 0.8, ust: rk(0.08, 0.20, 0.25), dip: rk(0.03, 0.08, 0.11))
        camSirasi(h * 0.66, (h * 0.07)...(h * 0.13), u * 0.035, rk(0.04, 0.12, 0.16), oynak: h * 0.01)
        sis(14, h * 0.62, h * 0.72, rk(0.55, 0.75, 0.80), 0.10, u * 0.5)
        siluet(tepe(taban: h * 0.74, genlik: h * 0.04, puruz: 0.55), alt: h * 0.9, ust: rk(0.04, 0.11, 0.15), dip: rk(0.01, 0.04, 0.06))
        camSirasi(h * 0.76, (h * 0.16)...(h * 0.28), u * 0.07, rk(0.02, 0.06, 0.09), oynak: h * 0.015)
        for i in 0..<4 {
            let x = ay.x + (CGFloat(i) - 1.5) * u * 0.25 + ra(-20, 20)
            let p = [CGPoint(x: ay.x - 6, y: ay.y), CGPoint(x: ay.x + 6, y: ay.y), CGPoint(x: x + u * 0.07, y: h * 0.88), CGPoint(x: x - u * 0.07, y: h * 0.88)]
            c.saveGState(); c.setBlendMode(.plusLighter); gradyanliYol(p, ay.y, h * 0.88, rk(0.45, 0.65, 0.85), rk(0, 0, 0), 0.14); c.restoreGState()
        }
        bant(h * 0.84, h, [(0, rk(0.03, 0.07, 0.09)), (1, rk(0.005, 0.015, 0.02))])
        sis(10, h * 0.78, h * 0.9, rk(0.5, 0.7, 0.75), 0.12, u * 0.55)
        for _ in 0..<4 {
            let gen = ra(u * 0.06, u * 0.11)
            let xx = rng.bir() < 0.5 ? ra(-gen * 0.3, w * 0.22) : ra(w * 0.78, w + gen * 0.3)
            c.saveGState()
            c.clip(to: CGRect(x: xx - gen / 2, y: -5, width: gen, height: h + 10))
            gradyan([(0, rk(0.01, 0.02, 0.025)), (0.7, rk(0.06, 0.12, 0.13)), (1, rk(0.01, 0.02, 0.025))], CGPoint(x: xx - gen / 2, y: 0), CGPoint(x: xx + gen / 2, y: 0))
            c.restoreGState()
        }
        for _ in 0..<28 {
            let p = CGPoint(x: ra(0, w), y: ra(h * 0.6, h * 0.95))
            isik(p, u * ra(0.008, 0.02), rk(0.75, 1, 0.45), ra(0.5, 1))
        }
    }

    func neonSehir() {
        let ufuk = h * 0.70
        bant(0, ufuk, [(0, rk(0.03, 0.02, 0.11)), (0.55, rk(0.28, 0.05, 0.36)), (1, rk(0.95, 0.27, 0.55))])
        isik(CGPoint(x: w * 0.5, y: ufuk), u * 0.9, rk(1, 0.3, 0.6), 0.55, olcek: 0.7)
        let neon = [rk(1, 0.25, 0.6), rk(0.2, 0.95, 1), rk(0.65, 0.4, 1), rk(1, 0.7, 0.2)]
        func binalar(_ renk: Renk, _ yuksek: ClosedRange<CGFloat>, _ gen: ClosedRange<CGFloat>, pencere: CGFloat, parlak: Bool) {
            var x: CGFloat = 0
            while x < w {
                let genislik = u * ra(gen.lowerBound, gen.upperBound)
                let kalan = w - x
                let bw = kalan - genislik <= u * 0.012 ? kalan : genislik
                let bh = h * ra(yuksek.lowerBound, yuksek.upperBound)
                let r = CGRect(x: x, y: ufuk - bh, width: bw, height: bh + 2)
                dolgu(r, renk)
                let sutun = max(2, Int(bw / (u * 0.018))), satir = max(3, Int(bh / (u * 0.026)))
                for sa in 0..<satir {
                    for su in 0..<sutun where rng.bir() < pencere {
                        let pr = parlak ? [rk(1, 0.82, 0.45), rk(0.45, 0.95, 1), rk(1, 0.5, 0.75)][Int(rng.ham() % 3)] : rk(0.75, 0.4, 0.8)
                        let px = x + bw * (CGFloat(su) + 0.3) / CGFloat(sutun), py = ufuk - bh + bh * (CGFloat(sa) + 0.3) / CGFloat(satir + 1)
                        dolgu(CGRect(x: px, y: py, width: bw / CGFloat(sutun) * 0.45, height: bh / CGFloat(satir + 1) * 0.45), pr, parlak ? 0.9 : 0.35)
                    }
                }
                x += bw + u * ra(0, 0.012)
            }
        }
        binalar(rk(0.14, 0.05, 0.25), 0.12...0.34, 0.05...0.11, pencere: 0.25, parlak: false)
        binalar(rk(0.05, 0.02, 0.11), 0.2...0.52, 0.07...0.14, pencere: 0.38, parlak: true)
        for _ in 0..<7 {
            let renk = neon[Int(rng.ham() % 4)]
            let yatay = rng.bir() < 0.5
            let r = yatay ? CGRect(x: ra(0, w * 0.85), y: ra(h * 0.28, h * 0.62), width: ra(u * 0.08, u * 0.2), height: u * 0.014)
                          : CGRect(x: ra(0, w * 0.95), y: ra(h * 0.25, h * 0.5), width: u * 0.013, height: ra(u * 0.1, u * 0.28))
            c.saveGState()
            c.setShadow(offset: .zero, blur: u * 0.05, color: renk.cg(1))
            c.setFillColor(renk.karis(rk(1, 1, 1), 0.35).cg()); c.fill(r)
            c.setShadow(offset: .zero, blur: u * 0.02, color: renk.cg(1)); c.fill(r)
            c.restoreGState()
        }
        bant(ufuk, h, [(0, rk(0.12, 0.04, 0.20)), (0.5, rk(0.04, 0.02, 0.09)), (1, rk(0.01, 0.005, 0.03))])
        let yansimaSayisi = 70
        for i in 0..<yansimaSayisi {
            let renk = neon[Int(rng.ham() % 4)]
            let genislik = ra(1, 4), len = ra(h * 0.05, h * 0.26)
            let x = (w - genislik) * (CGFloat(i) / CGFloat(yansimaSayisi - 1))
            c.saveGState()
            c.clip(to: CGRect(x: x, y: ufuk, width: genislik, height: len))
            c.setBlendMode(.plusLighter)
            gradyan([(0, renk.karis(rk(0, 0, 0), 0.1)), (1, rk(0, 0, 0))], CGPoint(x: x, y: ufuk), CGPoint(x: x, y: ufuk + len))
            c.restoreGState()
        }
        for _ in 0..<14 {
            let kirmizi = rng.bir() < 0.5
            let y = ra(h * 0.78, h * 0.95), x = ra(0, w), len = ra(u * 0.08, u * 0.3)
            c.saveGState()
            c.setBlendMode(.plusLighter)
            c.clip(to: CGRect(x: x, y: y, width: len, height: 2))
            gradyan([(0, kirmizi ? rk(1, 0.15, 0.2) : rk(1, 0.95, 0.8)), (1, rk(0, 0, 0))], CGPoint(x: x, y: y), CGPoint(x: x + len, y: y))
            c.restoreGState()
        }
        c.setStrokeColor(rk(0.75, 0.85, 1).cg(0.14)); c.setLineWidth(1)
        for _ in 0..<Int(w * h / 1800) {
            let p = CGPoint(x: ra(0, w), y: ra(0, h))
            c.move(to: p); c.addLine(to: CGPoint(x: p.x - u * 0.008, y: p.y + u * 0.03)); c.strokePath()
        }
    }

    func sisKabin() {
        let sisRengi = rk(0.80, 0.84, 0.86)
        bant(0, h * 0.8, [(0, rk(0.55, 0.62, 0.67)), (1, sisRengi)])
        isik(CGPoint(x: w * 0.3, y: h * 0.2), u * 0.8, rk(1, 0.98, 0.9), 0.35)
        let katlar: [(CGFloat, ClosedRange<CGFloat>, Renk)] = [
            (0.58, (h * 0.08)...(h * 0.13), rk(0.55, 0.62, 0.66)),
            (0.64, (h * 0.12)...(h * 0.2), rk(0.40, 0.48, 0.53)),
            (0.70, (h * 0.18)...(h * 0.28), rk(0.26, 0.34, 0.38)),
        ]
        for (i, k) in katlar.enumerated() {
            camSirasi(h * k.0, k.1, u * (0.03 + 0.012 * CGFloat(i)), k.2, oynak: h * 0.012)
            dolgu(CGRect(x: 0, y: h * (k.0 - 0.12), width: w, height: h * 0.24), sisRengi, 0.38)
        }
        bant(h * 0.74, h, [(0, rk(0.58, 0.63, 0.63)), (0.4, rk(0.30, 0.35, 0.35)), (1, rk(0.09, 0.12, 0.12))])
        let kx = w * ra(0.42, 0.58), kt = h * 0.775, kw = u * 0.30, kh = u * 0.16
        c.saveGState(); c.setAlpha(0.3)
        doldur([CGPoint(x: kx - kw * 0.1, y: kt), CGPoint(x: kx + kw * 0.1, y: kt), CGPoint(x: kx + kw * 0.5, y: h), CGPoint(x: kx - kw * 0.3, y: h)], rk(1, 0.75, 0.4))
        c.restoreGState()
        dolgu(CGRect(x: kx - kw / 2, y: kt - kh, width: kw, height: kh), rk(0.09, 0.09, 0.10))
        doldur([CGPoint(x: kx - kw * 0.62, y: kt - kh + 2), CGPoint(x: kx, y: kt - kh * 1.75), CGPoint(x: kx + kw * 0.62, y: kt - kh + 2)], rk(0.06, 0.06, 0.07))
        dolgu(CGRect(x: kx + kw * 0.2, y: kt - kh * 1.9, width: kw * 0.08, height: kh * 0.6), rk(0.07, 0.07, 0.08))
        let pen = CGRect(x: kx - kw * 0.32, y: kt - kh * 0.72, width: kw * 0.22, height: kh * 0.38)
        isik(CGPoint(x: pen.midX, y: pen.midY), u * 0.28, rk(1, 0.7, 0.3), 0.6)
        dolgu(pen, rk(1, 0.82, 0.5))
        dolgu(CGRect(x: kx + kw * 0.12, y: kt - kh * 0.62, width: kw * 0.16, height: kh * 0.62), rk(0.03, 0.03, 0.035))
        sis(22, h * 0.58, h * 0.86, sisRengi, 0.2, u * 0.45)
        cam(w * 0.04, h * 1.02, h * ra(0.55, 0.7), rk(0.04, 0.07, 0.08))
        cam(w * 0.97, h * 1.02, h * ra(0.5, 0.65), rk(0.04, 0.07, 0.08))
        cam(w * 0.88, h * 0.98, h * ra(0.3, 0.4), rk(0.07, 0.11, 0.12))
    }

    func magara() {
        dolgu(CGRect(x: 0, y: 0, width: w, height: h), rk(0.035, 0.028, 0.03))
        let m = CGPoint(x: w * 0.5, y: h * 0.27)
        let rx = u * 0.30, ry = u * 0.36
        let f1 = ra(0, 6.28), f2 = ra(0, 6.28)
        var kenar: [CGPoint] = []
        for i in 0..<48 {
            let a = CGFloat(i) / 48 * 2 * .pi
            let r = 1 + 0.08 * sin(3 * a + f1) + 0.05 * sin(7 * a + f2) + ra(-0.025, 0.025)
            kenar.append(CGPoint(x: m.x + cos(a) * rx * r, y: m.y + sin(a) * ry * r))
        }
        isik(m, u * 0.85, rk(0.4, 0.78, 0.85), 0.45)
        c.saveGState()
        c.addPath(yol(kenar)); c.clip()
        let g = CGGradient(colorsSpace: Renk.uzay, colors: [rk(0.97, 1, 1).cg(), rk(0.55, 0.85, 0.92).cg(), rk(0.18, 0.45, 0.55).cg()] as CFArray, locations: [0, 0.5, 1])!
        c.drawRadialGradient(g, startCenter: CGPoint(x: m.x, y: m.y + ry * 0.2), startRadius: 0, endCenter: m, endRadius: ry * 1.1, options: [.drawsAfterEndLocation])
        siluet(tepe(taban: m.y + ry * 0.55, genlik: ry * 0.18, puruz: 0.5), alt: m.y + ry * 1.2, ust: rk(0.12, 0.28, 0.30), dip: rk(0.04, 0.10, 0.12))
        c.restoreGState()
        for _ in 0..<70 {
            let a = ra(0, 2 * .pi), r = ra(0.95, 1.5)
            let p = [CGPoint(x: m.x + cos(a) * rx * r, y: m.y + sin(a) * ry * r), CGPoint(x: m.x + cos(a + 0.5) * rx * r * 1.1, y: m.y + sin(a + 0.5) * ry * r * 1.1),
                     CGPoint(x: m.x + cos(a + 0.2) * rx * r * 1.25, y: m.y + sin(a + 0.2) * ry * r * 1.25)]
            doldur(p, rk(ra(0.05, 0.14), ra(0.04, 0.11), ra(0.04, 0.1)), ra(0.25, 0.7))
        }
        let zemin = h * 0.78
        bant(zemin, h, [(0, rk(0.13, 0.12, 0.12)), (1, rk(0.015, 0.015, 0.02))])
        for i in 0..<5 {
            let x = m.x + (CGFloat(i) - 2) * u * 0.14 + ra(-10, 10)
            let p = [CGPoint(x: x - 8, y: m.y + ry * 0.7), CGPoint(x: x + 8, y: m.y + ry * 0.7), CGPoint(x: x + u * 0.14 * ra(0.7, 1.4), y: zemin), CGPoint(x: x - u * 0.14 * ra(0.7, 1.4), y: zemin)]
            c.saveGState(); c.setBlendMode(.plusLighter)
            gradyanliYol(p, m.y, zemin, rk(0.7, 0.95, 1), rk(0, 0, 0), 0.24)
            c.restoreGState()
        }
        let pm = CGPoint(x: m.x, y: h * 0.9)
        c.saveGState()
        c.translateBy(x: pm.x, y: pm.y); c.scaleBy(x: 1, y: 0.22)
        let pg = CGGradient(colorsSpace: Renk.uzay, colors: [rk(0.75, 0.92, 0.95).cg(0.85), rk(0.25, 0.45, 0.5).cg(0.6), rk(0.02, 0.04, 0.05).cg(0)] as CFArray, locations: [0, 0.6, 1])!
        c.drawRadialGradient(pg, startCenter: .zero, startRadius: 0, endCenter: .zero, endRadius: u * 0.34, options: [])
        c.restoreGState()
        c.setStrokeColor(rk(0.85, 1, 1).cg(0.25)); c.setLineWidth(1)
        for i in 1...3 { c.strokeEllipse(in: CGRect(x: pm.x - u * 0.06 * CGFloat(i), y: pm.y - u * 0.012 * CGFloat(i), width: u * 0.12 * CGFloat(i), height: u * 0.024 * CGFloat(i))) }
        var x: CGFloat = -u * 0.02
        while x < w + u * 0.02 {
            let bw = u * ra(0.04, 0.1), bh = h * ra(0.04, 0.34) * (abs(x - w / 2) / w + 0.4)
            doldur([CGPoint(x: x, y: -2), CGPoint(x: x + bw, y: -2), CGPoint(x: x + bw * ra(0.3, 0.7), y: bh)], rk(0.02, 0.02, 0.025))
            x += bw * ra(0.5, 0.9)
        }
        x = -u * 0.02
        while x < w + u * 0.02 {
            let bw = u * ra(0.05, 0.12), bh = h * ra(0.03, 0.14) * (abs(x - w / 2) / w + 0.3)
            if abs(x - w / 2) > w * 0.12 { doldur([CGPoint(x: x, y: h + 2), CGPoint(x: x + bw, y: h + 2), CGPoint(x: x + bw * 0.5, y: h - bh)], rk(0.015, 0.015, 0.02)) }
            x += bw * ra(0.8, 1.4)
        }
        for _ in 0..<130 {
            let p = CGPoint(x: m.x + ra(-0.5, 0.5) * u * 0.6, y: ra(m.y, zemin))
            daire(p, ra(0.5, 1.6), rk(0.8, 0.95, 1), ra(0.15, 0.7))
        }
    }

    func colYolu() {
        let ufuk = h * 0.52
        let sx = w * ra(0.42, 0.58)
        bant(0, ufuk, [(0, rk(0.10, 0.20, 0.45)), (0.5, rk(0.55, 0.45, 0.60)), (0.82, rk(0.98, 0.60, 0.35)), (1, rk(1, 0.83, 0.55))])
        isik(CGPoint(x: sx, y: ufuk - h * 0.015), u * 1.0, rk(1, 0.55, 0.25), 0.8, olcek: 0.8)
        daire(CGPoint(x: sx, y: ufuk - h * 0.02), u * 0.05, rk(1, 0.96, 0.82))
        for (n, (renk, uzak)) in [(rk(0.64, 0.38, 0.40), true), (rk(0.46, 0.25, 0.26), false)].enumerated() {
            for _ in 0..<(n == 0 ? 5 : 4) {
                let cx = ra(-0.05 * w, 1.05 * w), gen = u * ra(0.25, 0.6), yuk = h * (uzak ? ra(0.04, 0.08) : ra(0.05, 0.11)), dik = gen * 0.06
                doldur([CGPoint(x: cx - gen / 2, y: ufuk + 2), CGPoint(x: cx - gen / 2 + dik, y: ufuk - yuk), CGPoint(x: cx + gen / 2 - dik, y: ufuk - yuk), CGPoint(x: cx + gen / 2, y: ufuk + 2)], renk)
                c.setStrokeColor(rk(1, 0.7, 0.5).cg(0.12)); c.setLineWidth(1)
                for b in 1..<4 { let yy = ufuk - yuk * CGFloat(b) / 4; c.move(to: CGPoint(x: cx - gen / 2, y: yy)); c.addLine(to: CGPoint(x: cx + gen / 2, y: yy)); c.strokePath() }
            }
        }
        bant(ufuk, h, [(0, rk(0.86, 0.58, 0.40)), (0.5, rk(0.62, 0.38, 0.28)), (1, rk(0.30, 0.17, 0.15))])
        let bw = u * 0.62
        doldur([CGPoint(x: w / 2 - 1.5, y: ufuk), CGPoint(x: w / 2 + 1.5, y: ufuk), CGPoint(x: w / 2 + bw, y: h), CGPoint(x: w / 2 - bw, y: h)], rk(0.2, 0.17, 0.19))
        gradyanliYol([CGPoint(x: w / 2 - 1.5, y: ufuk), CGPoint(x: w / 2 + 1.5, y: ufuk), CGPoint(x: w / 2 + bw, y: h), CGPoint(x: w / 2 - bw, y: h)], ufuk, h, rk(0.62, 0.48, 0.44), rk(0.06, 0.05, 0.06))
        let ch = h - ufuk
        for i in 0..<12 {
            let a = pow(CGFloat(i) / 12, 2.1), b = pow((CGFloat(i) + 0.5) / 12, 2.1)
            let ya = ufuk + ch * a, yb = ufuk + ch * b
            let wa = 1 + u * 0.022 * a, wb = 1 + u * 0.022 * b
            doldur([CGPoint(x: w / 2 - wa, y: ya), CGPoint(x: w / 2 + wa, y: ya), CGPoint(x: w / 2 + wb, y: yb), CGPoint(x: w / 2 - wb, y: yb)], rk(1, 0.88, 0.55), 0.9)
        }
        for yon in [CGFloat(-1), 1] {
            doldur([CGPoint(x: w / 2 + yon * 1.5, y: ufuk), CGPoint(x: w / 2 + yon * 2.5, y: ufuk), CGPoint(x: w / 2 + yon * (bw - 6), y: h), CGPoint(x: w / 2 + yon * (bw - 6 - u * 0.02), y: h)], rk(0.95, 0.85, 0.7), 0.5)
        }
        for k in 1...7 {
            let t = pow(CGFloat(k) / 8, 2)
            let x = w / 2 + (bw * t) * 1.35 + 4, yb = ufuk + ch * t, yh = h * 0.42 * (0.06 + t)
            dolgu(CGRect(x: x - 1 - 3 * t, y: yb - yh, width: 2 + 6 * t, height: yh), rk(0.14, 0.07, 0.07))
            dolgu(CGRect(x: x - yh * 0.18, y: yb - yh, width: yh * 0.36, height: 1 + 2 * t), rk(0.14, 0.07, 0.07))
        }
        isik(CGPoint(x: w / 2, y: ufuk + 4), u * 0.6, rk(1, 0.85, 0.6), 0.4, olcek: 0.12)
        let kx = w * ra(0.05, 0.16)
        let kc = rk(0.13, 0.06, 0.07)
        c.setFillColor(kc.cg())
        let govde = CGRect(x: kx, y: h * 0.62, width: u * 0.07, height: h * 0.45)
        c.addPath(CGPath(roundedRect: govde, cornerWidth: u * 0.035, cornerHeight: u * 0.035, transform: nil)); c.fillPath()
        for (yon, yy) in [(CGFloat(-1), h * 0.74), (1, h * 0.69)] {
            let kol = CGRect(x: kx + (yon < 0 ? -u * 0.09 : u * 0.05), y: yy, width: u * 0.045, height: u * 0.14)
            c.addPath(CGPath(roundedRect: kol, cornerWidth: u * 0.022, cornerHeight: u * 0.022, transform: nil)); c.fillPath()
            dolgu(CGRect(x: kx + (yon < 0 ? -u * 0.09 : u * 0.03), y: yy + u * 0.1, width: u * 0.12, height: u * 0.04), kc)
        }
    }

    func denizFeneri() {
        let ufuk = h * 0.62
        bant(0, ufuk, [(0, rk(0.04, 0.06, 0.19)), (0.55, rk(0.28, 0.24, 0.50)), (1, rk(0.96, 0.56, 0.54))])
        yildizlar(Int(w * h / 3500), ufuk * 0.5)
        isik(CGPoint(x: w * 0.3, y: ufuk), u * 0.8, rk(1, 0.6, 0.45), 0.5, olcek: 0.5)
        bant(ufuk, h, [(0, rk(0.58, 0.38, 0.52)), (0.25, rk(0.20, 0.17, 0.36)), (1, rk(0.02, 0.05, 0.13))])
        c.setLineWidth(1.2)
        for i in 0..<130 {
            let t = pow(CGFloat(i) / 130, 1.7)
            let y = ufuk + (h - ufuk) * t, len = u * (0.03 + 0.18 * t) * ra(0.5, 1.2), x = ra(-0.05 * w, w)
            c.setStrokeColor(rk(0.95, 0.75, 0.8).cg(ra(0.05, 0.2) * (1 - t * 0.5)))
            c.move(to: CGPoint(x: x, y: y)); c.addLine(to: CGPoint(x: x + len, y: y + ra(-0.5, 0.5))); c.strokePath()
        }
        let tx = w * ra(0.66, 0.76), tabanY = h * 0.80
        let ust = tabanY - h * 0.30, tw = u * 0.05
        let lamba = CGPoint(x: tx, y: ust - u * 0.02)
        let kurs = [CGPoint(x: lamba.x, y: lamba.y), CGPoint(x: -u * 0.2, y: lamba.y - h * 0.10), CGPoint(x: -u * 0.2, y: lamba.y + h * 0.14)]
        c.saveGState(); c.setBlendMode(.plusLighter)
        c.addPath(yol(kurs)); c.clip()
        gradyan([(0, rk(0.55, 0.5, 0.3)), (1, rk(0, 0, 0))], lamba, CGPoint(x: -u * 0.2, y: lamba.y))
        c.restoreGState()
        let kaya = [CGPoint(x: w * 0.45, y: h + 2), CGPoint(x: w * 0.55, y: h * 0.86), CGPoint(x: tx - u * 0.1, y: tabanY + h * 0.01), CGPoint(x: tx + u * 0.04, y: tabanY - h * 0.01), CGPoint(x: w + 2, y: h * 0.7), CGPoint(x: w + 2, y: h + 2)]
        doldur([CGPoint(x: tx - tw * 0.55, y: ust), CGPoint(x: tx + tw * 0.55, y: ust), CGPoint(x: tx + tw, y: tabanY), CGPoint(x: tx - tw, y: tabanY)], rk(0.58, 0.55, 0.58))
        for b in 0..<3 {
            let y0 = ust + (tabanY - ust) * (CGFloat(b) * 2 + 1) / 6, y1 = ust + (tabanY - ust) * (CGFloat(b) * 2 + 2) / 6
            let e0 = tw * (0.55 + 0.45 * (y0 - ust) / (tabanY - ust)), e1 = tw * (0.55 + 0.45 * (y1 - ust) / (tabanY - ust))
            doldur([CGPoint(x: tx - e0, y: y0), CGPoint(x: tx + e0, y: y0), CGPoint(x: tx + e1, y: y1), CGPoint(x: tx - e1, y: y1)], rk(0.45, 0.10, 0.12))
        }
        dolgu(CGRect(x: tx - tw * 0.85, y: ust - u * 0.008, width: tw * 1.7, height: u * 0.012), rk(0.1, 0.1, 0.12))
        isik(lamba, u * 0.4, rk(1, 0.85, 0.4), 0.9)
        dolgu(CGRect(x: tx - tw * 0.4, y: lamba.y - u * 0.012, width: tw * 0.8, height: u * 0.032), rk(1, 0.95, 0.7))
        doldur([CGPoint(x: tx - tw * 0.6, y: lamba.y - u * 0.012), CGPoint(x: tx, y: lamba.y - u * 0.05), CGPoint(x: tx + tw * 0.6, y: lamba.y - u * 0.012)], rk(0.1, 0.1, 0.12))
        gradyanliYol(kaya, h * 0.7, h, rk(0.07, 0.07, 0.10), rk(0.01, 0.015, 0.03))
        for _ in 0..<60 {
            let p = CGPoint(x: ra(w * 0.4, w), y: ra(h * 0.9, h))
            isik(p, u * ra(0.02, 0.06), rk(0.9, 0.95, 1), ra(0.1, 0.3), olcek: 0.3, toplama: false)
        }
    }
}
