import SwiftUI
import StudyoCekirdek

/// Kenar satırı zemini: seçili satırda yüzey3 ve soldaki playhead (satırlar arasında kayar), hover'da yüzey2, odakta ince halka.
struct KenarSatirStili: ButtonStyle {
    let secili: Bool
    let alan: Namespace.ID
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, secili: secili, alan: alan, basili: configuration.isPressed)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let secili: Bool
        let alan: Namespace.ID
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.isEnabled) private var etkin
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
            icerik
                .padding(.horizontal, Tema.Bosluk.s)
                .frame(maxWidth: .infinity, minHeight: Tema.Boy.kenarSatir, alignment: .leading)
                .background(zemin(h), in: sekil)
                .overlay { if h.odak { sekil.strokeBorder(Tema.acik, lineWidth: 1.5) } }
                .oynatmaKenari(aktif: secili, alan: alan)
                .opacity(etkin ? 1 : 0.5)
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }

        private func zemin(_ h: EtkilesimHali) -> Color {
            if h.basili { return Tema.yuzeBasili }
            if secili { return Tema.yuzey3 }
            return h.hover ? Tema.yuzey2 : Color.clear
        }
    }
}

/// Soldaki 16 pt simge sütunu: ad her satırda aynı x'ten başlar.
private struct SimgeSutunu<I: View>: View {
    @ViewBuilder let icerik: I
    var body: some View { icerik.frame(width: Tema.Boy.simgeSutunu, height: Tema.Boy.simgeSutunu) }
}

/// Gezinme satırı (Ana sayfa, Yeni video, Ayarlar): simge, ad, sağda düz kısayol yazısı.
private struct GezinmeSatiri: View {
    let simge: String
    let ad: String
    let kisayol: String
    let secili: Bool
    let alan: Namespace.ID
    let eylem: () -> Void

    var body: some View {
        Button(action: eylem) {
            HStack(spacing: Tema.Bosluk.s) {
                SimgeSutunu { Image(systemName: simge).font(.system(size: 13, weight: .medium)).foregroundStyle(secili ? Tema.parlak : Tema.ortaGumus) }
                Text(verbatim: ad).font(Tema.Yazi.ikincil).foregroundStyle(secili ? Tema.parlak : Tema.acik).lineLimit(1)
                Spacer(minLength: Tema.Bosluk.xs)
                Text(verbatim: kisayol).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).accessibilityHidden(true)
            }
        }
        .buttonStyle(KenarSatirStili(secili: secili, alan: alan)).focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: ad))
        .accessibilityHint(Text(verbatim: "Kısayol \(kisayol)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }
}

/// Kayıt satırı: ad her zaman önceliklidir. Ad ve durum birlikte tam sığıyorsa tek satır (32 pt); sığmıyorsa durum adın altına,
/// ikinci satıra iner (40 pt) ve ad kısalır. Durum yazısı hiçbir zaman kırpılmaz.
private struct KayitSatiri: View {
    let isaret: DurumIsareti
    let ad: String
    let durum: String
    let secili: Bool
    let alan: Namespace.ID
    let eylem: () -> Void

    private var adRengi: Color { secili ? Tema.parlak : Tema.acik }

    var body: some View {
        Button(action: eylem) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: Tema.Bosluk.s) {
                    SimgeSutunu { IsaretGorunumu(isaret: isaret) }
                    Text(verbatim: ad).font(Tema.Yazi.ikincil).foregroundStyle(adRengi).fixedSize()
                    Spacer(minLength: Tema.Bosluk.s)
                    Text(verbatim: durum).font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(Tema.solukGumus).fixedSize()
                }
                HStack(spacing: Tema.Bosluk.s) {
                    SimgeSutunu { IsaretGorunumu(isaret: isaret) }
                    VStack(alignment: .leading, spacing: 1) {
                        Text(verbatim: ad).font(Tema.Yazi.ikincil).foregroundStyle(adRengi).lineLimit(1).truncationMode(.tail)
                        Text(verbatim: durum).font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(Tema.solukGumus).lineLimit(1)
                    }
                    Spacer(minLength: 0)
                }
                .frame(minHeight: Tema.Boy.kenarSatirIki)
            }
        }
        .buttonStyle(KenarSatirStili(secili: secili, alan: alan)).focusEffectDisabled()
        .help(Text(verbatim: "\(ad) · \(durum)"))
        .accessibilityLabel(Text(verbatim: [isaret.erisilebilirlik, ad, durum].joined(separator: ", ")))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }
}

