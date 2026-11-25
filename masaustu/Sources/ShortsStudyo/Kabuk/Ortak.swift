import SwiftUI
import AppKit
import StudyoCekirdek

/// Durum işareti: şekil + (hata ise) kırmızı; her işaretin metin erişilebilirlik etiketi var.
struct IsaretGorunumu: View {
    let isaret: DurumIsareti
    var boyut: CGFloat = 12

    private var cizgili: Bool { isaret == .bilinmiyor || isaret == .bekliyor }
    private var halka: Bool { cizgili || isaret == .henuzDegil }

    var body: some View {
        Group {
            if halka {
                // ◌ kesikli, ○ düz halka: ● ile aynı görsel boyut (yazı tipindeki küçük glif yerine çizilir).
                Circle()
                    .strokeBorder(Tema.orta, style: StrokeStyle(lineWidth: 1.3, dash: cizgili ? [2, 1.6] : []))
                    .frame(width: boyut * 0.8, height: boyut * 0.8)
            } else {
                Text(verbatim: isaret.sembol)
                    .font(.system(size: boyut))
                    .foregroundStyle(isaret.kirmizi ? Tema.hata : Tema.parlak)
            }
        }
        .frame(minWidth: boyut, minHeight: boyut * 1.2)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: isaret.erisilebilirlik))
    }
}

private struct KenarMalzemesiAnahtari: EnvironmentKey { static let defaultValue = true }
extension EnvironmentValues {
    /// Canlı uygulamada kenar `.sidebar` malzemesi üstünde yüksek opaklıkta `Tema.kenar`; önizlemede düz `Tema.kenar`.
    var kenarMalzemeli: Bool {
        get { self[KenarMalzemesiAnahtari.self] }
        set { self[KenarMalzemesiAnahtari.self] = newValue }
    }
}

private struct MalzemeGorunumu: NSViewRepresentable {
    func makeNSView(context: Context) -> NSVisualEffectView {
        let v = NSVisualEffectView()
        v.material = .sidebar
        v.blendingMode = .behindWindow
        v.state = .active
        v.appearance = NSAppearance(named: .darkAqua)
        return v
    }
    func updateNSView(_ v: NSVisualEffectView, context: Context) {}
}

/// Kenar zemini: malzeme + neredeyse opak `Tema.kenar` (siyaha yakın kalır).
struct KenarArkaplani: View {
    @Environment(\.kenarMalzemeli) private var malzemeli
    var body: some View {
        ZStack {
            if malzemeli { MalzemeGorunumu() }
            Tema.kenar.opacity(malzemeli ? 0.88 : 1)
        }
        .ignoresSafeArea()
    }
}

/// Metin alanı: sistem odak halkası yerine parlak çerçeve + soluk dış halka.
struct AlanBicimi: ViewModifier {
    @FocusState private var odakta: Bool
    @State private var uzerinde = false
    func body(content: Content) -> some View {
        content
            .textFieldStyle(.plain)
            .focusEffectDisabled()
            .font(Tema.Yazi.ikincil).foregroundStyle(Tema.parlak)
            .padding(.horizontal, Tema.Bosluk.m).frame(minHeight: Tema.Boy.dugmeOrta)
            .background(Tema.yuzey2, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(odakta ? Tema.parlak : (uzerinde ? Tema.cizgiHover : Tema.cizgiBelirgin), lineWidth: odakta ? 1.5 : 1) }
            .overlay { if odakta { RoundedRectangle(cornerRadius: Tema.Kose.kontrol + 3).strokeBorder(Tema.halkaSoluk, lineWidth: 3).padding(-3) } }
            .focused($odakta)
            .onHover { uzerinde = $0 }
    }
}

extension View {
    func alan() -> some View { modifier(AlanBicimi()) }
}
