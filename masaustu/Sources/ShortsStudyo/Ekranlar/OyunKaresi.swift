import SwiftUI
import StudyoCekirdek

struct OyunKaresi: View {
    let model: StudyoModeli
    let kaynak: MedyaKaynagi?
    let oyun: Oyun?
    let kisaAd: String
    var buyuk = false

    private var harfRozeti: some View {
        Text(verbatim: AnaMetin.kutuYazisi(kisaAd))
            .font(buyuk ? Tema.Yazi.canliAd : Tema.Yazi.kutuAd).foregroundStyle(Tema.acik)
            .lineLimit(2).minimumScaleFactor(Tema.Yazi.kareEnKucukOlcek)
            .multilineTextAlignment(.center).padding(.horizontal, Tema.Bosluk.kareYatayPay)
    }

    var body: some View {
        KareKaynakli(model: model, kaynak: kaynak) { durum in
            ZStack {
                Tema.yuzey3
                switch durum {
                case .hazir(let resim):
                    OyunResmiDolgusu(resim: resim)
                    Tema.kareKarartma
                case .yukleniyor:
                    if !buyuk { harfRozeti }
                case .bos, .hata:
                    OyunKucukResimKaynakli(model: model, oyun: oyun) { resim in
                        ZStack {
                            harfRozeti.opacity(resim == nil ? 1 : 0)
                            if let resim {
                                OyunResmiDolgusu(resim: resim).transition(.opacity)
                            }
                        }
                        .hareket(Tema.Hareket.kesifGecisi, deger: resim != nil, azaltincaDurgun: true)
                    }
                }
            }
        }
        .clipped()
        .accessibilityHidden(true)
    }
}

struct OyunResmiDolgusu: View {
    let resim: Image

    var body: some View {
        GeometryReader { geometri in
            resim.resizable().scaledToFill()
                .frame(width: geometri.size.width, height: geometri.size.height)
                .clipped()
        }
        .accessibilityHidden(true)
    }
}

struct OyunCipResmi: View {
    let resim: Image

    var body: some View {
        OyunResmiDolgusu(resim: resim)
            .frame(width: Tema.Boy.cip * Tema.Boy.kesifGorselOrani, height: Tema.Boy.cip)
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
            .transition(.opacity)
    }
}

struct OyunKucukResimKaynakli<I: View>: View {
    let model: StudyoModeli
    let oyun: Oyun?
    @ViewBuilder let icerik: (Image?) -> I
    @Environment(\.gorselYukle) private var yukle
    @Environment(\.onizlemeGorseli) private var onizleme
    @State private var yuklenen: (yol: String, resim: Image)?

    var body: some View {
        let yetenek = model.yetenek(OYUN_KUCUK_RESMI_YETENEGI)
        let yol = oyunKucukResimYolu(oyun: oyun, kisaAd: oyun?.kisaAd ?? "", yetenek: yetenek)
        let istekYolu = yukle && onizleme == nil ? yol : nil
        let resim = yol.flatMap { yol -> Image? in
            if let onizleme {
                return onizleme("oyun:\(yol)", Tema.Boy.kesifGorselOrani).map { Image(nsImage: $0) }
            }
            guard yukle, let yuklenen, yuklenen.yol == yol else { return nil }
            return yuklenen.resim
        }
        icerik(resim)
            .task(id: istekYolu) {
                guard let istekYolu else { return }
                let sonuc = await model.oyunKucukResimleri.resim(yol: istekYolu, yetenek: yetenek)
                guard !Task.isCancelled else { return }
                yuklenen = sonuc.map { (istekYolu, Image(decorative: $0, scale: 1)) }
            }
    }
}
