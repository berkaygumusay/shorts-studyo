import SwiftUI
import AppKit
import StudyoCekirdek

extension BittiEylemleri {
    /// Gerçek sistem: Finder'da seç, panoya yaz. Hiçbir şey yüklenmez ya da başka yerde açılmaz.
    static let sistem = BittiEylemleri(
        kopyala: { yol in
            let p = NSPasteboard.general
            p.clearContents()
            return p.setString(yol, forType: .string)
        },
        goster: { url in NSWorkspace.shared.activateFileViewerSelecting([url]) })
}

private enum BittiSekmesi: String {
    case kontrol = "Kontrol"
    case cekimler = "Çekimler"
    case varyantlar = "Varyantlar"
    case kareler = "Kareler"
}

/// Bitmiş işi ve önceki video paketini incelemek için ortak ekran.
struct BittiEkrani: View {
    private let isOturumu: IsOturumu?
    private let gorselAnahtari: String
    @Environment(\.sayfaPayi) private var sayfaPayi
    @Environment(\.gorselYukle) private var agaCik
    @Environment(\.bittiOnizlemeBaslangici) private var onizleme
    @State private var o: any BittiKaynagi
    @State private var video = VideoYoneticisi()
    @State private var kontrol: YetenekliOkuma<KontrolRaporuV3>?
    @State private var cekimler: YetenekliOkuma<CekimListesi>?
    @State private var b4: BittiB4Oturumlari?
    @State private var muzikPaneliAcik = false
    @State private var guvenliAlan = false
    @State private var kapakSurumu = 0
    @State private var secim: BittiSekmesi = .kontrol

    init(isOturumu: IsOturumu) {
        self.isOturumu = isOturumu
        gorselAnahtari = isOturumu.ad
        _o = State(initialValue: isOturumu.bittiOturumu(eylemler: .sistem))
        _kontrol = State(initialValue: isOturumu.kontrolOkuma())
        _cekimler = State(initialValue: isOturumu.cekimOkuma())
        _b4 = State(initialValue: BittiB4Oturumlari(isOturumu: isOturumu))
    }

    init(paketOturumu: PaketOturumu) {
        isOturumu = nil
        gorselAnahtari = paketOturumu.kimlik
        _o = State(initialValue: paketOturumu)
        _kontrol = State(initialValue: paketOturumu.kontrolOkuma())
    }

    var body: some View {
        ZStack {
            if !o.yuklendi {
                IlkYukleme(durum: { (o.yuklemeHatasi, o.okuyor) }, yenile: { o.yenidenOku() }, yuklenemedi: o.yuklenemediIletisi)
            } else {
                VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                    ustBolum
                    studyoGovdesi
                }
                .padding(.horizontal, sayfaPayi)
                .padding(.top, Tema.Bosluk.xs)
                .padding(.bottom, Tema.Bosluk.l)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Tema.tuval)
        // Oynatıcı yalnız kilit yokken açık; kilit perdesi gelince, ekran bırakılınca ya da kayıt değişince kapatılır.
        .onChange(of: o.videoAcik, initial: true) { _, acik in videoyuAyarla(acik) }
        // Pencere yeniden açıldığında videoAcik değişmemiş olsa da oynatıcı yeniden kurulur.
        .onAppear {
            if video.oynatici == nil { videoyuAyarla(o.videoAcik) }
            kontrol?.baslat()
            cekimler?.baslat()
            b4?.yayin.baslat()
            switch onizleme {
            case .varyant?: secim = .varyantlar
            case .muzik?: muzikPaneliAcik = true
            case .cekim?: secim = .cekimler
            case .yayin?, .karar?, nil: break
            }
        }
        .onDisappear {
            kontrol?.durdur()
            cekimler?.durdur()
            b4?.yayin.durdur()
            video.kapat()
            o.kapat()
        }
        .onChange(of: yayinOkunabilir) { _, mevcut in
            if mevcut { b4?.yayin.baslat() } else { b4?.yayin.durdur() }
        }
        .onChange(of: b4?.model.yetenek("cekimler")) { _, mevcut in
            if mevcut == true, cekimler?.durum == .gizli { cekimler?.baslat() }
        }
        .onChange(of: b4?.muzik.okuma.deger) { _, durum in
            if durum?.durum == "bitti" {
                isOturumu?.yukleyici.yenile()
                kontrol?.yenile()
                yayinPaketiDegisti()
                videoyuAyarla(o.videoAcik)
            }
        }
        .onChange(of: b4?.cekim.okuma.deger) { _, durum in
            if durum?.durum == "bitti" {
                cekimler?.yenile()
                kontrol?.yenile()
                yayinPaketiDegisti()
                videoyuAyarla(o.videoAcik)
            }
        }
    }

