import SwiftUI
import StudyoCekirdek

/// Palet sırası (saf): gruplar sabit sırada çizilir; ↑↓ ve Return çizilen (düz) sıraya göre çalışır, süzülmüş ham listeye göre değil.
struct PaletSirasi {
    /// `ilk`: grubun düz sıradaki ilk satırının yeri.
    let gruplar: [(grup: PaletGrubu, kayitlar: [PaletKaydi], ilk: Int)]
    let duz: [PaletKaydi]

    init(_ kayitlar: [PaletKaydi]) {
        let g = paletGruplari(kayitlar)
        var n = 0
        gruplar = g.map { x in defer { n += x.kayitlar.count }; return (x.grup, x.kayitlar, n) }
        duz = g.flatMap(\.kayitlar)
    }

    func komut(_ secim: Int) -> PaletKaydi? { duz.indices.contains(secim) ? duz[secim] : nil }

    /// ↑↓: uçlarda başa/sona sarar; liste boşsa 0.
    static func ilerle(_ secim: Int, _ d: Int, adet: Int) -> Int {
        guard adet > 0 else { return 0 }
        return ((secim + d) % adet + adet) % adet
    }

    /// Liste alanının yüksekliği: satır + grup başlıkları + iç boşluk; en çok `Tema.Boy.paletEnCokListe`.
    var listeYuksekligi: CGFloat {
        let ham = CGFloat(duz.count) * Tema.Boy.paletSatir + CGFloat(gruplar.count) * Tema.Boy.paletBaslik + 2 * Tema.Bosluk.s
        return min(ham, Tema.Boy.paletEnCokListe)
    }
}

/// Palet satırı zemini: seçili satırda yüzey3 + playhead, hover'da yüzey2.
private struct PaletSatirStili: ButtonStyle {
    let secili: Bool
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, secili: secili, basili: configuration.isPressed)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let secili: Bool
        let basili: Bool
        @Environment(\.zorlaHal) private var zorla
        @Environment(\.isFocused) private var odakta
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
            icerik
                .padding(.horizontal, Tema.Bosluk.m)
                .frame(maxWidth: .infinity, minHeight: Tema.Boy.paletSatir, maxHeight: Tema.Boy.paletSatir, alignment: .leading)
                .background(h.basili ? Tema.yuzeBasili : (secili ? Tema.yuzey3 : (h.hover ? Tema.satirHover : Color.clear)), in: sekil)
                .overlay { if h.odak { sekil.strokeBorder(Tema.acik, lineWidth: 1.5) } }
                .overlay(alignment: .leading) {
                    if secili { OynatmaCizgisi().padding(.vertical, Tema.Bosluk.s).padding(.leading, 1) }
                }
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
        }
    }
}

