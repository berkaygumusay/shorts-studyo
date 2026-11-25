import SwiftUI
import StudyoCekirdek

private struct YarimDaire: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.addArc(center: CGPoint(x: r.midX, y: r.midY), radius: r.width / 2, startAngle: .degrees(90), endAngle: .degrees(270), clockwise: false)
        p.closeSubpath()
        return p
    }
}

/// Kenar satırı işareti: bekleyen dolu parlak nokta; sırada düz halka; sürüyor yarı dolu daire; durmuş kısa çizgi;
/// biten küçük soluk nokta; hata kırmızı ✕. Şekil rengin yanında ayrı bilgi taşır, etiket ekran okuyucu içindir.
struct KayitIsaretiGorunumu: View {
    let isaret: KayitIsareti

    var body: some View {
        Group {
            switch isaret {
            case .bekleyen:
                Circle().fill(Tema.parlak).frame(width: Tema.Boy.isaretNokta, height: Tema.Boy.isaretNokta)
            case .sirada:
                Circle().strokeBorder(Tema.ortaGumus, lineWidth: Tema.Boy.isaretHalkaCizgi).frame(width: Tema.Boy.isaretHalka, height: Tema.Boy.isaretHalka)
            case .suruyor:
                ZStack {
                    Circle().strokeBorder(Tema.acik, lineWidth: Tema.Boy.isaretHalkaCizgi)
                    YarimDaire().fill(Tema.acik)
                }
                .frame(width: Tema.Boy.isaretHalka, height: Tema.Boy.isaretHalka)
            case .durmus:
                Capsule().fill(Tema.ortaGumus).frame(width: Tema.Boy.isaretHalka, height: Tema.Boy.isaretCizgi)
            case .biten:
                Circle().fill(Tema.solukGumus).frame(width: Tema.Boy.isaretNokta, height: Tema.Boy.isaretNokta)
            case .hata:
                Image(systemName: "xmark").font(Tema.Yazi.isaretX).foregroundStyle(Tema.hata)
            }
        }
        .frame(width: Tema.Boy.simgeSutunu, height: Tema.Boy.simgeSutunu)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: isaret.erisilebilirlik))
    }
}
