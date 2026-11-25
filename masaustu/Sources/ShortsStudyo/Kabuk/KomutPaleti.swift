import SwiftUI
import StudyoCekirdek

/// Palet sırası (saf): gruplar sabit sırada çizilir; ↑↓ ve Return çizilen (düz) sıraya göre çalışır. Seçim eylem kimliğiyle tutulur
/// (`PaletEylemi`): liste değişince seçim kaymaz, kayıt yok olursa en yakın geçerli satıra düşer. Aynı eylem iki kez çizilmez (satır kimliği = eylem).
struct PaletSirasi {
    /// `ilk`: grubun düz sıradaki ilk satırının yeri.
    let gruplar: [(grup: PaletGrubu, kayitlar: [PaletKaydi], ilk: Int)]
    let duz: [PaletKaydi]

    init(_ kayitlar: [PaletKaydi]) {
        var gorulen = Set<PaletEylemi>()
        let benzersiz = kayitlar.filter { gorulen.insert($0.eylem).inserted }
        let g = paletGruplari(benzersiz)
        var n = 0
        gruplar = g.map { x in defer { n += x.kayitlar.count }; return (x.grup, x.kayitlar, n) }
        duz = g.flatMap(\.kayitlar)
    }

    func komut(_ i: Int) -> PaletKaydi? { duz.indices.contains(i) ? duz[i] : nil }

    /// Seçili eylemin düz sıradaki yeri; yoksa son bilinen yere en yakın geçerli satır (liste boşsa 0).
    func indeks(secim: PaletEylemi?, sonIndeks: Int) -> Int {
        if let s = secim, let i = duz.firstIndex(where: { $0.eylem == s }) { return i }
        guard !duz.isEmpty else { return 0 }
        return min(max(sonIndeks, 0), duz.count - 1)
    }

    /// ↑↓: uçlarda başa/sona sarar; liste boşsa 0.
    static func ilerle(_ secim: Int, _ d: Int, adet: Int) -> Int {
        guard adet > 0 else { return 0 }
        return ((secim + d) % adet + adet) % adet
    }

    /// Liste alanının yüksekliği. Sığıyorsa tamamı; sığmıyorsa en çok `en`, ama kesim yetim grup başlığı bırakmaz: son görünen öğe
    /// satırdır; ardından satır geliyorsa 20 pt'lik bir bölümü görünür (kaydırma ipucu), başlık geliyorsa hiç görünmez.
    var icerikYuksekligi: CGFloat {
        CGFloat(duz.count) * Tema.Boy.paletSatir + CGFloat(gruplar.count) * Tema.Boy.paletBaslik + 2 * Tema.Bosluk.s
    }

    func listeYuksekligi(en: CGFloat = Tema.Boy.paletEnCokListe) -> CGFloat {
        let pay = Tema.Bosluk.s, satir = Tema.Boy.paletSatir, baslik = Tema.Boy.paletBaslik
        if icerikYuksekligi <= en { return icerikYuksekligi }
        var y = pay, sonSatirSonu = pay, kesimSatirdaMi = false
        outer: for g in gruplar {
            y += baslik
            for j in g.kayitlar.indices {
                if y + satir + pay > en { kesimSatirdaMi = j > 0; break outer }
                y += satir
                sonSatirSonu = y
            }
        }
        return kesimSatirdaMi ? min(sonSatirSonu + Tema.Boy.paletKesikSatir, en) : sonSatirSonu + pay
    }
}

/// Palet satırı zemini: seçili satırda yüzey3 + playhead (satırlar arasında kayar), hover'da hafif aydınlık. Satır klavye odağı almaz:
/// odak aramadadır, ↑↓ seçimi taşır; VoiceOver düğme eylemi korunur.
private struct PaletSatirStili: ButtonStyle {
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
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false
        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: false, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
            icerik
                .padding(.horizontal, Tema.Bosluk.m)
                .frame(maxWidth: .infinity, minHeight: Tema.Boy.paletSatir, maxHeight: Tema.Boy.paletSatir, alignment: .leading)
                .background(h.basili ? Tema.yuzeBasili : (secili ? Tema.yuzey3 : (h.hover ? Tema.satirHover : Color.clear)), in: sekil)
                .oynatmaKenari(aktif: secili, alan: alan)
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
                .hareket(deger: secili)
        }
    }
}

