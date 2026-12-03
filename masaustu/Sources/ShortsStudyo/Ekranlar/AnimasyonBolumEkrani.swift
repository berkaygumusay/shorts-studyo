import AppKit
import SwiftUI
import StudyoCekirdek

struct AnimasyonBolumEkrani: View {
    @State private var oturum: BolumOturumu
    @State private var duzeltmeAcik = false
    @State private var duzeltme = ""
    @State private var muzikKimligi: String?
    @State private var gunlukAcik = false
    @State private var finderHatasi: String?
    @State private var paketMetaverisi: AnimasyonPaketi?
    @Environment(\.gorselYukle) private var gorselYukle
    let model: StudyoModeli?
    let depo: URL?
    let onizleme: Bool
    let onizlemePaketi: AnimasyonPaketi?
    let onizlemeSesTekrarOnayiAcik: Bool

    init(oturum: BolumOturumu, model: StudyoModeli? = nil, depo: URL? = nil, onizleme: Bool = false,
         onizlemePaketi: AnimasyonPaketi? = nil, onizlemeSesTekrarOnayiAcik: Bool = false) {
        self.model = model; self.depo = depo; self.onizleme = onizleme; self.onizlemePaketi = onizlemePaketi
        self.onizlemeSesTekrarOnayiAcik = onizlemeSesTekrarOnayiAcik
        _oturum = State(initialValue: oturum)
    }

    private var onayAcik: Bool {
        oturum.stilOnayi != nil || oturum.metinOnayi != nil || oturum.sesTekrarOnayi != nil || oturum.muzikTekrarOnayi != nil
    }

    private var karakter: String? { model?.animasyonBolumleri.first { $0.bolum == oturum.kimlik }?.karakter }

    var body: some View {
        ZStack {
            AnimasyonSayfa {
                if let hata = oturum.hata { HataKutusu(ileti: hata) }
                if let bolum = oturum.bolum {
                    AnimasyonBaslik(ad: karakter ?? bolum.bolum, aciklama: "Bölüm üretimi")
                    serit(bolum)
                    suAn(bolum)
                    if bolum.ocrPaneliGorunur { ocrPaneli(bolum) }
                    bolumIcerigi(bolum)
                    surdurme
                    gunluk
                } else if oturum.hata == nil || oturum.okuyor {
                    IlerlemeCizgisi(deger: nil, etiket: "Bölüm okunuyor")
                }
                if oturum.hata != nil || (!oturum.bagli && !onizleme && oturum.bolum != nil) {
                    Button("Bölümü yeniden oku") { Task { await oturum.yenile() } }
                        .dugme(.ikincil, .kucuk).disabled(oturum.okuyor || oturum.bekliyor)
                }
                if oturum.bekliyor { IlerlemeCizgisi(deger: nil, etiket: "Bölüm güncelleniyor") }
            }
            .disabled(onayAcik).accessibilityHidden(onayAcik)
            if let stil = oturum.stilOnayi { AnimasyonStilOnaySayfasi(oturum: oturum, stil: stil) }
            else if let metin = oturum.metinOnayi { AnimasyonMetinOnaySayfasi(oturum: oturum, metin: metin) }
            else if let tekrar = oturum.sesTekrarOnayi { AnimasyonSesTekrarOnaySayfasi(oturum: oturum, tekrar: tekrar) }
            else if let kimlik = oturum.muzikTekrarOnayi { AnimasyonMuzikOnaySayfasi(oturum: oturum, kimlik: kimlik) }
        }
        .hareket(Tema.Hareket.kesifGecisi, deger: onayAcik, azaltincaDurgun: true)
        .task {
            await oturum.baslat()
            if onizlemeSesTekrarOnayiAcik, !Task.isCancelled { oturum.sesTekrarOnayiniAc() }
        }
        .task(id: oturum.bolum?.muzikDegistirilebilir) {
            if oturum.bolum?.muzikDegistirilebilir == true, model?.yetenek("muzik_kitapligi") == true { await oturum.muzikleriOku() }
        }
        .task(id: oturum.bolum) {
            guard let depo, let bolum = oturum.bolum, model?.seciliKanal?.kimlik == bolum.kanal else {
                paketMetaverisi = nil
                return
            }
            paketMetaverisi = bolum.yayinPaketiOku(depo: depo)
        }
        .onDisappear { oturum.durdur() }
        .onChange(of: model?.animasyonBolumleri.first { $0.bolum == oturum.kimlik }) {
            Task { await oturum.yenile() }
        }
        .onChange(of: oturum.bolum?.metin) { duzeltmeAcik = false; duzeltme = "" }
        .onChange(of: oturum.kilitli) { if oturum.kilitli { oturum.onaylariKapat() } }
    }

