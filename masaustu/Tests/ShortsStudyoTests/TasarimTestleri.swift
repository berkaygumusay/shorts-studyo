import AppKit
import SwiftUI
import Testing
@testable import ShortsStudyo

@Suite("Tasarım sistemi")
struct TasarimTestleri {
    private func parlaklik(_ c: Color) -> Double {
        let n = NSColor(c).usingColorSpace(.sRGB)!
        func lin(_ v: CGFloat) -> Double { let x = Double(v); return x <= 0.03928 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4) }
        return 0.2126 * lin(n.redComponent) + 0.7152 * lin(n.greenComponent) + 0.0722 * lin(n.blueComponent)
    }
    private func oran(_ a: Color, _ b: Color) -> Double {
        let (x, y) = (parlaklik(a), parlaklik(b))
        return (max(x, y) + 0.05) / (min(x, y) + 0.05)
    }

    @Test func solukGumusYuzeylerdeOkunur() {
        for yuzey in [Tema.tuval, Tema.yuzey1, Tema.yuzey2] { #expect(oran(Tema.solukGumus, yuzey) >= 4.5) }
    }

    @Test func birincilDugmeMetniOkunur() {
        #expect(oran(Tema.siyahMetin, Tema.parlak) >= 12)
    }

    @Test func zorlananHalGercekHaldenBagimsizBirlesir() {
        let h = EtkilesimHali(hover: false, basili: true, odak: false, zorla: .hover)
        #expect(h.hover && h.basili && !h.odak)
        #expect(EtkilesimHali(hover: false, basili: false, odak: false, zorla: .odak).odak)
        #expect(EtkilesimHali(hover: false, basili: false, odak: false, zorla: nil) == EtkilesimHali(hover: false, basili: false, odak: false, zorla: nil))
    }

    @Test func kareGorselOranlari() {
        #expect(abs(KareGorsel.Oran.dikey.deger - 9.0 / 16.0) < 1e-9)
        #expect(abs(KareGorsel.Oran.yatay.deger - 16.0 / 9.0) < 1e-9)
    }

    @Test func katalogSenaryosuKayitli() {
        #expect(Onizleme.ekranlar.contains("bilesenler"))
        #expect(Onizleme.ayristir(["bilesenler", "a.png", "--genislik", "1280", "--yukseklik", "1800"])?.yukseklik == 1800)
    }

    @Test func eskiAdlarYeniDegerlereBagli() {
        #expect(Tema.zemin == Tema.tuval && Tema.yuzey == Tema.yuzey1 && Tema.dugmeZemin == Tema.yuzey2)
    }
}
