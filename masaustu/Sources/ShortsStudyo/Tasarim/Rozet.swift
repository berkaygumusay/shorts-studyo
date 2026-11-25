import SwiftUI

/// Küçük durum kapsülü. Kesikli = bilinmiyor; kırmızı yalnız hata.
struct Rozet: View {
    enum Tur { case notr, parlak, bilinmiyor, hata }

    let metin: String
    var tur: Tur = .notr
    var simge: String?

    var body: some View {
        HStack(spacing: Tema.Bosluk.xs) {
            if let simge { Image(systemName: simge).font(.system(size: 10, weight: .semibold)).accessibilityHidden(true) }
            Text(verbatim: metin).font(Tema.Yazi.kucukKalin).lineLimit(1)
        }
        .foregroundStyle(yazi)
        .padding(.horizontal, Tema.Bosluk.s)
        .frame(height: Tema.Boy.rozet)
        .background(zemin, in: kapsul)
        .overlay {
            kapsul.strokeBorder(cerceve, style: StrokeStyle(lineWidth: 1, dash: tur == .bilinmiyor ? [3, 2.5] : []))
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: tur == .hata ? "Hata: \(metin)" : metin))
        .accessibilityValue(Text(verbatim: tur == .bilinmiyor ? "bilinmiyor" : ""))
    }

    private var kapsul: RoundedRectangle { RoundedRectangle(cornerRadius: Tema.Boy.rozet / 2) }

    private var yazi: Color {
        switch tur { case .notr: Tema.ortaGumus; case .parlak: Tema.siyahMetin; case .bilinmiyor: Tema.solukGumus; case .hata: Tema.hataMetin }
    }
    private var zemin: Color {
        switch tur { case .notr: Tema.yuzey2; case .parlak: Tema.parlak; case .bilinmiyor: Color.clear; case .hata: Tema.hataZemin }
    }
    private var cerceve: Color {
        switch tur { case .notr: Tema.cizgi; case .parlak: Color.clear; case .bilinmiyor: Tema.solukGumus.opacity(0.7); case .hata: Tema.hataCerceve }
    }
}

/// Eski ad.
struct Etiket: View {
    let metin: String
    var body: some View { Rozet(metin: metin) }
}
