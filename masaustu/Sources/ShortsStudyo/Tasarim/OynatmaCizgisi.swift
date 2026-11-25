import SwiftUI

/// İmza öğe: 2 pt parlak gümüş dikey çizgi (playhead).
struct OynatmaCizgisi: View {
    var body: some View {
        Capsule().fill(Tema.parlak).frame(width: Tema.Boy.playheadKalinlik).accessibilityHidden(true)
    }
}

private struct OynatmaKenari: ViewModifier {
    let aktif: Bool
    func body(content: Content) -> some View {
        content.overlay(alignment: .leading) {
            OynatmaCizgisi()
                .padding(.vertical, 6)
                .scaleEffect(y: aktif ? 1 : 0.3)
                .opacity(aktif ? 1 : 0)
                .hareket(Tema.Hareket.yay, deger: aktif)
        }
    }
}

extension View {
    /// Seçili satırın sol kenarına playhead koyar; seçim değişince çizgi söner/yanar.
    func oynatmaKenari(aktif: Bool) -> some View { modifier(OynatmaKenari(aktif: aktif)) }
}
