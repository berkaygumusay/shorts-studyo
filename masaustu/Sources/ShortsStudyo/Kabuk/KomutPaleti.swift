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

extension PaletSirasi {
    /// Seçim duyurusu (saf): kayıt, durum ve sıra. Aynı metin art arda duyurulmaz.
    func duyuru(_ i: Int) -> String {
        guard let k = komut(i) else { return "Sonuç yok" }
        return "\(k.baslik), \(k.sag), \(i + 1) / \(duz.count)"
    }

    /// Alta solma: gerçek kaydırma konumuna bağlı. İçeriğin alt kenarı görünür alanın altında kaldıkça sürer; son satır görününce yok.
    /// `icerikAlt`: içeriğin alt kenarı, kaydırma alanının üst kenarına göre (kaydırdıkça küçülür).
    static func altaDevamVar(icerikAlt: CGFloat, gorunurYukseklik: CGFloat) -> Bool { icerikAlt - gorunurYukseklik > 1 }
}

private struct PaletIcerikAnahtari: PreferenceKey {
    static let defaultValue: CGFloat? = nil
    static func reduce(value: inout CGFloat?, nextValue: () -> CGFloat?) { value = nextValue() ?? value }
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
    @State private var icerikAlt: CGFloat?
    @State private var sonDuyuru: String?
    @FocusState private var odakta: Bool
    @Namespace private var oynatma
    @Environment(\.onizlemePaletSorgusu) private var onizlemeSorgusu

    private var sira: PaletSirasi {
        let kesit = model.kesitAkisi
        let hepsi = paletKayitlari(durum: kesit ? model.durum : nil, isPaketi: kesit ? model.seciliIsPaketi : nil,
                                   paketler: kesit ? model.paketListesi.paketler : [], paketDizini: kesit ? model.seciliPaketDizini : nil,
                                   yetenekler: model.yetenekler).filter { kayit in
            switch kayit.eylem {
            case .git(.kitaplik): return kesit || model.yetenek("muzik_kitapligi")
            case .git(let rota): return model.rotaKullanilabilir(rota)
            case .yeniKesif: return kesit
            case .ayarlar, .finderdaGoster: return true
            }
        }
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
        // Sorgu değişince seçim ilk satıra döner ve sonuç duyurulur.
        .onChange(of: sorgu) { _, _ in
            let yeni = sira
            secim = yeni.duz.first?.eylem
            sonIndeks = 0
            duyur(yeni.duyuru(0))
        }
        // Kayıt kimliği değişince (indeks aynı kalsa da) seçim güncellenir ve duyurulur.
        .onChange(of: s.komut(i)?.eylem) { _, yeni in
            sonIndeks = i
            if let yeni, secim != yeni { secim = yeni }
            duyur(s.duyuru(i))
        }
        .onChange(of: i) { _, yeni in
            sonIndeks = yeni
            if let k = s.komut(yeni), secim != k.eylem { secim = k.eylem }
            duyur(s.duyuru(yeni))
        }
        .onExitCommand { uygulama.paletKapat() }
    }

    private func duyur(_ metin: String) {
        guard metin != sonDuyuru else { return }
        sonDuyuru = metin
        AccessibilityNotification.Announcement(metin).post()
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
                .accessibilityHint(Text(verbatim: s.duyuru(i)))   // yazılan metni gölgelemez (değer değil, ipucu)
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
                .background {
                    GeometryReader { g in Color.clear.preference(key: PaletIcerikAnahtari.self, value: g.frame(in: .named(Self.kaydirmaAdi)).maxY) }
                }
            }
            .coordinateSpace(name: Self.kaydirmaAdi)
            .onPreferenceChange(PaletIcerikAnahtari.self) { icerikAlt = $0 }
            .scrollIndicators(.never)
            .frame(height: s.listeYuksekligi())
            .overlay(alignment: .bottom) {
                // Altta daha fazla satır varken yumuşak solma; gerçek kaydırma konumuna bağlı (son satır görününce kalkar).
                if PaletSirasi.altaDevamVar(icerikAlt: icerikAlt ?? s.icerikYuksekligi, gorunurYukseklik: s.listeYuksekligi()) {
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

    private static let kaydirmaAdi = "paletKaydirma"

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
