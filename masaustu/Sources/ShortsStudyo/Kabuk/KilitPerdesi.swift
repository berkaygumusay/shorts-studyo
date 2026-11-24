import SwiftUI
import StudyoCekirdek

/// Sunucu kilitliyken bütün pencereyi kaplar; altındaki içerik devre dışıdır. Kırmızı yalnız ✕ işaretidir.
struct KilitPerdesi: View {
    let neden: String?

    var body: some View {
        ZStack {
            Tema.zemin.opacity(0.97)
            VStack(spacing: 14) {
                Text(verbatim: "✕").font(.system(size: 40, weight: .light)).foregroundStyle(Tema.hata)
                    .accessibilityLabel(Text(verbatim: "hata"))
                Text(verbatim: "Sunucu kilitli").font(.system(size: 20, weight: .semibold)).foregroundStyle(Tema.parlak)
                Text(verbatim: neden ?? "korunan dosyalar değişti").font(Tema.govde).foregroundStyle(Tema.metin)
                    .multilineTextAlignment(.center).textSelection(.enabled)
                Text(verbatim: KILIT_PERDESI_ILETISI).font(Tema.gunlukKucuk).foregroundStyle(Tema.orta)
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(Tema.kenar, in: RoundedRectangle(cornerRadius: 8))
                    .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.ustCizgi, lineWidth: 1) }
                    .textSelection(.enabled)
            }
            .padding(32).frame(maxWidth: 520)
        }
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
    }
}
