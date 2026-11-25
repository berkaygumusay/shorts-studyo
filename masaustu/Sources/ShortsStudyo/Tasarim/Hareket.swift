import SwiftUI

extension Tema {
    enum Hareket {
        static let hover = Animation.easeOut(duration: Sure.hover)
        static let yay = Animation.spring(response: Sure.secim, dampingFraction: 0.86)
    }
}

private struct HareketUygula<D: Equatable>: ViewModifier {
    let animasyon: Animation
    let deger: D
    @Environment(\.accessibilityReduceMotion) private var azalt
    func body(content: Content) -> some View {
        content.animation(azalt ? .linear(duration: Tema.Sure.hover) : animasyon, value: deger)
    }
}

extension View {
    /// Reduce motion açıkken yalnız kısa solma kalır (konum yayı yok).
    func hareket<D: Equatable>(_ animasyon: Animation = Tema.Hareket.hover, deger: D) -> some View {
        modifier(HareketUygula(animasyon: animasyon, deger: deger))
    }
}

extension EnvironmentValues {
    /// Önizleme çiziminde (sentetik kare kancası dolu) hareketli öğeler durağan bir kareye sabitlenir.
    var onizlemede: Bool { onizlemeGorseli != nil }
}

/// Düğme, kart ve alan stillerinin ortak etkileşim hâli: gerçek hover/basılı/odak ile önizlemede zorlanan hâl.
struct EtkilesimHali: Equatable {
    var hover = false, basili = false, odak = false

    init(hover: Bool, basili: Bool, odak: Bool, zorla: ZorlananHal?) {
        self.hover = hover || zorla == .hover
        self.basili = basili || zorla == .basili
        self.odak = odak || zorla == .odak
    }
}