    private func ocrPaneli(_ bolum: AnimasyonBolumu) -> some View {
        let denetim = bolum.ocr
        let bulgular = denetim?.bulgular ?? bolum.ocrBulgulari(olaylar: oturum.olaylar)
        return AnimasyonOCRPaneli(uyari: bolum.ocrUyarisi, bulgular: bulgular.map { bulgu in
            .init(saniye: bulgu.t, ileti: bulgu.ileti, metin: bulgu.metin,
                  turEtiketi: ocrBulguTuruEtiketi(bulgu.tur), kareAnahtari: bolum.ocrRetKaresiAnahtari(bulgu),
                  kareSaklanmadi: denetim?.kareSaklanmadi(bulgu) ?? false)
        }, kipEtiketi: ocrKipEtiketi(denetim?.kip), uyarilar: denetim?.uyarilar ?? [],
           gecti: denetim?.durum == "gecti", kapakEtiketi: "Kapak", oturum: oturum, onizleme: onizleme)
        .id(denetim?.zaman)
    }

    private func serit(_ bolum: AnimasyonBolumu) -> some View {
        let bilinen = AnimasyonAsamasi.allCases.map(\.rawValue)
        let kayitli = bolum.adimlar.map(\.asama) + [bolum.asama]
        var gorulen = Set(bilinen)
        let anahtarlar = bilinen + kayitli.filter { gorulen.insert($0).inserted }
        let asamalar = anahtarlar.map { anahtar in
            let asama = AnimasyonAsamasi(rawValue: anahtar)
            let adim = bolum.adimDurumu(anahtar)
            let etkin = anahtar == bolum.asama
            let durum: AsamaSeridi.Durum
            if adim == "hata" || (etkin && bolum.durum == "hata") { durum = .hata }
            else if etkin && bolum.durum != "bitti" { durum = .etkin }
            else if adim == "bitti" { durum = .tamam }
            else if adim == "calisiyor" { durum = .etkin }
            else { durum = .bekliyor }
            return AsamaSeridi.Asama(ad: asama?.ad ?? anahtar, simge: asama.map(simge) ?? "circle", durum: durum)
        }
        let serit = AsamaSeridi(asamalar: asamalar, etiket: "Animasyon üretim aşamaları", aralik: Tema.Bosluk.s)
            .frame(minWidth: CGFloat(asamalar.count) * 56)
        return ViewThatFits(in: .horizontal) {
            serit
            ScrollView(.horizontal) { serit }
        }
    }

    private func simge(_ asama: AnimasyonAsamasi) -> String {
        switch asama {
        case .arastirma: "magnifyingglass"
        case .stil: "paintpalette"
        case .sahne: "square.on.square"
        case .metin: "text.alignleft"
        case .ucret: "number"
        case .ses: "waveform"
        case .zamanlama: "timer"
        case .muzik: "music.note"
        case .yapim: "film"
        case .ocr: "text.viewfinder"
        case .karistir: "slider.horizontal.3"
        case .paket: "shippingbox"
        }
    }

    private func suAn(_ bolum: AnimasyonBolumu) -> some View {
        AnimasyonPanel {
            HStack {
                SayfaBolumu(metin: "Şu an")
                Spacer()
                if oturum.bagli { Rozet(metin: "Canlı") }
            }
            Text(verbatim: AnimasyonAsamasi(rawValue: bolum.asama)?.ad ?? bolum.asama)
                .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
            if let son = oturum.olaylar.last, !son.ileti.isEmpty {
                Text(verbatim: son.ileti).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            } else {
                Text(verbatim: durumAdi(bolum.durum)).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }
            if oturum.bagli && bolum.durum == "calisiyor" {
                IlerlemeCizgisi(deger: oturum.ilerlemeYuzdesi.map { $0 / 100 }, etiket: "Bölüm ilerlemesi")
                if let tahmin = oturum.kalanSureTahmini { CanliKalanSureYazisi(tahmin: tahmin, onEk: "Kalan: ") }
            }
        }
    }