    private func yayinPaketiDegisti() {
        kapakSurumu += 1
        b4?.yayin.yenile()
    }

    private func videoyuAyarla(_ acik: Bool) {
        guard agaCik else { return }   // ekran dışı önizleme: ağa çıkılmaz
        if acik && o.videoYokIletisi == nil { video.ac(url: o.videoURL, cerez: o.videoCerezi()) } else { video.kapat() }
    }

    private var ustBolum: some View {
        let b = baslikBol(o.baslik)
        let baslikEnAz: CGFloat? = o.paketVar && muzikDegisimiVar ? 180 : nil
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(alignment: .top, spacing: Tema.Boy.oluk) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: b.ana).font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                        .lineLimit(1).accessibilityAddTraits(.isHeader)
                    if let alt = b.alt {
                        Text(verbatim: alt).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    }
                    if let not = o.baslikNotu {
                        Rozet(metin: not, tur: .bilinmiyor)
                    }
                }
                .frame(minWidth: baslikEnAz, maxWidth: .infinity, alignment: .leading)

                ViewThatFits(in: .horizontal) {
                    HStack(spacing: Tema.Bosluk.s) {
                        if o.paketVar { paketEylemleri }
                        incelemeEylemleri
                    }
                    .fixedSize()
                    VStack(alignment: .trailing, spacing: Tema.Bosluk.s) {
                        if o.paketVar {
                            HStack(spacing: Tema.Bosluk.s) { paketEylemleri }
                        }
                        HStack(spacing: Tema.Bosluk.s) { incelemeEylemleri }
                    }
                    .fixedSize()
                }
                .layoutPriority(1)
            }
            if let sonuc = o.eylemSonucu {
                if sonuc.tamam {
                    Text(verbatim: sonuc.ileti).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
                } else {
                    HataKutusu(ileti: sonuc.ileti)
                }
            }
            if let b4 { B4DurdurmaNotu(oturum: b4.durdurma) }
        }
    }

    @ViewBuilder private var paketEylemleri: some View {
        Button { o.finderdaGoster() } label: { Text(verbatim: "Finder'da göster") }
            .dugme(.birincil, .orta)
    }

    @ViewBuilder private var incelemeEylemleri: some View {
        Button { o.raporuAc() } label: { Text(verbatim: "Kontrol raporu") }
            .dugme(.ikincil, .orta)
        if muzikDegisimiVar {
            Button("Müziği değiştir") { muzikPaneliAcik.toggle() }
                .dugme(.ikincil, .orta)
                .accessibilityValue(Text(verbatim: muzikPaneliAcik ? "açık" : "kapalı"))
        }
    }

    private var muzikDegisimiVar: Bool {
        guard let b4, let kayit = isOturumu?.veri?.kayit, kayit.asama == .bitti else { return false }
        return b4.model.yetenek("muzik_kitapligi")
            && muzikDegistirilebilir(kayit, bitmisteDegistirmeVar: b4.model.yetenek("muzik_degistir"))
    }

    private var yayinOkunabilir: Bool {
        guard let model = b4?.model else { return false }
        return model.yetenek("yayin_paketi") || model.yetenek("yayin_varyasyonlari")
    }

    private var studyoGovdesi: some View {
        GeometryReader { alan in
            let panelPayi = Tema.Boy.studyoPanelEnAz + Tema.Boy.oluk
            let solEn = max(0, min(alan.size.width - panelPayi, alan.size.width * 0.44))
            let galeriPayi = Tema.Bosluk.m * 2
            let denetimPayi = Tema.Boy.dugmeKucuk + Tema.Bosluk.s
            let notPayi = guvenliAlan ? Tema.Bosluk.xl : 0
            let boy = max(0, min(Tema.Boy.oynaticiEnCok,
                                 alan.size.height - denetimPayi - notPayi - galeriPayi,
                                 (solEn - galeriPayi) / Tema.Boy.afisOrani))

            HStack(alignment: .top, spacing: Tema.Boy.oluk) {
                VideoSutunu(o: o, video: video, agaCik: agaCik, guvenliAlan: $guvenliAlan, boy: boy,
                            gorselAnahtari: gorselAnahtari, yenidenDene: { videoyuAyarla(o.videoAcik) })
                    .frame(width: solEn)
                yanPanel
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private var sekmeler: [(deger: BittiSekmesi, baslik: String)] {
        var gorunen: [BittiSekmesi] = []
        if let kontrol, kontrol.durum != .gizli { gorunen.append(.kontrol) }
        if let cekimler, cekimler.durum != .gizli { gorunen.append(.cekimler) }
        if b4?.model.yetenek("varyantlar") == true { gorunen.append(.varyantlar) }
        gorunen.append(.kareler)
        return gorunen.map { (deger: $0, baslik: $0.rawValue) }
    }

    private var yanPanel: some View {
        ScrollViewReader { vekil in
            KaydirmaAlani {
                VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                    YayinKararPaneli(oturum: yayinOkunabilir ? b4?.yayin : nil, metinler: o.yayinMetinleri,
                                    yukleme: o.yuklemeKaydi, kapakAdayiOku: b4?.kapakAdayiOku, kapakSurumu: kapakSurumu)
                    ayrintilar.id("ayrintilar")
                }
                .padding(.horizontal, Tema.Bosluk.xs)
                .padding(.bottom, Tema.Bosluk.m)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .onChange(of: muzikPaneliAcik) { _, acik in
                if acik { vekil.scrollTo("ayrintilar", anchor: .top) }
            }
            .onChange(of: b4?.yayin.okuma.deger, initial: true) { _, paket in
                guard paket != nil else { return }
                switch onizleme {
                case .cekim?, .muzik?, .varyant?: vekil.scrollTo("ayrintilar", anchor: .top)
                default: break
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private var ayrintilar: some View {
        let secenekler = sekmeler
        let gecerliSecim = Binding(get: { secenekler.contains { $0.deger == secim } ? secim : (secenekler.first?.deger ?? .kareler) },
                                  set: { secim = $0 })
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "Ayrıntılar").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            yapimBilgileri
            if muzikPaneliAcik, muzikDegisimiVar, let b4, let yanit = isOturumu?.veri {
                MuzikDegisimPaneli(oturum: b4.muzik, muzikler: b4.muzikler,
                                  varyantlar: b4.model.yetenek("varyantlar") ? b4.varyant.okuma : nil,
                                  yanit: yanit,
                                  baskaDegisimSuruyor: b4.cekim.uretim.bekliyor || (gecerliSecim.wrappedValue == .cekimler && b4.cekimSuruyor))
            }
            let segment = Segment(secenekler: secenekler, secim: gecerliSecim, etiket: "Video inceleme sekmeleri")
            ViewThatFits(in: .horizontal) {
                segment
                ScrollView(.horizontal) { segment.padding(Tema.Bosluk.xs) }
                    .fixedSize(horizontal: false, vertical: true)
            }
            sekmeIcerigi(gecerliSecim.wrappedValue)
                .frame(maxWidth: .infinity, alignment: .leading)
                .id(gecerliSecim.wrappedValue)
            YayinPaketiAyrintilari(veri: b4?.yayin.okuma.deger, metinler: o.yayinMetinleri,
                                  paket: o.paket, isAdi: isOturumu?.ad)
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    @ViewBuilder private var yapimBilgileri: some View {
        if let yanit = isOturumu?.veri, yanit.stil != nil || yanit.muzik != nil {
            AkisDuzeni(aralik: Tema.Bosluk.s) {
                if let stil = yanit.stil {
                    Rozet(metin: "Stil: \(stil)", tur: .notr)
                }
                if let muzik = yanit.muzik {
                    if muzik.gecici {
                        Rozet(metin: "Geçici müzik", tur: .notr)
                    } else if let ad = muzik.ad {
                        Rozet(metin: "Müzik: \(ad)", tur: .notr)
                    } else {
                        Text(verbatim: "Müzik: bilinmiyor")
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                }
            }
        }
    }

    @ViewBuilder private func sekmeIcerigi(_ secim: BittiSekmesi) -> some View {
        switch secim {
        case .kontrol:
            if let kontrol {
                switch kontrol.durum {
                case .gizli: EmptyView()
                case .yukleniyor: YukleniyorDurumu()
                case .hata(let h): HataKutusu(ileti: h)
                case .hazir(let r):
                    if r.varMi {
                        KontrolIcerigi(rapor: r)
                    } else {
                        BilgiKutusu(metin: "Yapısal kontrol raporu yok; düz raporu aç.")
                    }
                }
            }
        case .cekimler:
            let yeniden = b4.flatMap { $0.model.yetenek("cekim_yeniden") ? $0 : nil }
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                if let yeniden { CekimYenidenDurumSeridi(oturum: yeniden.cekim) }
                if let cekimler {
                    switch cekimler.durum {
                    case .gizli: EmptyView()
                    case .yukleniyor: YukleniyorDurumu()
                    case .hata(let h): HataKutusu(ileti: h)
                    case .hazir(let l):
                        if l.varMi {
                            CekimIcerigi(liste: l, yeniden: yeniden?.cekim,
                                        varyantlar: yeniden.flatMap {
                                            $0.model.yetenek("varyantlar") ? $0.varyant.okuma : nil
                                        },
                                        degisimSuruyor: yeniden.map {
                                            $0.cekim.okuma.deger == nil || $0.cekimSuruyor || $0.muzik.muzikKaydi.bekliyor
                                                || (muzikPaneliAcik && muzikDegisimiVar && $0.muzikSuruyor)
                                        } ?? false)
                        } else {
                            BilgiKutusu(metin: "Çekim tablosu yok.")
                        }
                    }
                }
            }
        case .varyantlar:
            if let b4, b4.model.yetenek("varyantlar") {
                VaryantlarIcerigi(oturum: b4.varyant, videoURL: b4.varyantVideoURL,
                                 cerez: { o.videoCerezi() }, oynatilabilir: !b4.model.kilitli)
            }
        case .kareler:
            karelerIcerigi
        }
    }

    private var karelerIcerigi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            if !o.kareUyarilari.isEmpty {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    KenarBasligi(metin: "Son bakışta emin olunmayan kareler")
                    ForEach(o.kareUyarilari.indices, id: \.self) { i in
                        Text(verbatim: o.kareUyarilari[i])
                            .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).textSelection(.enabled)
                    }
                }
            }
            HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                GorselAlani(baslik: "Kanca karesi", yukleyici: o.kancaGorseli, enYukseklik: Tema.Boy.studyoGorselBoy)
                    .frame(maxWidth: Tema.Boy.studyoKancaEn)
                GorselAlani(baslik: "Kare sayfası", yukleyici: o.karelerGorseli, enYukseklik: Tema.Boy.studyoGorselBoy)
            }
        }
    }
}

private struct VideoSutunu: View {
    let o: any BittiKaynagi
    let video: VideoYoneticisi
    let agaCik: Bool
    @Binding var guvenliAlan: Bool
    let boy: CGFloat
    let gorselAnahtari: String
    let yenidenDene: () -> Void

    var body: some View {
        let en = boy * Tema.Boy.afisOrani
        VStack(spacing: Tema.Bosluk.s) {
            VideoAlani(o: o, video: video, agaCik: agaCik, guvenliAlan: guvenliAlan,
                       gorselAnahtari: gorselAnahtari, yenidenDene: yenidenDene)
                .frame(width: en, height: boy)
                .frame(maxWidth: .infinity)

            HStack(spacing: Tema.Bosluk.xs) {
                Toggle(isOn: $guvenliAlan) {
                    Text(verbatim: "Güvenli alan").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
                .toggleStyle(.switch).controlSize(.small)
                Spacer(minLength: 0)
                Button { video.kareGeri() } label: { Image(systemName: "backward.frame") }
                    .dugme(.simge, .kucuk).disabled(video.oynatici == nil)
                    .help(Text(verbatim: "Bir kare geri")).accessibilityLabel(Text(verbatim: "Bir kare geri"))
                Button { video.kareIlerle() } label: { Image(systemName: "forward.frame") }
                    .dugme(.simge, .kucuk).disabled(video.oynatici == nil)
                    .help(Text(verbatim: "Bir kare ileri")).accessibilityLabel(Text(verbatim: "Bir kare ileri"))
            }
            .frame(maxWidth: max(en, Tema.Boy.studyoOynaticiSutunEnAz))

            if guvenliAlan {
                Text(verbatim: "Yaklaşık Shorts arayüz alanı")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    .frame(maxWidth: max(en, Tema.Boy.studyoOynaticiSutunEnAz), alignment: .leading)
            }
        }
        .padding(Tema.Bosluk.m)
        .frame(maxWidth: .infinity)
        .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
    }
}

private struct VideoAlani: View {
    let o: any BittiKaynagi
    let video: VideoYoneticisi
    let agaCik: Bool
    let guvenliAlan: Bool
    let gorselAnahtari: String
    let yenidenDene: () -> Void
    @Environment(\.onizlemeGorseli) private var onizlemeGorseli

    var body: some View {
        let cerceve = RoundedRectangle(cornerRadius: Tema.Kose.kart)
        let videoYok = o.videoYokIletisi
        let videoHatasi = video.hata
        ZStack {
            cerceve.fill(Tema.tuval)
            if videoYok == nil, videoHatasi == nil {
                if agaCik, o.videoAcik {
                    OynaticiGorunumu(oynatici: video.oynatici)
                        .accessibilityLabel(Text(verbatim: "Bitmiş video"))
                } else if !agaCik, let kare = onizlemeGorseli?(gorselAnahtari, Tema.Boy.afisOrani) {
                    Image(nsImage: kare).resizable().scaledToFill().accessibilityHidden(true)
                } else if !agaCik {
                    Image(systemName: "play.fill").font(Tema.Yazi.goruntu).foregroundStyle(Tema.solukGumus)
                        .accessibilityHidden(true)
                }
            }
            if guvenliAlan {
                GuvenliAlanBindirmesi()
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
            if let m = videoYok {
                Text(verbatim: m).font(Tema.Yazi.kucuk).foregroundStyle(Tema.acik).multilineTextAlignment(.center)
                    .textSelection(.enabled).padding(Tema.Bosluk.m)
            } else if let m = videoHatasi {
                VStack(spacing: Tema.Bosluk.s) {
                    Text(verbatim: m).font(Tema.Yazi.kucuk).foregroundStyle(Tema.acik).multilineTextAlignment(.center)
                        .textSelection(.enabled)
                    Button { yenidenDene() } label: { Text(verbatim: "Yeniden dene") }
                        .dugme(.ikincil, .kucuk)
                }
                .padding(Tema.Bosluk.m)
            }
        }
        .clipShape(cerceve)
    }
}

private struct GuvenliAlanBindirmesi: View {
    var body: some View {
        Canvas { baglam, boyut in
            let ust = boyut.height * 0.12
            let alt = boyut.height * 0.78
            let sag = boyut.width * 0.85
            let sinir = Path { yol in
                yol.move(to: CGPoint(x: 0, y: ust))
                yol.addLine(to: CGPoint(x: sag, y: ust))
                yol.addLine(to: CGPoint(x: sag, y: alt))
                yol.addLine(to: CGPoint(x: 0, y: alt))
            }
            var tarama = sinir
            tarama.addLine(to: CGPoint(x: 0, y: boyut.height))
            tarama.addLine(to: CGPoint(x: boyut.width, y: boyut.height))
            tarama.addLine(to: CGPoint(x: boyut.width, y: 0))
            tarama.addLine(to: .zero)
            tarama.closeSubpath()
            baglam.fill(tarama, with: .color(Tema.guvenliAlanZemin))
            baglam.stroke(sinir, with: .color(Tema.acik),
                          style: StrokeStyle(lineWidth: Tema.Boy.studyoCizgi, dash: Tema.Boy.guvenliAlanKesik))
        }
    }
}

private struct KontrolIcerigi: View {
    let rapor: KontrolRaporuV3

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            HStack(spacing: Tema.Bosluk.s) {
                if let gecti = rapor.gecti {
                    IsaretGorunumu(isaret: gecti ? .bitti : .hata)
                    Text(verbatim: gecti ? "Kontrolden geçti" : "Kontrolden geçmedi")
                        .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                } else {
                    Text(verbatim: "Sonuç bilinmiyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                }
                Spacer(minLength: 0)
                Text(verbatim: "\(rapor.dusen.count) düşen, \(rapor.uyari.count) uyarı")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
            ForEach(rapor.maddeler.indices, id: \.self) { i in
                let madde = rapor.maddeler[i]
                HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                    sonucRozeti(madde.tur).fixedSize()
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: madde.madde).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                        if !madde.ayrinti.isEmpty {
                            Text(verbatim: madde.ayrinti).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                        }
                    }
                }
            }
            if !rapor.liste.isEmpty {
                KenarBasligi(metin: "Bakılacaklar")
                ForEach(rapor.liste.indices, id: \.self) { i in
                    let soru = rapor.liste[i]
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: "\(soru.no). \(soru.soru)").font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                        Text(verbatim: soru.cevap).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                }
            }
        }
    }

    private func sonucRozeti(_ tur: KontrolSonucu) -> Rozet {
        switch tur {
        case .evet: Rozet(metin: "Evet", tur: .notr, simge: "checkmark")
        case .hayir: Rozet(metin: "Hayır", tur: .hata, simge: "xmark")
        case .uyari: Rozet(metin: "Uyarı", tur: .bilinmiyor, simge: "exclamationmark.triangle")
        case .bilgi: Rozet(metin: "Bilgi", tur: .notr)
        case .yok: Rozet(metin: "—", tur: .bilinmiyor)
        case .bilinmiyor: Rozet(metin: "?", tur: .bilinmiyor)
        }
    }
}

