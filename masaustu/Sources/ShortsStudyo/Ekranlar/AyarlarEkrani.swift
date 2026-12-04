import SwiftUI
import AppKit
import StudyoCekirdek

enum AyarlarSekmesi: CaseIterable, Hashable, Sendable {
    case genel, ajan, bakim, youtube, sirlar

    var baslik: String {
        switch self {
        case .genel: return "Genel"
        case .ajan: return "Ajan"
        case .bakim: return "Bakım"
        case .youtube: return "YouTube"
        case .sirlar: return "Sırlar"
        }
    }

    var simge: String {
        switch self {
        case .genel: return "gearshape"
        case .ajan: return "sparkles"
        case .bakim: return "externaldrive"
        case .youtube: return "play.rectangle"
        case .sirlar: return "key"
        }
    }
}

struct AyarlarOnizlemeBaslangici: Sendable {
    let sekme: AyarlarSekmesi
    var gelismisAcik = false
    var bakimSecimi: String?
    var youtubeKurulumuAcik = false
}

struct AyarlarEkrani: View {
    let ayarlar: AyarlarModeli
    let ajanModelleri: AjanModelleriModeli?
    let uretim: AyarlarB6Oturumu?
    let bakim: BakimOturumu?
    var youtube: YoutubeAyarOturumu? = nil
    var youtubeIstegi: Binding<Bool> = .constant(false)
    var onizleme: AyarlarOnizlemeBaslangici? = nil
    var sirGecisi: SirGecisiOturumu? = nil
    var sirlarIstegi: Binding<Bool> = .constant(false)
    @State private var secim: AyarlarSekmesi = .genel

    private var gorunenAjan: AjanModelleriModeli? {
        guard let ajanModelleri, ajanModelleri.gorunum != .gizli else { return nil }
        return ajanModelleri
    }

    private var sekmeler: [AyarlarSekmesi] {
        AyarlarSekmesi.allCases.filter {
            switch $0 {
            case .genel, .sirlar: return true
            case .ajan: return gorunenAjan != nil
            case .bakim: return bakim != nil
            case .youtube: return youtube != nil
            }
        }
    }