/// Alt şerit: disk boş alanı (yalnız okunan değer, uydurma yok) ve Ayarlar.
struct KenarAlti: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    let alan: Namespace.ID

    var body: some View {
        VStack(spacing: 0) {
            Rectangle().fill(Tema.cizgi).frame(height: 1)
            VStack(alignment: .leading, spacing: 2) {
                if let gb = model.durum?.diskBosGb { disk(gb) }
                GezinmeSatiri(simge: "gearshape", ad: "Ayarlar", kisayol: "⌘,", secili: false, alan: alan) { uygulama.ayarlariAc() }
            }
            .padding(Tema.Bosluk.s)
        }
    }

    private func disk(_ gb: Double) -> some View {
        let az = gb < DISK_ESIGI_GB
        let metin = diskMetni(gb)
        return HStack(spacing: Tema.Bosluk.s) {
            SimgeSutunu { Image(systemName: "internaldrive").font(.system(size: 12)).foregroundStyle(az ? Tema.hata : Tema.solukGumus) }
            Text(verbatim: metin).font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(az ? Tema.hataMetin : Tema.solukGumus).lineLimit(1)
        }
        .padding(.horizontal, Tema.Bosluk.s).frame(height: Tema.Boy.kenarDisk)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: az ? "Disk az: \(metin)" : "Disk: \(metin)"))
    }
}

/// "42,5 GB boş": Türkçe ondalık virgül; bir hane.
func diskMetni(_ gb: Double) -> String {
    let f = NumberFormatter()
    f.locale = Locale(identifier: "tr_TR")
    f.minimumFractionDigits = 1
    f.maximumFractionDigits = 1
    return "\(f.string(from: NSNumber(value: gb)) ?? String(format: "%.1f", gb)) GB boş"
}

struct KenarListe: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    @Namespace private var oynatma

    private var anaSecili: Bool { model.rota == .ana }
    private var yeniSecili: Bool { if case .yeni = model.rota { return true } else { return false } }

    var body: some View {
        let paketler = model.paketListesi
        let bolumler = kenarBolumleri(durum: model.durum, paketler: paketler.paketler)
        VStack(spacing: 0) {
            Color.clear.frame(height: Tema.Boy.trafikPayi)   // trafik ışıkları payı kaydırmanın dışında
            ScrollView {
                VStack(alignment: .leading, spacing: 2) {
                    GezinmeSatiri(simge: "house", ad: "Ana sayfa", kisayol: "⌘0", secili: anaSecili, alan: oynatma) { uygulama.git(.ana) }
                    GezinmeSatiri(simge: "plus", ad: "Yeni video", kisayol: "⌘N", secili: yeniSecili, alan: oynatma) { uygulama.yeniKesif() }

                    if bolumler.bos && model.durum != nil && paketler.yuklendi && paketler.hata == nil {
                        Text(verbatim: "Başlamak için Yeni video").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                            .padding(.horizontal, Tema.Bosluk.s).padding(.top, Tema.Bosluk.l)
                    }
                    ForEach(bolumler.dolular, id: \.bolum) { b in
                        bolum(b.bolum.baslik, adet: b.kayitlar.count)
                        ForEach(b.kayitlar) { k in
                            KayitSatiri(isaret: k.isaret, ad: k.ad, durum: k.durum, secili: model.rota == k.rota, alan: oynatma) { uygulama.git(k.rota) }
                        }
                    }
                    if let h = paketler.hata {
                        Text(verbatim: "önceki videolar okunamadı: \(h)").font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin)
                            .lineLimit(2).padding(.horizontal, Tema.Bosluk.s).padding(.vertical, Tema.Bosluk.xs)
                            .accessibilityLabel(Text(verbatim: "Hata: önceki videolar okunamadı: \(h)"))
                    }
                }
                .padding(.horizontal, Tema.Bosluk.s).padding(.bottom, Tema.Bosluk.m)
            }
            .scrollIndicators(.hidden)
            KenarAlti(uygulama: uygulama, model: model, alan: oynatma)
        }
    }

    private func bolum(_ ad: String, adet: Int) -> some View {
        HStack {
            KenarBasligi(metin: ad)
            Spacer(minLength: Tema.Bosluk.xs)
            Text(verbatim: "\(adet)").font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(Tema.solukGumus)
        }
        .padding(.horizontal, Tema.Bosluk.s).padding(.top, Tema.Bosluk.l).padding(.bottom, Tema.Bosluk.xs)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(ad), \(adet) kayıt"))
        .accessibilityAddTraits(.isHeader)
    }
}
