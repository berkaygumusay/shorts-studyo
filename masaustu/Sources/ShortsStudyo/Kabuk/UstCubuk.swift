import SwiftUI
import StudyoCekirdek

/// ⌘K çubuğu: sistem odak halkası yerine gümüş çerçeve.
private struct CubukStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        @Environment(\.isFocused) private var odakta
        var body: some View {
            icerik
                .background(Tema.girisZemin, in: RoundedRectangle(cornerRadius: 8))
                .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(odakta ? Tema.seciliCerceve : Tema.girisCizgi, lineWidth: odakta ? 2 : 1) }
                .contentShape(Rectangle())
        }
    }
}

/// Solda konum adı, ortada ⌘K çubuğu, sağda ajan rozeti.
struct UstCubuk: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli

    var body: some View {
        HStack(spacing: 10) {
            Text(verbatim: konumBasligi(rota: model.rota, durum: model.durum))
                .font(.system(size: 13, weight: .semibold)).foregroundStyle(Tema.parlak).lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityAddTraits(.isHeader)
            Button { uygulama.paletDegistir() } label: {
                HStack {
                    Text(verbatim: "Ara ya da komut yaz…").font(.system(size: 12)).foregroundStyle(Tema.ikincil)
                    Spacer()
                    KisayolRozeti(metin: "⌘K")
                }
                .padding(.horizontal, 10).padding(.vertical, 4)
                .frame(width: 300)
            }
            .buttonStyle(CubukStili()).focusEffectDisabled()
            .accessibilityLabel(Text(verbatim: "Komut paleti"))
            if let ajan = model.durum?.ajan {
                Etiket(metin: ajanRozeti(ajan)).frame(maxWidth: .infinity, alignment: .trailing)
            } else {
                Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
        .overlay(alignment: .bottom) { Rectangle().fill(Tema.ustCizgi).frame(height: 1) }
    }
}
