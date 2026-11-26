import SwiftUI

/// Kayan seçimli segment (örn. süz: hepsi | seçilebilir). Reduce motion'da seçim kaymaz (eşleme yok), yalnız solar.
struct Segment<Deger: Hashable>: View {
    let secenekler: [(deger: Deger, baslik: String)]
    @Binding var secim: Deger
    var etiket = "Seçenekler"
    /// Yalnız önizleme: zorlanan hâlin uygulanacağı parça (varsayılan seçili parça).
    var onizlemeParcasi: Int?
    @Namespace private var alan
    @Environment(\.accessibilityReduceMotion) private var azalt
    @Environment(\.zorlaHal) private var zorla

    private var kose: CGFloat { Tema.Kose.kontrol - 2 }

    var body: some View {
        HStack(spacing: 2) {
            ForEach(secenekler.indices, id: \.self) { i in
                let s = secenekler[i]
                let secili = s.deger == secim
                Button { secim = s.deger } label: {
                    Text(verbatim: s.baslik).lineLimit(1).padding(.horizontal, Tema.Bosluk.m)
                        .frame(height: Tema.Boy.segment)
                        .background { if secili { kapsul } }
                }
                .buttonStyle(SegmentStili(secili: secili, kose: kose)).focusEffectDisabled()
                // Önizlemede zorlanan hâl yalnız seçili parçaya uygulanır (hepsi birden yanmasın).
                .environment(\.zorlaHal, i == (onizlemeParcasi ?? secenekler.firstIndex { $0.deger == secim }) ? zorla : nil)
                .accessibilityAddTraits(secili ? .isSelected : [])
            }
        }
        .padding(2)
        .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.cizgi, lineWidth: 1) }
        .animation(azalt ? .linear(duration: Tema.Sure.hover) : Tema.Hareket.yay, value: secim)
        .fixedSize()
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: etiket))
    }

    @ViewBuilder private var kapsul: some View {
        let g = RoundedRectangle(cornerRadius: kose).fill(Tema.yuzey3)
            .overlay { RoundedRectangle(cornerRadius: kose).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
        if azalt { g.transition(.opacity) } else { g.matchedGeometryEffect(id: "secim", in: alan) }
    }
}

private struct SegmentStili: ButtonStyle {
    let secili: Bool
    let kose: CGFloat
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, secili: secili, kose: kose)
    }
    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let secili: Bool
        let kose: CGFloat
        @Environment(\.isFocused) private var odakta
        @Environment(\.isEnabled) private var etkin
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            icerik
                .font(Tema.Yazi.ikincilKalin)
                .foregroundStyle(!etkin ? Tema.solukGumus : (secili || h.hover || h.basili ? Tema.parlak : Tema.ortaGumus))
                .background {
                    if !secili && etkin && (h.hover || h.basili) { RoundedRectangle(cornerRadius: kose).fill(h.basili ? Tema.yuzey3 : Tema.yuzey2) }
                }
                .overlay {
                    if h.odak && etkin { RoundedRectangle(cornerRadius: kose).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik) }
                }
                .contentShape(Rectangle())
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}
