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
    case yayin = "Yayın"
    case kontrol = "Kontrol"
    case cekimler = "Çekimler"
    case kareler = "Kareler"
}

/// Bitmiş işi ve önceki video paketini incelemek için ortak salt okunur ekran.
struct BittiEkrani: View {
    private let isOturumu: IsOturumu?
    @Environment(\.sayfaPayi) private var sayfaPayi
    @Environment(\.gorselYukle) private var agaCik
    @State private var o: any BittiKaynagi
    @State private var video = VideoYoneticisi()
    @State private var kontrol: YetenekliOkuma<KontrolRaporuV3>?
    @State private var cekimler: YetenekliOkuma<CekimListesi>?
    @State private var guvenliAlan = false
    @State private var secim: BittiSekmesi = .yayin

    init(isOturumu: IsOturumu) {
        self.isOturumu = isOturumu
        _o = State(initialValue: isOturumu.bittiOturumu(eylemler: .sistem))
        _kontrol = State(initialValue: isOturumu.kontrolOkuma())
        _cekimler = State(initialValue: isOturumu.cekimOkuma())
    }

    init(paketOturumu: PaketOturumu) {
        isOturumu = nil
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
        }
        .onDisappear {
            kontrol?.durdur()
            cekimler?.durdur()
            video.kapat()
            o.kapat()
        }
    }

    private func videoyuAyarla(_ acik: Bool) {
        guard agaCik else { return }   // ekran dışı önizleme: ağa çıkılmaz
        if acik && o.videoYokIletisi == nil { video.ac(url: o.videoURL, cerez: o.videoCerezi()) } else { video.kapat() }
    }

    private var ustBolum: some View {
        let b = baslikBol(o.baslik)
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
                .frame(maxWidth: .infinity, alignment: .leading)

                HStack(spacing: Tema.Bosluk.s) {
                    if o.paketVar {
                        Button { o.finderdaGoster() } label: { Text(verbatim: "Finder'da göster") }
                            .dugme(.birincil, .orta)
                        Button { o.yoluKopyala() } label: { Text(verbatim: "Yolu kopyala") }
                            .dugme(.ikincil, .orta)
                    }
                    Button { o.raporuAc() } label: { Text(verbatim: "Kontrol raporu") }
                        .dugme(.ikincil, .orta)
                }
                .fixedSize(horizontal: true, vertical: false)
            }
            Text(verbatim: o.paket ?? "Paket yolu bilinmiyor")
                .font(Tema.gunlukKucuk).foregroundStyle(Tema.solukGumus).textSelection(.enabled)
                .fixedSize(horizontal: false, vertical: true)
            if let sonuc = o.eylemSonucu {
                if sonuc.tamam {
                    Text(verbatim: sonuc.ileti).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
                } else {
                    HataKutusu(ileti: sonuc.ileti)
                }
            }
        }
    }

    private var studyoGovdesi: some View {
        GeometryReader { alan in
            let panelPayi = Tema.Boy.studyoPanelEnAz + Tema.Boy.oluk
            let en = max(0, alan.size.width - panelPayi)
            let denetimPayi = Tema.Boy.dugmeKucuk + Tema.Bosluk.s
            let notPayi = guvenliAlan ? Tema.Bosluk.xl : 0
            let boy = max(0, min(Tema.Boy.oynaticiEnCok,
                                 alan.size.height - denetimPayi - notPayi,
                                 en / Tema.Boy.afisOrani))

            HStack(alignment: .top, spacing: Tema.Boy.oluk) {
                VideoSutunu(o: o, video: video, agaCik: agaCik, guvenliAlan: $guvenliAlan, boy: boy,
                            yenidenDene: { videoyuAyarla(o.videoAcik) })
                yanPanel
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private var sekmeler: [(deger: BittiSekmesi, baslik: String)] {
        var gorunen: [BittiSekmesi] = [.yayin]
        if let kontrol, kontrol.durum != .gizli { gorunen.append(.kontrol) }
        if let cekimler, cekimler.durum != .gizli { gorunen.append(.cekimler) }
        gorunen.append(.kareler)
        return gorunen.map { (deger: $0, baslik: $0.rawValue) }
    }

    private var yanPanel: some View {
        let secenekler = sekmeler
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Segment(secenekler: secenekler, secim: $secim, etiket: "Video inceleme sekmeleri")
            KaydirmaAlani {
                sekmeIcerigi.frame(maxWidth: .infinity, alignment: .leading)
            }
            .id(secim)
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .yukseltiKabi()
        .onChange(of: secenekler.map(\.deger)) { _, degerler in
            if !degerler.contains(secim) { secim = .yayin }
        }
    }

    @ViewBuilder private var sekmeIcerigi: some View {
        switch secim {
        case .yayin:
            YayinKutusu(m: o.yayinMetinleri)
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
            if let cekimler {
                switch cekimler.durum {
                case .gizli: EmptyView()
                case .yukleniyor: YukleniyorDurumu()
                case .hata(let h): HataKutusu(ileti: h)
                case .hazir(let l):
                    if l.varMi {
                        CekimIcerigi(liste: l)
                    } else {
                        BilgiKutusu(metin: "Çekim tablosu yok.")
                    }
                }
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
    let yenidenDene: () -> Void

    var body: some View {
        let en = boy * Tema.Boy.afisOrani
        VStack(spacing: Tema.Bosluk.s) {
            VideoAlani(o: o, video: video, agaCik: agaCik, guvenliAlan: guvenliAlan, yenidenDene: yenidenDene)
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

            if guvenliAlan {
                Text(verbatim: "Yaklaşık Shorts arayüz alanı")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .frame(width: max(en, Tema.Boy.studyoOynaticiSutunEnAz))
    }
}

private struct VideoAlani: View {
    let o: any BittiKaynagi
    let video: VideoYoneticisi
    let agaCik: Bool
    let guvenliAlan: Bool
    let yenidenDene: () -> Void

    var body: some View {
        let cerceve = RoundedRectangle(cornerRadius: Tema.Kose.kart)
        let videoYok = o.videoYokIletisi
        let videoHatasi = video.hata
        ZStack {
            cerceve.fill(Tema.yerTutucu)
            if videoYok == nil, videoHatasi == nil {
                if agaCik, o.videoAcik {
                    OynaticiGorunumu(oynatici: video.oynatici)
                        .accessibilityLabel(Text(verbatim: "Bitmiş video"))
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
        .overlay { cerceve.strokeBorder(Tema.dugmeCizgi, lineWidth: Tema.Boy.studyoCizgi) }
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

private struct YayinKutusu: View {
    let m: YayinMetinleri

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            BilgiKutusu(metin: "Ajanın yazdığı metinler; onaydan geçmedi. Yayınlamadan önce oku.")
            if m.bilinmiyor {
                Text(verbatim: "yayın metni bilinmiyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
            if let b = m.basliklar { bolum("Başlıklar", b.isEmpty ? ["bilinmiyor"] : b) }
            if let a = m.aciklama { bolum("Açıklama", [a.isEmpty ? "bilinmiyor" : a]) }
            if let s = m.sabitYorum { bolum("Sabit yorum", [s.isEmpty ? "bilinmiyor" : s]) }
            if !m.ekranYazilari.isEmpty { bolum("Ekran yazıları", m.ekranYazilari) }
        }
    }

    private func bolum(_ baslik: String, _ satirlar: [String]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            KenarBasligi(metin: baslik)
            ForEach(satirlar.indices, id: \.self) { i in
                YayinSatiri(metin: satirlar[i])
            }
        }
    }
}

private struct YayinSatiri: View {
    let metin: String
    @State private var kopyalamaAni: UUID?

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
            Text(verbatim: metin).font(Tema.Yazi.govde).foregroundStyle(Tema.acik).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
            Button {
                let pano = NSPasteboard.general
                pano.clearContents()
                if pano.setString(metin, forType: .string) { kopyalamaAni = UUID() }
            } label: {
                ZStack {
                    Text(verbatim: "Kopyalandı").hidden().accessibilityHidden(true)
                    Text(verbatim: kopyalamaAni == nil ? "Kopyala" : "Kopyalandı")
                }
            }
            .dugme(.sessiz, .kucuk)
            .fixedSize(horizontal: true, vertical: false)
        }
        .task(id: kopyalamaAni) { [an = kopyalamaAni] in
            guard let an else { return }
            try? await Task.sleep(for: .milliseconds(1500))
            if !Task.isCancelled, kopyalamaAni == an { kopyalamaAni = nil }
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

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            CekimZamanSeridi(liste: liste)
            ForEach(liste.cekimler.indices, id: \.self) { i in
                cekimSatiri(liste.cekimler[i])
            }
            KenarBasligi(metin: "Kaynaklar")
            ForEach(liste.kaynaklar.indices, id: \.self) { i in
                kaynakSatiri(liste.kaynaklar[i])
            }
            if !liste.kaynaklarVar {
                Text(verbatim: "Ham kaynak videolar silindi; çekimler yeniden üretilemez.")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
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
            }
            ForEach(c.oneriler.indices, id: \.self) { i in
                Text(verbatim: c.oneriler[i].aciklama).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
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

private func cekimSuresi(_ saniye: Double) -> String {
    saniye.formatted(.number.precision(.fractionLength(1)).locale(Locale(identifier: "tr_TR")))
}
