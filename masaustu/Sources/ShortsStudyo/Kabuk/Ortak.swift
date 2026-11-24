import SwiftUI
import StudyoCekirdek

/// Durum işareti: şekil + (hata ise) kırmızı; her işaretin metin erişilebilirlik etiketi var.
struct IsaretGorunumu: View {
    let isaret: DurumIsareti
    var boyut: CGFloat = 12
    var body: some View {
        Text(verbatim: isaret.sembol)
            .font(.system(size: boyut * (isaret == .bilinmiyor || isaret == .bekliyor || isaret == .henuzDegil ? 1.4 : 1)))
            .foregroundStyle(isaret.kirmizi ? Tema.hata : (isaret == .bilinmiyor || isaret == .bekliyor || isaret == .henuzDegil ? Tema.orta : Tema.parlak))
            .accessibilityLabel(Text(verbatim: isaret.erisilebilirlik))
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
        Text(verbatim: metin.uppercased())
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
