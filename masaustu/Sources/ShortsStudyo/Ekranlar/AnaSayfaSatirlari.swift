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
        let ad = kayit.oyunAdi ?? kayit.ad
        OyunKaresi(model: model, kaynak: kayit.oyunKaresi, kisaAd: ad)
            .overlay(alignment: .trailing) { Tema.kartCizgi.frame(width: Tema.Boy.inceCizgi) }
    }
}

/// Oyun görsellerinde ortak kanca karesi ve kısa ad yer tutucusu.
struct OyunKaresi: View {
    let model: StudyoModeli
    let kaynak: MedyaKaynagi?
    let kisaAd: String
    var buyuk = false

    var body: some View {
        KareKaynakli(model: model, kaynak: kaynak) { durum in
            ZStack {
                Tema.yuzey3
                switch durum {
                case .hazir(let r):
                    GeometryReader { g in r.resizable().scaledToFill().frame(width: g.size.width, height: g.size.height).clipped() }
                    Tema.kareKarartma
                case .yukleniyor where buyuk:
                    EmptyView()
                default:
                    Text(verbatim: AnaMetin.kutuYazisi(kisaAd))
                        .font(buyuk ? Tema.Yazi.canliAd : Tema.Yazi.kutuAd).foregroundStyle(Tema.acik)
                        .lineLimit(2).minimumScaleFactor(Tema.Yazi.kareEnKucukOlcek)
                        .multilineTextAlignment(.center).padding(.horizontal, Tema.Bosluk.kareYatayPay)
                }
            }
        }
        .clipped()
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
                            if let yas { Text(verbatim: yas).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1) }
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

/// Sürüyor: üstte canlı iş, ardından kuyruktaki kayıtlar.
struct SurenKarti: View {
    let model: StudyoModeli
    let kuyruk: KuyrukOturumu
    let canli: KenarKaydi?
    let ilerleme: IsIlerlemesi?
    let sirada: [KenarKaydi]
    let git: (Rota) -> Void
    let adlandir: (String) -> Void

    var body: some View {
        VStack(spacing: 0) {
            if let canli { satir(canli, canli: true) }
            ForEach(Array(sirada.prefix(3).enumerated()), id: \.element.id) { i, kayit in
                if i > 0 || canli != nil { Tema.kartCizgi.frame(height: Tema.Boy.anaAyirac) }
                satir(kayit, canli: false)
            }
            if sirada.count > 3 {
                Text(verbatim: "\(sirada.count - 3) kayıt daha sırada.").font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
                    .padding(.horizontal, Tema.Bosluk.l).padding(.bottom, Tema.Bosluk.s)
            }
        }
        .frame(maxWidth: .infinity)
        .yukseltiKabi()
    }

    private func satir(_ kayit: KenarKaydi, canli: Bool) -> some View {
        SiradaSatiri(model: model, kuyruk: kuyruk, kayit: kayit, canli: canli,
                     ilerleme: canli ? ilerleme : nil, git: git, adlandir: adlandir)
    }
}

/// Canlı işte ve sıradaki kayıtlarda ortak gezinme ve menü.
struct SiradaSatiri: View {
    let model: StudyoModeli
    let kuyruk: KuyrukOturumu
    let kayit: KenarKaydi
    let canli: Bool
    let ilerleme: IsIlerlemesi?
    let git: (Rota) -> Void
    let adlandir: (String) -> Void

    @Environment(\.zorlaHal) private var zorla
    @State private var uzerinde = false
    @State private var eylemGenisligi: CGFloat = 0
    @FocusState private var odak: Odak?

    private enum Odak: Hashable { case satir, devam, menu }

    private var eylemlerGorunur: Bool {
        uzerinde || odak != nil || zorla == .hover || zorla == .odak
    }

    var body: some View {
        Group {
            if canli {
                canliSatir
                    .overlay(alignment: .topTrailing) {
                        eylemler
                            .fixedSize()
                            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { eylemGenisligi = $0 }
                            .padding(.trailing, Tema.Boy.canliIcPay)
                            .padding(.top, Tema.Boy.canliIcPay)
                    }
            } else {
                HStack(spacing: 0) {
                    kuyrukSatiri
                    eylemler
                        .padding(.leading, Tema.Bosluk.xs)
                        .padding(.trailing, Tema.Bosluk.l)
                        .frame(width: eylemlerGorunur ? nil : 0)
                }
            }
        }
        .contentShape(Rectangle())
        .onHover { uzerinde = $0 }
        .contextMenu { menuOgeleri() }
    }

