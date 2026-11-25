import SwiftUI
import AppKit
import StudyoCekirdek

/// Kart düğmesi: yüzey2 zemin + üstte ışık çizgisi + çizgi; hover yüzey3, odakta ayrık halka. Gölge yok.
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
                .overlay { sekil.strokeBorder(h.hover ? Tema.cizgiHover : Tema.cizgi, lineWidth: 1) }
                .overlay { if h.odak { RoundedRectangle(cornerRadius: kose + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) } }
                .environment(\.satirUzerinde, h.hover)
                .contentShape(sekil)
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

/// Karenin yeri: karesi olmayan kayıtta oyunun baş harfleri. Kartın sol kenarından, üstten ve alttan taşar (kart kırpar).
struct OyunKutusu: View {
    let ad: String
    var buyuk = false

    var body: some View {
        Tema.yuzey3
            .overlay { Text(verbatim: AnaMetin.basHarfler(ad)).font(buyuk ? Tema.Yazi.kutuBasHarfBuyuk : Tema.Yazi.kutuBasHarf).foregroundStyle(Tema.ortaGumus) }
            .overlay(alignment: .trailing) { Tema.cizgi.frame(width: 1) }
            .accessibilityHidden(true)
    }
}

/// Kartın eylem çağrısı: ikincil düğme görünümünde, kartın en parlak öğesi; ayrı düğme değil, kartın kendi eylemidir.
private struct EylemCagrisi: View {
    let metin: String
    @Environment(\.satirUzerinde) private var uzerinde
    var body: some View {
        Text(verbatim: metin).font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.parlak)
            .padding(.horizontal, Tema.Bosluk.m).frame(height: Tema.Boy.dugmeKucuk)
            .background(uzerinde ? Tema.yuzeBasili : Tema.yuzey3, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(uzerinde ? Tema.cizgiKahraman : Tema.cizgiBelirgin, lineWidth: 1) }
            .accessibilityHidden(true)
    }
}

/// Senden bekleyen: soldan kenara oturan kare, ad, yaş ve eylem çağrısı. Tıklayınca yalnız gider.
struct BekleyenKarti: View {
    let kayit: KenarKaydi
    let git: (Rota) -> Void

    var body: some View {
        let eylem = AnaMetin.bekleyenEylemi(kayit), yas = AnaMetin.yas(kayit.zaman)
        Button { git(kayit.rota) } label: {
            HStack(spacing: 0) {
                OyunKutusu(ad: kayit.oyunAdi ?? kayit.ad).frame(width: Tema.Boy.anaKartKutu)
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: kayit.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik).lineLimit(1).truncationMode(.tail)
                        if let yas { Text(verbatim: yas).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).lineLimit(1) }
                    }
                    EylemCagrisi(metin: eylem)
                }
                .padding(.horizontal, Tema.Bosluk.m + 2)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: Tema.Boy.anaKartKutu)
        }
        .buttonStyle(AnaKartStili()).focusEffectDisabled()
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: [kayit.ad, "senden bekliyor", yas, eylem].compactMap { $0 }.joined(separator: ", ")))
    }
}

/// Çalışan iş: tek büyük canlı kart. Adım adı, geniş ilerleme çizgisi, "adım 9 / 12". Keşifte ya da okunmamış ilerlemede çizgi belirsizdir;
/// süre yazılmaz (başlangıç bilgisi yok).
struct CanliKart: View {
    let kayit: KenarKaydi
    let ilerleme: IsIlerlemesi?
    let git: (Rota) -> Void

    var body: some View {
        let ad = AnaMetin.surenAdi(kayit, ilerleme: ilerleme)
        let sayac = ilerleme.map { "adım \($0.sira) / \($0.toplam)" }
        Button { git(kayit.rota) } label: {
            HStack(spacing: 0) {
                OyunKutusu(ad: kayit.oyunAdi ?? kayit.ad, buyuk: true).frame(width: Tema.Boy.anaCanliKutu)
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak).lineLimit(1).truncationMode(.tail)
                    HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.m) {
                        HStack(spacing: Tema.Bosluk.s - 2) {
                            KayitIsaretiGorunumu(isaret: kayit.kayitIsareti)
                            Text(verbatim: ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1)
                        }
                        Spacer(minLength: 0)
                        if let sayac { Text(verbatim: sayac).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).monospacedDigit().lineLimit(1).fixedSize() }
                    }
                    IlerlemeCizgisi(deger: ilerleme?.oran, etiket: "İlerleme").padding(.top, Tema.Bosluk.xs)
                }
                .padding(.horizontal, Tema.Bosluk.l)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: Tema.Boy.anaCanliKutu)
        }
        .buttonStyle(AnaKartStili()).focusEffectDisabled()
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: [kayit.kayitIsareti.erisilebilirlik, kayit.ad, ad, sayac].compactMap { $0 }.joined(separator: ", ")))
    }
}

/// Sıradakiler: altta kompakt tek satır.
struct SiradaSatiri: View {
    let kayit: KenarKaydi
    let git: (Rota) -> Void
    @State private var uzerinde = false

    var body: some View {
        let durum = kayit.kayitIsareti == .sirada ? AnaMetin.sirada(kayit) : AnaMetin.surenAdi(kayit, ilerleme: nil)
        Button { git(kayit.rota) } label: {
            HStack(spacing: Tema.Bosluk.m) {
                KayitIsaretiGorunumu(isaret: kayit.kayitIsareti)
                Text(verbatim: kayit.ad).font(Tema.Yazi.ikincil).foregroundStyle(uzerinde ? Tema.parlak : Tema.acik).lineLimit(1).truncationMode(.tail).layoutPriority(1)
                Spacer(minLength: Tema.Bosluk.m)
                Text(verbatim: durum).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1).fixedSize()
            }
            .padding(.horizontal, Tema.Bosluk.s).frame(height: 32)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).focusEffectDisabled()
        .onHover { uzerinde = $0 }
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: "\(kayit.kayitIsareti.erisilebilirlik), \(kayit.ad), \(durum)"))
    }
}

