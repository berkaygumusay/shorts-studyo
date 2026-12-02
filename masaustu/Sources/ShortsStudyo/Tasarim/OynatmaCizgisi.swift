import SwiftUI

/// İmza öğe: 2 pt parlak gümüş dikey çizgi (playhead).
struct OynatmaCizgisi: View {
    var kalinlik = Tema.Boy.playheadKalinlik

    var body: some View {
        Capsule().fill(Tema.parlak).frame(width: kalinlik).accessibilityHidden(true)
    }
}

private struct OynatmaKenari: ViewModifier {
    let aktif: Bool
    let alan: Namespace.ID
    var disarida = false
    @Environment(\.accessibilityReduceMotion) private var azalt

    func body(content: Content) -> some View {
        content.overlay(alignment: .leading) {
            if aktif {
                // Seçili satır değişince çizgi satırlar arasında kayar; reduce motion'da eşleme yok, yalnız solar.
                OynatmaCizgisi().padding(.vertical, 6).offset(x: disarida ? -7 : 0)
                    .modifier(Esleme(alan: alan, kapali: azalt))
                    .transition(.opacity)
            }
        }
        .animation(azalt ? .linear(duration: Tema.Sure.hover) : Tema.Hareket.yay, value: aktif)
    }
}

private struct Esleme: ViewModifier {
    let alan: Namespace.ID
    let kapali: Bool
    func body(content: Content) -> some View {
        if kapali { content } else { content.matchedGeometryEffect(id: "oynatma", in: alan) }
    }
}

extension View {
    /// Seçili satırın sol kenarına playhead koyar. Liste kabuğunda `@Namespace` bir kez tanımlanıp her satıra aynı `alan` verilir;
    /// seçim değişince çizgi satırdan satıra kayar (kenar listesi, adım şeridi). `disarida`: çizgi kartın sol dışına konur.
    func oynatmaKenari(aktif: Bool, alan: Namespace.ID, disarida: Bool = false) -> some View {
        modifier(OynatmaKenari(aktif: aktif, alan: alan, disarida: disarida))
    }
}
