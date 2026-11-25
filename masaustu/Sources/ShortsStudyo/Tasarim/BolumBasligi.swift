import SwiftUI

/// Bölüm başlığı: cümle düzeni, büyük harf yok.
struct BolumBasligi: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Klavye tuşu kapağı (⌘K).
struct KisayolRozeti: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin)
            .font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.solukGumus)
            .padding(.horizontal, 6).frame(minWidth: 20, minHeight: 20)
            .background(Tema.yuzey3, in: RoundedRectangle(cornerRadius: Tema.Kose.tus))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.tus).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
            .accessibilityHidden(true)
    }
}
