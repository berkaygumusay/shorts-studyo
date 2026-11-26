import SwiftUI
import StudyoCekirdek

struct GaleriOnizlemeBaslangici: Sendable {
    let rotalar: [Rota]
    var karsilastir = false
}

private struct GaleriOnizlemeAnahtari: EnvironmentKey {
    static let defaultValue: GaleriOnizlemeBaslangici? = nil
}

extension EnvironmentValues {
    var galeriOnizlemeBaslangici: GaleriOnizlemeBaslangici? {
        get { self[GaleriOnizlemeAnahtari.self] }
        set { self[GaleriOnizlemeAnahtari.self] = newValue }
    }
}

struct GaleriEkrani: View {
    let model: StudyoModeli
    let git: (Rota) -> Void

    @Environment(\.galeriOnizlemeBaslangici) private var onizleme
    @State private var sorgu = ""
    @State private var kaynak: GaleriKaynagi = .hepsi
    @State private var oyun: String? = nil
    @State private var siralama: GaleriSiralamasi = .yeni
    @State private var secimKipi = false
    @State private var secim = KarsilastirmaSecimi()
    @State private var karsilastiriliyor = false

    var body: some View {
        let ogeler = galeriOgeleri(kenarBolumleri(durum: model.durum, paketler: model.paketListesi.paketler))
        let liste = galeriListesi(ogeler, sorgu: sorgu, oyun: oyun, kaynak: kaynak, siralama: siralama)
        let secilenler = secim.secili.compactMap { rota in ogeler.first { $0.rota == rota } }

        Group {
            if karsilastiriliyor, secilenler.count >= 2 {
                KarsilastirmaGorunumu(model: model, ogeler: secilenler, git: git) {
                    karsilastiriliyor = false
                }
            } else {
                VStack(spacing: 0) {
                    KaydirmaAlani {
                        SayfaDuzeni {
                            VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                                ustBolum(adet: ogeler.count)
                                kontroller(oyunlar: galeriOyunlari(ogeler))
                                galeriIcerigi(ogeler: ogeler, liste: liste)
                            }
                            .padding(.vertical, Tema.Bosluk.xl)
                        }
                    }
                    if secimKipi { secimCubugu }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Tema.tuval)
        .onAppear {
            guard let onizleme, !secimKipi else { return }
            let gecerli = ogeler.map(\.rota)
            for rota in onizleme.rotalar where gecerli.contains(rota) {
                _ = secim.degistir(rota)
            }
            secimKipi = true
            karsilastiriliyor = onizleme.karsilastir && secim.karsilastirilabilir
        }
        .onChange(of: ogeler.map(\.rota)) { _, rotalar in
            secim.esitle(gecerli: rotalar)
            if !secim.karsilastirilabilir { karsilastiriliyor = false }
            if rotalar.count < 2 {
                secimKipi = false
                secim.temizle()
            }
        }
    }

    private func ustBolum(adet: Int) -> some View {
        HStack(spacing: Tema.Bosluk.m) {
            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                Text(verbatim: "Galeri").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                Text(verbatim: "\(adet) video").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    .monospacedDigit()
            }
            Spacer(minLength: Tema.Bosluk.s)
            Button(secimKipi ? "Seçimi bitir" : "Karşılaştır") {
                secimKipi.toggle()
                if !secimKipi { secim.temizle() }
            }
            .dugme(.ikincil, .orta)
            .disabled(adet < 2)
        }
    }

    private var arama: some View {
        AramaAlani(metin: $sorgu, yerTutucu: "Videolarda ara", boy: .orta)
            .frame(minWidth: Tema.Boy.galeriAfisEn, maxWidth: Tema.Boy.galeriAramaEnCok)
    }

    private var kaynakSecici: some View {
        Segment(secenekler: GaleriKaynagi.allCases.map { (deger: $0, baslik: $0.baslik) },
                secim: $kaynak, etiket: "Kaynak")
    }