/// Tamamlanmayan: kompakt kart; hata kırmızı işaretli (kırmızı yalnız hata).
struct TamamlanmayanKarti: View {
    let kayit: KenarKaydi
    let git: (Rota) -> Void

    var body: some View {
        let durum = AnaMetin.tamamlanmayan(kayit), yas = AnaMetin.yas(kayit.zaman)
        Button { git(kayit.rota) } label: {
            HStack(spacing: 0) {
                OyunKutusu(ad: kayit.oyunAdi ?? kayit.ad).frame(width: 64)
                VStack(alignment: .leading, spacing: 3) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik).lineLimit(1).truncationMode(.tail)
                    HStack(spacing: Tema.Bosluk.s - 2) {
                        KayitIsaretiGorunumu(isaret: kayit.kayitIsareti)
                        Text(verbatim: durum).font(Tema.Yazi.ikincil).foregroundStyle(kayit.kayitIsareti == .hata ? Tema.hataMetin : Tema.ortaGumus).lineLimit(1)
                        if let yas { Text(verbatim: yas).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).lineLimit(1) }
                    }
                }
                .padding(.horizontal, Tema.Bosluk.m + 2)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: 64)
        }
        .buttonStyle(AnaKartStili()).focusEffectDisabled()
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: [kayit.kayitIsareti.erisilebilirlik, kayit.ad, durum, yas].compactMap { $0 }.joined(separator: ", ")))
    }
}

// MARK: Son videolar rafı

private struct AfisStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { Govde(icerik: configuration.label) }
    private struct Govde<I: View>: View {
        let icerik: I
        @Environment(\.isFocused) private var odakta
        var body: some View {
            icerik
                .overlay { if odakta { RoundedRectangle(cornerRadius: Tema.Kose.kare + 4).strokeBorder(Tema.halka, lineWidth: Tema.Boy.halkaKalinlik).padding(-4) } }
        }
    }
}

/// 9:16 afiş; üstüne gelince oynat simgesi, altında ad ve tarih. Tıklayınca videoya gider (oynatmaz, hiçbir şey başlatmaz).
struct VideoAfisi: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    let en: CGFloat
    let git: (Rota) -> Void
    @State private var uzerinde = false
    @Environment(\.zorlaHal) private var zorla

    var body: some View {
        let hover = uzerinde || zorla == .hover
        let tarih = kayit.zaman.map { AnaMetin.tarih($0, yilli: !Calendar.current.isDate($0, equalTo: Date(), toGranularity: .year)) } ?? kayit.durum
        Button { git(kayit.rota) } label: {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                AnaKare(model: model, kaynak: kayit.kare, etiket: kayit.ad)
                    .overlay {
                        ZStack {
                            Tema.playheadPay.opacity(hover ? 0.7 : 0)
                            Image(systemName: "play.fill").font(.system(size: 15, weight: .semibold)).foregroundStyle(Tema.siyahMetin)
                                .frame(width: 44, height: 44).background(Tema.parlak, in: Circle())
                                .opacity(hover ? 1 : 0).scaleEffect(hover ? 1 : 0.9)
                        }
                        .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
                        .allowsHitTesting(false)
                    }
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.parlak).lineLimit(1).truncationMode(.tail)
                    Text(verbatim: tarih).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                }
            }
            .frame(width: en, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(AfisStili()).focusEffectDisabled()
        .onHover { uzerinde = $0 }
        .hareket(deger: hover)
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: "\(kayit.ad), \(tarih), videoyu aç"))
    }
}

struct AnaKare: View {
    let model: StudyoModeli
    let kaynak: MedyaKaynagi?
    let etiket: String
    @Environment(\.gorselYukle) private var yukle
    @Environment(\.onizlemeGorseli) private var onizleme
    @State private var yukleyici: MedyaYukleyici?
    @State private var resim: Image?

    private var anahtar: String? {
        switch kaynak { case .isKaydi(let a)?: a; case .paket(let k)?: k; case nil: nil }
    }

    private var durum: KareGorsel.Durum {
        guard let anahtar else { return .bos }
        if let r = resim { return .hazir(r) }
        if let o = onizleme, let ns = o(anahtar, 9.0 / 16.0) { return .hazir(Image(nsImage: ns)) }
        switch yukleyici?.durum {
        case .hazir?, .yukleniyor?: return .yukleniyor
        case .hata?: return .bos   // karesi yok ya da okunamadı: boş kare, hata yüzü yok
        case .bos?, nil: return onizleme == nil && yukle ? .yukleniyor : .bos
        }
    }

    var body: some View {
        KareGorsel(oran: .dikey, durum: durum, etiket: etiket)
            .onAppear { if let kaynak, onizleme == nil && yukle { yukleyici = model.anaSayfa.kareIste(kaynak) } }
            .onDisappear { if let kaynak { model.anaSayfa.kareBirak(kaynak) } }
            .task(id: yukleyici?.durum) {
                guard case .hazir(let veri)? = yukleyici?.durum else { return }
                let g = await Task.detached(priority: .userInitiated) { gorselCoz(veri, enCokPiksel: 400) }.value
                guard !Task.isCancelled, let g else { return }
                resim = Image(decorative: g, scale: 1)
            }
    }
}
