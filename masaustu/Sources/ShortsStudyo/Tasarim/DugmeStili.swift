import SwiftUI

/// Düğme ailesi: ekranda en çok bir birincil. Beş hâl: olağan, hover, basılı, odak (2 pt dış halka), devre dışı.
struct DugmeStili: ButtonStyle {
    enum Aile { case birincil, ikincil, sessiz, tehlike, simge }
    enum Boy { case buyuk, orta, kucuk }

    var aile: Aile = .ikincil
    var boy: Boy = .orta
    var yukleniyor = false

    func makeBody(configuration: Configuration) -> some View {
        Govde(stil: self, icerik: configuration.label, basili: configuration.isPressed)
    }

    fileprivate var yukseklik: CGFloat {
        switch boy { case .buyuk: Tema.Boy.dugmeBuyuk; case .orta: Tema.Boy.dugmeOrta; case .kucuk: Tema.Boy.dugmeKucuk }
    }
    fileprivate var yazi: Font {
        switch boy { case .buyuk: Tema.Yazi.govdeKalin; case .orta: Font.system(size: 13, weight: .medium); case .kucuk: Tema.Yazi.kucukKalin }
    }
    fileprivate var yatayPay: CGFloat {
        switch boy { case .buyuk: Tema.Bosluk.xl - 4; case .orta: Tema.Bosluk.m + 2; case .kucuk: Tema.Bosluk.m - 2 }
    }

    private struct Govde<I: View>: View {
        let stil: DugmeStili
        let icerik: I
        let basili: Bool
        @Environment(\.isEnabled) private var etkin
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        private var hal: EtkilesimHali { EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla) }
        private var kose: CGFloat { Tema.Kose.kontrol }

        var body: some View {
            let h = hal, a = stil.aile
            ZStack {
                icerik.opacity(stil.yukleniyor ? 0 : 1)
                if stil.yukleniyor { DonenIsaret(renk: yazi(h)) }
            }
            .font(stil.yazi)
            .foregroundStyle(yazi(h))
            .padding(.horizontal, a == .simge ? 0 : stil.yatayPay)
            .frame(width: a == .simge ? stil.yukseklik : nil, height: stil.yukseklik)
            .background(zemin(h), in: RoundedRectangle(cornerRadius: kose))
            .overlay { RoundedRectangle(cornerRadius: kose).strokeBorder(cerceve(h), lineWidth: 1) }
            .overlay {
                if h.odak && etkin {
                    RoundedRectangle(cornerRadius: kose + Tema.Boy.halkaAralik + Tema.Boy.halkaKalinlik)
                        .strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik)
                        .padding(-(Tema.Boy.halkaAralik + Tema.Boy.halkaKalinlik))
                }
            }
            .scaleEffect(h.basili && etkin ? 0.98 : 1)
            .opacity(etkin || a == .birincil ? 1 : 0.4)
            .contentShape(RoundedRectangle(cornerRadius: kose))
            .allowsHitTesting(!stil.yukleniyor)
            .onHover { uzerinde = $0 }
            .hareket(deger: h)
            .accessibilityValue(Text(verbatim: stil.yukleniyor ? "yükleniyor" : ""))
        }

        private func yazi(_ h: EtkilesimHali) -> Color {
            switch stil.aile {
            case .birincil: etkin ? Tema.siyahMetin : Tema.solukGumus
            case .ikincil: h.hover || h.basili ? Tema.parlak : Tema.acik
            case .sessiz, .simge: h.hover || h.basili ? Tema.parlak : Tema.ortaGumus
            case .tehlike: Tema.hata
            }
        }

        private func zemin(_ h: EtkilesimHali) -> Color {
            guard etkin else { return stil.aile == .birincil ? Tema.yuzey3 : Color.clear }
            switch stil.aile {
            case .birincil: return h.basili ? Tema.acik : (h.hover ? Tema.gumusHover : Tema.parlak)
            case .ikincil: return h.basili ? Tema.yuzey1 : (h.hover ? Tema.yuzey3 : Tema.yuzey2)
            case .sessiz, .simge: return h.basili ? Tema.yuzey3 : (h.hover ? Tema.yuzey2 : Color.clear)
            case .tehlike: return h.basili ? Tema.hata.opacity(0.22) : (h.hover ? Tema.hata.opacity(0.12) : Color.clear)
            }
        }

        private func cerceve(_ h: EtkilesimHali) -> Color {
            switch stil.aile {
            case .birincil, .sessiz: Color.clear
            case .ikincil: h.hover ? Tema.cizgiHover : Tema.cizgiBelirgin
            case .simge: h.hover ? Tema.cizgiBelirgin : Tema.cizgi
            case .tehlike: Tema.hataCerceve
            }
        }
    }
}

/// Düğme içinde dönen halka (reduce motion ve önizlemede durağan).
struct DonenIsaret: View {
    var renk: Color = Tema.acik
    var boyut: CGFloat = 14
    @Environment(\.accessibilityReduceMotion) private var azalt
    @Environment(\.onizlemede) private var onizlemede
    @State private var aci = 0.0

    var body: some View {
        Circle().trim(from: 0, to: 0.72)
            .stroke(renk, style: StrokeStyle(lineWidth: 2, lineCap: .round))
            .frame(width: boyut, height: boyut)
            .rotationEffect(.degrees(aci))
            .onAppear {
                guard !azalt, !onizlemede else { return }
                withAnimation(.linear(duration: 0.9).repeatForever(autoreverses: false)) { aci = 360 }
            }
            .accessibilityHidden(true)
    }
}

extension View {
    /// Düğmeye aile ve boy verir; sistem odak halkasını kapatır (yerine kendi 2 pt halkası var).
    func dugme(_ aile: DugmeStili.Aile = .ikincil, _ boy: DugmeStili.Boy = .orta, yukleniyor: Bool = false) -> some View {
        buttonStyle(DugmeStili(aile: aile, boy: boy, yukleniyor: yukleniyor)).focusEffectDisabled()
    }
}

/// Eski adlar: F2 ekranları yeni stile bağlanır (28 pt, eski düzen sığsın).
struct BirincilDugmeStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        DugmeStili(aile: .birincil, boy: .kucuk).makeBody(configuration: configuration)
    }
}

struct IkincilDugmeStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        DugmeStili(aile: .ikincil, boy: .kucuk).makeBody(configuration: configuration)
    }
}