    private func durumAdi(_ durum: String) -> String {
        switch durum {
        case "bekliyor": "Bekliyor"
        case "sirada": "Sırada"
        case "calisiyor": "Sürüyor"
        case "hazir": "Onay bekliyor"
        case "bitti": "Tamamlandı"
        case "hata": "Aşama hatayla durdu"
        default: "Durum bilinmiyor"
        }
    }

    @ViewBuilder private func bolumIcerigi(_ bolum: AnimasyonBolumu) -> some View {
        if bolum.stilOnayiBekliyor { stiller(bolum.stil.oneriler) }
        if bolum.asama == "ucret" { metin(bolum.metin) }
        if bolum.paketHazir { paket(bolum) }
        if bolum.muzikDegistirilebilir, model?.yetenek("muzik_kitapligi") == true { muzik }
        if !bolum.paketHazir {
            let kareler = bolum.medya.keys.filter { $0.hasPrefix("kare-") && bolum.medyaVar($0) }
                .sorted { (Double($0.dropFirst(5)) ?? 0) < (Double($1.dropFirst(5)) ?? 0) }
            if !kareler.isEmpty { sahneKareleri(kareler) }
        }
    }

    private func sahneKareleri(_ anahtarlar: [String]) -> some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Sahne kareleri")
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 120, maximum: 170), spacing: Tema.Bosluk.m)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(anahtarlar, id: \.self) { anahtar in
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        AnimasyonMedyaGorseli(oturum: oturum, anahtar: anahtar, onizleme: onizleme)
                        Text(verbatim: "\(anahtar.dropFirst(5)) sn").font(Tema.Yazi.ikincil)
                    }
                }
            }
        }
    }

    @ViewBuilder private var surdurme: some View {
        if oturum.sesTekrarOnayiAcilabilir {
            Button("Ücretli seslendirmeyi yeniden dene…", action: oturum.sesTekrarOnayiniAc).dugme(.ikincil, .orta)
        } else if oturum.ucretsizSurdurulebilir {
            Button("Yapımı sürdür") { Task { await oturum.ucretsizSurdur() } }.dugme(.ikincil, .orta)
        }
    }

    private func stiller(_ stiller: [AnimasyonStilOnerisi]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Stil önerileri")
            if stiller.isEmpty { BilgiKutusu(metin: "Stil örnekleri hazırlanıyor.") }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 175, maximum: 250), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(stiller) { stil in
                    AnimasyonStilKarti(ad: stil.ad, gerekce: stil.gerekce,
                                      secilebilir: oturum.stilSecilebilir && bolumMedyaAnahtariGecerli("stil-\(stil.id)"),
                                      sec: { oturum.stilOnayiniAc(stil) }) {
                        AnimasyonMedyaGorseli(oturum: oturum, anahtar: "stil-\(stil.id)", onizleme: onizleme)
                    }
                }
            }
        }
    }

    private func metin(_ metin: AnimasyonMetni) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Seslendirme metni")
            AnimasyonPanel {
                if let anlatim = metin.narration {
                    Text(verbatim: anlatim.baslik).font(Tema.Yazi.govdeKalin)
                    ForEach(anlatim.lines, id: \.id) { satir in
                        Text(verbatim: satir.text)
                        if let ses = satir.say, ses != satir.text {
                            Text(verbatim: "Seslendirme · \(ses)").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                        }
                    }
                } else {
                    Text(verbatim: "Metin hazırlanıyor.")
                }
            }
            .font(Tema.Yazi.govde).foregroundStyle(Tema.acik).lineSpacing(5).textSelection(.enabled)
            AnimasyonUcretKutusu(ucret: metin.ucret)
            if duzeltmeAcik { duzeltmeFormu }
            HStack(spacing: Tema.Bosluk.s) {
                Button("Düzeltme iste") { duzeltmeAcik = true }.dugme(.ikincil, .orta)
                    .disabled(!oturum.metinDuzeltilebilir || duzeltmeAcik)
                Spacer(minLength: 0)
                Button("Metni ve ücretli seslendirmeyi onayla") { oturum.metinOnayiniAc() }.dugme(.birincil, .orta)
                    .disabled(!oturum.metinSecilebilir || duzeltmeAcik)
            }
        }
    }

    private var duzeltmeFormu: some View {
        AnimasyonPanel {
            Text(verbatim: "Düzeltme notu").font(Tema.Yazi.govdeKalin)
            TextField("", text: $duzeltme, axis: .vertical).alan(yerTutucu: "Neyin değişmesini istiyorsun?", bos: duzeltme.isEmpty)
                .accessibilityLabel(Text(verbatim: "Düzeltme notu"))
                .disabled(oturum.bekliyor || oturum.kilitli)
            HStack {
                Button("Vazgeç") { duzeltmeAcik = false }.dugme(.sessiz, .kucuk).disabled(oturum.bekliyor)
                Button("Düzeltmeyi gönder") {
                    let not = duzeltme
                    Task { await oturum.metinDuzelt(not: not) }
                }
                .dugme(.ikincil, .orta)
                .disabled(!oturum.metinDuzeltilebilir || !(1...500).contains(duzeltme.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count))
            }
        }
    }

    private var muzik: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Bölüm müziği")
            if let hata = oturum.muzikHatasi { HataKutusu(ileti: hata) }
            if !oturum.muzikler.isEmpty {
                Picker("Parça", selection: $muzikKimligi) {
                    Text(verbatim: "Parça seç").tag(Optional<String>.none)
                    ForEach(oturum.muzikler, id: \.kimlik) { parca in Text(verbatim: parca.ad).tag(Optional(parca.kimlik)) }
                }
                if let kimlik = muzikKimligi {
                    HStack {
                        Button("Müziği seç") { Task { await oturum.muzikSec(kimlik: kimlik) } }.dugme(.ikincil, .orta)
                        Button("Tekrara izin ver…") { oturum.muzikTekrarOnayiniAc(kimlik: kimlik) }.dugme(.sessiz, .orta)
                    }.disabled(!oturum.muzikSecilebilir)
                }
            } else if oturum.muzikHatasi == nil {
                Text(verbatim: "Kullanılabilir parça görünmüyor.").foregroundStyle(Tema.ortaGumus)
            }
        }
    }

    private var gunluk: some View {
        AnimasyonPanel {
            DisclosureGroup(isExpanded: $gunlukAcik) {
                if oturum.olaylar.isEmpty {
                    Text(verbatim: "Henüz olay yok.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                } else {
                    KaydirmaAlani {
                        LazyVStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                            ForEach(oturum.olaylar.reversed(), id: \.sira) { olay in
                                HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.m) {
                                    Text(verbatim: olay.zaman).font(Tema.gunlukKucuk).foregroundStyle(Tema.ortaGumus)
                                    Text(verbatim: olay.ileti).font(Tema.Yazi.ikincil)
                                        .foregroundStyle(olay.tur == .hata ? Tema.hataMetin : Tema.acik)
                                }
                            }
                        }.frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled)
                    }.frame(height: min(240, CGFloat(oturum.olaylar.count) * 33))
                }
            } label: {
                SayfaBolumu(metin: "Günlük")
            }
            .hareket(Tema.Hareket.kesifGecisi, deger: gunlukAcik)
        }
    }

    private func paket(_ bolum: AnimasyonBolumu) -> some View {
        let paket = onizlemePaketi ?? paketMetaverisi
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Yayın paketi")
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 160, maximum: 205), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                if bolum.medyaVar("youtube") { video("YouTube", anahtar: "youtube") }
                if bolum.medyaVar("instagram") { video("Instagram", anahtar: "instagram") }
                if bolum.medyaVar("kapak") {
                    AnimasyonPaketMedyaKarti(ad: "Kapak") {
                        AnimasyonMedyaGorseli(oturum: oturum, anahtar: "kapak", onizleme: onizleme)
                    }
                }
            }
            if let paket {
                AnimasyonPaketMetni(ad: "Başlık", metin: paket.baslik, kopyalanabilir: !onizleme)
                AnimasyonPaketMetni(ad: "Açıklama", metin: paket.aciklama, kopyalanabilir: !onizleme)
                AnimasyonPaketMetni(ad: "Hashtag", metin: paket.hashtag.joined(separator: " "), kopyalanabilir: !onizleme)
            } else {
                BilgiKutusu(metin: "Paket metaverisi okunamadı.")
            }
            Button("Finder'da göster") { finderdaGoster(bolum) }.dugme(.ikincil, .orta).disabled(depo == nil || onizleme)
            if let finderHatasi { HataKutusu(ileti: finderHatasi) }
            if bolum.medyaVar("instagram") { BilgiKutusu(metin: "Instagram paylaşımını sen yaparsın.") }
            if let model, model.animasyonAkisi, model.yetenek("uygulamadan_yukle"), bolum.youtubeTeslimiHazir {
                AnimasyonYoutubeBolumu(model: model, bolum: oturum, baslik: paket?.baslik ?? karakter ?? bolum.bolum)
            }
        }
    }

    private func video(_ ad: String, anahtar: String) -> some View {
        AnimasyonPaketMedyaKarti(ad: ad) {
            if onizleme { AnimasyonMedyaGorseli(oturum: oturum, anahtar: anahtar, onizleme: true) }
            else if gorselYukle, let url = oturum.videoURL(anahtar), let okuyucu = model?.kanalMedyaOkuyucu() {
                AnimasyonPaketVideosu(url: url, okuyucu: okuyucu)
            }
        }
    }

    private func finderdaGoster(_ bolum: AnimasyonBolumu) {
        guard let depo, model?.seciliKanal?.kimlik == bolum.kanal,
              let klasor = bolum.paketKlasoru(depo: depo) else {
            finderHatasi = "Paket klasörünün yolu doğrulanamadı."
            return
        }
        finderHatasi = finderdaGostermeHatasi(klasor.path)
        if finderHatasi == nil { NSWorkspace.shared.activateFileViewerSelecting([klasor]) }
    }
}

