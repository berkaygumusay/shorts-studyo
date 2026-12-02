import SwiftUI

extension Tema {
    enum Hareket {
        static let kanalIletiSuresi: Duration = .seconds(6)
        static let hover = Animation.easeOut(duration: Sure.hover)
        static let yay = Animation.spring(response: Sure.secim, dampingFraction: 0.86)
        static let galeriGiris = Animation.easeOut(duration: Sure.secim)
        static let kesifGecisi = Animation.easeOut(duration: Sure.kesifGecisi)
        static let belirsizIlerleme = Animation.easeInOut(duration: Sure.belirsizIlerleme).repeatForever(autoreverses: true)
        static let kesifTarama = Animation.easeInOut(duration: Sure.kesifTarama).repeatForever(autoreverses: true)
    }
}

private struct HareketUygula<D: Equatable>: ViewModifier {
    let animasyon: Animation
    let deger: D
    let azaltincaDurgun: Bool
    @Environment(\.accessibilityReduceMotion) private var azalt
    func body(content: Content) -> some View {
        let azaltildi: Animation? = azaltincaDurgun ? nil : .linear(duration: Tema.Sure.hover)
        content.animation(azalt ? azaltildi : animasyon, value: deger)
    }
}

extension View {
    /// Reduce motion açıkken kısa solma kalır. `azaltincaDurgun` açıksa geçiş de durur.
    func hareket<D: Equatable>(_ animasyon: Animation = Tema.Hareket.hover, deger: D, azaltincaDurgun: Bool = false) -> some View {
        modifier(HareketUygula(animasyon: animasyon, deger: deger, azaltincaDurgun: azaltincaDurgun))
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