    private func kontroller(oyunlar: [String]) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Tema.Bosluk.m) {
                arama
                kaynakSecici
                oyunMenusu(oyunlar)
                siralamaMenusu
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                arama
                HStack(spacing: Tema.Bosluk.m) {
                    kaynakSecici
                    oyunMenusu(oyunlar)
                    siralamaMenusu
                }
            }
        }
    }

    private func oyunMenusu(_ oyunlar: [String]) -> some View {
        Menu {
            Button { oyun = nil } label: {
                menuSecenegi("Bütün oyunlar", secili: oyun == nil)
            }
            ForEach(oyunlar, id: \.self) { ad in
                Button { oyun = ad } label: {
                    menuSecenegi(ad, secili: oyun == ad)
                }
            }
        } label: {
            Label {
                Text(verbatim: oyun ?? "Bütün oyunlar")
                    .lineLimit(1)
                    .frame(maxWidth: Tema.Boy.galeriAfisEn, alignment: .leading)
            } icon: {
                Image(systemName: "gamecontroller")
            }
        }
        .menuStyle(.borderlessButton).fixedSize()
        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
    }

    private var siralamaMenusu: some View {
        Menu {
            ForEach(GaleriSiralamasi.allCases, id: \.self) { secenek in
                Button { siralama = secenek } label: {
                    menuSecenegi(secenek.baslik, secili: siralama == secenek)
                }
            }
        } label: {
            Label("Sırala: \(siralama.baslik)", systemImage: "arrow.up.arrow.down")
        }
        .menuStyle(.borderlessButton).fixedSize()
        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
    }

    @ViewBuilder
    private func menuSecenegi(_ baslik: String, secili: Bool) -> some View {
        if secili {
            Label { Text(verbatim: baslik) } icon: { Image(systemName: "checkmark") }
        } else {
            Text(verbatim: baslik)
        }
    }

    @ViewBuilder
    private func galeriIcerigi(ogeler: [GaleriOgesi], liste: [GaleriOgesi]) -> some View {
        if model.durum == nil || (ogeler.isEmpty && !model.paketListesi.yuklendi && model.paketListesi.hata == nil) {
            YukleniyorDurumu()
        } else if ogeler.isEmpty {
            BosDurum(simge: "film.stack", baslik: "Henüz video yok",
                     aciklama: "Bitirdiğin videolar burada görünür.",
                     eylem: AramaEylemi(baslik: "Yeni video") { git(.yeni(oyun: nil)) })
        } else if liste.isEmpty {
            BosDurum(simge: "magnifyingglass", baslik: "Eşleşen video yok",
                     aciklama: "Aramayı ya da süzgeçleri değiştir.")
        } else {
            LazyVGrid(
                columns: [GridItem(.adaptive(minimum: Tema.Boy.galeriAfisEn), spacing: Tema.Boy.oluk, alignment: .top)],
                alignment: .leading, spacing: Tema.Bosluk.xl
            ) {
                ForEach(liste) { oge in
                    let secili = secim.secili.contains(oge.rota)
                    let kapali = secimKipi && !secili && secim.secili.count == KarsilastirmaSecimi.enCok
                    GaleriAfisi(model: model, oge: oge, secimKipi: secimKipi, secili: secili) {
                        if secimKipi {
                            _ = secim.degistir(oge.rota)
                        } else {
                            git(oge.rota)
                        }
                    }
                    .disabled(kapali)
                    .opacity(kapali ? 0.5 : 1)
                }
            }
        }
    }

    private var secimCubugu: some View {
        SayfaDuzeni {
            HStack(spacing: Tema.Bosluk.m) {
                Text(verbatim: "\(secim.secili.count) / \(KarsilastirmaSecimi.enCok) seçili")
                    .font(Tema.Yazi.govde).foregroundStyle(Tema.acik).monospacedDigit()
                if !secim.karsilastirilabilir {
                    Text(verbatim: "En az iki video seç").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
                Spacer(minLength: Tema.Bosluk.s)
                Button("Karşılaştır") { karsilastiriliyor = true }
                    .dugme(.birincil, .orta)
                    .disabled(!secim.karsilastirilabilir)
            }
            .padding(.vertical, Tema.Bosluk.m)
        }
        .background(Tema.tuval)
        .overlay(alignment: .top) {
            Rectangle().fill(Tema.cizgi).frame(height: 1).accessibilityHidden(true)
        }
    }
}

