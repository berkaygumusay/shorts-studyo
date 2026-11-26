import SwiftUI
import AppKit
import StudyoCekirdek

// MARK: Yükselti ve düğme biçimleri

/// Kart zemini: yüzey2, üstte 1 pt ışık çizgisi, çevrede %7 çizgi; gölge yok. İçerik kartın şekliyle kırpılır (kare kenardan kenara oturur).
struct YukseltiKabi: ViewModifier {
    var kose = Tema.Kose.kart
    func body(content: Content) -> some View {
        let sekil = RoundedRectangle(cornerRadius: kose)
        content
            .background(Tema.kartZemin)
            .overlay(alignment: .top) { IsikCizgisi() }
            .clipShape(sekil)
            .overlay { sekil.strokeBorder(Tema.kartCizgi, lineWidth: 1) }
    }
}

extension View {
    func yukseltiKabi(kose: CGFloat = Tema.Kose.kart) -> some View { modifier(YukseltiKabi(kose: kose)) }
}

/// Kart düğmesi: yükselti zemini; hover yüzey3, basılı daha açık, odakta ayrık halka.
struct AnaKartStili: ButtonStyle {
    var kose = Tema.Kose.kart
    func makeBody(configuration: Configuration) -> some View { Govde(icerik: configuration.label, basili: configuration.isPressed, kose: kose) }

    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let kose: CGFloat
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: kose)
            icerik
                .background(h.basili ? Tema.yuzeBasili : (h.hover ? Tema.yuzey3 : Tema.kartZemin))
                .overlay(alignment: .top) { IsikCizgisi() }
                .clipShape(sekil)
                .overlay { sekil.strokeBorder(h.hover ? Tema.cizgiHover : Tema.kartCizgi, lineWidth: 1) }
                .overlay { if h.odak { RoundedRectangle(cornerRadius: kose + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) } }
                .environment(\.satirUzerinde, h.hover)
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}

/// Kartın İÇİNDEKİ düğme bölgesi (canlı kartın üstü, sıradaki satırlar): hover yüzey3, basılı daha açık, odakta içeriden halka.
struct KartIciStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { Govde(icerik: configuration.label, basili: configuration.isPressed) }

    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            icerik
                .background(h.basili ? Tema.yuzeBasili : (h.hover ? Tema.yuzey3 : Color.clear))
                .overlay { if h.odak { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(Tema.Boy.halkaAralik) } }
                .environment(\.satirUzerinde, h.hover)
                .contentShape(Rectangle())
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}

private struct SatirUzerindeAnahtari: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var satirUzerinde: Bool {
        get { self[SatirUzerindeAnahtari.self] }
        set { self[SatirUzerindeAnahtari.self] = newValue }
    }
}

// MARK: Kare

/// Kayıt karesi: aynı oyunun en yeni bitmiş işinin kanca karesi varsa kenardan kenara, %35 karartmalı (üstünde yazı yok); yoksa
/// tipografik kutu (oyunun kısa adı). Kare yalnız var olan `MedyaKaynagi`; yüklenemez ya da çözülemezse kutuya düşer.
struct KayitKaresi: View {
    let model: StudyoModeli
    let kayit: KenarKaydi

    var body: some View {
        let ad = AnaMetin.kutuYazisi(kayit.oyunAdi ?? kayit.ad)
        KareKaynakli(model: model, kaynak: kayit.oyunKaresi) { durum in
            ZStack {
                Tema.yuzey3
                if case .hazir(let r) = durum {
                    GeometryReader { g in r.resizable().scaledToFill().frame(width: g.size.width, height: g.size.height).clipped() }
                    Tema.kareKarartma
                }
                if case .hazir = durum {} else {   // görsel varken yazı yok; yalnız görsel yokken tipografik kutu
                    Text(verbatim: ad).font(Tema.Yazi.kutuAd).foregroundStyle(Tema.acik)
                        .lineLimit(2).minimumScaleFactor(0.6).multilineTextAlignment(.center).padding(.horizontal, Tema.Bosluk.xs + 2)
                }
            }
        }
        .clipped()
        .overlay(alignment: .trailing) { Tema.kartCizgi.frame(width: 1) }
        .accessibilityHidden(true)
    }
}

