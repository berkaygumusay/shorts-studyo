import SwiftUI
import StudyoCekirdek

struct VideoTodoPaneli: View {
    let ad: String
    let oturum: TodoOturumu
    let tumunuAc: () -> Void
    @State private var listeBoyu: CGFloat = Tema.Boy.todoPanelBoy

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Label("Videonun yapılacakları", systemImage: "checklist")
                .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            if let hata = oturum.hata { HataKutusu(ileti: hata) }
            switch oturum.okuma.durum {
            case .gizli: bilgi("Yapılacaklar kullanılamıyor.")
            case .yukleniyor: YukleniyorDurumu()
            case .hata(let hata): HataKutusu(ileti: hata)
            case .hazir(let liste):
                let grup = videoTodoGrubu(liste: liste, is: ad)
                if grup.acikSayisi == 0 {
                    bilgi("Bu videoya bağlı açık yapılacak yok.")
                } else {
                    KaydirmaAlani {
                        satirlar(grup)
                            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { listeBoyu = $0 }
                    }
                    .frame(height: min(listeBoyu, Tema.Boy.todoPanelBoy))
                }
            }
            TodoEklemeAlani(oturum: oturum, isAdi: ad, yerTutucu: "Bu video için ekle") { EmptyView() }
            Button(action: tumunuAc) { Label("Tüm yapılacaklar", systemImage: "arrow.right") }
                .dugme(.sessiz, .kucuk)
        }
        .padding(Tema.Bosluk.m)
        .frame(width: Tema.Boy.todoPanelEn, alignment: .leading)
        .background(Tema.yuzey1)
    }

    private func satirlar(_ grup: TodoGrubu) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            ForEach(grup.aciklar, id: \.kimlik) { todo in
                TodoSatiri(todo: todo, oturum: oturum, panel: true)
            }
            TodoOneriSatirlari(oneriler: grup.oneriler, oturum: oturum)
        }
    }

    private func bilgi(_ metin: String) -> some View {
        Text(verbatim: metin).font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
    }
}
