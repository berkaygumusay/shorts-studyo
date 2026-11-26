import SwiftUI

/// Yüzen katman (⌘K paneli, toast): gölge yalnız burada. `cam` açıksa macOS 26+ cam (reduce transparency ve önizlemede düz yüzey), değilse düz yüzey2.
private struct YuzenKatman: ViewModifier {
    let kose: CGFloat
    let cam: Bool
    @Environment(\.accessibilityReduceTransparency) private var seffafAzalt
    @Environment(\.onizlemede) private var onizlemede

    func body(content: Content) -> some View {
        let sekil = RoundedRectangle(cornerRadius: kose)
        if cam, #available(macOS 26, *), !seffafAzalt, !onizlemede {
            content.glassEffect(.regular, in: sekil)
                .shadow(color: Tema.golge.opacity(0.4), radius: 24, y: 8)
        } else {
            content
                .background(Tema.yuzey2, in: sekil)
                .overlay { sekil.strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
                .shadow(color: Tema.golge.opacity(0.5), radius: 24, y: 8)
        }
    }
}

extension View {
    /// `cam`: yalnız bildirimde (Toast) macOS 26 camı; palet gibi paneller her yerde düz yüzey2.
    func yuzenKatman(kose: CGFloat = Tema.Kose.kart, cam: Bool = false) -> some View { modifier(YuzenKatman(kose: kose, cam: cam)) }
}