/// Çözülmüş kare önbelleği: aynı görsel (kaynak) bir kez çözülür; sonuç (çözülemeyen de) görünümler arasında paylaşılır.
@MainActor
final class KareOnbellegi {
    static let ortak = KareOnbellegi()
    private final class Kutu { let g: CGImage?; init(_ g: CGImage?) { self.g = g } }
    private let depo = NSCache<NSString, Kutu>()
    init() { depo.countLimit = 64 }
    private static func anahtar(_ k: MedyaKaynagi) -> NSString {
        switch k { case .isKaydi(let a): "i:\(a)" as NSString; case .paket(let a): "p:\(a)" as NSString }
    }
    /// `nil`: henüz çözülmedi; `.some(nil)`: çözülemedi.
    func al(_ k: MedyaKaynagi) -> CGImage?? { depo.object(forKey: Self.anahtar(k)).map { $0.g } }
    func koy(_ g: CGImage?, _ k: MedyaKaynagi) { depo.setObject(Kutu(g), forKey: Self.anahtar(k)) }
    func temizle() { depo.removeAllObjects() }
}

/// Kaynaktan kare yükleyen ve durumunu içeriğe veren görünüm: görünür olunca ister, çıkınca bırakır (yükleme, aynı kareyi isteyen
/// başka görünüm kalmadıkça durmaz); kaynak değişince yeniden yükler ve `cozulemedi`yi sıfırlar; çözülmüş kare önbellekten gelir;
/// çözme görünümden çıkınca iptal edilir; çözülemeyen kare `.bos` olur (sonsuz yükleniyor yok).
struct KareKaynakli<I: View>: View {
    let model: StudyoModeli
    let kaynak: MedyaKaynagi?
    @ViewBuilder let icerik: (KareGorsel.Durum) -> I
    @Environment(\.gorselYukle) private var yukle
    @Environment(\.onizlemeGorseli) private var onizleme
    @State private var yukleyici: MedyaYukleyici?
    @State private var istenen: MedyaKaynagi?
    @State private var resim: Image?
    @State private var cozulemedi = false

    private struct GorevKimligi: Equatable { let kaynak: MedyaKaynagi?; let durum: MedyaYukleyici.Durum? }

    private var anahtar: String? {
        switch kaynak { case .isKaydi(let a)?: a; case .paket(let k)?: k; case nil: nil }
    }

    private var durum: KareGorsel.Durum {
        guard let anahtar, !cozulemedi else { return .bos }
        if let r = resim { return .hazir(r) }
        if let o = onizleme, let ns = o(anahtar, 9.0 / 16.0) { return .hazir(Image(nsImage: ns)) }
        switch yukleyici?.durum {
        case .hazir?, .yukleniyor?: return .yukleniyor
        case .hata?: return .bos   // karesi yok ya da okunamadı: boş kare, hata yüzü yok
        case .bos?, nil: return onizleme == nil && yukle ? .yukleniyor : .bos
        }
    }

    var body: some View {
        icerik(durum)
            .onAppear { iste() }
            .onDisappear { birak() }
            .onChange(of: kaynak) { _, _ in
                birak()
                resim = nil; cozulemedi = false; yukleyici = nil
                iste()
            }
            .task(id: GorevKimligi(kaynak: kaynak, durum: yukleyici?.durum)) {
                guard let kaynak, case .hazir(let veri)? = yukleyici?.durum else { return }
                if let onb = KareOnbellegi.ortak.al(kaynak) {
                    if let g = onb { resim = Image(decorative: g, scale: 1) } else { cozulemedi = true }
                    return
                }
                // Çözme görünümden çıkınca (görev iptali) iptal edilir; iptalde sonuç yazılmaz ve önbelleğe girmez.
                let cozum = Task.detached(priority: .userInitiated) { () -> CGImage? in
                    guard !Task.isCancelled else { return nil }
                    return gorselCoz(veri, enCokPiksel: 400)
                }
                let g = await withTaskCancellationHandler { await cozum.value } onCancel: { cozum.cancel() }
                guard !Task.isCancelled else { return }
                KareOnbellegi.ortak.koy(g, kaynak)
                if let g { resim = Image(decorative: g, scale: 1) } else { cozulemedi = true }
            }
    }

