import SwiftUI
import StudyoCekirdek

/// Yalnız çekirdeğin `paletKomutlari`'nı listeler: gezinir ya da Finder açar; onay/üretim yok.
struct KomutPaleti: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    @State private var sorgu = ""
    @State private var secim = 0
    @FocusState private var odakta: Bool

    private var komutlar: [(baslik: String, eylem: PaletEylemi)] {
        let hepsi = paletKomutlari(durum: model.durum, isPaketi: model.seciliIsPaketi,
                                   paketler: model.paketListesi.gizli ? [] : model.paketListesi.paketler, paketDizini: model.seciliPaketDizini)
        let q = sorgu.trimmingCharacters(in: .whitespaces)
        return q.isEmpty ? hepsi : hepsi.filter { $0.baslik.localizedCaseInsensitiveContains(q) }
    }

    var body: some View {
        ZStack(alignment: .top) {
            Tema.golge.opacity(0.45).ignoresSafeArea()
                .onTapGesture { uygulama.paletKapat() }
                .accessibilityHidden(true)
            VStack(spacing: 0) {
                TextField("", text: $sorgu, prompt: Text(verbatim: "Komut ya da kayıt ara…").foregroundStyle(Tema.ikincil))
                    .alan().focused($odakta)
                    .accessibilityLabel(Text(verbatim: "Komut ara"))
                    .padding(10)
                    .onSubmit { calistir() }
                    .onKeyPress(.downArrow) { git(1); return .handled }
                    .onKeyPress(.upArrow) { git(-1); return .handled }
                    .onKeyPress(.escape) { uygulama.paletKapat(); return .handled }
                Rectangle().fill(Tema.ustCizgi).frame(height: 1)
                let liste = komutlar
                ScrollView {
                    VStack(spacing: 2) {
                        ForEach(Array(liste.enumerated()), id: \.offset) { i, k in
                            Button { uygulama.calistir(k.eylem) } label: {
                                Text(verbatim: k.baslik).font(.system(size: 13)).foregroundStyle(i == secim ? Tema.parlak : Tema.orta)
                                    .lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .buttonStyle(KenarSatirStili(secili: i == secim)).focusEffectDisabled()
                            .accessibilityAddTraits(i == secim ? .isSelected : [])
                        }
                        if liste.isEmpty {
                            Text(verbatim: "Eşleşen komut yok").font(.system(size: 12)).foregroundStyle(Tema.soluk).padding(10)
                        }
                    }
                    .padding(6)
                }
                .frame(height: min(300, CGFloat(max(liste.count, 1)) * 30 + 14))
            }
            .frame(width: 520)
            .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Tema.dugmeCizgi, lineWidth: 1) }
            .shadow(color: Tema.golge.opacity(0.5), radius: 24, y: 8)
            .padding(.top, 70)
            .accessibilityElement(children: .contain)
            .accessibilityAddTraits(.isModal)
        }
        .onAppear { odakta = true }
        .onChange(of: sorgu) { secim = 0 }
        .onExitCommand { uygulama.paletKapat() }
    }

    private func git(_ d: Int) {
        let n = komutlar.count
        guard n > 0 else { return }
        secim = (secim + d + n) % n
    }

    private func calistir() {
        let k = komutlar
        guard k.indices.contains(secim) else { return }
        uygulama.calistir(k[secim].eylem)
    }
}
