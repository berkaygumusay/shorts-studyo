import SwiftUI

/// Yüzen katman (⌘K paneli, toast): gölge yalnız burada. macOS 26+ cam; reduce transparency ve önizlemede düz yüzey.
private struct YuzenKatman: ViewModifier {
    let kose: CGFloat
    @Environment(\.accessibilityReduceTransparency) private var seffafAzalt
    @Environment(\.onizlemede) private var onizlemede

    func body(content: Content) -> some View {
        let sekil = RoundedRectangle(cornerRadius: kose)
        if #available(macOS 26, *), !seffafAzalt, !onizlemede {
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
    func yuzenKatman(kose: CGFloat = Tema.Kose.kart) -> some View { modifier(YuzenKatman(kose: kose)) }
}
