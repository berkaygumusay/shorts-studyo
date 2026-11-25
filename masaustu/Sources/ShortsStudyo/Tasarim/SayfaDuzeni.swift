import SwiftUI

private struct SayfaGenisligi: PreferenceKey {
    static let defaultValue: CGFloat = Tema.Boy.sayfaEnCok
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

/// İçerik en çok 1280 pt, ortalı; kenar payı 32 (1100 altında 24).
struct SayfaDuzeni<I: View>: View {
    @ViewBuilder let icerik: I
    @State private var genislik = Tema.Boy.sayfaEnCok

    var body: some View {
        icerik
            .frame(maxWidth: Tema.Boy.sayfaEnCok, alignment: .leading)
            .padding(.horizontal, genislik < Tema.Boy.darSayfa ? Tema.Boy.darKenarPayi : Tema.Boy.kenarPayi)
            .frame(maxWidth: .infinity)
            .background(GeometryReader { g in Color.clear.preference(key: SayfaGenisligi.self, value: g.size.width) })
            .onPreferenceChange(SayfaGenisligi.self) { genislik = $0 }
    }
}
