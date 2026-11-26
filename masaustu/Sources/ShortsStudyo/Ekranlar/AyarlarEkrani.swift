import SwiftUI
import StudyoCekirdek

struct AyarlarEkrani: View {
    @Bindable var ayarlar: AyarlarModeli
    let ajanModelleri: AjanModelleriModeli?
    var bakim: YetenekliOkuma<BakimOzeti>? = nil

    var body: some View {
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                AyarlarKarti(baslik: "Sunucu") {
                    portSatiri
                    if let hata = ayarlar.portHatasi { UyariSatiri(metin: hata) }
                    Text(verbatim: AyarlarModeli.NOT)
                        .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                }
                if let ajanModelleri { AjanModelleriBolumu(model: ajanModelleri) }
                if let bakim { BakimBolumu(okuma: bakim) }
            }
            .padding(Tema.Bosluk.xl)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background(Tema.tuval)
        .tint(Tema.acik)
        .preferredColorScheme(.dark)
        .frame(width: Tema.Boy.ayarlarEn)
        .frame(minHeight: Tema.Boy.ayarlarEnAzBoy, idealHeight: Tema.Boy.ayarlarIdealBoy, maxHeight: Tema.Boy.ayarlarEnCokBoy)
    }

    private var portSatiri: some View {
        let alan = ayarlar.portAlani
        return HStack(spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: "Port").font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                if let ortam = alan.ortamdan {
                    Text(verbatim: "ortamdan: \(ortam)").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                }
            }
            Spacer(minLength: Tema.Bosluk.m)
            TextField("", text: $ayarlar.port).alan().frame(width: Tema.Boy.ayarlarPortEn)
                .accessibilityLabel(Text(verbatim: "Port"))
                .disabled(alan.saltOkunur)
                .opacity(alan.saltOkunur ? 0.55 : 1)
        }
    }
}

struct AyarlarKarti<Icerik: View>: View {
    let baslik: String
    @ViewBuilder let icerik: Icerik

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            Text(verbatim: baslik).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            icerik
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Tema.Bosluk.l)
        .yukseltiKabi()
    }
}

private struct BakimBolumu: View {
    let okuma: YetenekliOkuma<BakimOzeti>

    private let tonlar = [Tema.parlak, Tema.acik, Tema.ortaGumus, Tema.solukGumus, Tema.yuzey3]