    var body: some View {
        Group {
            if let onizleme {
                VStack(spacing: .zero) {
                    AyarlarSekmeCubugu(sekmeler: sekmeler, secim: onizleme.sekme)
                    switch onizleme.sekme {
                    case .genel: genel
                    case .ajan: if let ajan = gorunenAjan { ajanSayfasi(ajan) }
                    case .bakim: if let bakim { bakimSayfasi(bakim) }
                    case .youtube: if let youtube { youtubeSayfasi(youtube) }
                    case .sirlar: sirlar
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            } else {
                TabView(selection: $secim) {
                    genel
                        .tabItem { Label("Genel", systemImage: "gearshape") }
                        .tag(AyarlarSekmesi.genel)
                    if let ajan = gorunenAjan {
                        ajanSayfasi(ajan)
                            .tabItem { Label("Ajan", systemImage: "sparkles") }
                            .tag(AyarlarSekmesi.ajan)
                    }
                    if let bakim {
                        bakimSayfasi(bakim)
                            .tabItem { Label("Bakım", systemImage: "externaldrive") }
                            .tag(AyarlarSekmesi.bakim)
                    }
                    if let youtube {
                        Group {
                            if secim == .youtube { youtubeSayfasi(youtube) }
                            else { Color.clear }
                        }
                        .tabItem { Label("YouTube", systemImage: "play.rectangle") }
                        .tag(AyarlarSekmesi.youtube)
                    }
                    sirlar
                        .tabItem { Label { Text(verbatim: "Sırlar") } icon: { Image(systemName: "key") } }
                        .tag(AyarlarSekmesi.sirlar)
                }
                .onChange(of: youtubeIstegi.wrappedValue && youtube != nil, initial: true) { _, istendi in
                    if istendi {
                        secim = .youtube
                        youtubeIstegi.wrappedValue = false
                    }
                }
                .onChange(of: sirlarIstegi.wrappedValue, initial: true) { _, istendi in
                    if istendi {
                        secim = .sirlar
                        sirlarIstegi.wrappedValue = false
                    }
                }
                .onChange(of: sekmeler) { _, yeni in
                    if !yeni.contains(secim) { secim = .genel }
                }
                .background(AyarlarPencereBasligi(baslik: secim.baslik).allowsHitTesting(false))
                .frame(width: Tema.Boy.ayarlarEn)
            }
        }
        .font(Tema.Yazi.ikincil)
        .background(Tema.tuval)
        .tint(Tema.acik)
        .preferredColorScheme(.dark)
    }

    private var genel: some View {
        AyarlarGenelSayfasi(ayarlar: ayarlar, oturum: uretim, gelismisAcik: onizleme?.gelismisAcik ?? false)
    }

    private var sirlar: some View {
        SirlarAyari(oturum: sirGecisi, onizleme: onizleme != nil)
    }

    private func ajanSayfasi(_ model: AjanModelleriModeli) -> some View {
        AjanModelleriBolumu(model: model)
            .padding(Tema.Bosluk.xl)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func youtubeSayfasi(_ oturum: YoutubeAyarOturumu) -> some View {
        YoutubeAyarSayfasi(oturum: oturum, kurulumAcik: onizleme?.youtubeKurulumuAcik ?? false)
            .id(ObjectIdentifier(oturum))
    }

    private func bakimSayfasi(_ oturum: BakimOturumu) -> some View {
        AyarlarBakimSayfasi(oturum: oturum, secilen: onizleme?.bakimSecimi)
            .id(ObjectIdentifier(oturum))
    }
}

private struct AyarlarGenelSayfasi: View {
    @Bindable var ayarlar: AyarlarModeli
    let oturum: AyarlarB6Oturumu?
    @State private var gelismisAcik: Bool
    @FocusState private var portOdakli: Bool

    init(ayarlar: AyarlarModeli, oturum: AyarlarB6Oturumu?, gelismisAcik: Bool) {
        self.ayarlar = ayarlar
        self.oturum = oturum
        _gelismisAcik = State(initialValue: gelismisAcik)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            if let oturum, oturum.oncelikVar || oturum.uretimVar || oturum.paralelUretimVar {
                AyarlarKarti(baslik: "Üretim") {
                    if oturum.oncelikVar { oncelikSatiri(oturum) }
                    if oturum.uretimVar { uretimSatiri(oturum) }
                    if oturum.paralelUretimVar { paralelUretimSatiri(oturum) }
                    if (oturum.uretimVar || oturum.paralelUretimVar),
                       let hata = kayitHatasi(oturum.uretimKaydi, kilitli: oturum.kilitli) {
                        UyariSatiri(metin: hata)
                    }
                    if oturum.kilitli { UyariSatiri(metin: "Sunucu kilitli.") }
                }
            }
            gelismis
        }
        .padding(Tema.Bosluk.xl)
        .fixedSize(horizontal: false, vertical: true)
        .defaultFocus($portOdakli, false)
        .onAppear { portOdakli = false }
        .onDisappear { portOdakli = false }
    }

    private func oncelikSatiri(_ oturum: AyarlarB6Oturumu) -> some View {
        AyarlarSatiri(etiket: "Sessiz kip") {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                switch oturum.oncelik.durum {
                case .hazir(let durum):
                    if let sessiz = durum.sessiz {
                        Toggle("Sessiz kip", isOn: Binding(
                            get: { sessiz },
                            set: { oturum.oncelikAyarla(kip: $0 ? "sessiz" : "normal") }))
                            .labelsHidden()
                            .toggleStyle(.switch)
                            .disabled(oturum.kilitli || oturum.bekliyor)
                    } else {
                        bilgi("bilinmiyor")
                    }
                    bilgi(durum.aciklama)
                    if let hata = kayitHatasi(oturum.oncelikKaydi, kilitli: oturum.kilitli) {
                        UyariSatiri(metin: hata)
                    }
                case .yukleniyor: bilgi("Yükleniyor…")
                case .hata(let hata): okumaHatasi(hata) { oturum.oncelik.yenile() }
                case .gizli: okumaHatasi("Sessiz kip okunamadı.") { oturum.oncelik.yenile() }
                }
            }
        }
    }

    private func uretimSatiri(_ oturum: AyarlarB6Oturumu) -> some View {
        AyarlarSatiri(etiket: "Aynı konudan video") {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                switch oturum.uretim.durum {
                case .hazir(let ayar):
                    if (1...3).contains(ayar.ayniKonuEnCok) {
                        Picker("Aynı konudan video", selection: Binding(
                            get: { ayar.ayniKonuEnCok },
                            set: { oturum.uretimAyarla(ayniKonuEnCok: $0) })) {
                            Text(verbatim: "1 (kapalı)").tag(1)
                            Text(verbatim: "2").tag(2)
                            Text(verbatim: "3").tag(3)
                        }
                        .labelsHidden()
                        .pickerStyle(.segmented)
                        .frame(width: Tema.Boy.ayarlarSeciciEn)
                        .disabled(oturum.kilitli || oturum.bekliyor)
                    } else {
                        bilgi("bilinmiyor")
                    }
                case .yukleniyor: bilgi("Yükleniyor…")
                case .hata(let hata): okumaHatasi(hata) { oturum.uretim.yenile() }
                case .gizli: okumaHatasi("Aynı konudan video ayarı okunamadı.") { oturum.uretim.yenile() }
                }
                bilgi("Aynı konudan farklı açılarla birden çok video; yalnız birini yükle.")
            }
        }
    }

