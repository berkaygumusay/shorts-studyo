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
    @Environment(\.gorselYukle) private var gorselYukle
    let model: StudyoModeli?
    let depo: URL?
    var onizleme = false

    init(oturum: BolumOturumu, model: StudyoModeli? = nil, depo: URL? = nil, onizleme: Bool = false) {
        self.model = model; self.depo = depo; self.onizleme = onizleme
        _oturum = State(initialValue: oturum)
    }

    private var onayAcik: Bool { oturum.stilOnayi != nil || oturum.metinOnayi != nil || oturum.muzikTekrarOnayi != nil }

    var body: some View {
        ZStack {
            AnimasyonSayfa {
                if let hata = oturum.hata { HataKutusu(ileti: hata) }
                if let bolum = oturum.bolum {
                    AnimasyonBaslik(ad: bolum.karakter ?? bolum.bolum, aciklama: "Bölüm üretimi")
                    serit(bolum)
                    suAn(bolum)
                    bolumIcerigi(bolum)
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
            else if let kimlik = oturum.muzikTekrarOnayi { AnimasyonMuzikOnaySayfasi(oturum: oturum, kimlik: kimlik) }
        }
        .hareket(Tema.Hareket.kesifGecisi, deger: onayAcik, azaltincaDurgun: true)
        .task { await oturum.baslat() }
        .task(id: oturum.bolum?.asama) {
            if oturum.bolum?.asama == "muzik", model?.yetenek("muzik_kitapligi") == true { await oturum.muzikleriOku() }
        }
        .onDisappear { oturum.durdur() }
        .onChange(of: model?.animasyonBolumleri.first { $0.bolum == oturum.kimlik }?.asama) {
            Task { await oturum.yenile() }
        }
        .onChange(of: oturum.bolum?.metin) { duzeltmeAcik = false; duzeltme = "" }
        .onChange(of: oturum.kilitli) { if oturum.kilitli { oturum.onaylariKapat() } }
    }

    private func serit(_ bolum: AnimasyonBolumu) -> some View {
        let etkin = AnimasyonAsamasi(sunucu: bolum.asama)
        let asamalar = AnimasyonAsamasi.allCases.map { asama in
            let adim = bolum.adimlar?[asama.rawValue]
            let durum: AsamaSeridi.Durum
            if adim == "hata" || (asama == etkin && bolum.durum == "hata") { durum = .hata }
            else if adim == "bitti" || (asama == .paket && bolum.paketHazir) { durum = .tamam }
            else if asama == etkin || adim == "suruyor" { durum = .etkin }
            else { durum = .bekliyor }
            return AsamaSeridi.Asama(ad: asama.ad, simge: simge(asama), durum: durum)
        }
        return AsamaSeridi(asamalar: asamalar, etiket: "Animasyon üretim aşamaları", aralik: Tema.Bosluk.s)
    }

    private func simge(_ asama: AnimasyonAsamasi) -> String {
        switch asama {
        case .arastirma: "magnifyingglass"
        case .stil: "paintpalette"
        case .metin: "text.alignleft"
        case .ucret: "number"
        case .ses: "waveform"
        case .zamanlama: "timer"
        case .muzik: "music.note"
        case .render: "film"
        case .paket: "shippingbox"
        }
    }

    private func suAn(_ bolum: AnimasyonBolumu) -> some View {
        AnimasyonPanel {
            HStack {
                Text(verbatim: "Şu an").font(Tema.baslik).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
                Spacer()
                if oturum.bagli { Rozet(metin: "Canlı") }
            }
            Text(verbatim: AnimasyonAsamasi(sunucu: bolum.asama)?.ad ?? "Aşama bilinmiyor")
                .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
            if let son = oturum.olaylar.last, !son.ileti.isEmpty {
                Text(verbatim: son.ileti).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            } else {
                Text(verbatim: durumAdi(bolum.durum)).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }
            if oturum.bagli && ["suruyor", "calisiyor"].contains(bolum.durum) {
                IlerlemeCizgisi(deger: oturum.ilerlemeYuzdesi.map { $0 / 100 }, etiket: "Bölüm ilerlemesi")
                if let tahmin = oturum.kalanSureTahmini { CanliKalanSureYazisi(tahmin: tahmin, onEk: "Kalan: ") }
            }
        }
    }

    private func durumAdi(_ durum: String) -> String {
        switch durum {
        case "bekliyor": "Bekliyor"
        case "suruyor", "calisiyor": "Sürüyor"
        case "bitti": "Tamamlandı"
        case "hata": "Aşama hatayla durdu"
        default: "Durum bilinmiyor"
        }
    }

    @ViewBuilder private func bolumIcerigi(_ bolum: AnimasyonBolumu) -> some View {
        if bolum.stilOnayiBekliyor { stiller(bolum.stil?.oneriler ?? []) }
        else if bolum.metinOnayiBekliyor { metin(bolum.metin) }
        else if bolum.paketHazir { paket(bolum) }
        else if bolum.asama == "muzik", model?.yetenek("muzik_kitapligi") == true { muzik }
    }

    private func stiller(_ stiller: [AnimasyonStilOnerisi]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "Stil önerileri").font(Tema.baslik).accessibilityAddTraits(.isHeader)
            if stiller.isEmpty { BilgiKutusu(metin: "Stil örnekleri hazırlanıyor.") }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 175, maximum: 250), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(stiller) { stil in
                    AnimasyonPanel {
                        AnimasyonMedyaGorseli(oturum: oturum, anahtar: "stil-\(stil.id)", onizleme: onizleme)
                        Text(verbatim: stil.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                        if let aciklama = stil.aciklama ?? stil.gerekce {
                            Text(verbatim: aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                        }
                        Button("Bu stili seç") { oturum.stilOnayiniAc(stil) }.dugme(.ikincil, .orta)
                            .disabled(!oturum.stilSecilebilir || !bolumMedyaAnahtariGecerli("stil-\(stil.id)"))
                    }
                }
            }
        }
    }

    private func metin(_ metin: AnimasyonMetni?) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "Seslendirme metni").font(Tema.baslik).accessibilityAddTraits(.isHeader)
            AnimasyonPanel {
                Text(verbatim: metin?.narration ?? "Metin hazırlanıyor.")
                    .font(Tema.Yazi.govde).foregroundStyle(Tema.acik).lineSpacing(5).textSelection(.enabled)
            }
            AnimasyonUcretKutusu(ucret: metin?.ucret)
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
                .disabled(!oturum.metinDuzeltilebilir || duzeltme.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
    }

    private var muzik: some View {
        AnimasyonPanel {
            Text(verbatim: "Bölüm müziği").font(Tema.baslik)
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
                Text(verbatim: "Günlük").font(Tema.baslik).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
            }
            .hareket(Tema.Hareket.kesifGecisi, deger: gunlukAcik)
        }
    }

    private func paket(_ bolum: AnimasyonBolumu) -> some View {
        let paket = bolum.yayinPaketi
        let anahtarlar = bolum.medya?.anahtarlar ?? []
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "Yayın paketi").font(Tema.baslik).accessibilityAddTraits(.isHeader)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 160, maximum: 205), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                if anahtarlar.contains("youtube") || paket?.platformlar?["youtube"] != nil { video("YouTube", anahtar: "youtube") }
                if anahtarlar.contains("instagram") || paket?.platformlar?["instagram"] != nil { video("Instagram", anahtar: "instagram") }
                if anahtarlar.contains("kapak") || paket?.kapak != nil {
                    AnimasyonPanel {
                        Text(verbatim: "Kapak").font(Tema.Yazi.govdeKalin)
                        AnimasyonMedyaGorseli(oturum: oturum, anahtar: "kapak", onizleme: onizleme)
                    }
                }
            }
            if let paket {
                if let baslik = paket.baslik { kopyalanabilir("Başlık", baslik) }
                if let aciklama = paket.aciklama { kopyalanabilir("Açıklama", aciklama) }
                if let hashtag = paket.hashtag { kopyalanabilir("Hashtag", hashtag.joined(separator: " ")) }
            } else { BilgiKutusu(metin: "Paket metaverisi henüz görünmüyor.") }
            Button("Finder'da göster") { finderdaGoster(bolum) }.dugme(.ikincil, .orta).disabled(depo == nil && !onizleme)
            if let finderHatasi { HataKutusu(ileti: finderHatasi) }
            BilgiKutusu(metin: "Instagram paylaşımını sen yaparsın.")
            let youtubeVar = anahtarlar.contains("youtube") || paket?.platformlar?["youtube"] != nil
            if let model, model.yetenek("uygulamadan_yukle"), youtubeVar {
                AnimasyonYoutubeBolumu(model: model, kimlik: bolum.bolum, baslik: paket?.baslik ?? bolum.karakter ?? bolum.bolum)
            } else {
                BilgiKutusu(metin: "YouTube'a Gizli yükleme: yakında")
            }
        }
    }

    private func video(_ ad: String, anahtar: String) -> some View {
        AnimasyonPanel {
            Text(verbatim: ad).font(Tema.Yazi.govdeKalin)
            if onizleme { AnimasyonMedyaGorseli(oturum: oturum, anahtar: anahtar, onizleme: true) }
            else if gorselYukle, let url = oturum.videoURL(anahtar), let okuyucu = model?.kanalMedyaOkuyucu() {
                AnimasyonPaketVideosu(url: url, okuyucu: okuyucu)
            }
        }
    }

    private func kopyalanabilir(_ ad: String, _ metin: String) -> some View {
        AnimasyonPanel {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: ad).font(Tema.Yazi.govdeKalin)
                    Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).textSelection(.enabled)
                }
                Spacer(minLength: Tema.Bosluk.s)
                Button("Kopyala") {
                    let pano = NSPasteboard.general
                    pano.clearContents(); pano.setString(metin, forType: .string)
                }.dugme(.ikincil, .kucuk).disabled(onizleme).accessibilityLabel(Text(verbatim: "\(ad) kopyala"))
            }
        }
    }

    private func finderdaGoster(_ bolum: AnimasyonBolumu) {
        guard let depo, model?.seciliKanal?.kimlik == bolum.kanal,
              bolumMedyaAnahtariGecerli(bolum.kanal), bolumMedyaAnahtariGecerli(bolum.bolum) else { return }
        let kok = depo.resolvingSymlinksInPath().standardizedFileURL
        let klasor = kok.appendingPathComponent("kanallar/\(bolum.kanal)/bolumler/\(bolum.bolum)/publish", isDirectory: true)
        guard klasor.resolvingSymlinksInPath().standardizedFileURL.path == klasor.standardizedFileURL.path else {
            finderHatasi = "Paket klasörünün yolu doğrulanamadı."; return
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

    init(model: StudyoModeli, kimlik: String, baslik: String) {
        self.model = model
        self.baslik = baslik
        _oturum = State(initialValue: model.bolumYuklemeOturumu(kimlik))
        _youtube = State(initialValue: model.youtubeOkuma())
    }

    var body: some View {
        Group {
            if oturum.okumaBasarili {
                YayinYoutubeBolumu(model: model, oturum: oturum, youtube: youtube, baslik: baslik,
                                  isEngeli: nil, kardesGrubu: nil, oturumuYonet: false)
            } else {
                BilgiKutusu(metin: "YouTube'a Gizli yükleme: yakında")
            }
        }
        .onAppear { oturum.baslat() }
        .onDisappear { oturum.durdur() }
    }
}

struct AnimasyonUcretKutusu: View {
    let ucret: AnimasyonUcreti?
    var body: some View {
        if let ucret, ucret.ucretliKarakter >= 0, ucret.onbellekKarakter >= 0 {
            if let tutar = ucret.tahminiTutarMetni {
                BilgiKutusu(metin: "\(ucret.metin)\n\(tutar)")
            } else {
                BilgiKutusu(metin: ucret.metin)
            }
        } else { BilgiKutusu(metin: "Ücret tahmini hazırlanıyor") }
    }
}

private struct AnimasyonMedyaGorseli: View {
    @Environment(\.gorselYukle) private var gorselYukle
    @State private var resim: NSImage?
    let oturum: BolumOturumu
    let anahtar: String
    let onizleme: Bool

    var body: some View {
        Rectangle().fill(Tema.tuval)
            .aspectRatio(9.0 / 16.0, contentMode: .fit)
            .overlay {
                if let resim = onizleme ? OnizlemeGorselleri.resim(anahtar: anahtar, oran: 9.0 / 16.0) : resim {
                    GeometryReader { geometri in
                        Image(nsImage: resim).resizable().scaledToFill().saturation(onizleme ? 0 : 1)
                            .frame(width: geometri.size.width, height: geometri.size.height).clipped()
                    }
                } else { Image(systemName: "photo").font(Tema.Yazi.boslukSimgesi).foregroundStyle(Tema.solukGumus) }
            }
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .accessibilityHidden(true)
            .task(id: anahtar) {
                guard gorselYukle, !onizleme, let veri = await oturum.medya(anahtar), !Task.isCancelled,
                      gorselVerisiGecerli(veri), let gorsel = gorselCoz(veri) else { return }
                resim = NSImage(cgImage: gorsel, size: .zero)
            }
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