    var body: some View {
        switch okuma.durum {
        case .gizli:
            EmptyView()
        case .yukleniyor:
            AyarlarKarti(baslik: "Bakım") { YukleniyorDurumu(satir: 2) }
        case .hata(let hata):
            AyarlarKarti(baslik: "Bakım") {
                HataKutusu(ileti: hata)
                Button("Yeniden oku") { okuma.yenile() }.dugme(.ikincil, .kucuk)
            }
        case .hazir(let ozet):
            AyarlarKarti(baslik: "Bakım") {
                HStack(alignment: .top, spacing: Tema.Bosluk.l) {
                    if let diskBos = ozet.diskBos {
                        olcu("Diskte boş", bayt: diskBos, ton: Tema.parlak)
                    } else {
                        Text(verbatim: "Diskte boş: bilinmiyor")
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    olcu("Uygulamanın kullandığı", bayt: ozet.toplam, ton: Tema.acik)
                }
                if ozet.eksik {
                    Text(verbatim: "Ölçüm kısmi.").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                }
                if ozet.toplam > 0 { dagilimCubugu(ozet.kalemler) }
                if !ozet.kalemler.isEmpty {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                        ForEach(Array(ozet.kalemler.enumerated()), id: \.element.anahtar) { sira, kalem in
                            kalemSatiri(kalem, ton: tonlar[sira % tonlar.count])
                        }
                    }
                }
                if !ozet.isler.isEmpty {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                        Text(verbatim: "İşler").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(ozet.isler, id: \.ad) { isKaydi in isSatiri(isKaydi) }
                    }
                }
                Button("Yenile") { okuma.yenile() }.dugme(.sessiz, .kucuk)
            }
        }
    }

    private func olcu(_ etiket: String, bayt: Int64, ton: Color) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: etiket).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            Text(verbatim: boyutBicimi(bayt)).font(Tema.Yazi.canliAd).foregroundStyle(ton).monospacedDigit()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func dagilimCubugu(_ kalemler: [BakimKalemi]) -> some View {
        let parcalar = kalemler.enumerated().filter { $0.element.boyut > 0 }
        let toplam = parcalar.reduce(CGFloat.zero) { $0 + CGFloat($1.element.boyut) }
        if toplam > 0 {
            GeometryReader { geometri in
                let aralik = Tema.Boy.bakimCubukAralik
                let genislik = max(0, geometri.size.width - CGFloat(parcalar.count - 1) * aralik)
                HStack(spacing: aralik) {
                    ForEach(parcalar, id: \.element.anahtar) { sira, kalem in
                        tonlar[sira % tonlar.count]
                            .frame(width: genislik * (CGFloat(kalem.boyut) / toplam))
                    }
                }
                .background(Tema.tuval)
            }
            .frame(height: Tema.Boy.bakimCubuk)
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.bakimCubuk))
            .accessibilityHidden(true)
        }
    }

    private func kalemSatiri(_ kalem: BakimKalemi, ton: Color) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
            Rectangle().fill(ton).frame(width: Tema.Boy.bakimIsaret, height: Tema.Boy.bakimIsaret)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: kalem.ad).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                Text(verbatim: kalem.aciklama).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                if kalem.silinebilir { Rozet(metin: "Güvenle silinebilir", tur: .notr) }
            }
            Spacer(minLength: Tema.Bosluk.s)
            dosyaBoyutu(kalem.boyut, ayrinti: "\(kalem.adet) öğe")
        }
    }

    private func isSatiri(_ isKaydi: BakimIsi) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: isKaydi.ad).font(Tema.Yazi.govde).foregroundStyle(Tema.acik).lineLimit(1)
                Text(verbatim: isKaydi.durum ?? "durum bilinmiyor")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
            Spacer(minLength: Tema.Bosluk.s)
            dosyaBoyutu(isKaydi.boyut, ayrinti: isKaydi.kaynakBoyut > 0 ? "kaynak \(boyutBicimi(isKaydi.kaynakBoyut))" : nil)
        }
    }

    private func dosyaBoyutu(_ bayt: Int64, ayrinti: String?) -> some View {
        VStack(alignment: .trailing, spacing: Tema.Bosluk.xs) {
            Text(verbatim: boyutBicimi(bayt)).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
            if let ayrinti { Text(verbatim: ayrinti).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus) }
        }
        .monospacedDigit()
        .fixedSize(horizontal: true, vertical: false)
    }
}

/// `Settings` sahnesinin içeriği: uygulama düzeyindeki modelleri okur.
struct AyarlarSahnesi: View {
    let uygulama: UygulamaModeli
    @State private var bakim: YetenekliOkuma<BakimOzeti>?

    private struct BakimOkumaKimligi: Equatable {
        let model: ObjectIdentifier
        let yetenekli: Bool
    }

    var body: some View {
        let model = uygulama.acilis.model
        let kimlik = model.map { BakimOkumaKimligi(model: ObjectIdentifier($0), yetenekli: $0.yetenek("bakim")) }
        AyarlarEkrani(ayarlar: uygulama.ayarlar, ajanModelleri: uygulama.acilis.ajanModelleri,
                      bakim: kimlik?.yetenekli == true ? bakim : nil)
            .task(id: uygulama.acilis.ajanModelleri.map { ObjectIdentifier($0) }) {
                await uygulama.acilis.ajanModelleri?.yukle()
            }
            .task(id: kimlik) {
                guard !Task.isCancelled else { return }
                bakim?.durdur()
                bakim = model?.bakimOkuma()
                bakim?.baslat()
            }
            .onDisappear { bakim?.durdur() }
    }
}
