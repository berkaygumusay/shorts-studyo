import AppKit
import SwiftUI
import StudyoCekirdek

struct HesapDegistirici: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    let liste: KanalListesi
    let secili: Kanal?

    var body: some View {
        @Bindable var uygulama = uygulama
        Button { uygulama.kanalMenusuAcik.toggle() } label: {
            HStack(spacing: Tema.Bosluk.xs) {
                if let secili {
                    KanalLogosu(kanal: secili, secili: true, boyut: Tema.Boy.kenarKanalLogo, model: model)
                }
                Text(verbatim: secili?.ad ?? "Kanal seç").font(Tema.Yazi.ikincilKalin)
                    .lineLimit(1).truncationMode(.tail)
                Spacer(minLength: Tema.Bosluk.xs)
                Image(systemName: "chevron.down").font(Tema.Yazi.simge13)
                    .fixedSize().accessibilityHidden(true)
            }
        }
        .dugme(.ikincil, .kucuk, ozelYukseklik: Tema.Boy.kenarDugmesi)
        .frame(maxWidth: .infinity, alignment: .leading)
        .disabled(!model.kanalHazir)
        .accessibilityLabel(Text(verbatim: "Kanal değiştir"))
        .accessibilityValue(Text(verbatim: secili?.ad ?? "Kanal seç"))
        .help(Text(verbatim: secili?.ad ?? "Kanal seç"))
        .popover(isPresented: $uygulama.kanalMenusuAcik, arrowEdge: .bottom) {
            KanalMenusu(kanallar: liste.kanallar, secili: secili?.kimlik, model: model) { kimlik in
                uygulama.kanalMenusuAcik = false
                uygulama.kanalSec(kimlik)
            }
        }
    }
}

/// Popover ve açık menü önizlemesi aynı satırları kullanır.
struct KanalMenusu: View {
    let kanallar: [Kanal]
    let secili: String?
    var model: StudyoModeli? = nil
    let sec: (String) -> Void

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                ForEach(kanallar) { kanal in
                    KanalMenuSatiri(kanal: kanal, secili: kanal.kimlik == secili, model: model) { sec(kanal.kimlik) }
                }
            }
        }
        .frame(height: min(CGFloat(kanallar.count) * Tema.Boy.kanalMenuSatir, Tema.Boy.kanalMenuBoy))
        .padding(Tema.Bosluk.s)
        .frame(width: Tema.Boy.kanalMenuEn)
        .background(Tema.yuzey1)
    }
}

private struct KanalMenuSatiri: View {
    let kanal: Kanal
    let secili: Bool
    let model: StudyoModeli?
    let eylem: () -> Void

    private var kullaniciAdi: String? {
        guard let ad = kanal.kullaniciAdi, !ad.isEmpty else { return nil }
        return ad.hasPrefix("@") ? ad : "@\(ad)"
    }

    var body: some View {
        Button(action: eylem) {
            HStack(spacing: Tema.Bosluk.m) {
                KanalLogosu(kanal: kanal, secili: secili, boyut: Tema.Boy.kanalMenuLogo, model: model)
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    HStack(spacing: Tema.Bosluk.s) {
                        Text(verbatim: kanal.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                        if let kullaniciAdi {
                            Text(verbatim: kullaniciAdi).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                        }
                    }
                    .lineLimit(1)
                    HStack(spacing: Tema.Bosluk.s) {
                        Rozet(metin: kanalTuruEtiketi(kanal.uretimTuru))
                        ForEach(Array(kanal.platformlar.enumerated()), id: \.offset) { oge in
                            let platform = kanalPlatformu(oge.element)
                            Label {
                                Text(verbatim: platform.ad).lineLimit(1)
                            } icon: {
                                Image(systemName: platform.simge)
                            }
                            .font(Tema.Yazi.ikincil)
                            .foregroundStyle(Tema.acik)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if secili {
                    Image(systemName: "checkmark").font(Tema.Yazi.simge13)
                        .foregroundStyle(Tema.hexRenk(kanal.renkler["vurgu"]) ?? Tema.acik)
                        .accessibilityHidden(true)
                }
            }
        }
        .buttonStyle(KanalMenuSatirStili(secili: secili))
        .focusEffectDisabled()
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(secili ? .isSelected : [])
    }
}

private struct KanalMenuSatirStili: ButtonStyle {
    let secili: Bool

    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, secili: secili)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let secili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        var body: some View {
            let hover = uzerinde || zorla == .hover
            let odak = odakta || zorla == .odak
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
            icerik
                .padding(.horizontal, Tema.Bosluk.s)
                .frame(height: Tema.Boy.kanalMenuSatir)
                .background(secili ? Tema.yuzey3 : hover ? Tema.yuzey2 : Color.clear, in: sekil)
                .overlay {
                    if odak { sekil.strokeBorder(Tema.acik, lineWidth: Tema.Boy.halkaKalinlik) }
                }
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: hover, azaltincaDurgun: true)
        }
    }
}

private func kanalTuruEtiketi(_ tur: String) -> String {
    switch tur {
    case "kesit": "Kesit"
    case "animasyon": "Animasyon"
    default: "Desteklenmiyor"
    }
}

private func kanalPlatformu(_ platform: String) -> (ad: String, simge: String) {
    switch platform {
    case "youtube-shorts": ("YouTube Shorts", "play.rectangle")
    case "instagram-reels": ("Instagram Reels", "camera")
    default: (platform, "globe")
    }
}

func kanalRozetHarfi(_ ad: String) -> String {
    String(ad.trimmingCharacters(in: .whitespacesAndNewlines).prefix(1))
        .uppercased(with: Locale(identifier: "tr_TR"))
}

private struct KanalLogosu: View {
    let kanal: Kanal
    let secili: Bool
    let boyut: CGFloat
    let model: StudyoModeli?
    @Environment(\.gorselYukle) private var gorselYukle
    @Environment(\.onizlemeGorseli) private var onizleme
    @State private var yuklenen: (yol: String, resim: NSImage)?

    var body: some View {
        let yol = kanal.logo
        let istekYolu = gorselYukle && onizleme == nil ? yol : nil
        let resim = yol.flatMap { yol in
            if let onizleme { return onizleme("kanal:\(yol)", 1) }
            return yuklenen?.yol == yol ? yuklenen?.resim : nil
        }
        let ilkRenk = kanal.renkler.keys.sorted().first.flatMap { kanal.renkler[$0] }
        let renk = Tema.hexRenk(secili ? kanal.renkler["vurgu"] : nil) ?? Tema.hexRenk(ilkRenk) ?? Tema.yuzey3
        ZStack {
            renk
            if let resim {
                OyunResmiDolgusu(resim: Image(nsImage: resim)).transition(.opacity)
            } else {
                Text(verbatim: kanalRozetHarfi(kanal.ad))
                    .font(Tema.Yazi.govdeKalin).foregroundStyle(harfRengi(arkaplan: renk))
            }
        }
        .frame(width: boyut, height: boyut)
        .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
        .hareket(Tema.Hareket.kesifGecisi, deger: resim != nil, azaltincaDurgun: true)
        .accessibilityHidden(true)
        .task(id: istekYolu) {
            guard let istekYolu, let veri = await model?.kanalLogosu(yol: istekYolu),
                  !Task.isCancelled, let resim = NSImage(data: veri), resim.isValid else { return }
            yuklenen = (istekYolu, resim)
        }
    }

    private func harfRengi(arkaplan: Color) -> Color { Tema.okunurMetinRengi(arkaplan: arkaplan) }
}
