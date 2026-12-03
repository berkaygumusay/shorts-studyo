import AppKit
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
    @Environment(\.kanalMedyaOkuyucu) private var kanalMedyaOkuyucu
    let model: StudyoModeli
    let git: (Rota) -> Void
    let adlandir: (String) -> Void

    @Environment(\.galeriOnizlemeBaslangici) private var onizleme
    @Environment(\.gorselYukle) private var agaCik
    @Environment(\.sayfaPayi) private var sayfaPayi
    @Environment(\.isEnabled) private var etkin
    @Environment(\.accessibilityReduceMotion) private var azalt
    @Environment(\.onizlemede) private var onizlemede
    @Environment(\.zorlaHal) private var zorla
    private static let kaydirmaKoordinati = "galeri-kaydirma"
    @FocusState private var afisOdagi: Rota?
    @State private var sorgu = ""
    @State private var kaynak: GaleriKaynagi = .hepsi
    @State private var oyun: String? = nil
    @State private var siralama: GaleriSiralamasi = .yeni
    @State private var secimKipi = false
    @State private var secim = KarsilastirmaSecimi()
    @State private var karsilastiriliyor = false
    @State private var izgaraEni: CGFloat = 0
    @State private var girisBasladi = false
    @State private var video = VideoYoneticisi()
    @State private var oynayan: Rota?
    @State private var fareRotasi: Rota?
    @State private var afisIstegi: AfisIstegi?

    private struct AfisIstegi: Equatable {
        let kimlik = UUID()
        let rota: Rota
        let klavye: Bool
    }

    private var onizlemeEtkin: Bool {
        etkin && agaCik && !model.kilitli && !azalt && !secimKipi && !karsilastiriliyor
    }

    var body: some View {
        let bolumler = kenarBolumleri(durum: model.durum, paketler: model.paketListesi.paketler)
        let ogeler = galeriOgeleri(bolumler)
        let kayitlar = Dictionary(uniqueKeysWithValues: bolumler.videolar.map { ($0.rota, $0) })
        let liste = galeriListesi(ogeler, sorgu: sorgu, oyun: oyun, kaynak: kaynak, siralama: siralama)
        let secilenler = secim.secili.compactMap { rota in ogeler.first { $0.rota == rota } }

        Group {
            if karsilastiriliyor, secilenler.count >= 2 {
                KarsilastirmaGorunumu(model: model, ogeler: secilenler, git: git) {
                    karsilastiriliyor = false
                }
            } else {
                galeri(ogeler: ogeler, liste: liste, kayitlar: kayitlar)
                    .environment(\.sayfaPayi, min(sayfaPayi, Tema.Boy.kenarPayi))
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
        .onChange(of: liste.map(\.rota)) { _, _ in onizlemeyiKapat() }
        .onChange(of: onizlemeEtkin) { _, etkin in
            if !etkin { onizlemeyiKapat() }
        }
        .onChange(of: afisOdagi) { _, rota in
            if let rota, onizlemeEtkin {
                if afisIstegi?.rota != rota { onizlemeyiIste(AfisIstegi(rota: rota, klavye: true)) }
            } else if let istek = afisIstegi, istek.klavye {
                if fareRotasi != istek.rota {
                    onizlemeyiKapat()
                } else if oynayan == nil {
                    onizlemeyiIste(AfisIstegi(rota: istek.rota, klavye: false))
                }
            }
        }
        .onChange(of: video.hata) { _, hata in
            if hata != nil { onizlemeyiKapat() }
        }
        .task(id: afisIstegi) {
            guard let istek = afisIstegi, let kaynak = kayitlar[istek.rota]?.videoKaynagi else { return }
            try? await Task.sleep(for: .seconds(Tema.Sure.galeriOnizlemeBekleme))
            guard !Task.isCancelled, afisIstegi == istek, onizlemeEtkin else { return }
            video.ac(url: model.videoURL(kaynak), cerez: model.medyaCerezi(), okuyucu: kanalMedyaOkuyucu, sessizDongu: true)
            oynayan = istek.rota
        }
        .onDisappear(perform: onizlemeyiKapat)
    }

    private func galeri(ogeler: [GaleriOgesi], liste: [GaleriOgesi], kayitlar: [Rota: KenarKaydi]) -> some View {
        let alan = Self.kaydirmaKoordinati
        return VStack(spacing: 0) {
            SayfaDuzeni {
                let oyunlar = galeriOyunlari(ogeler)
                ViewThatFits(in: .horizontal) {
                    ustBolum(adet: ogeler.count, oyunlar: oyunlar, dar: false)
                    ustBolum(adet: ogeler.count, oyunlar: oyunlar, dar: true)
                }
                .padding(.vertical, Tema.Bosluk.l)
            }
            KaydirmaAlani {
                SayfaDuzeni {
                    galeriIcerigi(ogeler: ogeler, liste: liste, kayitlar: kayitlar)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { izgaraEni = $0 }
                        .padding(.top, Tema.Bosluk.s)
                        .padding(.bottom, Tema.Bosluk.l)
                }
                .onGeometryChange(for: CGFloat.self) { $0.frame(in: .named(alan)).minY } action: { _ in
                    // Klavye odağı yeni kartı görünür kılarken, oynatmadan önce kaydırmanın durmasını bekle.
                    if let istek = afisIstegi, istek.klavye, oynayan == nil {
                        onizlemeyiIste(AfisIstegi(rota: istek.rota, klavye: true))
                    } else {
                        onizlemeyiKapat()
                    }
                }
            }
            .coordinateSpace(name: alan)
            .onReceive(NotificationCenter.default.publisher(for: NSScrollView.didLiveScrollNotification)) { _ in
                onizlemeyiKapat()
            }
            if secimKipi { secimCubugu }
        }
    }

    private func ustBolum(adet: Int, oyunlar: [String], dar: Bool) -> some View {
        HStack(spacing: Tema.Bosluk.s) {
            Text(verbatim: "Galeri")
                .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
                .fixedSize()
            Spacer(minLength: Tema.Bosluk.s)
            AramaAlani(metin: $sorgu, yerTutucu: "Videolarda ara", boy: .kucuk)
                .frame(minWidth: Tema.Boy.galeriAramaEnAz, maxWidth: Tema.Boy.galeriAramaEnCok)
            oyunMenusu(oyunlar, dar: dar)
            kaynakMenusu(dar: dar)
            siralamaMenusu(dar: dar)
            Button(secimKipi ? "Seçimi bitir" : "Karşılaştır") {
                secimKipi.toggle()
                if !secimKipi { secim.temizle() }
            }
            .dugme(.ikincil, .orta)
            .disabled(adet < 2)
            .fixedSize()
        }
    }

    private func oyunMenusu(_ oyunlar: [String], dar: Bool) -> some View {
        let baslik = oyun ?? "Tüm oyunlar"
        return Menu {
            Button { oyun = nil } label: {
                menuSecenegi("Tüm oyunlar", secili: oyun == nil)
            }
            ForEach(oyunlar, id: \.self) { ad in
                Button { oyun = ad } label: {
                    menuSecenegi(ad, secili: oyun == ad)
                }
            }
        } label: {
            menuEtiketi(baslik, simge: "gamecontroller", dar: dar)
        }
        .menuStyle(.borderlessButton).fixedSize()
        .accessibilityLabel(Text(verbatim: "Oyun filtresi, \(baslik)"))
        .help(Text(verbatim: baslik))
    }

    private func kaynakMenusu(dar: Bool) -> some View {
        let baslik = kaynak == .hepsi ? "Tüm türler" : kaynak.baslik
        return Menu {
            ForEach(GaleriKaynagi.allCases, id: \.self) { secenek in
                Button { kaynak = secenek } label: {
                    menuSecenegi(secenek == .hepsi ? "Tüm türler" : secenek.baslik, secili: kaynak == secenek)
                }
            }
        } label: {
            menuEtiketi(baslik, simge: "line.3.horizontal.decrease", dar: dar)
        }
        .menuStyle(.borderlessButton).fixedSize()
        .accessibilityLabel(Text(verbatim: "Video türü filtresi, \(baslik)"))
        .help(Text(verbatim: baslik))
    }

    private func siralamaMenusu(dar: Bool) -> some View {
        Menu {
            ForEach(GaleriSiralamasi.allCases, id: \.self) { secenek in
                Button { siralama = secenek } label: {
                    menuSecenegi(secenek.baslik, secili: siralama == secenek)
                }
            }
        } label: {
            menuEtiketi(siralama.baslik, simge: "arrow.up.arrow.down", dar: dar)
        }
        .menuStyle(.borderlessButton).fixedSize()
        .accessibilityLabel(Text(verbatim: "Sırala, \(siralama.baslik)"))
        .help(Text(verbatim: siralama.baslik))
    }

    private func menuEtiketi(_ baslik: String, simge: String, dar: Bool) -> some View {
        HStack(spacing: Tema.Bosluk.xs) {
            Image(systemName: simge)
            if !dar {
                Text(verbatim: baslik).lineLimit(1)
                    .frame(maxWidth: Tema.Boy.galeriSuzgecEnCok, alignment: .leading)
            }
        }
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
    private func galeriIcerigi(ogeler: [GaleriOgesi], liste: [GaleriOgesi], kayitlar: [Rota: KenarKaydi]) -> some View {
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
            izgara(liste, kayitlar: kayitlar)
        }
    }

    private func izgara(_ liste: [GaleriOgesi], kayitlar: [Rota: KenarKaydi]) -> some View {
        let sutunSayisi = galeriSutunSayisi(genislik: izgaraEni, enAzKart: Tema.Boy.galeriAfisEn, oluk: Tema.Boy.oluk)
        let sutunlar = Array(repeating: GridItem(.flexible(minimum: 0), spacing: Tema.Boy.oluk, alignment: .top), count: sutunSayisi)
        return LazyVGrid(columns: sutunlar, alignment: .leading, spacing: Tema.Boy.oluk) {
            ForEach(Array(liste.enumerated()), id: \.element.id) { sira, oge in
                if let kayit = kayitlar[oge.rota] {
                    afis(oge, kayit: kayit, sira: sira)
                }
            }
        }
        .animation(azalt ? nil : Tema.Hareket.yay, value: liste.map(\.rota))
        .task {
            guard !girisBasladi else { return }
            if !azalt && !onizlemede { try? await Task.sleep(for: .seconds(Tema.Sure.galeriGirisAraligi)) }
            if !Task.isCancelled { girisBasladi = true }
        }
    }

    private func afis(_ oge: GaleriOgesi, kayit: KenarKaydi, sira: Int) -> some View {
        let secili = secim.secili.contains(oge.rota)
        let kapali = secimKipi && !secili && secim.secili.count == KarsilastirmaSecimi.enCok
        let girisGorunur = girisBasladi || azalt || onizlemede
        let gecikme = Double(min(sira, 7)) * Tema.Sure.galeriGirisAraligi
        return GaleriAfisi(model: model, oge: oge, kayit: kayit, secimKipi: secimKipi, secili: secili,
                          afisOdagi: $afisOdagi, video: video, oynuyor: onizlemeEtkin && oynayan == oge.rota,
                          git: git, adlandir: adlandir, hoverDegisti: { hoverDegisti($0, rota: oge.rota) }) {
            if secimKipi {
                _ = secim.degistir(oge.rota)
            } else {
                onizlemeyiKapat()
                git(oge.rota)
            }
        }
        .environment(\.zorlaHal, sira == 0 ? zorla : nil)
        .disabled(kapali)
        .opacity(kapali ? 0.5 : 1)
        .opacity(girisGorunur ? 1 : 0)
        .animation(azalt || onizlemede ? nil : Tema.Hareket.galeriGiris.delay(gecikme), value: girisGorunur)
        .transition(.opacity)
    }

    private func hoverDegisti(_ uzerinde: Bool, rota: Rota) {
        if uzerinde {
            fareRotasi = rota
            if onizlemeEtkin, afisIstegi?.rota != rota {
                onizlemeyiIste(AfisIstegi(rota: rota, klavye: false))
            }
        } else {
            guard fareRotasi == rota else { return }
            fareRotasi = nil
            if onizlemeEtkin, let odak = afisOdagi {
                if afisIstegi?.rota != odak || afisIstegi?.klavye != true {
                    onizlemeyiIste(AfisIstegi(rota: odak, klavye: true))
                }
            } else if afisIstegi?.rota == rota {
                onizlemeyiKapat()
            }
        }
    }

    private func onizlemeyiIste(_ istek: AfisIstegi?) {
        guard afisIstegi != istek else { return }
        video.kapat()
        oynayan = nil
        afisIstegi = istek
    }

    private func onizlemeyiKapat() { onizlemeyiIste(nil) }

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
    @Environment(\.kanalMedyaOkuyucu) private var kanalMedyaOkuyucu
    let model: StudyoModeli
    let oge: GaleriOgesi
    let kayit: KenarKaydi
    let secimKipi: Bool
    let secili: Bool
    let afisOdagi: FocusState<Rota?>.Binding
    let video: VideoYoneticisi
    let oynuyor: Bool
    let git: (Rota) -> Void
    let adlandir: (String) -> Void
    let hoverDegisti: (Bool) -> Void
    let eylem: () -> Void

    @Environment(\.zorlaHal) private var zorla
    @Environment(\.gorselYukle) private var agaCik
    @Environment(\.accessibilityReduceMotion) private var azalt
    @Environment(\.isEnabled) private var etkin
    @FocusState private var menuOdakta: Bool
    @State private var uzerinde = false
    @State private var kontrol: YetenekliOkuma<KontrolRaporuV3>?
    @State private var okunanSure: Double?

    private var hover: Bool { !secimKipi && etkin && (uzerinde || zorla == .hover) }
    private var ayrintilarAcik: Bool {
        !secimKipi && etkin && (hover || afisOdagi.wrappedValue == oge.rota || menuOdakta || zorla == .odak)
    }
    private var ayrintilarOkunabilir: Bool { ayrintilarAcik && agaCik && !model.kilitli }
    private var kontrolOkunabilir: Bool { ayrintilarOkunabilir && model.yetenek("kontrol_yapisal") }
    private var oynatmaSuresi: Double? { oynuyor ? video.sureSaniye : nil }

    private var tur: String? {
        guard case .isKaydi(let ad) = oge.rota,
              let anahtar = model.durum?.isler.first(where: { $0.ad == ad })?.tur, !anahtar.isEmpty else { return nil }
        return model.turAdi(anahtar)
    }

    private var ayrintiMetni: String {
        let sure = (oynatmaSuresi ?? okunanSure).map { "\(cekimSuresi($0)) sn" }
        let gecti = kontrol?.deger.flatMap { $0.varMi ? $0.gecti : nil }
        let sonuc = gecti.map { $0 ? "Geçti" : "Geçmedi" }
        return [
            "Oyun: \(oge.oyun ?? "bilinmiyor")",
            "Tür: \(tur ?? "bilinmiyor")",
            "Süre: \(sure ?? "bilinmiyor")",
            "Kontrol: \(sonuc ?? "bilinmiyor")"
        ].joined(separator: "\n")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            afisDugmesi
                .overlay(alignment: .topTrailing) {
                    if !secimKipi {
                        AnaEylemMenusu(ad: oge.baslik) { menuOgeleri() }
                            .focused($menuOdakta)
                            .opacity(ayrintilarAcik ? 1 : 0)
                            .disabled(!ayrintilarAcik)
                            .allowsHitTesting(ayrintilarAcik)
                            .accessibilityHidden(!ayrintilarAcik)
                            .padding(Tema.Bosluk.s)
                    }
                }
            cipler
                .opacity(ayrintilarAcik ? 1 : 0)
                .offset(y: ayrintilarAcik || azalt ? 0 : -Tema.Bosluk.xs)
        }
        .contentShape(Rectangle())
        .onHover { yeni in
            uzerinde = yeni
            hoverDegisti(yeni)
        }
        .scaleEffect(hover && !azalt ? Tema.Boy.galeriHoverOlcegi : 1)
        .zIndex(ayrintilarAcik ? 1 : 0)
        .hareket(deger: hover, azaltincaDurgun: true)
        .hareket(deger: ayrintilarAcik, azaltincaDurgun: true)
        .contextMenu { if !secimKipi { menuOgeleri() } }
        .onChange(of: ayrintilarAcik) { _, acik in
            if !acik { okunanSure = nil }
        }
        .onChange(of: oynatmaSuresi) { _, sure in
            if let sure, ayrintilarAcik { okunanSure = sure }
        }
        .task(id: azalt && ayrintilarOkunabilir) {
            guard azalt, ayrintilarOkunabilir, okunanSure == nil, let kaynak = kayit.videoKaynagi else { return }
            try? await Task.sleep(for: .seconds(Tema.Sure.galeriOnizlemeBekleme))
            guard !Task.isCancelled, !model.kilitli else { return }
            let sure = await VideoYoneticisi.sureOku(url: model.videoURL(kaynak), cerez: model.medyaCerezi(), okuyucu: kanalMedyaOkuyucu)
            if !Task.isCancelled { okunanSure = sure }
        }
        .onChange(of: kontrolOkunabilir, initial: true) { _, oku in
            if oku, let kaynak = kayit.videoKaynagi {
                if kontrol == nil { kontrol = model.kontrolOkuma(kaynak) }
                kontrol?.yenile()
            } else {
                kontrol?.durdur()
            }
        }
        .onDisappear {
            hoverDegisti(false)
            kontrol?.durdur()
        }
    }

    private var afisDugmesi: some View {
        let durum = secimKipi ? (secili ? "seçili" : "seçili değil") : "videoyu aç"
        let ipucu = secimKipi ? oge.baslik : "\(oge.baslik)\n\(ayrintiMetni)"
        return Button(action: eylem) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                kapak
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: oge.baslik).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                        .lineLimit(1)
                    Text(verbatim: oge.tarihYazisi).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                        .lineLimit(1)
                }
                .padding(.horizontal, Tema.Bosluk.xs)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(AfisStili(azaltincaDurgun: true)).focusEffectDisabled()
        .focused(afisOdagi, equals: oge.rota)
        .help(Text(verbatim: ipucu))
        .accessibilityLabel(Text(verbatim: "\(oge.baslik), \(oge.tarihYazisi), \(durum)"))
        .accessibilityHint(Text(verbatim: secimKipi ? "" : ayrintiMetni))
        .accessibilityAddTraits(secili ? .isSelected : [])
        .accessibilityActions { if !secimKipi { menuOgeleri(yalnizEtkin: true) } }
    }

    private var kapak: some View {
        let cerceve = RoundedRectangle(cornerRadius: Tema.Kose.kare)
        return AnaKare(model: model, kaynak: oge.kare, etiket: oge.baslik)
            .overlay {
                if oynuyor, video.hazir, video.hata == nil { AfisIciOynatici(video: video) }
            }
            .overlay {
                cerceve.strokeBorder(
                    secili ? Tema.acik : (hover ? Tema.cizgiHover : .clear),
                    lineWidth: secili ? Tema.Boy.halkaKalinlik : Tema.Boy.inceCizgi
                )
                .allowsHitTesting(false)
            }
            .shadow(color: hover ? Tema.gumusParlama : .clear, radius: Tema.Boy.kesifParlama)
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
    }

    private var cipler: some View {
        HStack(spacing: Tema.Bosluk.xs) {
            if let oyun = kayit.oyunAdi ?? oge.oyun { cip(oyun) }
            if let tur {
                cip(tur)
            } else if !oge.uygulamaninMi {
                cip("Önceki video")
            }
        }
        .frame(height: Tema.Boy.rozet)
        .padding(.horizontal, Tema.Bosluk.xs)
        .frame(maxWidth: .infinity, alignment: .leading)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func cip(_ metin: String) -> some View {
        Text(verbatim: metin).font(Tema.Yazi.kucuk).foregroundStyle(Tema.acik).lineLimit(1)
            .padding(.horizontal, Tema.Bosluk.s)
            .frame(height: Tema.Boy.rozet)
            .kapsulZemin(yukseklik: Tema.Boy.rozet, dolgu: Tema.yuzey2, cizgi: Tema.cizgiBelirgin)
    }

    private func menuOgeleri(yalnizEtkin: Bool = false) -> some View {
        VideoAfisMenuOgeleri(model: model, kayit: kayit, git: git, adlandir: adlandir, yalnizEtkin: yalnizEtkin)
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
    @Environment(\.kanalMedyaOkuyucu) private var kanalMedyaOkuyucu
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
            video.ac(url: model.videoURL(kaynak), cerez: model.medyaCerezi(), okuyucu: kanalMedyaOkuyucu)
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
