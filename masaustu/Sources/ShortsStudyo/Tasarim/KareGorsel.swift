import SwiftUI

/// Video karesi kutusu: gerçek 9:16 ya da 16:9 oran; ince iç çizgi.
struct KareGorsel: View {
    enum Oran {
        case dikey, yatay
        var deger: CGFloat { self == .dikey ? 9.0 / 16.0 : 16.0 / 9.0 }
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

    var body: some View {
        let sekil = RoundedRectangle(cornerRadius: kose)
        Color.clear
            .aspectRatio(oran.deger, contentMode: .fit)
            .overlay { icerik }
            .clipShape(sekil)
            .overlay { sekil.strokeBorder(Tema.cizgi, lineWidth: 1) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: etiket))
    }

    @ViewBuilder private var icerik: some View {
        switch durum {
        case .hazir(let r):
            r.resizable().scaledToFill()
        case .yukleniyor:
            Tema.yuzey2
        case .bos:
            ZStack { Tema.yuzey1; simge("film", "Kare yok") }
        case .hata(let ileti):
            ZStack { Tema.yuzey1; simge("exclamationmark.triangle", ileti, hata: true) }
        }
    }

    private func simge(_ ad: String, _ yazi: String, hata: Bool = false) -> some View {
        GeometryReader { g in
            VStack(spacing: Tema.Bosluk.s) {
                Image(systemName: ad).font(.system(size: 20, weight: .light)).foregroundStyle(hata ? Tema.hata : Tema.solukGumus)
                if g.size.height > 90 && g.size.width > 110 {
                    Text(verbatim: yazi).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).multilineTextAlignment(.center).lineLimit(2)
                        .padding(.horizontal, Tema.Bosluk.s)
                }
            }
            .frame(width: g.size.width, height: g.size.height)
        }
    }

    private var etiket: String {
        switch durum {
        case .hazir: "Video karesi"
        case .yukleniyor: "Kare yükleniyor"
        case .bos: "Kare yok"
        case .hata(let i): "Kare yüklenemedi: \(i)"
        }
    }
}
