import SwiftUI
import StudyoCekirdek

/// Sunucu kilitliyken bütün pencereyi kaplar; altındaki içerik devre dışıdır. Kırmızı yalnız kilit simgesidir.
struct KilitPerdesi: View {
    let neden: String?

    var body: some View {
        ZStack {
            Tema.zemin   // opak: arkadaki içerik hiç sızmaz
            VStack(spacing: Tema.Bosluk.l) {
                Image(systemName: "lock.fill").font(Tema.Yazi.durumSimgesi).foregroundStyle(Tema.hata)
                    .frame(width: Tema.Boy.durumRozeti, height: Tema.Boy.durumRozeti)
                    .background(Tema.hataZemin, in: Circle())
                    .overlay { Circle().strokeBorder(Tema.hataCerceve, lineWidth: 1) }
                    .accessibilityHidden(true)
                VStack(spacing: Tema.Bosluk.s) {
                    Text(verbatim: "Sunucu kilitli").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                        .accessibilityAddTraits(.isHeader)
                    Text(verbatim: neden ?? "korunan dosyalar değişti").font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        .multilineTextAlignment(.center).textSelection(.enabled)
                }
                Text(verbatim: KILIT_PERDESI_ILETISI).font(Tema.gunlukKucuk).foregroundStyle(Tema.ortaGumus)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Tema.Bosluk.m + 2).padding(.vertical, Tema.Bosluk.m - 2)
                    .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
                    .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
                    .textSelection(.enabled)
            }
            .padding(Tema.Bosluk.xxl).frame(maxWidth: 560)
        }
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
        .onAppear { AccessibilityNotification.Announcement("Sunucu kilitli").post() }
    }
}
