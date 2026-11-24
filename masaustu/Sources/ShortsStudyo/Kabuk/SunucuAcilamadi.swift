import SwiftUI
import StudyoCekirdek

/// Sunucu açılamadı ya da durdu. "Yeniden dene" yalnız çekirdek yeniden denemeye izin veriyorsa görünür.
struct SunucuAcilamadi: View {
    let hata: AcilisHatasi
    let durdu: Bool
    let yenidenDene: Bool
    let eylem: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                IsaretGorunumu(isaret: .hata, boyut: 20)
                Text(verbatim: durdu ? "Sunucu durdu" : "Sunucu açılamadı")
                    .font(.system(size: 20, weight: .semibold)).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
            }
            Text(verbatim: hata.ileti).font(Tema.govde).foregroundStyle(Tema.metin).textSelection(.enabled)
            if !hata.satirlar.isEmpty {
                BolumBasligi(metin: "Sunucu çıktısı (son satırlar)")
                let satirlar = sonSatirlar(hata.satirlar)
                ScrollView {
                    VStack(alignment: .leading, spacing: 2) {
                        ForEach(Array(satirlar.enumerated()), id: \.offset) { _, s in
                            Text(verbatim: s).font(Tema.gunlukKucuk).foregroundStyle(Tema.orta)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .padding(10).textSelection(.enabled)
                }
                .frame(height: min(200, CGFloat(satirlar.count) * 17 + 24))
                .background(Tema.kenar, in: RoundedRectangle(cornerRadius: 8))
                .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.ustCizgi, lineWidth: 1) }
            }
            if yenidenDene {
                Button(action: eylem) { Text(verbatim: "Yeniden dene") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                    .keyboardShortcut(.defaultAction)
            }
        }
        .padding(32).frame(maxWidth: 620, alignment: .leading)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