/// Yalnız çekirdeğin `paletKayitlari`'nı listeler: gezinir, Ayarlar'ı ya da Finder'ı açar; onay/üretim yok.
struct KomutPaleti: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    @State private var sorgu = ""
    @State private var secim: PaletEylemi?
    @State private var sonIndeks = 0
    @FocusState private var odakta: Bool
    @Namespace private var oynatma
    @Environment(\.onizlemePaletSorgusu) private var onizlemeSorgusu

    private var sira: PaletSirasi {
        let hepsi = paletKayitlari(durum: model.durum, isPaketi: model.seciliIsPaketi,
                                   paketler: model.paketListesi.paketler, paketDizini: model.seciliPaketDizini)
        return PaletSirasi(paletSuz(hepsi, sorgu: sorgu))
    }

    var body: some View {
        let s = sira
        let i = s.indeks(secim: secim, sonIndeks: sonIndeks)
        ZStack(alignment: .top) {
            Tema.golge.opacity(0.5).ignoresSafeArea()
                .onTapGesture { uygulama.paletKapat() }
                .accessibilityHidden(true)
            VStack(spacing: 0) {
                arama(s, i)
                Rectangle().fill(Tema.cizgi).frame(height: 1)
                if s.duz.isEmpty { bos } else { liste(s, i) }
                Rectangle().fill(Tema.cizgi).frame(height: 1)
                ipucu(s.duz.count)
            }
            .frame(width: Tema.Boy.paletEn)
            .yuzenKatman(kose: Tema.Kose.kart)
            .padding(.top, Tema.Boy.paletUstPay)
            .accessibilityElement(children: .contain)
            .accessibilityAddTraits(.isModal)
            .accessibilityAction(.escape) { uygulama.paletKapat() }
        }
        .onAppear {
            if let q = onizlemeSorgusu { sorgu = q } else { odakta = true }   // önizlemede odak yok: yazı seçili görünmesin
        }
        // Sorgu değişince seçim ilk satıra döner.
        .onChange(of: sorgu) { _, _ in
            let yeni = sira
            secim = yeni.duz.first?.eylem
            sonIndeks = 0
        }
        .onChange(of: i) { _, yeni in
            sonIndeks = yeni
            if let k = s.komut(yeni) {
                if secim != k.eylem { secim = k.eylem }
                AccessibilityNotification.Announcement("\(k.baslik), \(k.sag), \(yeni + 1) / \(s.duz.count)").post()
            }
        }
        .onChange(of: s.duz.isEmpty) { _, bosOldu in
            if bosOldu { AccessibilityNotification.Announcement("Sonuç yok").post() }
        }
        .onExitCommand { uygulama.paletKapat() }
    }

    private func degeri(_ s: PaletSirasi, _ i: Int) -> String {
        guard let k = s.komut(i) else { return "Sonuç yok" }
        return "\(k.baslik), \(i + 1) / \(s.duz.count)"
    }

    private func git(_ s: PaletSirasi, _ i: Int, _ d: Int) {
        let n = PaletSirasi.ilerle(i, d, adet: s.duz.count)
        secim = s.komut(n)?.eylem
        sonIndeks = n
    }

    private func arama(_ s: PaletSirasi, _ i: Int) -> some View {
        HStack(spacing: Tema.Bosluk.m) {
            Image(systemName: "magnifyingglass").font(Tema.Yazi.paletSimge).foregroundStyle(Tema.ortaGumus)
                .accessibilityHidden(true)
            TextField("", text: $sorgu, prompt: Text(verbatim: "Komut ya da kayıt ara…").foregroundStyle(Tema.solukGumus))
                .textFieldStyle(.plain).font(Tema.Yazi.paletArama).foregroundStyle(Tema.parlak)
                .focused($odakta).focusEffectDisabled()
                .accessibilityLabel(Text(verbatim: "Komut ara"))
                .accessibilityValue(Text(verbatim: degeri(s, i)))
                .onSubmit { if let k = s.komut(i) { uygulama.calistir(k.eylem) } }
                .onKeyPress(.downArrow) { git(s, i, 1); return .handled }
                .onKeyPress(.upArrow) { git(s, i, -1); return .handled }
                .onKeyPress(.escape) { uygulama.paletKapat(); return .handled }
        }
        .padding(.horizontal, Tema.Bosluk.l + 2)
        .frame(height: Tema.Boy.paletArama)
    }

    private func liste(_ s: PaletSirasi, _ i: Int) -> some View {
        ScrollViewReader { okuyucu in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Color.clear.frame(height: 0).id(PaletKimligi.ust)
                    ForEach(Array(s.gruplar.enumerated()), id: \.offset) { _, g in
                        KenarBasligi(metin: g.grup.baslik)
                            .padding(.horizontal, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.xs)
                            .frame(height: Tema.Boy.paletBaslik, alignment: .bottomLeading)
                        ForEach(g.kayitlar, id: \.eylem) { k in
                            satir(k, secili: k.eylem == s.komut(i)?.eylem).id(PaletKimligi.satir(k.eylem))
                        }
                    }
                }
                .padding(Tema.Bosluk.s)
            }
            .scrollIndicators(.never)
            .frame(height: s.listeYuksekligi())
            .overlay(alignment: .bottom) {
                // Altta daha fazla satır varken yumuşak solma; sondaki seçili satırda kalkar.
                if s.listeYuksekligi() < s.icerikYuksekligi, i < s.duz.count - 1 {
                    LinearGradient(colors: [Tema.yuzey2.opacity(0), Tema.yuzey2], startPoint: .top, endPoint: .bottom)
                        .frame(height: Tema.Boy.paletSolma).allowsHitTesting(false).accessibilityHidden(true)
                }
            }
            .onChange(of: i) { _, yeni in
                if yeni == 0 { okuyucu.scrollTo(PaletKimligi.ust, anchor: .top) }   // ilk satıra dönüş: grup başlığı da görünür
                else if let k = s.komut(yeni) { okuyucu.scrollTo(PaletKimligi.satir(k.eylem)) }
            }
            .onChange(of: sorgu) { okuyucu.scrollTo(PaletKimligi.ust, anchor: .top) }
        }
    }

    private func satir(_ k: PaletKaydi, secili: Bool) -> some View {
        Button { uygulama.calistir(k.eylem) } label: {
            HStack(spacing: Tema.Bosluk.m) {
                Image(systemName: k.simge).font(Tema.Yazi.simge14).frame(width: 20)
                    .foregroundStyle(secili ? Tema.parlak : Tema.ortaGumus).accessibilityHidden(true)
                Text(verbatim: k.baslik).font(Tema.Yazi.govde).foregroundStyle(secili ? Tema.parlak : Tema.acik)
                    .lineLimit(1).truncationMode(.tail)
                Spacer(minLength: Tema.Bosluk.s)
                if k.sag.hasPrefix("⌘") {
                    KisayolRozeti(metin: k.sag)
                } else {
                    Text(verbatim: k.sag).font(Tema.Yazi.kucuk).monospacedDigit()
                        .foregroundStyle(secili ? Tema.ortaGumus : Tema.solukGumus).lineLimit(1).fixedSize().accessibilityHidden(true)
                }
            }
        }
        .buttonStyle(PaletSatirStili(secili: secili, alan: oynatma)).focusEffectDisabled().focusable(false)
        .accessibilityLabel(Text(verbatim: "\(k.baslik), \(k.sag)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }

    private var bos: some View {
        VStack(spacing: Tema.Bosluk.s) {
            Image(systemName: "magnifyingglass").font(Tema.Yazi.boslukSimgesi).foregroundStyle(Tema.ortaGumus).accessibilityHidden(true)
            Text(verbatim: "Sonuç yok").font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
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
}

/// Palet kaydırma kimlikleri: üst çapa ve satır (kimlik = eylem).
private enum PaletKimligi: Hashable { case ust, satir(PaletEylemi) }
