import SwiftUI
import StudyoCekirdek

/// Gerçek hata (sunucu iletisi ya da sunucunun `hata` metni): soluk kırmızı kutu. Kırmızı yalnız gerçek hatadır.
struct HataKutusu: View {
    let ileti: String
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            IsaretGorunumu(isaret: .hata)
            Text(verbatim: ileti).font(.system(size: 12)).foregroundStyle(Tema.hataMetin).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(Tema.hataZemin, in: RoundedRectangle(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.hataCerceve, lineWidth: 1) }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(Text(verbatim: "Hata: \(ileti)"))
    }
}

/// Hata olmayan bilgi/iptal notu: gri, kırmızı yok.
struct BilgiKutusu: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin).font(.system(size: 12)).foregroundStyle(Tema.ikincil)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.cizgi, lineWidth: 1) }
    }
}

/// Satır dolunca alta kayan yerleşim (rozet satırı).
struct AkisDuzeni: Layout {
    var aralik: CGFloat = 6

    private func yerlestir(_ genislik: CGFloat, _ alt: Subviews) -> (boyut: CGSize, kutular: [CGRect]) {
        var x: CGFloat = 0, y: CGFloat = 0, satir: CGFloat = 0, enGenis: CGFloat = 0
        var kutular: [CGRect] = []
        for a in alt {
            let b = a.sizeThatFits(.unspecified)
            if x > 0, x + b.width > genislik { y += satir + aralik; x = 0; satir = 0 }
            kutular.append(CGRect(x: x, y: y, width: b.width, height: b.height))
            x += b.width + aralik
            satir = max(satir, b.height)
            enGenis = max(enGenis, x - aralik)
        }
        return (CGSize(width: enGenis, height: y + satir), kutular)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        yerlestir(proposal.width ?? .infinity, subviews).boyut
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let r = yerlestir(bounds.width, subviews)
        for (a, k) in zip(subviews, r.kutular) {
            a.place(at: CGPoint(x: bounds.minX + k.minX, y: bounds.minY + k.minY), proposal: ProposedViewSize(k.size))
        }
    }
}

/// Seçilebilir kart düğmesi: odakta gümüş halka (sistem halkası yerine).
struct KartDugmeStili: ButtonStyle {
    /// Devre dışıyken düğmenin kendisi soluklaşır; kartın tamamını başka biri soluklaştırıyorsa kapatılır (çift soluklaşma olmasın).
    var soluklastir = true
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, soluklastir: soluklastir)
    }
    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let soluklastir: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.isEnabled) private var etkin
        var body: some View {
            icerik
                .opacity(etkin || !soluklastir ? (basili ? 0.8 : 1) : 0.5)
                .contentShape(Rectangle())
                .overlay { if odakta { RoundedRectangle(cornerRadius: 6).strokeBorder(Tema.seciliCerceve, lineWidth: 1.5).padding(-4) } }
        }
    }
}

/// "Reddedilen (N)" gibi açılır bölüm: sistem oku yerine tema renginde ▸/▾.
struct TemaAcilirStili: DisclosureGroupStyle {
    func makeBody(configuration: Configuration) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { withAnimation(.easeOut(duration: 0.12)) { configuration.isExpanded.toggle() } } label: {
                HStack(spacing: 6) {
                    Image(systemName: configuration.isExpanded ? "chevron.down" : "chevron.right").font(.system(size: 8, weight: .bold))
                        .foregroundStyle(Tema.ikincil).frame(width: 10).accessibilityHidden(true)
                    configuration.label.font(.system(size: 12, weight: .medium)).foregroundStyle(Tema.orta)
                    Spacer(minLength: 0)
                }
            }
            .buttonStyle(KartDugmeStili()).focusEffectDisabled()
            .accessibilityValue(Text(verbatim: configuration.isExpanded ? "açık" : "kapalı"))
            if configuration.isExpanded { configuration.content }
        }
    }
}