private struct CekimIcerigi: View {
    let liste: CekimListesi
    let yeniden: CekimYenidenOturumu?
    let varyantlar: YetenekliOkuma<VaryantListesi>?
    let degisimSuruyor: Bool
    @Environment(\.bittiOnizlemeBaslangici) private var onizleme
    @State private var acikSira: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            if !liste.kaynaklarVar {
                Text(verbatim: "Ham kaynak videolar silindi; çekimler yeniden üretilemez.")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
            CekimZamanSeridi(liste: liste)
            ForEach(liste.cekimler.indices, id: \.self) { i in
                cekimSatiri(liste.cekimler[i])
            }
            KenarBasligi(metin: "Kaynaklar")
            ForEach(liste.kaynaklar.indices, id: \.self) { i in
                kaynakSatiri(liste.kaynaklar[i])
            }
        }
        .onAppear {
            if case .cekim(let sira)? = onizleme, yeniden != nil, liste.kaynaklarVar { acikSira = sira }
        }
        .onChange(of: yeniden != nil && liste.kaynaklarVar, initial: true) { _, kaynaklarVar in
            yeniden?.kaynaklarVar = kaynaklarVar
            if !kaynaklarVar { acikSira = nil }
        }
    }

    private func cekimSatiri(_ c: Cekim) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                Text(verbatim: "\(c.sira + 1)").font(Tema.gunlukKucuk).foregroundStyle(Tema.solukGumus)
                    .frame(height: Tema.Boy.rozet)
                AkisDuzeni(aralik: Tema.Bosluk.xs) {
                    if let bas = c.bas, let son = c.son {
                        Text(verbatim: "\(cekimSuresi(bas))–\(cekimSuresi(son)) sn")
                            .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).frame(height: Tema.Boy.rozet)
                    } else {
                        Text(verbatim: "Zaman: bilinmiyor")
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).frame(height: Tema.Boy.rozet)
                    }
                    if let kaynak = c.kaynak {
                        Rozet(metin: kaynak)
                    } else {
                        Text(verbatim: "Kaynak: bilinmiyor")
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).frame(height: Tema.Boy.rozet)
                    }
                    if c.altyazi { Rozet(metin: "Altyazı") }
                    ForEach(c.katmanlar.indices, id: \.self) { i in Rozet(metin: c.katmanlar[i]) }
                    if c.hiz != 1 { Rozet(metin: "\(c.hiz)x") }
                }
                if yeniden != nil, liste.kaynaklarVar, acikSira != c.sira {
                    Spacer(minLength: 0)
                    Button("Yeniden üret") { acikSira = c.sira }
                        .dugme(.sessiz, .kucuk)
                        .fixedSize()
                        .disabled(degisimSuruyor)
                        .accessibilityLabel(Text(verbatim: "Çekim \(c.sira + 1) yeniden üret"))
                }
            }
            ForEach(c.oneriler.indices, id: \.self) { i in
                Text(verbatim: c.oneriler[i].aciklama).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
            }
            if let yeniden, liste.kaynaklarVar, acikSira == c.sira {
                CekimYenidenFormu(oturum: yeniden, varyantlar: varyantlar, sira: c.sira, degisimSuruyor: degisimSuruyor,
                                  kapat: { acikSira = nil })
            }
        }
    }

    private func kaynakSatiri(_ k: CekimKaynagi) -> some View {
        let baglanti = k.url.flatMap(guvenliBaglanti)
        let etiket = Text(verbatim: k.etiket ?? "bilinmiyor")
            .underline(baglanti != nil)
            .font(k.etiket == nil ? Tema.Yazi.kucuk : Tema.Yazi.ikincil)
            .foregroundStyle(k.etiket == nil ? Tema.solukGumus : Tema.ortaGumus)
        return HStack(spacing: Tema.Bosluk.s) {
            Rozet(metin: k.harf).fixedSize()
            if let kanal = k.kanal {
                Text(verbatim: kanal).foregroundStyle(Tema.acik)
            } else {
                Text(verbatim: "bilinmiyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
            if let baglanti {
                Link(destination: baglanti) { etiket }
                    .accessibilityLabel(Text(verbatim: k.etiket ?? "Kaynağı aç"))
            } else {
                etiket
            }
        }
        .font(Tema.Yazi.ikincil)
    }
}

private struct CekimZamanSeridi: View {
    let liste: CekimListesi

    var body: some View {
        VStack(spacing: Tema.Bosluk.xs) {
            if let toplam = liste.sureSn, toplam > 0, !liste.cekimler.isEmpty {
                let sureler = liste.cekimler.compactMap(\.sure)
                let esitPay = 1.0 / Double(liste.cekimler.count)
                GeometryReader { alan in
                    HStack(spacing: 0) {
                        ForEach(liste.cekimler.indices, id: \.self) { i in
                            let c = liste.cekimler[i]
                            let pay = sureler.count == liste.cekimler.count ? min(sureler[i] / toplam, 1) : esitPay
                            let en = alan.size.width * CGFloat(pay)
                            Rectangle().fill(Tema.yuzey3)
                                .overlay {
                                    Text(verbatim: c.kaynak ?? "bilinmiyor")
                                        .font(c.kaynak == nil ? Tema.Yazi.kucuk : Tema.Yazi.kucukKalin)
                                        .foregroundStyle(c.kaynak == nil ? Tema.solukGumus : Tema.acik)
                                        .lineLimit(1)
                                }
                                .overlay(alignment: .trailing) {
                                    if i < liste.cekimler.count - 1 {
                                        Rectangle().fill(Tema.tuval).frame(width: Tema.Boy.studyoCizgi)
                                    }
                                }
                                .frame(width: en)
                                .clipped()
                        }
                    }
                    .frame(width: alan.size.width, height: alan.size.height, alignment: .leading)
                    .clipped()
                }
                .frame(height: Tema.Boy.cekimSeridi)
                .background(Tema.yuzey1, in: Rectangle())
                .accessibilityHidden(true)
            }

            HStack {
                if liste.sureSn != nil { Text(verbatim: "0") }
                Spacer()
                Text(verbatim: liste.sureSn.map { "\(cekimSuresi($0)) sn" } ?? "Süre bilinmiyor")
            }
            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
        }
    }
}

func cekimSuresi(_ saniye: Double) -> String {
    saniye.formatted(.number.precision(.fractionLength(1)).locale(Locale(identifier: "tr_TR")))
}
