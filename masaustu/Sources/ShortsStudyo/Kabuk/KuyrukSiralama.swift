import SwiftUI
import StudyoCekirdek

struct KuyrukTutamagi: View {
    let etiket: String
    let gorunur: Bool

    var body: some View {
        Image(systemName: "line.3.horizontal")
            .font(Tema.Yazi.simge13)
            .foregroundStyle(Tema.ortaGumus)
            .frame(width: Tema.Boy.kuyrukTutamak)
            .frame(maxHeight: .infinity)
            .contentShape(Rectangle())
            .draggable(etiket)
            .help("Sürükleyerek sırala")
            .opacity(gorunur ? 1 : 0)
            .allowsHitTesting(gorunur)
            .accessibilityHidden(true)
    }
}

private struct KuyrukBirakma: ViewModifier {
    let kuyruk: KuyrukOturumu
    let oge: KuyrukOgesi?
    let sonrasina: Bool
    let onizlemeHedefi: Bool
    @State private var hedefte = false

    func body(content: Content) -> some View {
        let etkin = kuyruk.siralamaYapilabilir && (oge?.siralanabilir == true)
        Group {
            if etkin, let oge {
                content.contentShape(Rectangle())
                    .dropDestination(for: String.self, action: { etiketler, _ in
                        guard etiketler.count == 1, let etiket = etiketler.first else { return false }
                        return kuyruk.surukle(tasinan: etiket, hedef: oge.etiket, sonrasina: sonrasina)
                    }, isTargeted: { hedefte = $0 })
            } else {
                content
            }
        }
        .overlay(alignment: .top) {
            if onizlemeHedefi || (etkin && hedefte) {
                Rectangle().fill(Tema.acik).frame(height: Tema.Boy.kuyrukCizgi)
                    .allowsHitTesting(false).accessibilityHidden(true)
            }
        }
        .onChange(of: etkin) { _, etkin in if !etkin { hedefte = false } }
    }
}

extension View {
    @MainActor
    func kuyrukBirakma(_ kuyruk: KuyrukOturumu, oge: KuyrukOgesi?, sonrasina: Bool = false,
                       onizlemeHedefi: Bool = false) -> some View {
        modifier(KuyrukBirakma(kuyruk: kuyruk, oge: oge, sonrasina: sonrasina, onizlemeHedefi: onizlemeHedefi))
    }
}

struct KuyrukSonBirakmaAlani: View {
    let kuyruk: KuyrukOturumu
    let satirYuksekligi: CGFloat

    var body: some View {
        if let son = kuyruk.okuma.deger?.bekleyenler.last(where: \.siralanabilir) {
            Color.clear.frame(height: satirYuksekligi / 2)
                .kuyrukBirakma(kuyruk, oge: son, sonrasina: true)
                .accessibilityHidden(true)
        }
    }
}

@MainActor @ViewBuilder
func kuyrukSiralamaEylemleri(_ kuyruk: KuyrukOturumu, oge: KuyrukOgesi?, yalnizEtkin: Bool = false,
                           gorunenEtiketler: [String]? = nil) -> some View {
    if let oge, oge.siralanabilir, let liste = kuyruk.okuma.deger {
        let tamSira = liste.siralamaEtiketleri
        let etiketler = gorunenEtiketler ?? tamSira
        if let sira = etiketler.firstIndex(of: oge.etiket), let tamKonum = tamSira.firstIndex(of: oge.etiket) {
            let yukari = kuyruk.siralamaYapilabilir && sira > etiketler.startIndex
            let asagi = kuyruk.siralamaYapilabilir && sira + 1 < etiketler.endIndex
            let basa = kuyruk.siralamaYapilabilir && tamKonum > tamSira.startIndex
            if !yalnizEtkin || yukari {
                Button("Yukarı taşı") {
                    kuyruk.tasi(etiket: oge.etiket, yukari: true, gorunenEtiketler: gorunenEtiketler)
                }
                .disabled(!yukari)
            }
            if !yalnizEtkin || asagi {
                Button("Aşağı taşı") {
                    kuyruk.tasi(etiket: oge.etiket, yukari: false, gorunenEtiketler: gorunenEtiketler)
                }
                .disabled(!asagi)
            }
            if !yalnizEtkin || basa {
                Button("Sıranın başına al") { kuyruk.basaAl(etiket: oge.etiket) }.disabled(!basa)
            }
        }
    }
}
