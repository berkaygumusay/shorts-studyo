import SwiftUI

/// İlerleme: belirli (deger 0...1) ucunda playhead taşır; belirsiz (nil) kayan kısa bir parça.
struct IlerlemeCizgisi: View {
    let deger: Double?
    var etiket = "İlerleme"
    @Environment(\.accessibilityReduceMotion) private var azalt
    @Environment(\.onizlemede) private var onizlemede
    @State private var faz = false
    private let kalinlik: CGFloat = 4

    var body: some View {
        GeometryReader { g in
            let w = g.size.width
            ZStack(alignment: .leading) {
                Capsule().fill(Tema.yuzey3)
                if let d = deger {
                    let x = w * min(max(d, 0), 1)
                    Capsule().fill(Tema.acik).frame(width: max(x, kalinlik))
                    Capsule().fill(Tema.parlak).frame(width: Tema.Boy.playheadKalinlik, height: kalinlik + 8)
                        .offset(x: min(max(x - 1, 0), w - Tema.Boy.playheadKalinlik))
                } else {
                    let parca = w * 0.3
                    Capsule().fill(Tema.acik).frame(width: parca)
                        .offset(x: onizlemede || azalt ? w * 0.35 : (faz ? w - parca : 0))
                        .opacity(azalt && faz ? 0.45 : 1)
                }
            }
            .frame(height: kalinlik + 8)
            .clipped()
            .frame(maxHeight: .infinity, alignment: .center)
        }
        .frame(height: kalinlik + 8)
        .onAppear {
            guard deger == nil, !onizlemede else { return }
            withAnimation(.easeInOut(duration: azalt ? 1.2 : 1.1).repeatForever(autoreverses: true)) { faz = true }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: etiket))
        .accessibilityValue(Text(verbatim: deger.map { "yüzde \(Int(($0 * 100).rounded()))" } ?? "sürüyor"))
    }
}
