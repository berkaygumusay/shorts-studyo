import SwiftUI
import AppKit
import StudyoCekirdek

struct AyarlarEkrani: View {
    @Bindable var ayarlar: AyarlarModeli
    let ajanModelleri: AjanModelleriModeli?
    var bakim: BakimOturumu? = nil
    var onizlemeBakimSecimi: String? = nil
    @State private var cubukEni: CGFloat = AyarlarEkrani.tercihEdilenCubukEni

    private static var tercihEdilenCubukEni: CGFloat {
        NSScroller.preferredScrollerStyle == .legacy
            ? NSScroller.scrollerWidth(for: .regular, scrollerStyle: .legacy)
            : 0
    }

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
                if let bakim {
                    BakimBolumu(oturum: bakim, secilen: onizlemeBakimSecimi)
                        .id(ObjectIdentifier(bakim))
                }
            }
            .padding(.leading, Tema.Bosluk.xl)
            .padding(.trailing, max(Tema.Bosluk.s, Tema.Bosluk.xl - cubukEni))
            .padding(.vertical, Tema.Bosluk.xl)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .onReceive(NotificationCenter.default.publisher(for: NSScroller.preferredScrollerStyleDidChangeNotification)) { _ in
            cubukEni = Self.tercihEdilenCubukEni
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
                Text(verbatim: "Port").font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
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
            Text(verbatim: baslik).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            icerik
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Tema.Bosluk.l)
        .yukseltiKabi()
    }
}

private struct BakimBolumu: View {
    let oturum: BakimOturumu
    @State private var secilen: String?

    init(oturum: BakimOturumu, secilen: String?) {
        self.oturum = oturum
        _secilen = State(initialValue: secilen)
    }

    private var okuma: YetenekliOkuma<BakimOzeti> { oturum.okuma }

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
                            if oturum.temizlemeVar, kalem.temizlenebilir, secilen == kalem.anahtar {
                                temizlemeOnayi(kalem, isler: ozet.isler)
                            }
                        }
                    }
                }
                if let hata = oturum.hata { HataKutusu(ileti: hata) }
                if oturum.kabulEdildi {
                    Text(verbatim: "Temizlik sıraya alındı.").font(Tema.Yazi.kucuk).foregroundStyle(Tema.acik)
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
            Text(verbatim: boyutBicimi(bayt)).font(Tema.Yazi.ayarSayi).foregroundStyle(ton)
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
                Text(verbatim: kalem.ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                Text(verbatim: kalem.aciklama).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                if kalem.silinebilir { Rozet(metin: "Güvenle silinebilir", tur: .notr) }
            }
            Spacer(minLength: Tema.Bosluk.s)
            dosyaBoyutu(kalem.boyut, ayrinti: "\(kalem.adet) öğe")
            if oturum.temizlemeVar, kalem.temizlenebilir {
                Button("Temizle") { secilen = kalem.anahtar }
                    .dugme(.tehlike, .kucuk)
                    .disabled(oturum.bekliyor || secilen == kalem.anahtar)
            }
        }
    }

    private func temizlemeOnayi(_ kalem: BakimKalemi, isler: [BakimIsi]) -> some View {
        let anahtar = kalem.anahtar
        let kaynaklar = anahtar == "kaynaklar"
        let dizin = kaynaklar ? "kaynak" : "ara"
        let bitmisIsler = isler.filter { $0.durum == "bitti" }
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text(verbatim: "Silinecek: \(kalem.ad)")
                .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                .accessibilityAddTraits(.isHeader)
            ForEach(bitmisIsler, id: \.ad) { isKaydi in
                HStack(spacing: Tema.Bosluk.s) {
                    Text(verbatim: "isler/\(isKaydi.ad)/\(dizin)/").font(Tema.gunlukKucuk)
                    if kaynaklar {
                        Text(verbatim: boyutBicimi(isKaydi.kaynakBoyut)).font(Tema.Yazi.kucuk).monospacedDigit()
                    }
                }
                .foregroundStyle(Tema.solukGumus)
            }
            Text(verbatim: "En çok \(boyutBicimi(kalem.boyut)) silinir. Süren ya da sırada koşusu olan işler atlanır.")
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            if kaynaklar {
                UyariSatiri(metin: "Bu işlerde tek çekim yeniden üretme ve kanca varyantı artık yapılamaz.")
            }
            HStack(spacing: Tema.Bosluk.s) {
                Button("Kalıcı olarak sil") {
                    oturum.temizle(anahtarlar: [anahtar], isler: bitmisIsler.map(\.ad))
                    secilen = nil
                }
                .dugme(.tehlike, .kucuk)
                .disabled(oturum.bekliyor || bitmisIsler.isEmpty)
                Button("Vazgeç") { secilen = nil }.dugme(.sessiz, .kucuk)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Tema.Bosluk.m)
        .yukseltiKabi()
    }

    private func isSatiri(_ isKaydi: BakimIsi) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: isKaydi.ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1)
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
    @State private var bakim: BakimOturumu?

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
                bakim = model?.bakimOturumu()
                bakim?.okuma.baslat()
            }
            .onDisappear { bakim?.durdur() }
    }
}
