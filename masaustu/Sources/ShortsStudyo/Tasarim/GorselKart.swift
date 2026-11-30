import SwiftUI

/// Görüntülü nesne için kart: içerik kenardan kenara. Yükseltili kart hover'da gümüş bir parlama alır.
/// Hover yüzey3, basılı yüzey4; seçili: yüzey3 zemin + 1,5 pt orta gümüş çerçeve + içte solda 3 pt playhead; odak: ayrık dış halka.
struct GorselKartStili: ButtonStyle {
    var secili = false
    var yukseltili = false

    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, secili: secili, yukseltili: yukseltili)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let secili: Bool
        let yukseltili: Bool
        @Environment(\.isEnabled) private var etkin
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.kart)
            let cerceve = secili ? (yukseltili ? Tema.acik : Tema.ortaGumus) : (h.hover ? Tema.cizgiHover : Tema.kartCizgi)
            icerik
                .background(h.basili ? Tema.yuzeBasili : (secili || h.hover ? Tema.yuzey3 : Tema.kartZemin))
                .clipShape(sekil)
                .overlay(alignment: .top) { if !secili { IsikCizgisi() } }
                .clipShape(sekil)
                .overlay { sekil.strokeBorder(cerceve, lineWidth: secili ? Tema.Boy.kartSeciliCerceve : Tema.Boy.inceCizgi) }
                .shadow(color: yukseltili && h.hover && etkin ? Tema.gumusParlama : .clear, radius: Tema.Boy.kesifParlama)
                .overlay(alignment: .leading) {
                    if secili { KartPlayhead().padding(.vertical, Tema.Bosluk.m - 2).padding(.leading, Tema.Bosluk.xs + 1) }
                }
                .overlay {
                    if h.odak { RoundedRectangle(cornerRadius: Tema.Kose.kart + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) }
                }
                .opacity(etkin ? 1 : 0.45)
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: h, azaltincaDurgun: yukseltili)
                .accessibilityAddTraits(secili ? .isSelected : [])
        }
    }
}

/// Görsel üstünde de okunur playhead: 3 pt parlak çizgi, arkasında ince koyu pay.
struct KartPlayhead: View {
    var body: some View {
        ZStack {
            Capsule().fill(Tema.playheadPay).frame(width: Tema.Boy.kartPlayhead + 2)
            OynatmaCizgisi(kalinlik: Tema.Boy.kartPlayhead)
        }
        .accessibilityHidden(true)
    }
}

extension View {
    func gorselKart(secili: Bool = false, yukseltili: Bool = false) -> some View {
        buttonStyle(GorselKartStili(secili: secili, yukseltili: yukseltili)).focusEffectDisabled()
    }
}

/// Yükseltinin üst kenarındaki 1 pt ışık çizgisi (üst katman kartın şekliyle kırpılır).
struct IsikCizgisi: View {
    var body: some View { Rectangle().fill(Tema.isikCizgisi).frame(height: 1).allowsHitTesting(false).accessibilityHidden(true) }
}

/// Eski `.kart()`: düz kutu; seçiliyse 2 pt parlak çerçeve.
struct KartStili: ViewModifier {
    var secili = false
    func body(content: Content) -> some View {
        content
            .padding(Tema.Bosluk.m)
            .background(secili ? Tema.yuzey3 : Tema.kartZemin, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
            .overlay(alignment: .top) { if !secili { IsikCizgisi() } }
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kart))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(secili ? Tema.acik : Tema.kartCizgi, lineWidth: secili ? 2 : 1) }
    }
}

extension View {
    func kart(secili: Bool = false) -> some View { modifier(KartStili(secili: secili)) }
}