    private var kuyrukSatiri: some View {
        let durum = kayit.kayitIsareti == .sirada ? AnaMetin.sirada(kayit) : AnaMetin.surenAdi(kayit, ilerleme: nil)
        return Button { git(kayit.rota) } label: {
            HStack(spacing: Tema.Bosluk.m) {
                KayitIsaretiGorunumu(isaret: kayit.kayitIsareti)
                Text(verbatim: kayit.ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1).truncationMode(.tail)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if !eylemlerGorunur {
                    Text(verbatim: durum).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1).fixedSize()
                }
            }
            .padding(.leading, Tema.Bosluk.l)
            .padding(.trailing, eylemlerGorunur ? Tema.Bosluk.s : Tema.Bosluk.l)
            .frame(height: Tema.Boy.sSatir)
        }
        .buttonStyle(KartIciStili()).focusEffectDisabled()
        .focused($odak, equals: .satir)
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: "\(kayit.kayitIsareti.erisilebilirlik), \(kayit.ad), \(durum)"))
        .accessibilityActions { menuOgeleri(yalnizEtkin: true) }
    }

    private var canliSatir: some View {
        let adim = AnaMetin.surenAdi(kayit, ilerleme: ilerleme)
        let sayac = ilerleme.map { "adım \($0.sira) / \($0.toplam)" }
        let sonra = ilerleme?.sonraki.map { adimAdi($0) }
        return Button { git(kayit.rota) } label: {
            HStack(spacing: 0) {
                KayitKaresi(model: model, kayit: kayit).frame(width: Tema.Boy.canliKare)
                VStack(alignment: .leading, spacing: 0) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.canliAd).foregroundStyle(Tema.parlak).lineLimit(2).truncationMode(.tail)
                        .frame(minHeight: eylemlerGorunur ? Tema.Boy.dugmeKucuk : nil, alignment: .topLeading)
                        .padding(.trailing, eylemlerGorunur ? eylemGenisligi + Tema.Bosluk.s : 0)
                    Spacer(minLength: Tema.Bosluk.s)
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        HStack(spacing: Tema.Bosluk.s) {
                            KayitIsaretiGorunumu(isaret: kayit.kayitIsareti)
                            Text(verbatim: adim).font(Tema.Yazi.canliAdim).foregroundStyle(Tema.acik).lineLimit(1)
                        }
                        if let sonra {
                            Text(verbatim: "sonra: \(sonra)").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                        }
                    }
                    Spacer(minLength: Tema.Bosluk.s)
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        if let sayac {
                            Text(verbatim: sayac).font(Tema.Yazi.canliSayac).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                                .frame(maxWidth: .infinity, alignment: .trailing)
                        }
                        IlerlemeCizgisi(deger: ilerleme?.oran, etiket: "İlerleme", kalin: Tema.Boy.canliCubuk)
                    }
                    .layoutPriority(1)
                }
                .padding(Tema.Boy.canliIcPay)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
            .frame(height: Tema.Boy.canliKart)
        }
        .buttonStyle(KartIciStili()).focusEffectDisabled()
        .focused($odak, equals: .satir)
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: [kayit.kayitIsareti.erisilebilirlik, kayit.ad, adim, sonra.map { "sonra \($0)" }, sayac].compactMap { $0 }.joined(separator: ", ")))
        .accessibilityActions { menuOgeleri(yalnizEtkin: true) }
    }

    private var eylemler: some View {
        HStack(spacing: Tema.Bosluk.xs) {
            devamDugmesi
                .dugme(.ikincil, .kucuk)
                .fixedSize()
                .focused($odak, equals: .devam)
            AnaEylemMenusu(ad: kayit.ad) { menuOgeleri() }
                .focused($odak, equals: .menu)
        }
        .opacity(eylemlerGorunur ? 1 : 0)
        .allowsHitTesting(eylemlerGorunur)
        .disabled(!eylemlerGorunur)
        .accessibilityHidden(!eylemlerGorunur)
    }

    private var devamDugmesi: some View {
        Button("Devam ettir") { git(kayit.rota) }
    }

    @ViewBuilder
    private func menuOgeleri(yalnizEtkin: Bool = false) -> some View {
        devamDugmesi
        if let etiket = kuyrukEtiketi, let liste = kuyruk.okuma.deger,
           liste.bekleyenler.contains(where: { $0.etiket == etiket }) {
            let etkin = !kuyruk.siralama.bekliyor && liste.bekleyenler.first?.etiket != etiket
            if !yalnizEtkin || etkin {
                Button("Sıranın başına al") { kuyruk.basaAl(etiket: etiket) }
                    .disabled(!etkin)
            }
        }
        if !model.kilitli, case .isKaydi(let ad) = kayit.rota,
           kenarMenusu(kayit: kayit, durum: model.durum, yetenek: model.yetenek)?.yenidenAdlandir
                ?? model.yetenek("is_yeniden_adlandir") {
            yenidenAdlandirDugmesi(ad, adlandir: adlandir)
        }
    }

    private var kuyrukEtiketi: String? {
        guard kayit.kayitIsareti == .sirada, model.yetenek("kuyruk"), !model.kilitli else { return nil }
        return switch kayit.rota {
        case .isKaydi(let ad): "is:\(ad)"
        case .kesif(let kimlik): "kesif:\(kimlik)"
        default: nil
        }
    }
}