    private func paralelUretimSatiri(_ oturum: AyarlarB6Oturumu) -> some View {
        AyarlarSatiri(etiket: "Paralel üretim") {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                switch oturum.uretim.durum {
                case .yukleniyor: bilgi("Yükleniyor…")
                case .hata(let hata):
                    bilgi("bilinmiyor")
                    okumaHatasi(hata) { oturum.uretim.yenile() }
                case .gizli:
                    bilgi("bilinmiyor")
                    okumaHatasi("Paralel üretim ayarı okunamadı.") { oturum.uretim.yenile() }
                case .hazir(let ayar):
                    if let paralel = ayar.paralel {
                        Toggle("Paralel üretim", isOn: Binding(
                            get: { paralel },
                            set: { oturum.uretimAyarla(paralel: $0) }))
                            .labelsHidden()
                            .toggleStyle(.switch)
                            .disabled(oturum.kilitli || oturum.bekliyor)
                    } else {
                        bilgi("bilinmiyor")
                    }
                }
                bilgi("Bir video ajanı beklerken öteki videonun indirmesi ya da render'ı ilerler; konu ve metin onayları aynen sürer.")
            }
        }
    }

    private var gelismis: some View {
        DisclosureGroup(isExpanded: $gelismisAcik) {
            let alan = ayarlar.portAlani
            AyarlarSatiri(etiket: "Port") {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    TextField("", text: $ayarlar.port)
                        .modifier(AlanBicimi(odak: $portOdakli))
                        .frame(width: Tema.Boy.ayarlarPortEn)
                        .accessibilityLabel(Text(verbatim: "Port"))
                        .disabled(alan.saltOkunur)
                    if let ortam = alan.ortamdan { bilgi("ortamdan: \(ortam)") }
                    if let hata = ayarlar.portHatasi { UyariSatiri(metin: hata) }
                    bilgi(AyarlarModeli.NOT)
                }
            }
            .padding(.top, Tema.Bosluk.s)
        } label: {
            Text(verbatim: "Gelişmiş").font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
        }
        .disclosureGroupStyle(TemaAcilirStili())
        .padding(Tema.Bosluk.l)
        .yukseltiKabi()
    }

    private func bilgi(_ metin: String) -> some View {
        Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
    }

    @ViewBuilder
    private func okumaHatasi(_ ileti: String, yenidenOku: @escaping () -> Void) -> some View {
        UyariSatiri(metin: ileti)
        Button("Yeniden oku", action: yenidenOku).dugme(.ikincil, .kucuk)
    }

    private func kayitHatasi(_ istek: TekIstek, kilitli: Bool) -> String? {
        if istek.hataDurumu == 423 {
            return kilitli ? nil : "Sunucu kilitli. Ayar değiştirilemedi."
        }
        return istek.hata
    }
}

private struct AyarlarSatiri<Icerik: View>: View {
    let etiket: String
    @ViewBuilder let icerik: Icerik