private struct AnimasyonYoutubeBolumu: View {
    let model: StudyoModeli
    let baslik: String
    @State private var oturum: YuklemeOturumu
    @State private var youtube: YetenekliOkuma<YoutubeDurumu>

    init(model: StudyoModeli, bolum: BolumOturumu, baslik: String) {
        self.model = model
        self.baslik = baslik
        _oturum = State(initialValue: model.bolumYuklemeOturumu(bolum))
        _youtube = State(initialValue: model.youtubeOkuma())
    }

    var body: some View {
        Group {
            if oturum.okumaBasarili {
                YayinYoutubeBolumu(model: model, oturum: oturum, youtube: youtube, baslik: baslik,
                                  isEngeli: nil, kardesGrubu: nil, oturumuYonet: false, bolumOnayi: true)
            } else if let hata = oturum.okumaHatasi {
                HataKutusu(ileti: hata)
                Button("Yükleme durumunu yeniden oku", action: oturum.yenile).dugme(.ikincil, .kucuk)
            }
        }
        .onAppear { oturum.baslat() }
        .onDisappear { oturum.durdur() }
    }
}

struct AnimasyonOCRPaneli: View {
    struct Bulgu {
        let saniye: Double?
        let ileti: String
        let metin: String
        var turEtiketi: String? = nil
        var kareAnahtari: String? = nil
        var kareSaklanmadi = false
    }

