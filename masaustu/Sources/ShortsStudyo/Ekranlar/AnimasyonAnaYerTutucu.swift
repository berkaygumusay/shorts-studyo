import SwiftUI
import StudyoCekirdek

struct AnimasyonAnaYerTutucu: View {
    let kanal: Kanal
    let hatVar: Bool

    var body: some View {
        KaydirmaAlani {
            SayfaDuzeni {
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    Text(verbatim: kanal.ad).font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                        .accessibilityAddTraits(.isHeader)
                    if kanal.uretimTuru == "animasyon" {
                        Text(verbatim: "Bu kanalın akışı (sınıf seçimi, Öner, seri planı) bir sonraki adımda geliyor.")
                            .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        if hatVar {
                            VStack { EmptyView() }
                        } else {
                            Rozet(metin: "Hazırlanıyor")
                        }
                    } else {
                        Text(verbatim: "Bu kanal türü bu sürümde desteklenmiyor.")
                            .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                    }
                }
                .padding(.vertical, Tema.Bosluk.xl)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .background(Tema.tuval)
    }
}
