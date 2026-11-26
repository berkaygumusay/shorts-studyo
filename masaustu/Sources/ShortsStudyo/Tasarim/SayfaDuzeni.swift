import SwiftUI

/// İçerik en çok 1280 pt, ortalı; kenar payı 32 (1100 altında 24). Pay kabuğun tek kaynağından (`sayfaPayi`) gelir: üst çubuk,
/// adım şeridi ve ekran içerikleri ile ana sayfa aynı sol kenara oturur.
struct SayfaDuzeni<I: View>: View {
    @ViewBuilder let icerik: I
    @Environment(\.sayfaPayi) private var pay

    var body: some View {
        icerik
            .padding(.horizontal, pay)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Sayfa yatay payı (tek kaynak): 32 (1100 altında 24); içerik en çok 1280 pt, ortalı, yani geniş pencerede pay büyür.
/// Üst çubuk, adım şeridi ve ekran içerikleri aynı sol kenara oturur.
func sayfaPayi(genislik: CGFloat) -> CGFloat {
    let pay = genislik < Tema.Boy.darSayfa ? Tema.Boy.darKenarPayi : Tema.Boy.kenarPayi
    return pay + max(0, (genislik - (Tema.Boy.sayfaEnCok + 2 * pay)) / 2)
}

private struct SayfaPayiAnahtari: EnvironmentKey { static let defaultValue: CGFloat = Tema.Boy.kenarPayi }
extension EnvironmentValues {
    var sayfaPayi: CGFloat {
        get { self[SayfaPayiAnahtari.self] }
        set { self[SayfaPayiAnahtari.self] = newValue }
    }
}
