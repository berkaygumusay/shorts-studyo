import SwiftUI

/// Video karesi kutusu: gerçek 9:16 ya da 16:9 oran; ince iç çizgi.
struct KareGorsel: View {
    enum Oran: Equatable {
        case dikey, yatay
        /// Genişlik/yükseklik (örn. kısa ekranda hafif kırpılmış afiş).
        case ozel(CGFloat)
        var deger: CGFloat {
            switch self { case .dikey: 9.0 / 16.0; case .yatay: 16.0 / 9.0; case .ozel(let d): d }
        }
    }
    enum Durum {
        case hazir(Image)
        case yukleniyor
        case bos
        case hata(String)
    }

    let oran: Oran
    let durum: Durum
    var kose: CGFloat = Tema.Kose.kare
    /// VoiceOver etiketi (örn. oyun ve konu adı); verilmezse duruma göre genel etiket.
    var etiket: String?

    var body: some View {
        let sekil = RoundedRectangle(cornerRadius: kose)
        OranDuzeni(oran: oran.deger) { icerik.clipped() }
            .clipShape(sekil)
            .overlay { sekil.strokeBorder(Tema.cizgi, lineWidth: 1) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: etiket ?? varsayilanEtiket))
    }

    @ViewBuilder private var icerik: some View {
        switch durum {
        case .hazir(let r):
            r.resizable().scaledToFill().allowsHitTesting(false)
        case .yukleniyor:
            GeometryReader { g in
                ZStack(alignment: .bottomLeading) {
                    Tema.yuzey3
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs + 2) {
                        Capsule().fill(Tema.cizgiBelirgin).frame(width: g.size.width * 0.5, height: 6)
                        Capsule().fill(Tema.cizgiBelirgin).frame(width: g.size.width * 0.3, height: 6)
                    }.padding(min(Tema.Bosluk.m, g.size.width * 0.12))
                }
            }
        case .bos:
            ZStack { Tema.yuzey1; simge("film", "Kare yok") }
        case .hata(let ileti):
            ZStack { Tema.yuzey1; simge("exclamationmark.triangle", ileti, hata: true) }
        }
    }

    private func simge(_ ad: String, _ yazi: String, hata: Bool = false) -> some View {
        GeometryReader { g in
            VStack(spacing: Tema.Bosluk.s) {
                Image(systemName: ad).font(.system(size: Tema.Boy.kareSimge, weight: .light)).foregroundStyle(hata ? Tema.hata : Tema.solukGumus)
                if g.size.height > 90 && g.size.width > 110 {
                    Text(verbatim: yazi).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).multilineTextAlignment(.center).lineLimit(2)
                        .padding(.horizontal, Tema.Bosluk.s)
                }
            }
            .frame(width: g.size.width, height: g.size.height)
        }
    }

    private var varsayilanEtiket: String {
        switch durum {
        case .hazir: "Video karesi"
        case .yukleniyor: "Kare yükleniyor"
        case .bos: "Kare yok"
        case .hata(let i): "Kare yüklenemedi: \(i)"
        }
    }
}

/// Tek çocuğu verilen oranda kutuya koyar; önerilen genişlik ya da yükseklikten bağımsız (Button etiketi gibi belirsiz öneride de çalışır).
private struct OranDuzeni: Layout {
    let oran: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        // Genişlik verilmişse yükseklik ondan türer (yükseklik önerisi ne olursa olsun); yoksa yükseklikten.
        if let w = proposal.width { return CGSize(width: w, height: w / oran) }
        if let h = proposal.height { return CGSize(width: h * oran, height: h) }
        return CGSize(width: 160, height: 160 / oran)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for v in subviews { v.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size)) }
    }
}