    let uyari: String?
    let bulgular: [Bulgu]
    var saniyeMetni: (Double) -> String = { "\($0.formatted(.number.precision(.fractionLength(0...3)))) sn" }
    var kipEtiketi: String? = nil
    var uyarilar: [AnimasyonOCRUyarisi] = []
    var gecti = true
    var kapakEtiketi: String? = nil
    var oturum: BolumOturumu? = nil
    var onizleme = false

    var body: some View {
        let kareGruplari = Dictionary(grouping: bulgular.indices) { bulgular[$0].kareAnahtari }
        return AnimasyonPanel {
            SayfaBolumu(metin: "OCR denetimi")
            if let kipEtiketi {
                Text(verbatim: kipEtiketi).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }
            if let uyari { HataKutusu(ileti: uyari) }
            else if gecti && bulgular.isEmpty { Rozet(metin: "Geçti", simge: "checkmark") }
            ForEach(bulgular.indices, id: \.self) { sira in
                let bulgu = bulgular[sira]
                if let oturum, let anahtar = bulgu.kareAnahtari, let siralar = kareGruplari[anahtar] {
                    if siralar.first == sira {
                        HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                                ForEach(siralar, id: \.self) { bulguSatiri(bulgular[$0]) }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            AnimasyonMedyaGorseli(oturum: oturum, anahtar: anahtar, onizleme: onizleme,
                                                 buyutmeZamani: zaman(bulgu) ?? "Kapak")
                                .frame(width: Tema.Boy.ocrKucukKareEn)
                                .id(anahtar)
                        }
                    }
                } else {
                    bulguSatiri(bulgu)
                }
            }
            if !uyarilar.isEmpty {
                Divider()
                HStack(spacing: Tema.Bosluk.s) {
                    Image(systemName: "exclamationmark.triangle")
                        .foregroundStyle(Tema.ortaGumus).accessibilityHidden(true)
                    Text(verbatim: "Bindirme okuma uyarıları — paketlemeyi etkilemez")
                        .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                        .accessibilityAddTraits(.isHeader)
                }
                ForEach(uyarilar.indices, id: \.self) { sira in
                    let uyari = uyarilar[sira]
                    Text(verbatim: "\(uyari.id) · eksik: \(uyari.eksik)")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
            }
        }
    }

