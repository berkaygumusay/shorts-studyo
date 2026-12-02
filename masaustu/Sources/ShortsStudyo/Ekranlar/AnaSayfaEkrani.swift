import SwiftUI
import AVKit
import StudyoCekirdek

private struct AnaOynatmaOnizlemeAnahtari: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var anaOynatmaOnizlemesi: Bool {
        get { self[AnaOynatmaOnizlemeAnahtari.self] }
        set { self[AnaOynatmaOnizlemeAnahtari.self] = newValue }
    }
}

private struct AnaKuyrukEklemeAnahtari: EnvironmentKey { static let defaultValue: String? = nil }
extension EnvironmentValues {
    var anaKuyrukEklemeHedefi: String? {
        get { self[AnaKuyrukEklemeAnahtari.self] }
        set { self[AnaKuyrukEklemeAnahtari.self] = newValue }
    }
}

/// Ana sayfa. Kahraman `switch` dışındadır: yükleniyor, dolu ve boş
/// hâller arasında kimliği, yazılan metni, odağı ve isteği korunur. İçerik `anaSayfa(durum:paketler:)` saf türetiminden gelir.
/// Düzen 12 sütunlu ızgara (oluk 16); içerik genişliği tam dolar.
struct AnaSayfaEkrani: View {
    @Environment(\.kanalMedyaOkuyucu) private var kanalMedyaOkuyucu
    let model: StudyoModeli
    let uygulama: UygulamaModeli
    @Environment(\.sayfaPayi) private var pay
    @Environment(\.accessibilityReduceMotion) private var azalt
    @Environment(\.anaOynatmaOnizlemesi) private var oynatmaOnizlemesi
    @Environment(\.anaKuyrukEklemeHedefi) private var onizlemeEklemeHedefi
    @FocusState private var odakliAfis: Rota?
    @State private var oynayan: Rota?
    @State private var video = VideoYoneticisi()
    @State private var kuyruk: KuyrukOturumu

    private static let bekleyenEnCok = 4
    private static let ornekler = ["GTA 6", "Red Dead Redemption 2", "Zelda", "Elden Ring"]
    private var oluk: CGFloat { Tema.Boy.oluk }

    init(model: StudyoModeli, uygulama: UygulamaModeli) {
        self.model = model
        self.uygulama = uygulama
        _kuyruk = State(initialValue: model.kuyrukOturumu())
    }

    var body: some View {
        let paketler = model.paketListesi
        let temelDurum = anaSayfaDurumu(durum: model.durum, ulasilamiyor: model.ulasilamiyor, hata: model.hata,
                                       paketlerYuklendi: paketler.yuklendi, paketler: paketler.paketler)
        let kayitlar = kenarBolumleri(durum: model.durum, paketler: paketler.paketler).tumu
        let suren = AnaKuyrukIcerigi(kayitlar: kayitlar, liste: kuyruk.okuma.deger,
                                     yetenekVar: model.yetenek("kuyruk"), sira: model.durum?.sira,
                                     paralelVar: model.yetenek("paralel_uretim"))
        let durum: AnaSayfaDurumu = model.durum != nil && suren.gorunur ? .dolu : temelDurum
        let sayfa: AnaSayfa? = durum == .dolu ? anaSayfa(durum: model.durum, paketler: paketler.paketler) : nil
        GeometryReader { g in
            let en = max(0, g.size.width - 2 * pay)
            // Arama alanı ve çipler 12 sütunlu ızgaranın 8. sütun sonunda biter (dar pencerede tam genişlik).
            let kahramanEn = en >= Tema.Boy.kahramanIzgaraEsigi ? AnaMetin.izgaraGenisligi(8, toplam: en, oluk: oluk) : en
            KaydirmaAlani {
                VStack(alignment: .leading, spacing: 0) {
                    OyunKahramani(model: model, sonOyunlar: sayfa?.sonOyunlar ?? [], ornekler: durum == .bos ? Self.ornekler : [], genislik: kahramanEn)
                        .padding(.top, ustPay(g.size.height, bos: durum == .bos))
                    switch durum {
                    case .yukleniyor:
                        Iskelet(en: en).padding(.top, Tema.Boy.bolumAra)
                    case .hata:
                        hataBlogu.padding(.top, Tema.Boy.bolumAra + Tema.Bosluk.s)
                    case .bos:
                        AnaSayfaAdimlari(genislik: kahramanEn).padding(.top, Tema.Bosluk.xxl + Tema.Bosluk.s)
                    case .dolu:
                        if let s = sayfa { icerik(s, suren: suren, en: en, govde: g.size.height).padding(.top, Tema.Boy.bolumAra) }
                    }
                }
                .padding(.horizontal, pay)
                .padding(.bottom, Tema.Bosluk.xxl)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onAppear {
            kuyruk.okuma.baslat()
            if oynatmaOnizlemesi { oynayan = sayfa?.sonVideolar.first?.rota }
        }
        .onDisappear {
            oynatmayiKapat()
            kuyruk.okuma.durdur()
        }
        .onChange(of: model.yetenek("kuyruk")) { kuyruk.okuma.baslat() }
        .onChange(of: model.durum) { kuyruk.okuma.yenile() }
        .onChange(of: kuyruk.hata) { onceki, hata in
            if let hata {
                uygulama.eylemHatasi = hata
            } else if uygulama.eylemHatasi == onceki {
                uygulama.eylemHatasi = nil
            }
        }
        .onChange(of: model.kilitli) { _, kilitli in
            if kilitli { oynatmayiKapat() }
        }
        .onChange(of: model.silmeOnayi != nil) { _, acik in
            if acik { oynatmayiKapat() }
        }
        .onChange(of: video.bitti) { _, bitti in
            if bitti { oynatmayiKapat() }
        }
        .onChange(of: video.hata) { _, hata in
            if let hata {
                uygulama.eylemHatasi = hata
                oynatmayiKapat()
            }
        }
    }

    /// Boş hâlde kahraman dikeyde üst üçte birde; dolu hâlde 20 pt.
    private func ustPay(_ yukseklik: CGFloat, bos: Bool) -> CGFloat {
        bos ? max(Tema.Bosluk.xxl, yukseklik / 3 - 96) : Tema.Boy.kahramanUstPay
    }

    /// Hata hâli: ayrıntı (sunucu/bağlantı iletisi) kabuğun üst satırında kalır, burada yalnız yeniden deneme;
    /// ulaşılamıyorsa neden kahramanın altında yazılıdır.
    private var hataBlogu: some View {
        HStack(alignment: .top, spacing: Tema.Bosluk.m) {
            Image(systemName: "exclamationmark.triangle.fill").font(Tema.Yazi.durumSimgesiKucuk).foregroundStyle(Tema.hata).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs + 2) {
                Text(verbatim: "Kayıtlar okunamadı").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
                Text(verbatim: model.ulasilamiyor ? "Sunucu birkaç saniyede bir yeniden denenir." : "Sunucu birkaç saniyede bir yeniden denenir; ayrıntı üstteki uyarıda.")
                    .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).fixedSize(horizontal: false, vertical: true)
                Button { model.yenile() } label: { Text(verbatim: "Şimdi dene") }.dugme(.ikincil, .orta).padding(.top, Tema.Bosluk.s)
            }
        }
        .accessibilityElement(children: .contain)
    }

