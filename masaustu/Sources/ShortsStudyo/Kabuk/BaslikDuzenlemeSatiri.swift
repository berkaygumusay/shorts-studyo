import SwiftUI
import StudyoCekirdek

struct BaslikDuzenlemeSatiri: View {
    let model: StudyoModeli
    @State private var oturum: BaslikOturumu
    @State private var metin: String
    @FocusState private var odakta: Bool

    init(model: StudyoModeli, ad: String, mevcut: String) {
        self.model = model
        _oturum = State(initialValue: model.baslikOturumu(ad: ad))
        _metin = State(initialValue: mevcut)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: Tema.Bosluk.s) {
                    TextField("", text: $metin)
                        .alan(yerTutucu: "Başlık", bos: metin.isEmpty, yukseklik: Tema.Boy.kenarBaslikAlani, odak: $odakta)
                        .accessibilityLabel(Text(verbatim: "Başlık"))
                        .disabled(oturum.kayit.bekliyor)
                        .onSubmit { oturum.kaydet(metin) }
                    if oturum.kayit.bekliyor {
                        ProgressView().controlSize(.small)
                            .accessibilityLabel(Text(verbatim: "Başlık kaydediliyor"))
                    }
                }
                Text(verbatim: "Enter kaydeder · Esc vazgeçer")
                    .font(Tema.Yazi.kucuk)
                    .foregroundStyle(Tema.solukGumus)
            }
            .frame(height: Tema.Boy.kenarSatirIki)

            if let hata = oturum.hata {
                Text(verbatim: hata)
                    .font(Tema.Yazi.kucuk)
                    .foregroundStyle(Tema.hataMetin)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, Tema.Bosluk.s)
        .onAppear { odakta = true }
        .onChange(of: oturum.kayit.bekliyor) { onceki, yeni in
            if onceki && !yeni && model.basligiDuzenlenen == oturum.ad { odakta = true }
        }
        .onChange(of: odakta) { onceki, yeni in
            if onceki && !yeni && !oturum.kayit.bekliyor && model.basligiDuzenlenen == oturum.ad {
                model.baslikDuzenlemeyiKapat()
            }
        }
        .onChange(of: model.rota) {
            if model.basligiDuzenlenen == oturum.ad { model.baslikDuzenlemeyiKapat() }
        }
        .onExitCommand { model.baslikDuzenlemeyiKapat() }
    }
}
