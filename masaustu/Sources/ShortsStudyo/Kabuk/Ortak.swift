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

/// Kırmızı ✕ + metin: hata, kilit ve uyarı satırlarında tek kırmızı yer işarettir, metin değil.
struct UyariSatiri: View {
    let metin: String
    var body: some View {
        HStack(spacing: 8) {
            IsaretGorunumu(isaret: .hata)
            Text(verbatim: metin).font(.system(size: 12)).foregroundStyle(Tema.metin).textSelection(.enabled)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.dugmeCizgi, lineWidth: 1) }
        .accessibilityElement(children: .combine)
    }
}

struct KisayolRozeti: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin)
            .font(Tema.kisayol).foregroundStyle(Tema.ikincil)
            .padding(.horizontal, 5).padding(.vertical, 1)
            .background(Tema.ustCizgi, in: RoundedRectangle(cornerRadius: 4))
            .overlay { RoundedRectangle(cornerRadius: 4).strokeBorder(Tema.girisCizgi, lineWidth: 1) }
    }
}

struct Etiket: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin)
            .font(.system(size: 11)).foregroundStyle(Tema.orta)
            .padding(.horizontal, 8).padding(.vertical, 1)
            .background(Tema.dugmeZemin, in: Capsule())
            .overlay { Capsule().strokeBorder(Tema.girisCizgi, lineWidth: 1) }
    }
}

struct BolumBasligi: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin.uppercased(with: Locale(identifier: "tr")))
            .font(Tema.etiket).tracking(0.5).foregroundStyle(Tema.soluk)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Metin alanı: sistem odak halkası yerine gümüş çerçeve.
struct AlanBicimi: ViewModifier {
    @FocusState private var odakta: Bool
    func body(content: Content) -> some View {
        content
            .textFieldStyle(.plain)
            .focusEffectDisabled()
            .font(Tema.govde).foregroundStyle(Tema.metin)
            .padding(.horizontal, 10).padding(.vertical, 7)
            .background(Tema.girisZemin, in: RoundedRectangle(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(odakta ? Tema.seciliCerceve : Tema.girisCizgi, lineWidth: 1) }
            .focused($odakta)
    }
}

extension View {
    func alan() -> some View { modifier(AlanBicimi()) }
}
