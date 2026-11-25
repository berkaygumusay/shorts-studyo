import SwiftUI

/// Tıklanır öneri/süzgeç kapsülü ("son oyunlar", süz: hepsi | seçilebilir).
struct Cip: View {
    let metin: String
    var secili = false
    var simge: String?
    let eylem: () -> Void

    var body: some View {
        Button(action: eylem) {
            HStack(spacing: Tema.Bosluk.xs + 2) {
                if let simge { Image(systemName: simge).font(.system(size: 11, weight: .medium)).accessibilityHidden(true) }
                Text(verbatim: metin).lineLimit(1)
            }
        }
        .buttonStyle(CipStili(secili: secili)).focusEffectDisabled()
        .accessibilityAddTraits(secili ? .isSelected : [])
    }
}

struct CipStili: ButtonStyle {
    var secili = false
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, secili: secili)
    }
    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let secili: Bool
        @Environment(\.isEnabled) private var etkin
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            icerik
                .font(Tema.Yazi.ikincil)
                .foregroundStyle(secili ? Tema.siyahMetin : (h.hover || h.basili ? Tema.parlak : Tema.acik))
                .padding(.horizontal, Tema.Bosluk.m)
                .frame(height: Tema.Boy.cip)
                .background(secili ? Tema.parlak : (h.basili ? Tema.yuzey3 : (h.hover ? Tema.yuzey3 : Tema.yuzey2)), in: Capsule())
                .overlay { Capsule().strokeBorder(secili ? Color.clear : (h.hover ? Tema.cizgiHover : Tema.cizgiBelirgin), lineWidth: 1) }
                .overlay {
                    if h.odak { Capsule().strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) }
                }
                .opacity(etkin ? 1 : 0.4)
                .contentShape(Capsule())
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}