    private func iste() {
        guard let kaynak, onizleme == nil, yukle, istenen == nil else { return }
        istenen = kaynak
        if let onb = KareOnbellegi.ortak.al(kaynak) {   // çözülmüş kare varsa ağ ve çözme yok
            if let g = onb { resim = Image(decorative: g, scale: 1) } else { cozulemedi = true }
        }
        yukleyici = model.anaSayfa.kareIste(kaynak)
    }

    private func birak() {
        guard let k = istenen, let y = yukleyici else { return }
        model.anaSayfa.kareBirak(k, yukleyici: y)
        istenen = nil
    }
}

// MARK: Kartlar

/// Kartın eylem çağrısı: 13 semibold, 30 pt, zemin 29292C, çerçeve %24; ayrı düğme değil, kartın kendi eylemi.
private struct EylemCagrisi: View {
    let metin: String
    @Environment(\.satirUzerinde) private var uzerinde
    var body: some View {
        Text(verbatim: metin).font(Tema.Yazi.eylemCagrisi).foregroundStyle(Tema.parlak)
            .padding(.horizontal, Tema.Bosluk.m).frame(height: Tema.Boy.eylemCagrisi)
            .background(Tema.yuzeBasili, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(uzerinde ? Tema.cizgiKahramanHover : Tema.cizgiEylem, lineWidth: 1) }
            .fixedSize()
            .accessibilityHidden(true)
    }
}

/// Senden bekleyen: soldan kenara oturan kare, ad, yaş ve eylem çağrısı. Tıklayınca yalnız gider.
struct BekleyenKarti: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    var yukseklik = Tema.Boy.anaKart
    let git: (Rota) -> Void

    var body: some View {
        let eylem = AnaMetin.bekleyenEylemi(kayit), yas = AnaMetin.yas(kayit.zaman)
        Button { git(kayit.rota) } label: {
            HStack(spacing: 0) {
                KayitKaresi(model: model, kayit: kayit).frame(width: Tema.Boy.anaKutu)
                VStack(alignment: .leading, spacing: Tema.Bosluk.s - 2) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak).lineLimit(1).truncationMode(.tail)
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: Tema.Bosluk.m) {
                            EylemCagrisi(metin: eylem)
                            if let yas { Text(verbatim: yas).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).lineLimit(1) }
                        }
                        EylemCagrisi(metin: eylem)
                    }
                }
                .padding(.horizontal, Tema.Bosluk.m)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: yukseklik)
        }
        .buttonStyle(AnaKartStili()).focusEffectDisabled()
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: [kayit.ad, "senden bekliyor", yas, eylem].compactMap { $0 }.joined(separator: ", ")))
    }
}

/// Sürüyor: tek yükseltili kart. Üstte çalışan iş (176 pt: kare, ad, adım adı, sayaç, 5 pt çizgi), 1 pt ayraçtan sonra sıradakiler.
/// Çalışan yoksa yalnız sıradakiler. Keşifte ya da okunmamış ilerlemede çizgi belirsizdir; süre yazılmaz (başlangıç bilgisi yok).
struct SurenKarti: View {
    let model: StudyoModeli
    let canli: KenarKaydi?
    let ilerleme: IsIlerlemesi?
    let sirada: [KenarKaydi]
    let git: (Rota) -> Void

    var body: some View {
        VStack(spacing: 0) {
            if let c = canli { ust(c) }
            if canli != nil && !sirada.isEmpty { Tema.kartCizgi.frame(height: 1) }
            ForEach(Array(sirada.prefix(3).enumerated()), id: \.element.id) { i, k in
                if i > 0 { Tema.kartCizgi.frame(height: 1) }
                SiradaSatiri(kayit: k, git: git)
            }
            if sirada.count > 3 {
                Text(verbatim: "\(sirada.count - 3) kayıt daha sırada.").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    .padding(.horizontal, Tema.Bosluk.l).padding(.bottom, Tema.Bosluk.s)
            }
        }
        .frame(maxWidth: .infinity)
        .yukseltiKabi()
    }

