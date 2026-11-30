import SwiftUI
import StudyoCekirdek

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
/// Hover yüzeyi etiketin ÜSTÜNE çizilir (opak `.kart()` zemininin altında kalmasın), `kose` ile kırpılır.
struct KartDugmeStili: ButtonStyle {
    /// Devre dışıyken düğmenin kendisi soluklaşır; kartın tamamını başka biri soluklaştırıyorsa kapatılır (çift soluklaşma olmasın).
    var soluklastir = true
    /// Seçili kart zaten koyu zeminde; hover yüzeyi eklenmez.
    var secili = false
    /// Etiketin köşe yarıçapı (kart 12, kapsül yükseklik/2).
    var kose: CGFloat = Tema.Kose.kontrol
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, soluklastir: soluklastir, secili: secili, kose: kose)
    }
    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let soluklastir: Bool
        let secili: Bool
        let kose: CGFloat
        @Environment(\.isFocused) private var odakta
        @Environment(\.isEnabled) private var etkin
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: kose)
            icerik
                .overlay { sekil.fill(Tema.kartHover).opacity(h.hover && etkin && !secili ? 1 : 0).allowsHitTesting(false) }
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
                .opacity(etkin || !soluklastir ? (h.basili ? 0.8 : 1) : 0.5)
                .contentShape(sekil)
                .overlay { if h.odak { RoundedRectangle(cornerRadius: kose + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) } }
        }
    }
}

/// "Reddedilen (N)" gibi açılır bölüm: sistem oku yerine tema renginde ▸/▾.
struct TemaAcilirStili: DisclosureGroupStyle {
    var odaklanabilir: Bool? = nil

    func makeBody(configuration: Configuration) -> some View {
        Govde(configuration: configuration, odaklanabilir: odaklanabilir)
    }

    private struct Govde: View {
        let configuration: DisclosureGroupStyleConfiguration
        let odaklanabilir: Bool?
        @Environment(\.accessibilityReduceMotion) private var azalt

        var body: some View {
            VStack(alignment: .leading, spacing: 8) {
                if let odaklanabilir {
                    dugme.focusable(odaklanabilir)
                } else {
                    dugme
                }
                if configuration.isExpanded { configuration.content }
            }
        }

        private var dugme: some View {
            Button {
                withAnimation(azalt ? nil : Tema.Hareket.hover) { configuration.isExpanded.toggle() }
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: configuration.isExpanded ? "chevron.down" : "chevron.right").font(.system(size: 8, weight: .bold))
                        .foregroundStyle(Tema.ikincil).frame(width: 10).accessibilityHidden(true)
                    configuration.label.font(.system(size: 12, weight: .medium)).foregroundStyle(Tema.orta)
                    Spacer(minLength: 0)
                }
            }
            .buttonStyle(KartDugmeStili()).focusEffectDisabled()
            .accessibilityValue(Text(verbatim: configuration.isExpanded ? "açık" : "kapalı"))
        }
    }
}