    var body: some View {
        HStack(alignment: .top, spacing: Tema.Bosluk.m) {
            Text(verbatim: etiket).font(Tema.Yazi.ikincil).foregroundStyle(Tema.parlak)
                .frame(width: Tema.Boy.ayarlarEtiketEn, alignment: .trailing)
                .padding(.top, Tema.Bosluk.xs)
            icerik.frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private struct AyarlarBakimSayfasi: View {
    let oturum: BakimOturumu
    let secilen: String?
    @State private var cubukEni: CGFloat = AyarlarBakimSayfasi.tercihEdilenCubukEni
    @State private var icerikBoyu = Tema.Boy.ayarlarBakimEnCokBoy

    private static var tercihEdilenCubukEni: CGFloat {
        NSScroller.preferredScrollerStyle == .legacy
            ? NSScroller.scrollerWidth(for: .regular, scrollerStyle: .legacy)
            : 0
    }

    var body: some View {
        let boy = min(icerikBoyu, Tema.Boy.ayarlarBakimEnCokBoy)
        KaydirmaAlani {
            BakimBolumu(oturum: oturum, secilen: secilen)
                .padding(.leading, Tema.Bosluk.xl)
                .padding(.trailing, max(Tema.Bosluk.s, Tema.Bosluk.xl - cubukEni))
                .padding(.vertical, Tema.Bosluk.xl)
                .frame(maxWidth: .infinity, alignment: .leading)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { icerikBoyu = $0 }
        }
        .frame(minHeight: .zero, idealHeight: boy, maxHeight: boy)
        .onReceive(NotificationCenter.default.publisher(for: NSScroller.preferredScrollerStyleDidChangeNotification)) { _ in
            cubukEni = Self.tercihEdilenCubukEni
        }
    }
}

private struct AyarlarPencereBasligi: NSViewRepresentable {
    let baslik: String

    func makeNSView(context: Context) -> BaslikGorunumu { BaslikGorunumu() }
    func updateNSView(_ gorunum: BaslikGorunumu, context: Context) { gorunum.baslik = baslik }

    final class BaslikGorunumu: NSView {
        var baslik = "" {
            didSet { if baslik != oldValue { uygula() } }
        }

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            uygula()
        }

        private func uygula() {
            guard let pencere = window, !baslik.isEmpty else { return }
            pencere.title = baslik
            // Settings araç çubuğu güncellemeyi aynı döngüde yeniden yazabilir.
            DispatchQueue.main.async { [weak self, weak pencere] in
                guard let self, let pencere, window === pencere, pencere.title != baslik else { return }
                pencere.title = baslik
            }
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
                    Text(verbatim: "\(EEL_IS_KOKU)/\(isKaydi.ad)/\(dizin)/").font(Tema.gunlukKucuk)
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
    @State private var bakim: (kimlik: BakimOkumaKimligi, oturum: BakimOturumu)?
    @State private var uretim: (model: ObjectIdentifier, oturum: AyarlarB6Oturumu)?
    @State private var youtube: (model: ObjectIdentifier, oturum: YoutubeAyarOturumu)?

    private struct BakimOkumaKimligi: Equatable {
        let model: ObjectIdentifier
        let yetenekli: Bool
        let kanalNesli: Int
    }

    private struct UretimOkumaKimligi: Equatable {
        let model: ObjectIdentifier
        let oncelikVar: Bool
        let uretimVar: Bool
        let paralelVar: Bool
    }

    var body: some View {
        let model = uygulama.acilis.model
        let youtubeKimligi = model.flatMap { $0.yetenek("uygulamadan_yukle") ? ObjectIdentifier($0) : nil }
        let youtubeIstegi = Binding(get: { model?.youtubeAyarlariIstendi == true },
                                    set: { model?.youtubeAyarlariIstendi = $0 })
        let sirlarIstegi = Binding(get: { uygulama.sirlarIstendi }, set: { uygulama.sirlarIstendi = $0 })
        let bakimKimligi = model.map {
            BakimOkumaKimligi(model: ObjectIdentifier($0), yetenekli: $0.kanalHazir && $0.yetenek("bakim"), kanalNesli: $0.kanalNesli)
        }
        let uretimKimligi = model.map {
            UretimOkumaKimligi(model: ObjectIdentifier($0), oncelikVar: $0.yetenek("oncelik"),
                              uretimVar: $0.yetenek("ayni_konu_coklu"), paralelVar: $0.yetenek("paralel_uretim"))
        }
        AyarlarEkrani(ayarlar: uygulama.ayarlar, ajanModelleri: uygulama.acilis.ajanModelleri,
                      uretim: uretim?.model == uretimKimligi?.model ? uretim?.oturum : nil,
                      bakim: bakim?.kimlik == bakimKimligi ? bakim?.oturum : nil,
                      youtube: youtube?.model == youtubeKimligi ? youtube?.oturum : nil,
                      youtubeIstegi: youtubeIstegi, sirGecisi: uygulama.sirGecisi, sirlarIstegi: sirlarIstegi)
            .task(id: uygulama.acilis.ajanModelleri.map { ObjectIdentifier($0) }) {
                await uygulama.acilis.ajanModelleri?.yukle()
            }
            .task(id: bakimKimligi) {
                guard !Task.isCancelled else { return }
                bakim?.oturum.durdur()
                bakim = nil
                if let model, let bakimKimligi, bakimKimligi.yetenekli {
                    let oturum = model.bakimOturumu()
                    oturum.okuma.baslat()
                    bakim = (bakimKimligi, oturum)
                }
            }
            .task(id: youtubeKimligi) {
                guard !Task.isCancelled else { return }
                youtube?.oturum.durdur()
                youtube = nil
                if let model, let youtubeKimligi {
                    youtube = (youtubeKimligi, model.youtubeAyarOturumu())
                }
            }
            .task(id: uretimKimligi) {
                guard !Task.isCancelled else { return }
                if uretim?.model != uretimKimligi?.model {
                    uretim?.oturum.durdur()
                    uretim = model.map { (ObjectIdentifier($0), $0.ayarlarB6Oturumu()) }
                }
                uretim?.oturum.baslat()
            }
            .onDisappear {
                uretim?.oturum.durdur()
                bakim?.oturum.durdur()
                youtube?.oturum.durdur()
            }
    }
}
