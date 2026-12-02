import SwiftUI

/// Ekran dışı çizimde yerel Settings araç çubuğunun görünür karşılığı.
struct AyarlarSekmeCubugu: View {
    let sekmeler: [AyarlarSekmesi]
    let secim: AyarlarSekmesi

    var body: some View {
        HStack(spacing: Tema.Bosluk.s) {
            ForEach(sekmeler, id: \.self) { sekme in
                VStack(spacing: Tema.Bosluk.xs) {
                    Image(systemName: sekme.simge).font(Tema.Yazi.durumSimgesi)
                    Text(verbatim: sekme.baslik).font(Tema.Yazi.ikincil)
                }
                .foregroundStyle(sekme == secim ? Tema.parlak : Tema.ortaGumus)
                .frame(minWidth: Tema.Boy.ayarlarSekmeEn)
                .padding(.vertical, Tema.Bosluk.s)
                .background(sekme == secim ? Tema.yuzey3 : Color.clear,
                            in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            }
        }
        .frame(maxWidth: .infinity)
        .padding(Tema.Bosluk.s)
        .background(Tema.yuzey2)
    }
}