    private func adimAdiGorunumu(_ c: KenarKaydi, _ ad: String) -> some View {
        HStack(spacing: Tema.Bosluk.s) {
            KayitIsaretiGorunumu(isaret: c.kayitIsareti)
            Text(verbatim: ad).font(Tema.Yazi.canliAdim).foregroundStyle(Tema.acik).lineLimit(1)
        }
    }

    private func ust(_ c: KenarKaydi) -> some View {
        let ad = AnaMetin.surenAdi(c, ilerleme: ilerleme)
        let sayac = ilerleme.map { "adım \($0.sira) / \($0.toplam)" }
        let sonra = ilerleme?.sonraki.map { adimAdi($0) }
        return Button { git(c.rota) } label: {
            HStack(spacing: 0) {
                KayitKaresi(model: model, kayit: c).frame(width: Tema.Boy.canliKare)
                VStack(alignment: .leading, spacing: 0) {
                    Text(verbatim: c.ad).font(Tema.Yazi.canliAd).foregroundStyle(Tema.parlak).lineLimit(2).truncationMode(.tail)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: Tema.Bosluk.s)
                    // Adım adı (ve veri varsa "sonra: …") ad ile alt grup arasında dikey ortalı.
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        adimAdiGorunumu(c, ad)
                        if let sonra { Text(verbatim: "sonra: \(sonra)").font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus).lineLimit(1) }
                    }
                    Spacer(minLength: Tema.Bosluk.s)
                    // Sayaç ve çizgi altta.
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        if let sayac {
                            Text(verbatim: sayac).font(Tema.Yazi.canliSayac).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                                .frame(maxWidth: .infinity, alignment: .trailing)
                        }
                        IlerlemeCizgisi(deger: ilerleme?.oran, etiket: "İlerleme", kalin: Tema.Boy.canliCubuk)
                    }
                }
                .padding(Tema.Bosluk.xl - 4)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
            .frame(height: Tema.Boy.canliKart)
        }
        .buttonStyle(KartIciStili()).focusEffectDisabled()
        .help(Text(verbatim: c.ad))
        .accessibilityLabel(Text(verbatim: [c.kayitIsareti.erisilebilirlik, c.ad, ad, sonra.map { "sonra \($0)" }, sayac].compactMap { $0 }.joined(separator: ", ")))
    }
}

/// Sıradakiler: kartın içinde kompakt tek satır.
struct SiradaSatiri: View {
    let kayit: KenarKaydi
    let git: (Rota) -> Void

    var body: some View {
        let durum = kayit.kayitIsareti == .sirada ? AnaMetin.sirada(kayit) : AnaMetin.surenAdi(kayit, ilerleme: nil)
        Button { git(kayit.rota) } label: {
            HStack(spacing: Tema.Bosluk.m) {
                KayitIsaretiGorunumu(isaret: kayit.kayitIsareti)
                Text(verbatim: kayit.ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1).truncationMode(.tail).layoutPriority(1)
                Spacer(minLength: Tema.Bosluk.m)
                Text(verbatim: durum).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1).fixedSize()
            }
            .padding(.horizontal, Tema.Bosluk.l).frame(height: Tema.Boy.sSatir)
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(KartIciStili()).focusEffectDisabled()
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: "\(kayit.kayitIsareti.erisilebilirlik), \(kayit.ad), \(durum)"))
    }
}

