import SwiftUI
import AppKit

extension Tema {
    /// Renkli zemin üzerinde okunur metin rengi (WCAG göreli parlaklığı).
    static func okunurMetinRengi(arkaplan: Color) -> Color {
        guard let renk = NSColor(arkaplan).usingColorSpace(.sRGB) else { return Tema.parlak }
        func dogrusal(_ deger: CGFloat) -> CGFloat {
            deger <= 0.04045 ? deger / 12.92 : pow((deger + 0.055) / 1.055, 2.4)
        }
        let parlaklik = 0.2126 * dogrusal(renk.redComponent) + 0.7152 * dogrusal(renk.greenComponent)
            + 0.0722 * dogrusal(renk.blueComponent)
        return parlaklik > 0.179 ? Tema.siyahMetin : Tema.parlak
    }
}
