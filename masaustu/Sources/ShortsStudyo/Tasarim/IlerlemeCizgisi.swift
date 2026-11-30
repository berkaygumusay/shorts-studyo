import SwiftUI

/// İlerleme: belirli (deger 0...1) ucunda playhead taşır; belirsiz (nil) kayan kısa bir parça. İki hâl arası solarak geçer.
struct IlerlemeCizgisi: View {
    let deger: Double?
    var etiket = "İlerleme"
    var kalin: CGFloat = Tema.Boy.ilerlemeCubuk
    var yavas = false
    @Environment(\.accessibilityReduceMotion) private var azalt

    /// NaN ve sonsuz değerler 0'a, aralık dışı değerler 0...1'e sıkıştırılır; nil belirsizdir.
    static func temizle(_ d: Double?) -> Double? { d.map { $0.isFinite ? min(max($0, 0), 1) : 0 } }
    private var temiz: Double? { Self.temizle(deger) }

    var body: some View {
        GeometryReader { g in
            let w = g.size.width
            let kalin = self.kalin, tepe = max(Tema.Boy.ilerlemePlayheadYuk, self.kalin + 6), pk = Tema.Boy.playheadKalinlik
            ZStack(alignment: .leading) {
                Capsule().fill(Tema.yuzey3).frame(height: kalin)
                let d = temiz ?? 0
                let x = (w - pk) * d
                // Dolgu playhead'e 2 pt kala biter; %0'da dolgu yok.
                if x - Tema.Boy.ilerlemeAralik > kalin / 2 {
                    Capsule().fill(Tema.acik).frame(width: x - Tema.Boy.ilerlemeAralik, height: kalin).opacity(temiz == nil ? 0 : 1)
                }
                Capsule().fill(Tema.parlak).frame(width: pk, height: tepe).offset(x: x).opacity(temiz == nil ? 0 : 1)
                if temiz == nil { Belirsiz(genislik: w, kalin: kalin, yavas: yavas).transition(.opacity) }
            }
            .frame(width: w, height: g.size.height, alignment: .leading)
            .clipped()
        }
        .frame(height: max(Tema.Boy.ilerlemePlayheadYuk, kalin + 6))
        .animation(yavas && azalt ? nil : Tema.Hareket.hover, value: temiz == nil)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: etiket))
        .accessibilityValue(Text(verbatim: temiz.map { "yüzde \(Int(($0 * 100).rounded()))" } ?? "sürüyor"))
    }

    /// Sürekli hareket yalnız bu çocuğun içinde animasyonlanır; üst yerleşime sızmaz.
    private struct Belirsiz: View {
        let genislik: CGFloat
        let kalin: CGFloat
        let yavas: Bool
        @Environment(\.accessibilityReduceMotion) private var azalt
        @Environment(\.onizlemede) private var onizlemede
        @State private var faz = false

        var body: some View {
            let parca = genislik * 0.3
            let duragan = onizlemede || (azalt && yavas)
            Capsule().fill(Tema.acik).frame(width: parca, height: kalin)
                .offset(x: onizlemede || azalt ? genislik * 0.35 : (faz ? genislik - parca : 0))
                .opacity(azalt && !duragan && faz ? 0.45 : 1)
                .animation(duragan ? nil : (yavas ? Tema.Hareket.kesifTarama : Tema.Hareket.belirsizIlerleme), value: faz)
                .onChange(of: duragan, initial: true) { _, yeni in faz = !yeni }
        }
    }
}