private extension GaleriOgesi {
    var tarihYazisi: String {
        guard let tarih else { return "Tarih bilinmiyor" }
        let buYil = Calendar.current.isDate(tarih, equalTo: Date(), toGranularity: .year)
        return AnaMetin.tarih(tarih, yilli: !buYil)
    }
}

private struct GaleriAfisi: View {
    let model: StudyoModeli
    let oge: GaleriOgesi
    let secimKipi: Bool
    let secili: Bool
    let eylem: () -> Void

    @State private var uzerinde = false
    @Environment(\.zorlaHal) private var zorla

    var body: some View {
        let hover = !secimKipi && (uzerinde || zorla == .hover)
        let erisilebilirDurum = secimKipi ? (secili ? "seçili" : "seçili değil") : "videoyu aç"
        Button(action: eylem) {
            VStack(alignment: .leading, spacing: 0) {
                AnaKare(model: model, kaynak: oge.kare, etiket: oge.baslik)
                    .overlay {
                        if secili {
                            RoundedRectangle(cornerRadius: Tema.Kose.kare)
                                .strokeBorder(Tema.acik, lineWidth: Tema.Boy.halkaKalinlik)
                                .allowsHitTesting(false)
                        } else if hover {
                            oynatSimgesi
                        }
                    }
                    .overlay(alignment: .topTrailing) {
                        if secimKipi {
                            Image(systemName: secili ? "checkmark.circle.fill" : "circle")
                                .font(Tema.Yazi.oynat).foregroundStyle(Tema.parlak)
                                .padding(Tema.Bosluk.xs)
                                .background(Tema.tuval, in: Circle())
                                .padding(Tema.Bosluk.s)
                                .accessibilityHidden(true)
                                .allowsHitTesting(false)
                        }
                    }
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: oge.baslik).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                        .lineLimit(2).fixedSize(horizontal: false, vertical: true)
                    Text(verbatim: oge.tarihYazisi).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    if let oyun = oge.oyun {
                        Text(verbatim: oyun).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                            .lineLimit(1)
                    }
                    if !oge.uygulamaninMi { Rozet(metin: "Önceki video", tur: .bilinmiyor) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(Tema.Bosluk.m)
            }
            .yukseltiKabi(kose: Tema.Kose.kare)
            .contentShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
        }
        .buttonStyle(.plain)
        .onHover { uzerinde = $0 }
        .help(Text(verbatim: oge.baslik))
        .accessibilityLabel(Text(verbatim: "\(oge.baslik), \(oge.tarihYazisi), \(erisilebilirDurum)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }

    private var oynatSimgesi: some View {
        ZStack {
            Tema.playheadPay.opacity(0.7)
            Image(systemName: "play.fill").font(Tema.Yazi.oynat).foregroundStyle(Tema.siyahMetin)
                .frame(width: Tema.Boy.oynatDaire, height: Tema.Boy.oynatDaire)
                .background(Tema.parlak, in: Circle())
        }
        .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

private struct KarsilastirmaGorunumu: View {
    let model: StudyoModeli
    let ogeler: [GaleriOgesi]
    let git: (Rota) -> Void
    let geri: () -> Void

    @Environment(\.sayfaPayi) private var pay

    var body: some View {
        GeometryReader { alan in
            let kullanilabilir = alan.size.width - 2 * pay - CGFloat(ogeler.count - 1) * Tema.Boy.oluk
            let sutunEni = min(Tema.Boy.galeriOynaticiEnCok, max(0, kullanilabilir) / CGFloat(ogeler.count))
            KaydirmaAlani {
                SayfaDuzeni {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                        Button(action: geri) {
                            Label("Galeriye dön", systemImage: "chevron.left")
                        }
                        .dugme(.sessiz, .orta)
                        Text(verbatim: "Karşılaştırma").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                            .accessibilityAddTraits(.isHeader)
                        HStack(alignment: .top, spacing: Tema.Boy.oluk) {
                            ForEach(ogeler) { oge in
                                KarsilastirmaSutunu(model: model, oge: oge, git: git)
                                    .frame(width: sutunEni, alignment: .topLeading)
                            }
                        }
                    }
                    .padding(.vertical, Tema.Bosluk.xl)
                }
            }
        }
    }
}

private struct KarsilastirmaSutunu: View {
    let model: StudyoModeli
    let oge: GaleriOgesi
    let git: (Rota) -> Void

    @Environment(\.gorselYukle) private var agaCik
    @State private var video = VideoYoneticisi()
    @State private var kontrol: YetenekliOkuma<KontrolRaporuV3>?
    @State private var sure: YetenekliOkuma<AsamaSureleri>?
    private let kaynak: MedyaKaynagi?

    init(model: StudyoModeli, oge: GaleriOgesi, git: @escaping (Rota) -> Void) {
        self.model = model
        self.oge = oge
        self.git = git
        let kaynak: MedyaKaynagi?
        switch oge.rota {
        case .isKaydi(let ad):
            kaynak = .isKaydi(ad)
            _sure = State(initialValue: model.sureOkuma(isAdi: ad))
        case .paket(let kimlik):
            kaynak = .paket(kimlik)
        default:
            kaynak = nil
        }
        self.kaynak = kaynak
        _kontrol = State(initialValue: kaynak.map { model.kontrolOkuma($0) })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            oynatici
            if let hata = video.hata { HataKutusu(ileti: hata) }
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: oge.baslik).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                    .fixedSize(horizontal: false, vertical: true)
                if let oyun = oge.oyun {
                    Text(verbatim: oyun).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                }
                Text(verbatim: oge.tarihYazisi).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
            olcumKarti
            Button("Videoyu aç") { git(oge.rota) }.dugme(.ikincil, .kucuk)
        }
        .onAppear {
            oynaticiyiAyarla()
            kontrol?.baslat()
            sure?.baslat()
        }
        .onChange(of: model.kilitli) { _, _ in oynaticiyiAyarla() }
        .onChange(of: model.yetenek("kontrol_yapisal")) { _, _ in kontrol?.baslat() }
        .onChange(of: model.yetenek("asama_sureleri")) { _, _ in sure?.baslat() }
        .onDisappear {
            video.kapat()
            kontrol?.durdur()
            sure?.durdur()
        }
    }

    private func oynaticiyiAyarla() {
        if agaCik, !model.kilitli, let kaynak {
            video.ac(url: model.videoURL(kaynak), cerez: model.medyaCerezi())
        } else {
            video.kapat()
        }
    }

    @ViewBuilder private var oynatici: some View {
        if agaCik, !model.kilitli, video.hata == nil {
            let cerceve = RoundedRectangle(cornerRadius: Tema.Kose.kare)
            cerceve.fill(Tema.yerTutucu)
                .aspectRatio(Tema.Boy.afisOrani, contentMode: .fit)
                .overlay {
                    OynaticiGorunumu(oynatici: video.oynatici)
                        .accessibilityLabel(Text(verbatim: oge.baslik))
                }
                .clipShape(cerceve)
        } else {
            AnaKare(model: model, kaynak: oge.kare, etiket: oge.baslik)
        }
    }

    private var olcumKarti: some View {
        let rapor = kontrol?.deger.flatMap { $0.varMi ? $0 : nil }
        let toplamSure = sure?.deger.flatMap { veri -> String? in
            guard veri.toplamMs > 0 || veri.adimlar.contains(where: { $0.sureMs != nil }) else { return nil }
            return sureBicimi(ms: veri.toplamMs)
        }
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            if let rapor {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    olcumSatiri("Kontrol", rapor.gecti.map { $0 ? "Geçti" : "Geçmedi" })
                    Text(verbatim: "\(rapor.dusen.count) düşen, \(rapor.uyari.count) uyarı")
                        .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                }
            }
            if let toplamSure { olcumSatiri("Üretim süresi", toplamSure) }
            if rapor == nil, toplamSure == nil {
                Text(verbatim: "Ölçüm yok").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
        }
        .padding(Tema.Bosluk.m)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    private func olcumSatiri(_ baslik: String, _ deger: String?) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
            Text(verbatim: baslik).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            Spacer(minLength: 0)
            if let deger {
                Text(verbatim: deger).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
            } else {
                Text(verbatim: "bilinmiyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
        }
    }
}
