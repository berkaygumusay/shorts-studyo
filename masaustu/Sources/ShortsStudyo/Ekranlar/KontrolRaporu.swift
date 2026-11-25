import SwiftUI
import StudyoCekirdek

/// Kontrol raporu sayfası: kabukta (palet gibi) barındırılan modal panel; altındaki her şey devre dışıdır. Esc ya da "Kapat" kapatır
/// (`cancelAction`), açılınca odak "Kapat"tadır. Rapor metni motorun kontrol çıktısıdır;
/// düz `Text(verbatim:)`, seçilebilir, SF Mono. Rapor yoksa "rapor bilinmiyor". Altında kare sayfası görseli.
struct KontrolRaporu: View {
    let rapor: RaporOturumu
    let kapat: () -> Void
    @State private var yukseklik: CGFloat = 0
    @FocusState private var kapatOdakta: Bool

    var body: some View {
        ZStack {
            Tema.golge.opacity(0.5).ignoresSafeArea()
                .onTapGesture { kapat() }
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(verbatim: "Kontrol raporu").font(Tema.baslik).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 8)
                    Button { kapat() } label: { Text(verbatim: "Kapat") }
                        .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                        .keyboardShortcut(.cancelAction)
                        .focused($kapatOdakta)
                }
                // İçeriğin ölçüsüne göre yükselir (en çok 440 pt), taşarsa kaydırılır.
                KaydirmaAlani { govde.padding(.trailing, 4).onGeometryChange(for: CGFloat.self) { $0.size.height } action: { yukseklik = $0 } }
                    .frame(height: min(max(yukseklik, 1), 440))
            }
            .padding(16)
            .frame(maxWidth: 620)
            .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Tema.dugmeCizgi, lineWidth: 1) }
            .shadow(color: Tema.golge.opacity(0.5), radius: 24, y: 8)
            .padding(24)
            .accessibilityElement(children: .contain)
            .accessibilityAddTraits(.isModal)
        }
        .onAppear { kapatOdakta = true }
        .onExitCommand { kapat() }
    }

    private var govde: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(verbatim: rapor.metin).font(Tema.gunlukKucuk).foregroundStyle(Tema.metin).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(10)
                .background(Tema.kenar, in: RoundedRectangle(cornerRadius: 8))
                .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.ustCizgi, lineWidth: 1) }
            if rapor.kareler != nil || rapor.karelerBilinmiyor { GorselAlani(baslik: "Kare sayfası", yukleyici: rapor.kareler, enYukseklik: 220) }
        }
    }
}
