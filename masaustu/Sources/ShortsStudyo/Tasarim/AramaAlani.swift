import SwiftUI

struct AramaEylemi {
    let baslik: String
    let calistir: () -> Void
}

/// Arama alanı: solda büyüteç, temizle düğmesi, sağda alanın İÇİNDE eylem düğmesi.
/// Odakta parlak çerçeve + 4 pt soluk dış halka; yer tutucu soluk gümüş (yüzey2 üstünde ≥ 4,5:1).
struct AramaAlani: View {
    enum Boy { case kahraman, orta, kucuk }

    @Binding var metin: String
    let yerTutucu: String
    var boy: Boy = .orta
    var yukleniyor = false
    var hata: String?
    var eylem: AramaEylemi?
    var gonder: (() -> Void)?

    @FocusState private var odakta: Bool
    @State private var uzerinde = false
    @Environment(\.isEnabled) private var etkin
    @Environment(\.zorlaHal) private var zorla

    private var yukseklik: CGFloat {
        switch boy { case .kahraman: Tema.Boy.aramaKahraman; case .orta: Tema.Boy.aramaOrta; case .kucuk: Tema.Boy.aramaKucuk }
    }
    private var kose: CGFloat { boy == .kahraman ? Tema.Kose.kahraman : Tema.Kose.kontrol + (boy == .orta ? 2 : 0) }
    private var yazi: Font { boy == .kahraman ? Font.system(size: 18) : (boy == .orta ? Tema.Yazi.govde : Tema.Yazi.ikincil) }
    private var simgeBoyu: CGFloat { boy == .kahraman ? 20 : (boy == .orta ? 15 : 13) }
    private var yanPay: CGFloat { boy == .kahraman ? Tema.Bosluk.l + 4 : (boy == .orta ? Tema.Bosluk.m : Tema.Bosluk.s + 2) }
    private var eylemBoyu: DugmeStili.Boy { boy == .kahraman ? .buyuk : .kucuk }
    private var eylemPayi: CGFloat { (yukseklik - (boy == .kahraman ? Tema.Boy.dugmeBuyuk : Tema.Boy.dugmeKucuk)) / 2 }

    var body: some View {
        let h = EtkilesimHali(hover: uzerinde, basili: false, odak: odakta, zorla: zorla)
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.s + 2) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: simgeBoyu, weight: .medium))
                    .foregroundStyle(h.odak ? Tema.parlak : Tema.solukGumus)
                    .accessibilityHidden(true)
                ZStack(alignment: .leading) {
                    if metin.isEmpty {
                        Text(verbatim: yerTutucu).font(yazi).foregroundStyle(Tema.solukGumus).lineLimit(1).allowsHitTesting(false)
                    }
                    TextField("", text: $metin)
                        .textFieldStyle(.plain).font(yazi).foregroundStyle(Tema.parlak)
                        .focused($odakta)
                        .focusEffectDisabled()
                        .onSubmit { (gonder ?? eylem?.calistir)?() }
                        .accessibilityLabel(Text(verbatim: yerTutucu))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if yukleniyor {
                    DonenIsaret(renk: Tema.ortaGumus, boyut: simgeBoyu - 3)
                } else if !metin.isEmpty {
                    Button { metin = "" } label: {
                        Image(systemName: "xmark.circle.fill").font(.system(size: simgeBoyu)).frame(width: 24, height: 24)
                    }
                    .buttonStyle(TemizleStili()).focusEffectDisabled()
                    .accessibilityLabel(Text(verbatim: "Temizle"))
                }
                if let eylem {
                    Button(action: eylem.calistir) { Text(verbatim: eylem.baslik) }
                        .dugme(.birincil, eylemBoyu)
                        .disabled(metin.trimmingCharacters(in: .whitespaces).isEmpty || yukleniyor)
                }
            }
            .padding(.leading, yanPay)
            .padding(.trailing, eylem == nil ? yanPay : eylemPayi)
            .frame(height: yukseklik)
            .background(Tema.yuzey2, in: RoundedRectangle(cornerRadius: kose))
            .overlay {
                RoundedRectangle(cornerRadius: kose)
                    .strokeBorder(hata != nil ? Tema.hata : (h.odak ? Tema.parlak : (h.hover ? Tema.cizgiHover : Tema.cizgiBelirgin)), lineWidth: h.odak ? 1.5 : 1)
            }
            .overlay {
                if h.odak {
                    RoundedRectangle(cornerRadius: kose + 4).strokeBorder(Tema.halkaSoluk, lineWidth: 4).padding(-4)
                }
            }
            .opacity(etkin ? 1 : 0.4)
            .onHover { uzerinde = $0 }
            .hareket(deger: h)
            if let hata {
                Label { Text(verbatim: hata).font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin) } icon: {
                    Image(systemName: "exclamationmark.circle.fill").foregroundStyle(Tema.hata)
                }
                .accessibilityLabel(Text(verbatim: "Hata: \(hata)"))
            }
        }
    }
}

private struct TemizleStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed)
    }
    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @State private var uzerinde = false
        var body: some View {
            icerik
                .foregroundStyle(basili ? Tema.solukGumus : (uzerinde ? Tema.parlak : Tema.ortaGumus))
                .overlay { if odakta { Circle().strokeBorder(Tema.halka, lineWidth: 1.5) } }
                .contentShape(Circle())
                .onHover { uzerinde = $0 }
                .hareket(deger: uzerinde)
        }
    }
}