    private func zaman(_ bulgu: Bulgu) -> String? {
        bulgu.saniye.map(saniyeMetni) ?? kapakEtiketi
    }

    private func bulguSatiri(_ bulgu: Bulgu) -> some View {
        let baslik = [zaman(bulgu), bulgu.turEtiketi, bulgu.ileti].compactMap { $0 }.joined(separator: " · ")
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: baslik).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
            if !bulgu.metin.isEmpty {
                Text(verbatim: bulgu.metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }
            if bulgu.kareSaklanmadi {
                Text(verbatim: "Kare saklanmadı").font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
            }
        }
        .textSelection(.enabled)
        .accessibilityElement(children: .combine)
    }
}

struct AnimasyonStilKarti<Gorsel: View>: View {
    let ad: String
    let gerekce: String
    var palet: [String] = []
    let secilebilir: Bool
    let sec: () -> Void
    @ViewBuilder let gorsel: Gorsel

    var body: some View {
        AnimasyonPanel {
            gorsel
            Text(verbatim: ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
            if !palet.isEmpty {
                HStack(spacing: Tema.Bosluk.xs) {
                    ForEach(palet.indices, id: \.self) { sira in
                        Circle().fill(Tema.hexRenk(palet[sira]) ?? Tema.yuzey3)
                            .overlay { Circle().strokeBorder(Tema.ortaGumus, lineWidth: Tema.Boy.inceCizgi) }
                            .frame(width: Tema.Boy.kitaplikPaletRengi, height: Tema.Boy.kitaplikPaletRengi)
                    }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: "Palet"))
                .accessibilityValue(Text(verbatim: palet.joined(separator: ", ")))
            }
            Text(verbatim: gerekce).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            Button(action: sec) { Text(verbatim: "Bu stili seç") }.dugme(.ikincil, .orta).disabled(!secilebilir)
        }
    }
}

struct AnimasyonPaketMedyaKarti<Icerik: View>: View {
    let ad: String
    @ViewBuilder let icerik: Icerik

    var body: some View {
        AnimasyonPanel {
            Text(verbatim: ad).font(Tema.Yazi.govdeKalin)
            icerik
        }
    }
}

struct AnimasyonPaketMetni: View {
    let ad: String
    let metin: String
    let kopyalanabilir: Bool

    var body: some View {
        AnimasyonPanel {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: ad).font(Tema.Yazi.govdeKalin)
                    Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).textSelection(.enabled)
                }
                Spacer(minLength: Tema.Bosluk.s)
                Button {
                    let pano = NSPasteboard.general
                    pano.clearContents()
                    pano.setString(metin, forType: .string)
                } label: {
                    Text(verbatim: "Kopyala")
                }
                .dugme(.ikincil, .kucuk).disabled(!kopyalanabilir)
                .accessibilityLabel(Text(verbatim: "\(ad) kopyala"))
            }
        }
    }
}

struct AnimasyonUcretKutusu: View {
    private let metin: String

    init(ucret: AnimasyonUcreti?) {
        if let ucret, ucret.ucretliKarakter >= 0, ucret.onbellekKarakter >= 0 {
            if let tutar = ucret.tahminiTutarMetni {
                metin = "\(ucret.metin)\n\(tutar)"
            } else {
                metin = ucret.metin
            }
        } else {
            metin = "Ücret tahmini hazırlanıyor"
        }
    }

    init(karakterSayisi: Int, tahminiTutarMetni: String?) {
        let bicim: IntegerFormatStyle<Int> = .number.locale(Locale(identifier: "tr_TR"))
        let karakter = "Cartesia: \(karakterSayisi.formatted(bicim)) ücretli karakter"
        metin = tahminiTutarMetni.map { karakter + "\n" + $0 } ?? karakter
    }

