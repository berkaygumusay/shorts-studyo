import SwiftUI
import StudyoCekirdek

/// Oyun · Tür · Konu · Metin · Üretim · Video: biten adım gümüş ✓, şimdiki adım çerçeveli, kalanlar soluk.
struct AdimSeridi: View {
    let konum: Int

    var body: some View {
        HStack(spacing: 4) {
            ForEach(Array(SERIT_ADIMLARI.enumerated()), id: \.offset) { i, ad in
                let bitti = i < konum, simdi = i == konum
                HStack(spacing: 4) {
                    if bitti { Text(verbatim: "✓") }
                    Text(verbatim: ad)
                }
                .font(.system(size: 11.5))
                .foregroundStyle(simdi ? Tema.parlak : (bitti ? Tema.orta : Tema.soluk))
                .padding(.horizontal, 9).padding(.vertical, 3)
                .background { if simdi { Capsule().fill(Tema.secimZemin.opacity(0.8)) } }
                .overlay { if simdi { Capsule().strokeBorder(Tema.dugmeCizgi, lineWidth: 1) } }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: "\(ad), \(bitti ? "tamam" : (simdi ? "şimdiki adım" : "henüz değil"))"))
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
    }
}
