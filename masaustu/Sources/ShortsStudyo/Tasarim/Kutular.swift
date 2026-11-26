import SwiftUI

private struct KutuGovdesi<I: View>: View {
    let simge: I
    let metin: String
    let metinRengi: Color
    let zemin: Color
    let cerceve: Color

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s + 2) {
            simge.font(.system(size: 13, weight: .semibold)).accessibilityHidden(true)
            Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(metinRengi).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, Tema.Bosluk.m + 2).padding(.vertical, Tema.Bosluk.m - 2)
        .background(zemin, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(cerceve, lineWidth: 1) }
    }
}

/// Gerçek hata (sunucu iletisi ya da sunucunun `hata` metni). Kırmızı yalnız gerçek hatadır.
struct HataKutusu: View {
    let ileti: String
    var body: some View {
        KutuGovdesi(simge: Image(systemName: "exclamationmark.circle.fill").foregroundStyle(Tema.hata), metin: ileti,
                    metinRengi: Tema.hataMetin, zemin: Tema.hataZemin, cerceve: Tema.hataCerceve)
            .accessibilityElement(children: .combine)
            .accessibilityLabel(Text(verbatim: "Hata: \(ileti)"))
            .onChange(of: ileti, initial: true) { _, yeni in
                AccessibilityNotification.Announcement("Hata: \(yeni)").post()
            }
    }
}

/// Hata olmayan bilgi ya da iptal notu: gri, kırmızı yok.
struct BilgiKutusu: View {
    let metin: String
    var body: some View {
        KutuGovdesi(simge: Image(systemName: "info.circle").foregroundStyle(Tema.solukGumus), metin: metin,
                    metinRengi: Tema.ortaGumus, zemin: Tema.yuzey1, cerceve: Tema.cizgi)
            .accessibilityElement(children: .combine)
    }
}

/// Kilit ve uyarı satırı: yalnız simge kırmızı, metin gümüş.
struct UyariSatiri: View {
    let metin: String
    var body: some View {
        KutuGovdesi(simge: Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Tema.hata), metin: metin,
                    metinRengi: Tema.acik, zemin: Tema.yuzey1, cerceve: Tema.cizgiBelirgin)
            .accessibilityElement(children: .combine)
            .accessibilityLabel(Text(verbatim: "Uyarı: \(metin)"))
    }
}