// MARK: Son videolar rafı

/// Afiş düğmesi: basılı hâlde kısılır, odakta ayrık halka.
struct AfisStili: ButtonStyle {
    var azaltincaDurgun = false

    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed, azaltincaDurgun: azaltincaDurgun)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        let azaltincaDurgun: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        var body: some View {
            let h = EtkilesimHali(hover: false, basili: basili, odak: odakta, zorla: zorla)
            icerik
                .opacity(h.basili ? 0.72 : 1)
                .overlay { if h.odak { RoundedRectangle(cornerRadius: Tema.Kose.kare + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) } }
                .hareket(deger: h, azaltincaDurgun: azaltincaDurgun)
        }
    }
}

/// Afiş gezinme düğmesinin üzerinde bağımsız oynatma ve menü denetimleri.
struct VideoAfisi: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    let en: CGFloat
    let yukseklik: CGFloat
    let afisOdagi: FocusState<Rota?>.Binding
    let video: VideoYoneticisi
    let oynuyor: Bool
    let git: (Rota) -> Void
    let adlandir: (String) -> Void
    let oynat: (MedyaKaynagi) -> Void
    let oynatmayiKapat: () -> Void

    @Environment(\.zorlaHal) private var zorla
    @State private var uzerinde = false
    @FocusState private var odak: Odak?

    private enum Odak: Hashable { case oynat, durdur, menu }

    private var eylemlerGorunur: Bool {
        uzerinde || afisOdagi.wrappedValue == kayit.rota || odak != nil || zorla == .hover || zorla == .odak
    }

    var body: some View {
        let tarih = kayit.zaman.map { AnaMetin.tarih($0, yilli: !Calendar.current.isDate($0, equalTo: Date(), toGranularity: .year)) } ?? kayit.durum
        let kaynak = kayit.videoKaynagi
        gezinme(tarih: tarih, oynatilabilir: kaynak != nil)
            .accessibilityActions {
                if let kaynak {
                    if oynuyor {
                        Button("Durdur", action: onizlemeyiDurdur)
                    } else {
                        Button("Küçük kutuda oynat") { onizlemeyiOynat(kaynak) }
                    }
                }
                menuOgeleri(yalnizEtkin: true)
            }
            .overlay(alignment: .top) { afisDenetimleri(kaynak: kaynak) }
            .onHover { uzerinde = $0 }
            .onDisappear(perform: oynatmayiKapat)
            .hareket(deger: eylemlerGorunur)
            .contextMenu { menuOgeleri() }
    }

    private func gezinme(tarih: String, oynatilabilir: Bool) -> some View {
        Button { git(kayit.rota) } label: {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s - 2) {
                AnaKare(model: model, kaynak: kayit.kare, etiket: kayit.ad, oran: en / yukseklik)
                    .frame(width: en, height: yukseklik)
                    .overlay {
                        if oynatilabilir && eylemlerGorunur && !oynuyor {
                            Tema.playheadPay.clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
                        }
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
        .focused(afisOdagi, equals: kayit.rota)
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: "\(kayit.ad), \(tarih), videoyu aç"))
    }

    private func afisDenetimleri(kaynak: MedyaKaynagi?) -> some View {
        ZStack {
            if oynuyor {
                AfisIciOynatici(video: video)
            } else if eylemlerGorunur, let kaynak {
                Button {
                    onizlemeyiOynat(kaynak)
                } label: {
                    Image(systemName: "play.fill").font(Tema.Yazi.oynat).foregroundStyle(Tema.siyahMetin)
                        .frame(width: Tema.Boy.oynatDaire, height: Tema.Boy.oynatDaire)
                        .background(Tema.parlak, in: Circle())
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .focused($odak, equals: .oynat)
                .accessibilityLabel(Text(verbatim: "Küçük kutuda oynat"))
                .help(Text(verbatim: "Küçük kutuda oynat"))
            }
        }
        .frame(width: en, height: yukseklik)
        .overlay(alignment: .topLeading) {
            if oynuyor {
                Button(action: onizlemeyiDurdur) {
                    AnaDenetimSimgesi(sistemAdi: "stop.fill")
                }
                .buttonStyle(.plain)
                .focused($odak, equals: .durdur)
                .accessibilityLabel(Text(verbatim: "Oynatmayı durdur"))
                .help(Text(verbatim: "Oynatmayı durdur"))
                .padding(Tema.Bosluk.s)
            }
        }
        .overlay(alignment: .topTrailing) {
            AnaEylemMenusu(ad: kayit.ad) { menuOgeleri() }
                .focused($odak, equals: .menu)
                .opacity(eylemlerGorunur ? 1 : 0)
                .allowsHitTesting(eylemlerGorunur)
                .disabled(!eylemlerGorunur)
                .accessibilityHidden(!eylemlerGorunur)
                .padding(Tema.Bosluk.s)
        }
    }

    private func onizlemeyiOynat(_ kaynak: MedyaKaynagi) {
        oynat(kaynak)
        if odak == .oynat { odak = .durdur }
    }

    private func onizlemeyiDurdur() {
        oynatmayiKapat()
        if odak == .durdur { afisOdagi.wrappedValue = kayit.rota }
    }

    private func menuOgeleri(yalnizEtkin: Bool = false) -> some View {
        VideoAfisMenuOgeleri(model: model, kayit: kayit, git: git, adlandir: adlandir, yalnizEtkin: yalnizEtkin)
    }
}

