import SwiftUI

/// Boş hâl: akışın üç adımı, kare biçimli yükseltili kartlarda (numara gerçek sıradır).
struct AnaSayfaAdimlari: View {
    private let adimlar: [(String, String)] = [
        ("Oyunu bul", "Oyunun adını yaz; Shorts için konu adayları aranır."),
        ("Konuyu seç", "Bulunan konulardan birini sen seçersin; kendiliğinden hiçbiri seçilmez."),
        ("Metni onayla", "Anlatım metnini okuyup sen onaylarsın; üretim ancak ondan sonra başlar."),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                ForEach(Array(adimlar.enumerated()), id: \.offset) { i, a in
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        Text(verbatim: "\(i + 1)").font(Tema.Yazi.baslik1).foregroundStyle(Tema.ortaGumus).monospacedDigit()
                        Text(verbatim: a.0).font(Tema.Yazi.baslik2).padding(.top, Tema.Bosluk.xl).foregroundStyle(Tema.parlak)
                        Text(verbatim: a.1).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(Tema.Bosluk.l)
                    .frame(maxWidth: .infinity, minHeight: 168, maxHeight: 168, alignment: .topLeading)
                    .kart()
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel(Text(verbatim: "Adım \(i + 1): \(a.0). \(a.1)"))
                }
            }
            Text(verbatim: "Video bu bilgisayarda üretilir; hiçbir yere yüklenmez.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus)
        }
        .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
    }
}
