import SwiftUI

struct AramaEylemi {
    let baslik: String
    let calistir: () -> Void
}

/// Arama alanı: solda büyüteç, temizle düğmesi, sağda alanın İÇİNDE eylem düğmesi.
/// Odakta parlak çerçeve + 4 pt soluk dış halka; yer tutucu soluk gümüş (yüzey2 ve yüzey3 üstünde ≥ 4,5:1).
struct AramaAlani: View {
    enum Boy { case kahraman, orta, kucuk }

    @Binding var metin: String
    let yerTutucu: String
    var boy: Boy = .orta
    var yukleniyor = false
    var hata: String?
    var eylem: AramaEylemi?
    var gonder: (() -> Void)?
    /// Dışarıdan odak yönetimi (örn. ekran açılınca alana odaklan); verilmezse alan kendi odağını tutar.
    var odak: FocusState<Bool>.Binding?
    /// Aynı hata metni yeniden geldiğinde de duyurulsun diye artan sayaç.
    var hataSayaci = 0

    @FocusState private var icOdak: Bool
    @State private var uzerinde = false
    @Environment(\.isEnabled) private var etkin
    @Environment(\.zorlaHal) private var zorla

    private var odakta: Bool { odak?.wrappedValue ?? icOdak }
    private var odakBagi: FocusState<Bool>.Binding { odak ?? $icOdak }
    /// Return ve eylem düğmesi tek koşulda: boş, yükleniyor ya da devre dışıyken gönderilmez.
    private var gonderilebilir: Bool { !metin.trimmingCharacters(in: .whitespaces).isEmpty && !yukleniyor && etkin }

    private var yukseklik: CGFloat {
        switch boy { case .kahraman: Tema.Boy.aramaKahraman; case .orta: Tema.Boy.aramaOrta; case .kucuk: Tema.Boy.aramaKucuk }
    }
    private var kose: CGFloat {
        switch boy { case .kahraman: Tema.Kose.kahraman; case .orta: Tema.Kose.aramaOrta; case .kucuk: Tema.Kose.aramaKucuk }
    }
    private var pay: CGFloat {
        switch boy { case .kahraman: Tema.Boy.aramaPayKahraman; case .orta: Tema.Boy.aramaPayOrta; case .kucuk: Tema.Boy.aramaPayKucuk }
    }
    private var icYukseklik: CGFloat { yukseklik - 2 * pay }
    private var icKose: CGFloat { boy == .kahraman ? Tema.Kose.kontrol : Tema.Kose.icOrta }
    private var yazi: Font { boy == .kahraman ? Font.system(size: 18) : (boy == .orta ? Tema.Yazi.govde : Tema.Yazi.ikincil) }
    private var simgeBoyu: CGFloat { boy == .kahraman ? 20 : (boy == .orta ? 15 : 13) }
    private var yanPay: CGFloat { boy == .kahraman ? Tema.Bosluk.l + 4 : (boy == .orta ? Tema.Bosluk.m : Tema.Bosluk.s + 2) }
    private func zemin(_ h: EtkilesimHali) -> Color { boy == .kahraman && (h.hover || h.odak) ? Tema.yuzey3 : Tema.yuzey2 }
    private func cerceveRengi(_ h: EtkilesimHali) -> Color {
        if hata != nil { return Tema.hata }
        if h.odak { return Tema.parlak }
        if h.hover { return boy == .kahraman ? Tema.cizgiKahramanHover : Tema.cizgiHover }
        return boy == .kahraman ? Tema.cizgiKahraman : Tema.cizgiBelirgin
    }

    var body: some View {
        let h = EtkilesimHali(hover: uzerinde, basili: false, odak: odakta, zorla: zorla)
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            alan(h)
            if let hata {
                Label { Text(verbatim: hata).font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin) } icon: {
                    Image(systemName: "exclamationmark.circle.fill").foregroundStyle(Tema.hata)
                }
                .accessibilityHidden(true)
            }
        }
        .onChange(of: HataAnahtari(metin: hata, sayac: hataSayaci)) { _, yeni in
            if let m = yeni.metin { AccessibilityNotification.Announcement("Hata: \(m)").post() }
        }
    }

    private func alan(_ h: EtkilesimHali) -> some View {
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
                    .focused(odakBagi)
                    .focusEffectDisabled()
                    .onSubmit { if gonderilebilir { (gonder ?? eylem?.calistir)?() } }
                    .accessibilityLabel(Text(verbatim: yerTutucu))
                    .accessibilityHint(Text(verbatim: yukleniyor ? "Yükleniyor" : (hata.map { "Hata: \($0)" } ?? "")))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if yukleniyor {
                DonenIsaret(renk: Tema.ortaGumus, boyut: simgeBoyu - 3)
            } else if !metin.isEmpty {
                Button { metin = ""; odakBagi.wrappedValue = true } label: {
                    Image(systemName: "xmark.circle.fill").font(.system(size: simgeBoyu)).frame(width: 24, height: 24)
                }
                .buttonStyle(TemizleStili()).focusEffectDisabled()
                .accessibilityLabel(Text(verbatim: "Temizle"))
            }
            if let eylem {
                Button(action: eylem.calistir) { Text(verbatim: eylem.baslik) }
                    .buttonStyle(DugmeStili(aile: .birincil, boy: boy == .kahraman ? .buyuk : .kucuk, ozelYukseklik: icYukseklik, ozelKose: icKose,
                                            halkaIcte: true, zeminsizDevreDisi: true))
                    .focusEffectDisabled()
                    .disabled(!gonderilebilir)
            }
        }
        .padding(.leading, yanPay)
        .padding(.trailing, eylem == nil ? yanPay : pay)
        .frame(height: yukseklik)
        .background(zemin(h), in: RoundedRectangle(cornerRadius: kose))
        .overlay { RoundedRectangle(cornerRadius: kose).strokeBorder(cerceveRengi(h), lineWidth: h.odak ? 1.5 : 1) }
        .overlay {
            if h.odak { RoundedRectangle(cornerRadius: kose + 4).strokeBorder(Tema.halkaSoluk, lineWidth: 4).padding(-4) }
        }
        .contentShape(RoundedRectangle(cornerRadius: kose))
        .onTapGesture { odakBagi.wrappedValue = true }
        .opacity(etkin ? 1 : 0.4)
        .onHover { uzerinde = $0 }
        .hareket(deger: h)
    }
}

private struct HataAnahtari: Equatable { let metin: String?; let sayac: Int }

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
