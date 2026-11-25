import SwiftUI

/// Kayan seçimli segment (örn. süz: hepsi | seçilebilir). Reduce motion'da seçim kaymaz, solar.
struct Segment<Deger: Hashable>: View {
    let secenekler: [(deger: Deger, baslik: String)]
    @Binding var secim: Deger
    @Namespace private var alan
    @Environment(\.accessibilityReduceMotion) private var azalt

    var body: some View {
        HStack(spacing: 2) {
            ForEach(secenekler.indices, id: \.self) { i in
                let s = secenekler[i]
                let secili = s.deger == secim
                Button { secim = s.deger } label: {
                    Text(verbatim: s.baslik).lineLimit(1).padding(.horizontal, Tema.Bosluk.m)
                        .frame(height: Tema.Boy.segment)
                        .background {
                            if secili {
                                RoundedRectangle(cornerRadius: Tema.Kose.kontrol - 2).fill(Tema.yuzey3)
                                    .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol - 2).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
                                    .matchedGeometryEffect(id: "secim", in: alan)
                            }
                        }
                }
                .buttonStyle(SegmentStili(secili: secili)).focusEffectDisabled()
                .accessibilityAddTraits(secili ? .isSelected : [])
            }
        }
        .padding(2)
        .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.cizgi, lineWidth: 1) }
        .animation(azalt ? .linear(duration: Tema.Sure.hover) : Tema.Hareket.yay, value: secim)
        .fixedSize()
    }
}

private struct SegmentStili: ButtonStyle {
    let secili: Bool
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, secili: secili)
    }
    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let secili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            icerik
                .font(Tema.Yazi.ikincilKalin)
                .foregroundStyle(secili || h.hover || h.basili ? Tema.parlak : Tema.ortaGumus)
                .overlay {
                    if h.odak { RoundedRectangle(cornerRadius: Tema.Kose.kontrol - 2).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik) }
                }
                .contentShape(Rectangle())
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}