    // MARK: Dolu içerik

    @ViewBuilder
    private func icerik(_ s: AnaSayfa, suren: AnaKuyrukIcerigi, en: CGFloat, govde: CGFloat) -> some View {
        let bekleyen = Array(s.bekleyenler.prefix(Self.bekleyenEnCok))
        let iki = en >= Tema.Boy.anaIkiSutun && !bekleyen.isEmpty && suren.gorunur
        VStack(alignment: .leading, spacing: Tema.Boy.bolumAra) {
            if iki {
                // bekleyen:canlı = 7:5 sütun
                HStack(alignment: .top, spacing: oluk) {
                    bekleyenBolumu(bekleyen, toplam: s.bekleyenler.count, genislik: AnaMetin.izgaraGenisligi(7, toplam: en, oluk: oluk))
                    surenBolumu(suren, genislik: AnaMetin.izgaraGenisligi(5, toplam: en, oluk: oluk))
                }
            } else {
                if !bekleyen.isEmpty { bekleyenBolumu(bekleyen, toplam: s.bekleyenler.count, genislik: en) }
                if suren.gorunur { surenBolumu(suren, genislik: en) }
            }
            if !s.sonVideolar.isEmpty { videoRafi(s.sonVideolar, toplam: s.sonVideoToplam, en: en, govde: govde) }
        }
    }

