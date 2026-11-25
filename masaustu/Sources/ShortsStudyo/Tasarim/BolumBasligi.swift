import SwiftUI

/// Eski ekranların bölüm başlığı: cümle düzeni, büyük harf yok (13 medium, orta gümüş).
struct BolumBasligi: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin).font(.system(size: 13, weight: .medium)).foregroundStyle(Tema.ortaGumus)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Sayfa bölümü: 17 semibold parlak (Ana sayfa, Konu bölümleri).
struct SayfaBolumu: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Kenar listesi bölüm başlığı: 12 medium soluk gümüş.
struct KenarBasligi: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin).font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.solukGumus)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Klavye tuşu kapağı (⌘K).
struct KisayolRozeti: View {
    let metin: String
    var body: some View {
        Text(verbatim: metin)
            .font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.ortaGumus)
            .padding(.horizontal, 6).frame(minWidth: Tema.Boy.tusEn, minHeight: Tema.Boy.tusEn)
            .background(Tema.yuzey3, in: RoundedRectangle(cornerRadius: Tema.Kose.tus))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.tus).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
            .accessibilityHidden(true)
    }
}
