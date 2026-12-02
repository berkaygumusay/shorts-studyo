import SwiftUI

/// Tıklanır öneri/süzgeç kapsülü ("son oyunlar", süz: hepsi | seçilebilir).
struct Cip: View {
    let metin: String
    var secili = false
    var simge: String?
    var oyunResmi: Image?
    let eylem: () -> Void

    var body: some View {
        Button(action: eylem) {
            HStack(spacing: Tema.Bosluk.xs + 2) {
                if let oyunResmi { OyunCipResmi(resim: oyunResmi) }
                if let simge { Image(systemName: simge).font(.system(size: 11, weight: .medium)).accessibilityHidden(true) }
                Text(verbatim: metin).lineLimit(1)
            }
        }
        .buttonStyle(CipStili(secili: secili)).focusEffectDisabled()
        .accessibilityAddTraits(secili ? .isSelected : [])
        .hareket(Tema.Hareket.kesifGecisi, deger: oyunResmi != nil, azaltincaDurgun: true)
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
                .kapsulZemin(yukseklik: Tema.Boy.cip, dolgu: secili ? Tema.parlak : (h.basili || h.hover ? Tema.yuzey3 : Tema.yuzey2),
                             cizgi: secili ? Color.clear : (h.hover ? Tema.cizgiHover : Tema.cizgiBelirgin))
                .overlay {
                    if h.odak { RoundedRectangle(cornerRadius: Tema.Boy.cip / 2 + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) }
                }
                .opacity(etkin ? 1 : 0.4)
                .contentShape(Capsule())
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}

/// Kapsül zemini: dolgu ve 1 pt çizgi aynı şekilden (yarıçap = yükseklik/2 - 0,5, kenardan 0,5 pt içeride);
/// uçlarda dikey çubuk kalmasın diye `Capsule`/kırpılan yarıçap yerine tam yarım daire.
struct KapsulZemini: ViewModifier {
    let yukseklik: CGFloat
    let dolgu: Color
    let cizgi: Color
    var kesik: [CGFloat] = []

    func body(content: Content) -> some View {
        let sekil = RoundedRectangle(cornerRadius: yukseklik / 2 - 0.5, style: .circular)
        content
            .background { sekil.fill(dolgu).padding(0.5) }
            .overlay { sekil.stroke(cizgi, style: StrokeStyle(lineWidth: 1, dash: kesik)).padding(0.5) }
    }
}

extension View {
    func kapsulZemin(yukseklik: CGFloat, dolgu: Color, cizgi: Color, kesik: [CGFloat] = []) -> some View {
        modifier(KapsulZemini(yukseklik: yukseklik, dolgu: dolgu, cizgi: cizgi, kesik: kesik))
    }
}
