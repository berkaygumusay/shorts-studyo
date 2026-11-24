import SwiftUI
import StudyoCekirdek

/// Ajan modelleri: uç nokta yoksa (404, `.gizli`) hiç görünmez.
struct AjanModelleriBolumu: View {
    let model: AjanModelleriModeli

    var body: some View {
        switch model.gorunum {
        case .gizli:
            EmptyView()
        case .yukleniyor:
            bolum { Text(verbatim: "Yükleniyor…").font(Tema.govde).foregroundStyle(Tema.ikincil) }
        case .hata(let ileti):
            bolum { UyariSatiri(metin: ileti) }
        case .hazir(let a):
            bolum {
                satir("Genel model") {
                    Picker(selection: Binding(get: { a.genel }, set: { model.genelSec($0) })) {
                        ForEach(a.modeller, id: \.kimlik) { m in Text(verbatim: m.ad).tag(m.kimlik) }
                    } label: { Text(verbatim: "Genel model") }
                    .labelsHidden()
                }
                ForEach(model.asamaSirasi, id: \.anahtar) { asama in
                    satir(asama.ad) {
                        Picker(selection: Binding<String?>(
                            get: { a.asamalar[asama.anahtar] ?? nil },
                            set: { model.asamaSec(asama.anahtar, $0) })) {
                            Text(verbatim: "Genel modeli kullan").tag(String?.none)
                            ForEach(a.modeller, id: \.kimlik) { m in Text(verbatim: m.ad).tag(Optional(m.kimlik)) }
                        } label: { Text(verbatim: asama.ad) }
                        .labelsHidden()
                    }
                }
                if let h = model.kayit.hata { UyariSatiri(metin: h) }
                Text(verbatim: AjanModelleriModeli.NOT).font(Tema.kucuk).foregroundStyle(Tema.ikincil)
            }
            .disabled(model.kayit.bekliyor)
        }
    }

    private func bolum<C: View>(@ViewBuilder _ icerik: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            BolumBasligi(metin: "Ajan modelleri")
            icerik()
        }
    }

    private func satir<C: View>(_ ad: String, @ViewBuilder _ secici: () -> C) -> some View {
        HStack {
            Text(verbatim: ad).font(Tema.govde).foregroundStyle(Tema.metin)
            Spacer(minLength: 12)
            secici().frame(width: 220, alignment: .trailing)
        }
    }
}