/// Tamamlanmayan: kart; hata kırmızı işaretli (kırmızı yalnız hata).
struct TamamlanmayanKarti: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    var yukseklik = Tema.Boy.anaKart
    let git: (Rota) -> Void

    var body: some View {
        let durum = AnaMetin.tamamlanmayan(kayit), yas = AnaMetin.yas(kayit.zaman)
        Button { git(kayit.rota) } label: {
            HStack(spacing: 0) {
                KayitKaresi(model: model, kayit: kayit).frame(width: Tema.Boy.anaKutu)
                VStack(alignment: .leading, spacing: Tema.Bosluk.s - 2) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak).lineLimit(2).truncationMode(.tail)
                    HStack(spacing: Tema.Bosluk.s - 2) {
                        KayitIsaretiGorunumu(isaret: kayit.kayitIsareti)
                        Text(verbatim: durum).font(Tema.Yazi.ikincil).foregroundStyle(kayit.kayitIsareti == .hata ? Tema.hataMetin : Tema.ortaGumus).lineLimit(1)
                        if let yas { Text(verbatim: yas).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).lineLimit(1) }
                    }
                }
                .padding(.horizontal, Tema.Bosluk.m)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: yukseklik)
        }
        .buttonStyle(AnaKartStili()).focusEffectDisabled()
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: [kayit.kayitIsareti.erisilebilirlik, kayit.ad, durum, yas].compactMap { $0 }.joined(separator: ", ")))
    }
}

// MARK: Son videolar rafı

/// Afiş düğmesi: basılı hâlde kısılır, odakta ayrık halka.
private struct AfisStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { Govde(icerik: configuration.label, basili: configuration.isPressed) }
    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        var body: some View {
            let h = EtkilesimHali(hover: false, basili: basili, odak: odakta, zorla: zorla)
            icerik
                .opacity(h.basili ? 0.72 : 1)
                .overlay { if h.odak { RoundedRectangle(cornerRadius: Tema.Kose.kare + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) } }
                .hareket(deger: h)
        }
    }
}

/// 9:16 afiş; üstüne gelince oynat simgesi, altında ad (2 satıra dek) ve tarih. Tıklayınca videoya gider (oynatmaz, hiçbir şey başlatmaz).
struct VideoAfisi: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    let en: CGFloat
    /// Afiş yüksekliği (kısa ekranda 9:16'dan hafif kırpılır).
    let yukseklik: CGFloat
    let git: (Rota) -> Void
    @State private var uzerinde = false
    @Environment(\.zorlaHal) private var zorla

    var body: some View {
        let hover = uzerinde || zorla == .hover
        let tarih = kayit.zaman.map { AnaMetin.tarih($0, yilli: !Calendar.current.isDate($0, equalTo: Date(), toGranularity: .year)) } ?? kayit.durum
        Button { git(kayit.rota) } label: {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s - 2) {
                AnaKare(model: model, kaynak: kayit.kare, etiket: kayit.ad, oran: en / yukseklik)
                    .overlay {
                        ZStack {
                            Tema.playheadPay.opacity(hover ? 0.7 : 0)
                            Image(systemName: "play.fill").font(Tema.Yazi.oynat).foregroundStyle(Tema.siyahMetin)
                                .frame(width: Tema.Boy.oynatDaire, height: Tema.Boy.oynatDaire).background(Tema.parlak, in: Circle())
                                .opacity(hover ? 1 : 0).scaleEffect(hover ? 1 : 0.9)
                        }
                        .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
                        .allowsHitTesting(false)
                    }
                VStack(alignment: .leading, spacing: 0) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.parlak).lineLimit(2).truncationMode(.tail)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(verbatim: tarih).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                }
            }
            .frame(width: en, alignment: .topLeading)
            .contentShape(Rectangle())
        }
        .buttonStyle(AfisStili()).focusEffectDisabled()
        .onHover { uzerinde = $0 }
        .hareket(deger: hover)
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: "\(kayit.ad), \(tarih), videoyu aç"))
    }
}

/// 9:16 afiş karesi.
struct AnaKare: View {
    let model: StudyoModeli
    let kaynak: MedyaKaynagi?
    let etiket: String
    var oran: CGFloat = Tema.Boy.afisOrani

    var body: some View {
        KareKaynakli(model: model, kaynak: kaynak) { durum in
            KareGorsel(oran: .ozel(oran), durum: durum, etiket: etiket)
        }
    }
}