extension KenarKaydi {
    var videoKaynagi: MedyaKaynagi? {
        // Paket listesine yalnız sunucunun MP4 dosyasını doğruladığı paketler girer.
        if let kare { return kare }
        if case .isKaydi(let ad) = rota { return .isKaydi(ad) }
        return nil
    }
}

struct AfisIciOynatici: View {
    let video: VideoYoneticisi

    var body: some View {
        Tema.yuzey1.overlay {
            if let oynatici = video.oynatici {
                OynaticiGorunumu(oynatici: oynatici, denetimler: .none)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

struct VideoAfisMenuOgeleri: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    let git: (Rota) -> Void
    let adlandir: (String) -> Void
    var yalnizEtkin = false

    var body: some View {
        Button("Aç") { git(kayit.rota) }
        if let menu = kenarMenusu(kayit: kayit, durum: model.durum, yetenek: model.yetenek) {
            kenarMenuOgeleri(menu, model: model, adlandir: adlandir, yalnizEtkin: yalnizEtkin)
        }
    }
}

struct AnaEylemMenusu<Ogeler: View>: View {
    let ad: String
    @ViewBuilder let ogeler: () -> Ogeler

    var body: some View {
        let etiket = "\(ad) için eylemler"
        Menu {
            ogeler()
        } label: {
            AnaDenetimSimgesi(sistemAdi: "ellipsis")
        }
        .menuStyle(.borderlessButton)
        .menuIndicator(.hidden)
        .fixedSize()
        .frame(width: Tema.Boy.anaDenetim, height: Tema.Boy.anaDenetim)
        .accessibilityLabel(Text(verbatim: etiket))
        .help(Text(verbatim: etiket))
    }
}

private struct AnaDenetimSimgesi: View {
    let sistemAdi: String

    var body: some View {
        Image(systemName: sistemAdi).font(Tema.Yazi.simge13).foregroundStyle(Tema.parlak)
            .frame(width: Tema.Boy.anaDenetim, height: Tema.Boy.anaDenetim)
            .background(Tema.anaDenetimZemini, in: Circle())
            .contentShape(Circle())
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
