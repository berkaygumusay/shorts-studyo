import SwiftUI

/// Düğme ailesi: ekranda en çok bir birincil. Beş hâl: olağan, hover, basılı, odak (2 pt dış halka), devre dışı.
struct DugmeStili: ButtonStyle {
    enum Aile { case birincil, ikincil, sessiz, tehlike, simge }
    enum Boy { case buyuk, orta, kucuk }

    var aile: Aile = .ikincil
    var boy: Boy = .orta
    var yukleniyor = false
    /// Arama alanı gibi kapsayıcılar için: özel yükseklik/köşe, halka içeride, devre dışıyken zeminsiz.
    var ozelYukseklik: CGFloat?
    var ozelKose: CGFloat?
    var halkaIcte = false
    var zeminsizDevreDisi = false

    func makeBody(configuration: Configuration) -> some View {
        Govde(stil: self, icerik: configuration.label, basili: configuration.isPressed)
    }

    fileprivate var yukseklik: CGFloat {
        if let ozelYukseklik { return ozelYukseklik }
        switch boy { case .buyuk: return Tema.Boy.dugmeBuyuk; case .orta: return Tema.Boy.dugmeOrta; case .kucuk: return Tema.Boy.dugmeKucuk }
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
        @Environment(\.accessibilityReduceMotion) private var azalt
        @State private var uzerinde = false

        /// Yükleniyor sırasında düğme devre dışıdır ama soluk görünmez.
        private var kapali: Bool { !etkin && !stil.yukleniyor }
        private var hal: EtkilesimHali { EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla) }
        private var kose: CGFloat { stil.ozelKose ?? Tema.Kose.kontrol }

        var body: some View {
            let h = hal, a = stil.aile
            let sekil = RoundedRectangle(cornerRadius: kose)
            ZStack {
                icerik.opacity(stil.yukleniyor ? 0 : 1).lineLimit(1)
                if stil.yukleniyor { DonenIsaret(renk: yazi(h)) }
            }
            .font(stil.yazi)
            .foregroundStyle(yazi(h))
            .padding(.horizontal, a == .simge ? 0 : stil.yatayPay)
            .frame(width: a == .simge ? stil.yukseklik : nil)
            .frame(minHeight: stil.yukseklik, maxHeight: stil.ozelYukseklik)
            .background(zemin(h), in: sekil)
            .overlay {
                if a == .birincil && !kapali {
                    sekil.strokeBorder(h.basili ? AnyShapeStyle(Color.clear) : AnyShapeStyle(Tema.metalParilti), lineWidth: 1)
                } else {
                    sekil.strokeBorder(cerceve(h), lineWidth: 1)
                }
            }
            .overlay {
                if h.odak && !kapali {
                    if stil.halkaIcte {
                        // Açık dolgu üstünde siyah iç halka.
                        RoundedRectangle(cornerRadius: max(kose - 2, 2)).strokeBorder(a == .birincil ? Tema.siyahMetin : Tema.halka, lineWidth: Tema.Boy.halkaKalinlik)
                            .padding(2)
                    } else {
                        RoundedRectangle(cornerRadius: kose + Tema.Boy.halkaAralik + Tema.Boy.halkaKalinlik)
                            .strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik)
                            .padding(-(Tema.Boy.halkaAralik + Tema.Boy.halkaKalinlik))
                    }
                }
            }
            .scaleEffect(h.basili && etkin && !azalt ? 0.98 : 1)
            .contentShape(sekil)
            .allowsHitTesting(!stil.yukleniyor)
            .onHover { uzerinde = $0 }
            .hareket(deger: h)
            .accessibilityValue(Text(verbatim: stil.yukleniyor ? "yükleniyor" : ""))
        }

        private func yazi(_ h: EtkilesimHali) -> Color {
            if kapali { return Tema.solukGumus }
            switch stil.aile {
            case .birincil: return Tema.siyahMetin
            case .ikincil: return h.hover || h.basili ? Tema.parlak : Tema.acik
            case .sessiz, .simge: return h.hover || h.basili ? Tema.parlak : Tema.ortaGumus
            case .tehlike: return h.basili || h.hover ? Tema.hataMetin : Tema.hata
            }
        }

        private func zemin(_ h: EtkilesimHali) -> AnyShapeStyle {
            if kapali {
                if stil.aile == .birincil && !stil.zeminsizDevreDisi { return AnyShapeStyle(Tema.yuzey3) }
                return AnyShapeStyle(stil.aile == .ikincil ? Tema.yuzey1 : Color.clear)
            }
            switch stil.aile {
            case .birincil: return h.basili ? AnyShapeStyle(Tema.gumusBasili) : (h.hover ? AnyShapeStyle(Tema.metalHover) : AnyShapeStyle(Tema.metal))
            case .ikincil: return AnyShapeStyle(h.basili ? Tema.yuzey1 : (h.hover ? Tema.yuzey3 : Tema.yuzey2))
            case .sessiz, .simge: return AnyShapeStyle(h.basili ? Tema.yuzey3 : (h.hover ? Tema.yuzey2 : Color.clear))
            case .tehlike: return AnyShapeStyle(h.basili ? Tema.hata.opacity(0.22) : (h.hover ? Tema.hata.opacity(0.12) : Color.clear))
            }
        }

        private func cerceve(_ h: EtkilesimHali) -> Color {
            if kapali { return stil.aile == .ikincil ? Tema.cizgi : Color.clear }
            switch stil.aile {
            case .birincil, .sessiz: return Color.clear
            case .ikincil: return h.hover ? Tema.cizgiHover : Tema.cizgiBelirgin
            case .simge: return h.hover ? Tema.cizgiBelirgin : Tema.cizgi
            case .tehlike: return Tema.hataCerceve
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
            .animation(azalt || onizlemede ? nil : .linear(duration: 0.9).repeatForever(autoreverses: false), value: aci)
            .onAppear { if !azalt && !onizlemede { aci = 360 } }
            .accessibilityHidden(true)
    }
}

extension View {
    /// Düğmeye aile ve boy verir; sistem odak halkasını kapatır. `yukleniyor` klavye, VoiceOver ve kısayolu da kapatır.
    func dugme(_ aile: DugmeStili.Aile = .ikincil, _ boy: DugmeStili.Boy = .orta, yukleniyor: Bool = false,
               ozelYukseklik: CGFloat? = nil) -> some View {
        buttonStyle(DugmeStili(aile: aile, boy: boy, yukleniyor: yukleniyor, ozelYukseklik: ozelYukseklik))
            .focusEffectDisabled().disabled(yukleniyor)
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