/// Yalnız çekirdeğin `paletKayitlari`'nı listeler: gezinir, Ayarlar'ı ya da Finder'ı açar; onay/üretim yok.
struct KomutPaleti: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    @State private var sorgu = ""
    @State private var secim = 0
    @FocusState private var odakta: Bool
    @Environment(\.onizlemePaletSorgusu) private var onizlemeSorgusu

    private var sira: PaletSirasi {
        let hepsi = paletKayitlari(durum: model.durum, isPaketi: model.seciliIsPaketi,
                                   paketler: model.paketListesi.paketler, paketDizini: model.seciliPaketDizini)
        return PaletSirasi(paletSuz(hepsi, sorgu: sorgu))
    }

    var body: some View {
        let s = sira
        ZStack(alignment: .top) {
            Tema.golge.opacity(0.5).ignoresSafeArea()
                .onTapGesture { uygulama.paletKapat() }
                .accessibilityHidden(true)
            VStack(spacing: 0) {
                arama(s)
                Rectangle().fill(Tema.cizgi).frame(height: 1)
                if s.duz.isEmpty { bos } else { liste(s) }
                Rectangle().fill(Tema.cizgi).frame(height: 1)
                ipucu(s.duz.count)
            }
            .frame(width: Tema.Boy.paletEn)
            .yuzenKatman(kose: Tema.Kose.kart)
            .padding(.top, Tema.Boy.paletUstPay)
            .accessibilityElement(children: .contain)
            .accessibilityAddTraits(.isModal)
        }
        .onAppear {
            if let q = onizlemeSorgusu { sorgu = q } else { odakta = true }   // önizlemede odak yok: yazı seçili görünmesin
        }
        .onChange(of: sorgu) { secim = 0 }
        .onExitCommand { uygulama.paletKapat() }
    }

    private func arama(_ s: PaletSirasi) -> some View {
        HStack(spacing: Tema.Bosluk.m) {
            Image(systemName: "magnifyingglass").font(.system(size: 17, weight: .medium)).foregroundStyle(Tema.ortaGumus)
                .accessibilityHidden(true)
            TextField("", text: $sorgu, prompt: Text(verbatim: "Komut ya da kayıt ara…").foregroundStyle(Tema.solukGumus))
                .textFieldStyle(.plain).font(Tema.Yazi.paletArama).foregroundStyle(Tema.parlak)
                .focused($odakta).focusEffectDisabled()
                .accessibilityLabel(Text(verbatim: "Komut ara"))
                .onSubmit { calistir(s) }
                .onKeyPress(.downArrow) { secim = PaletSirasi.ilerle(secim, 1, adet: s.duz.count); return .handled }
                .onKeyPress(.upArrow) { secim = PaletSirasi.ilerle(secim, -1, adet: s.duz.count); return .handled }
                .onKeyPress(.escape) { uygulama.paletKapat(); return .handled }
        }
        .padding(.horizontal, Tema.Bosluk.l + 2)
        .frame(height: Tema.Boy.paletArama)
    }

    private func liste(_ s: PaletSirasi) -> some View {
        ScrollViewReader { okuyucu in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(s.gruplar.enumerated()), id: \.offset) { _, g in
                        KenarBasligi(metin: g.grup.baslik)
                            .padding(.horizontal, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.xs)
                            .frame(height: Tema.Boy.paletBaslik, alignment: .bottomLeading)
                        ForEach(g.kayitlar.indices, id: \.self) { j in
                            satir(g.kayitlar[j], secili: g.ilk + j == secim).id(g.ilk + j)
                        }
                    }
                }
                .padding(Tema.Bosluk.s)
            }
            .scrollIndicators(.never)
            .frame(height: s.listeYuksekligi)
            .onChange(of: secim) { _, yeni in okuyucu.scrollTo(yeni) }
        }
    }

    private func satir(_ k: PaletKaydi, secili: Bool) -> some View {
        Button { uygulama.calistir(k.eylem) } label: {
            HStack(spacing: Tema.Bosluk.m) {
                Image(systemName: k.simge).font(.system(size: 14)).frame(width: 20)
                    .foregroundStyle(secili ? Tema.parlak : Tema.ortaGumus).accessibilityHidden(true)
                Text(verbatim: k.baslik).font(Tema.Yazi.govde).foregroundStyle(secili ? Tema.parlak : Tema.acik)
                    .lineLimit(1).truncationMode(.tail)
                Spacer(minLength: Tema.Bosluk.s)
                if k.sag.hasPrefix("⌘") {
                    KisayolRozeti(metin: k.sag)
                } else {
                    Text(verbatim: k.sag).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).lineLimit(1).fixedSize().accessibilityHidden(true)
                }
            }
        }
        .buttonStyle(PaletSatirStili(secili: secili)).focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: "\(k.baslik), \(k.sag)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }

    private var bos: some View {
        VStack(spacing: Tema.Bosluk.s) {
            Image(systemName: "magnifyingglass").font(.system(size: 24, weight: .thin)).foregroundStyle(Tema.ortaGumus).accessibilityHidden(true)
            Text(verbatim: "Eşleşen komut yok").font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
            Text(verbatim: "Başka bir sözcükle dene ya da aramayı temizle.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
        }
        .frame(maxWidth: .infinity).frame(height: Tema.Boy.paletBosYuk)
        .accessibilityElement(children: .combine)
    }

    private func ipucu(_ adet: Int) -> some View {
        HStack(spacing: Tema.Bosluk.l) {
            ipucuOgesi("↑↓", "gez")
            ipucuOgesi("↩", "aç")
            ipucuOgesi("esc", "kapat")
            Spacer(minLength: 0)
            Text(verbatim: "\(adet) sonuç").font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(Tema.solukGumus)
        }
        .padding(.horizontal, Tema.Bosluk.m + 2).frame(height: Tema.Boy.paletIpucu)
        .background(Tema.golge.opacity(0.18))
        .accessibilityHidden(true)
    }

    private func ipucuOgesi(_ tus: String, _ ad: String) -> some View {
        HStack(spacing: Tema.Bosluk.s - 2) {
            KisayolRozeti(metin: tus)
            Text(verbatim: ad).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
        }
    }

    private func calistir(_ s: PaletSirasi) {
        guard let k = s.komut(secim) else { return }
        uygulama.calistir(k.eylem)
    }
}