    var body: some View { BilgiKutusu(metin: metin) }
}

private struct AnimasyonMedyaGorseli: View {
    @Environment(\.gorselYukle) private var gorselYukle
    @State private var resim: NSImage?
    @State private var okumaBitti = false
    @State private var buyukAcik = false
    let oturum: BolumOturumu
    let anahtar: String
    let onizleme: Bool
    var buyutmeZamani: String? = nil

    var body: some View {
        let gorunenResim = onizleme ? OnizlemeGorselleri.resim(anahtar: anahtar, oran: Tema.Boy.afisOrani) : resim
        let yukleniyor = gorselYukle && !onizleme && !okumaBitti
        Group {
            if let buyutmeZamani {
                Button { buyukAcik = true } label: { kucukGorsel(gorunenResim) }
                    .buttonStyle(KartDugmeStili()).focusEffectDisabled()
                    .accessibilityLabel(Text(verbatim: "Ret karesini büyüt, \(buyutmeZamani)"))
                    .sheet(isPresented: $buyukAcik) {
                        AnimasyonOCRKareSayfasi(resim: gorunenResim, zaman: buyutmeZamani,
                                                yukleniyor: yukleniyor) { buyukAcik = false }
                    }
            } else {
                kucukGorsel(gorunenResim).accessibilityHidden(true)
            }
        }
        .task(id: anahtar) {
            guard gorselYukle, !onizleme else { return }
            okumaBitti = false
            let veri = await oturum.medya(anahtar)
            guard !Task.isCancelled else { return }
            okumaBitti = true
            guard let veri, gorselVerisiGecerli(veri), let gorsel = gorselCoz(veri) else { return }
            resim = NSImage(cgImage: gorsel, size: .zero)
        }
    }

    private func kucukGorsel(_ resim: NSImage?) -> some View {
        Rectangle().fill(Tema.tuval)
            .aspectRatio(Tema.Boy.afisOrani, contentMode: .fit)
            .overlay {
                if let resim {
                    GeometryReader { geometri in
                        Image(nsImage: resim).resizable()
                            .aspectRatio(contentMode: buyutmeZamani == nil ? .fill : .fit)
                            .saturation(onizleme && buyutmeZamani == nil ? 0 : 1)
                            .frame(width: geometri.size.width, height: geometri.size.height).clipped()
                    }
                } else { Image(systemName: "photo").font(Tema.Yazi.boslukSimgesi).foregroundStyle(Tema.solukGumus) }
            }
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
    }
}

private struct AnimasyonOCRKareSayfasi: View {
    let resim: NSImage?
    let zaman: String
    let yukleniyor: Bool
    let kapat: () -> Void
    @FocusState private var kapatOdakta: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            HStack {
                Text(verbatim: "Ret karesi · \(zaman)").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: Tema.Bosluk.s)
                Button(action: kapat) { Text(verbatim: "Kapat") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                    .keyboardShortcut(.cancelAction)
                    .focused($kapatOdakta)
            }
            ZStack {
                Tema.tuval
                if let resim {
                    Image(nsImage: resim).resizable().scaledToFit()
                        .accessibilityLabel(Text(verbatim: "Ret karesi"))
                } else if yukleniyor {
                    IlerlemeCizgisi(deger: nil, etiket: "Ret karesi yükleniyor").padding(Tema.Bosluk.xl)
                } else {
                    Text(verbatim: "Ret karesi görüntülenemiyor.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
            }
            .frame(width: Tema.Boy.ocrBuyukKareBoy, height: Tema.Boy.ocrBuyukKareBoy)
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        }
        .padding(Tema.Bosluk.xl)
        .background(Tema.yuzey1)
        .onAppear { kapatOdakta = true }
        .onExitCommand(perform: kapat)
    }
}

private struct AnimasyonPaketVideosu: View {
    @State private var video = VideoYoneticisi()
    let url: URL
    let okuyucu: KanalMedyaOkuyucu

    var body: some View {
        Rectangle().fill(Tema.tuval).aspectRatio(9.0 / 16.0, contentMode: .fit)
            .overlay { OynaticiGorunumu(oynatici: video.oynatici) }
            .overlay(alignment: .center) { if let hata = video.hata { HataKutusu(ileti: hata) } }
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .onAppear { video.ac(url: url, cerez: nil, okuyucu: okuyucu) }
            .onDisappear { video.kapat() }
    }
}
