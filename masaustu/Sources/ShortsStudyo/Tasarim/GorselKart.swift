import SwiftUI

/// Görüntülü nesne için kart: hover'da yüzey + çizgi, seçili 2 pt parlak çerçeve. Gölge yok.
struct GorselKartStili: ButtonStyle {
    var secili = false
    var bosluk: CGFloat = Tema.Bosluk.m

    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, secili: secili, bosluk: bosluk)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let secili: Bool
        let bosluk: CGFloat
        @Environment(\.isEnabled) private var etkin
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            icerik
                .padding(bosluk)
                .background(h.basili ? Tema.yuzey3 : (h.hover ? Tema.yuzey2 : Tema.yuzey1), in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
                .overlay {
                    RoundedRectangle(cornerRadius: Tema.Kose.kart)
                        .strokeBorder(secili ? Tema.parlak : (h.hover ? Tema.cizgiHover : Tema.cizgi), lineWidth: secili ? 2 : 1)
                }
                .overlay {
                    if h.odak {
                        RoundedRectangle(cornerRadius: Tema.Kose.kart + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4)
                    }
                }
                .opacity(etkin ? 1 : 0.45)
                .contentShape(RoundedRectangle(cornerRadius: Tema.Kose.kart))
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
                .accessibilityAddTraits(secili ? .isSelected : [])
        }
    }
}

extension View {
    func gorselKart(secili: Bool = false) -> some View {
        buttonStyle(GorselKartStili(secili: secili)).focusEffectDisabled()
    }
}

/// Eski `.kart()`: düz kutu; seçiliyse 2 pt parlak çerçeve.
struct KartStili: ViewModifier {
    var secili = false
    func body(content: Content) -> some View {
        content
            .padding(Tema.Bosluk.m)
            .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(secili ? Tema.parlak : Tema.cizgi, lineWidth: secili ? 2 : 1) }
    }
}

extension View {
    func kart(secili: Bool = false) -> some View { modifier(KartStili(secili: secili)) }
}