    private func baslik(_ metin: String, _ adet: Int) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
            SayfaBolumu(metin: metin)
            Text(verbatim: "\(adet)").font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus).monospacedDigit().accessibilityHidden(true)
        }
    }

    /// Kart ızgarası: sütun sayısı kayıt sayısını tam bölen ve genişliğe sığan en büyüğü (öksüz kart yok).
    /// Tek sütunda (satır düzeni) kart 72 pt, çok sütunda 84 pt.
    private func kartlar<K: Identifiable, V: View>(_ k: [K], genislik: CGFloat, @ViewBuilder _ kart: @escaping (K, CGFloat) -> V) -> some View {
        let c = AnaMetin.sutunlar(adet: k.count, genislik: genislik, enAz: Tema.Boy.anaKartEnAz, aralik: oluk)
        let yuk = c == 1 ? Tema.Boy.anaSatirKart : Tema.Boy.anaKart
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: oluk, alignment: .top), count: c), alignment: .leading, spacing: c == 1 ? Tema.Bosluk.m : oluk) {
            ForEach(k) { kart($0, yuk) }
        }
    }

    private func bekleyenBolumu(_ k: [KenarKaydi], toplam: Int, genislik: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
            baslik("Senden bekleyen", toplam)
            kartlar(k, genislik: genislik) { BekleyenKarti(model: model, kayit: $0, yukseklik: $1, git: uygulama.git) }
            if toplam > k.count {
                Text(verbatim: "\(toplam - k.count) kayıt daha kenar listesinde.").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
        }
        .frame(width: genislik, alignment: .topLeading)
    }

    private func surenBolumu(_ icerik: AnaKuyrukIcerigi, genislik: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
            baslik("Sürüyor", icerik.adet)
            SurenKarti(model: model, kuyruk: kuyruk, icerik: icerik, git: uygulama.git,
                       adlandir: uygulama.kenardaBaslikDuzenle, onizlemeEklemeHedefi: onizlemeEklemeHedefi)
        }
        .frame(width: genislik, alignment: .topLeading)
    }

    private func videoRafi(_ v: [KenarKaydi], toplam: Int, en: CGFloat, govde: CGFloat) -> some View {
        let d = AnaMetin.afisler(genislik: en, adet: v.count, enAz: Tema.Boy.afisEnAz, enCok: Tema.Boy.afisEnCok, aralik: oluk)
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
            baslik("Son videolar", toplam)
            ScrollViewReader { vekil in
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: oluk) {
                        ForEach(v) { kayit in
                            VideoAfisi(model: model, kayit: kayit, en: d.en,
                                       yukseklik: AnaMetin.afisYuksekligi(en: d.en, govdeYuksekligi: govde),
                                       afisOdagi: $odakliAfis, video: video, oynuyor: oynayan == kayit.rota,
                                       git: uygulama.git, adlandir: uygulama.kenardaBaslikDuzenle,
                                       oynat: { oynat(kayit.rota, kaynak: $0) },
                                       oynatmayiKapat: { if oynayan == kayit.rota { oynatmayiKapat() } })
                                .id(kayit.rota)
                        }
                    }
                    .padding(Tema.Bosluk.xs)
                }
                .padding(-Tema.Bosluk.xs)
                .scrollClipDisabled()
                .onChange(of: odakliAfis) { _, r in
                    if let r {
                        withAnimation(azalt ? nil : .easeOut(duration: Tema.Sure.secim)) { vekil.scrollTo(r) }
                    }
                }
            }
        }
    }

    private func oynat(_ rota: Rota, kaynak: MedyaKaynagi) {
        guard !model.kilitli else { return }
        oynayan = rota
        if !oynatmaOnizlemesi {
            video.ac(url: model.videoURL(kaynak), cerez: model.medyaCerezi(), okuyucu: kanalMedyaOkuyucu)
            video.oynatici?.play()
        }
    }

    private func oynatmayiKapat() {
        video.kapat()
        oynayan = nil
    }
}

/// Yükleniyor iskeleti: gerçek düzenin izi (7:5 bölünmüş iki bölüm, 84 pt kartlar, 176 pt canlı kart, afiş rafı); parlama yok.
private struct Iskelet: View {
    let en: CGFloat
    private var oluk: CGFloat { Tema.Boy.oluk }

    private func kart(_ yukseklik: CGFloat) -> some View {
        RoundedRectangle(cornerRadius: Tema.Kose.kart).fill(Tema.kartZemin).frame(height: yukseklik)
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(Tema.kartCizgi, lineWidth: 1) }
    }

    private func baslik(_ en: CGFloat) -> some View { Capsule().fill(Tema.yuzey3).frame(width: en, height: Tema.Boy.iskeletBaslik) }

    var body: some View {
        let iki = en >= Tema.Boy.anaIkiSutun
        let sol = iki ? AnaMetin.izgaraGenisligi(7, toplam: en, oluk: oluk) : en
        let sag = iki ? AnaMetin.izgaraGenisligi(5, toplam: en, oluk: oluk) : en
        let d = AnaMetin.afisler(genislik: en, adet: 12, enAz: Tema.Boy.afisEnAz, enCok: Tema.Boy.afisEnCok, aralik: oluk)
        VStack(alignment: .leading, spacing: Tema.Boy.bolumAra) {
            HStack(alignment: .top, spacing: oluk) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    baslik(Tema.Boy.iskeletBuyuk)
                    HStack(spacing: oluk) { kart(Tema.Boy.anaKart); kart(Tema.Boy.anaKart) }
                }.frame(width: sol)
                if iki {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.m) { baslik(Tema.Boy.iskeletKucuk); kart(Tema.Boy.canliKart) }.frame(width: sag)
                }
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                baslik(Tema.Boy.iskeletOrta)
                HStack(spacing: oluk) {
                    ForEach(0..<d.sigan, id: \.self) { _ in
                        RoundedRectangle(cornerRadius: Tema.Kose.kare).fill(Tema.yuzey2).frame(width: d.en, height: d.en / Tema.Boy.afisOrani)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .clipped()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "Yükleniyor"))
        .onAppear { AccessibilityNotification.Announcement("Yükleniyor").post() }
    }
}
