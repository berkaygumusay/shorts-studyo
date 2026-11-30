import CoreGraphics
import SwiftUI
import StudyoCekirdek

struct UretimEkrani: View {
    private let isOturumu: IsOturumu
    @State private var o: UretimOturumu
    @State private var sureler: YetenekliOkuma<AsamaSureleri>
    @State private var taslak: YetenekliOkuma<TaslakOnizlemeDurumu>
    @State private var video = VideoYoneticisi()
    @State private var kancaKaresi: MedyaYukleyici
    @State private var kontrolKareleri: MedyaYukleyici
    @State private var kare: CGImage?
    @State private var kareEtiketi = "Kanca karesi"
    @State private var gunlukAcik = false
    @Environment(\.uretimKancasi) private var kanca
    @Environment(\.isKitaplikOnizlemeModeli) private var kitaplikModeli
    @Environment(\.sayfaPayi) private var sayfaPayi

    init(isOturumu: IsOturumu) {
        self.isOturumu = isOturumu
        _o = State(initialValue: isOturumu.uretimOturumu())
        _sureler = State(initialValue: isOturumu.sureOkuma())
        _taslak = State(initialValue: isOturumu.taslakOnizlemeOkuma())
        _kancaKaresi = State(initialValue: isOturumu.gorselOkuma(.kanca))
        _kontrolKareleri = State(initialValue: isOturumu.gorselOkuma(.kareler))
    }

    var body: some View {
        ZStack {
            if o.kayit != nil || !o.gunluk.isEmpty {
                icerik(kayit: o.kayit, sureVerisi: sureler.deger)
            } else {
                IlkYukleme(yukleyici: o.yukleyici)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Tema.tuval)
        .onAppear {
            kanca?(o)
            sureler.baslat()
            taslak.baslat()
        }
        .onDisappear {
            sureler.durdur()
            taslak.durdur()
            video.kapat()
            kancaKaresi.durdur()
            kontrolKareleri.durdur()
            o.kapat()
        }
        .onChange(of: o.yukleyici.veri, initial: true) { onceki, yeni in
            o.yanitUygula()
            if onceki != yeni {
                sureler.yenile()
                taslak.yenile()
            }
        }
        .onChange(of: isOturumu.asamaSureleriVar) { _, _ in sureler.baslat() }
        .onChange(of: isOturumu.taslakOnizlemeVar) { _, _ in taslak.baslat() }
        .onChange(of: isOturumu.taslakKuyrukta) { _, _ in taslak.baslat() }
        .onChange(of: taslakKaynagi, initial: true) { _, kaynak in
            if kaynak != nil, let url = isOturumu.taslakVideoURL() {
                video.ac(url: url, cerez: isOturumu.medyaCerezi(), sessizDongu: true)
            } else {
                video.kapat()
            }
        }
        .onChange(of: kareAnahtari, initial: true) { _, anahtar in
            kare = nil
            kontrolKareleri.durdur()
            if anahtar != nil { kancaKaresi.yenidenYukle() }
            else { kancaKaresi.durdur() }
        }
        .onChange(of: kancaKaresi.durum) { _, durum in
            guard kareAnahtari != nil else { return }
            switch durum {
            case .hazir(let veri):
                if let gorsel = gorselCoz(veri) {
                    kareEtiketi = "Kanca karesi"
                    kare = gorsel
                } else {
                    kontrolKareleri.yenidenYukle()
                }
            case .hata: kontrolKareleri.yenidenYukle()
            case .bos, .yukleniyor: break
            }
        }
        .onChange(of: kontrolKareleri.durum) { _, durum in
            guard kareAnahtari != nil, case .hazir(let veri) = durum, let gorsel = gorselCoz(veri) else { return }
            kareEtiketi = "Kontrol kareleri"
            kare = gorsel
        }
    }

    private var taslakKaynagi: TaslakOnizlemeDurumu? {
        guard !o.kilitli, isOturumu.taslakOnizlemeVar, !isOturumu.taslakKuyrukta,
              let kayit = o.kayit, let bilgi = taslak.deger, bilgi.durum == "hazir",
              bilgi.cekimlerSha == kayit.cekimlerSha else { return nil }
        return bilgi
    }

    private struct KareAnahtari: Equatable {
        let kontrol: AdimDurumu
        let tur: Int
        let cekimlerSha: String?
        let raporVar: Bool
    }

    private var kareAnahtari: KareAnahtari? {
        guard !o.kilitli, let kayit = o.kayit, kayit.adimlar[.kur] == .bitti,
              let kontrol = kayit.adimlar[.kontrol], kontrol != .bekliyor else { return nil }
        return KareAnahtari(kontrol: kontrol, tur: kayit.kontrolTuru, cekimlerSha: kayit.cekimlerSha,
                           raporVar: o.veri?.kontrolRaporu?.isEmpty == false)
    }

    private func icerik(kayit: IsKaydi?, sureVerisi: AsamaSureleri?) -> some View {
        let adimlar = o.adimlar
        let etkin = kayit?.durum == .calisiyor ? adimlar.first { $0.suruyor && $0.isaret != .hata }?.adim : nil
        let baslangic = etkin.flatMap { uretimAdimiBaslangici($0, sureler: sureVerisi?.adimlar ?? [], olaylar: o.gunluk) }
        let tamamlananSureler = adimlar.filter { $0.isaret == .tamam }.reduce(into: [Adim: Int]()) { sonuc, satir in
            sonuc[satir.adim] = bitenUretimAdimiSuresi(satir.adim, sureler: sureVerisi?.adimlar ?? [], olaylar: o.gunluk)
        }
        return GeometryReader { alan in
            TimelineView(.periodic(from: .now, by: 1)) { zaman in
                let gecen = baslangic.map { max(0, zaman.date.timeIntervalSince($0)) }
                SayfaDuzeni {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                        if let kayit {
                            let tahminler = sureVerisi?.tahmin ?? []
                            baslik(kalan: kalanSure(kayit: kayit, adimlar: adimlar, tahminler: tahminler, etkin: etkin, gecen: gecen))
                            zamanCizgisi(adimlar: adimlar, tamamlananSureler: tamamlananSureler, tahminler: tahminler,
                                         etkin: etkin, gecen: gecen, en: alan.size.width - 2 * sayfaPayi)
                            if let serit = o.serit { UretimSeritKarti(o: o, serit: serit) }
                            if let hata = o.hata { HataKutusu(ileti: hata) }
                            if let bilgi = o.bilgi { BilgiKutusu(metin: bilgi) }
                            sahne(kayit: kayit, etkin: etkin, gecen: gecen)
                        } else {
                            IlkYukleme(yukleyici: o.yukleyici)
                        }
                        gunlukCekmecesi(yukseklik: min(260, alan.size.height * 0.30))
                    }
                    .padding(.top, Tema.Bosluk.xs)
                    .padding(.bottom, Tema.Bosluk.l)
                }
            }
        }
    }

    private func kalanSure(kayit: IsKaydi, adimlar: [AdimSatiri], tahminler: [AdimTahmini],
                           etkin: Adim?, gecen: TimeInterval?) -> TimeInterval? {
        guard kayit.durum == .calisiyor || kayit.durum == .sirada, etkin == nil || gecen != nil,
              !adimlar.contains(where: { $0.isaret == .hata }) else { return nil }
        let kalan = adimlar.filter { $0.durum != .bitti }.map(\.adim)
        guard !kalan.isEmpty else { return nil }
        return kalanSureTahmini(adimlar: kalan, tahmin: tahminler, etkinAdim: etkin, gecen: gecen ?? 0)
    }

    private func baslik(kalan: TimeInterval?) -> some View {
        let parcalar = baslikBol(o.baslik)
        return HStack(spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: parcalar.ana).font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                    .lineLimit(2)
                    .accessibilityAddTraits(.isHeader)
                if let alt = parcalar.alt {
                    Text(verbatim: alt).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                        .lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let ilerleme = o.ilerleme {
                VStack(alignment: .trailing, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: ilerleme.etiket).font(Tema.Yazi.canliSayac).foregroundStyle(Tema.acik)
                    if let kalan {
                        Text(verbatim: "~\(Int((kalan / 60).rounded(.up))) dk kaldı (tahmini)")
                            .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                            .help(Text(verbatim: "Bu bilgisayardaki önceki işlerin ortancası"))
                    }
                }
                .fixedSize()
            }
            if let etiket = o.durumEtiketi { Rozet(metin: etiket).fixedSize() }
            if o.durdurGorunur {
                Button { o.durdur() } label: { Text(verbatim: "Durdur") }
                    .dugme(.ikincil, .orta)
                    .disabled(!o.durdurEtkin)
            }
        }
    }

    private func zamanCizgisi(adimlar: [AdimSatiri], tamamlananSureler: [Adim: Int], tahminler: [AdimTahmini],
                              etkin: Adim?, gecen: TimeInterval?, en: CGFloat) -> some View {
        let asamalar = adimlar.map { satir in
            let durum: AsamaSeridi.Durum
            let ayrinti: String?
            var yardim = satir.ileti
            if satir.isaret == .hata {
                durum = .hata
                ayrinti = nil
            } else if satir.isaret == .tamam {
                durum = .tamam
                ayrinti = tamamlananSureler[satir.adim].map { sureBicimi(ms: $0) }
            } else if satir.adim == etkin {
                durum = .etkin
                let ortanca = tahminler.first { $0.adim == satir.adim.rawValue && $0.ornek > 0 && $0.ortancaMs >= 0 }
                let tahmini = ortanca.map { "~\(sureBicimi(ms: $0.ortancaMs))" }
                let gecenMetni = gecen.map(gecenSureMetni)
                let satirlar = [gecenMetni, tahmini].compactMap { $0 }
                ayrinti = satirlar.isEmpty ? nil : satirlar.joined(separator: "\n")
                yardim = ortanca.map { "Tahmini adım süresi: bu bilgisayardaki \($0.ornek) örneğin ortancası" }
            } else {
                durum = .bekliyor
                ayrinti = nil
            }
            return AsamaSeridi.Asama(ad: satir.ad, simge: uretimAdimiSimgesi(satir.adim), durum: durum, ayrinti: ayrinti, yardim: yardim)
        }
        let enAz = CGFloat(asamalar.count) * 72
        let odak = etkin ?? adimlar.first { $0.isaret == .hata }?.adim
        let gorunecek = en < enAz ? adimlar.firstIndex { $0.adim == odak } : nil
        return ScrollViewReader { vekil in
            ScrollView(.horizontal) {
                AsamaSeridi(asamalar: asamalar, etiket: "Üretim aşamaları", aralik: Tema.Bosluk.s)
                    .frame(width: max(en, enAz))
            }
            .onChange(of: gorunecek, initial: true) { _, sira in
                if let sira { vekil.scrollTo(sira, anchor: .center) }
            }
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private var videoGosterilir: Bool { taslakKaynagi != nil && video.hazir && video.hata == nil }

    private func sahne(kayit: IsKaydi, etkin: Adim?, gecen: TimeInterval?) -> some View {
        GeometryReader { alan in
            HStack(spacing: Tema.Boy.oluk) {
                etkinAdimKarti(kayit: kayit, etkin: etkin, gecen: gecen)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .yukseltiKabi()
                if videoGosterilir || (kareAnahtari != nil && kare != nil) {
                    let oran = Tema.Boy.afisOrani
                    let en = min(alan.size.width * 0.36, alan.size.height * oran)
                    onizleme
                        .frame(width: en, height: en / oran)
                        .clipped()
                        .overlay(alignment: .topLeading) {
                            Rozet(metin: videoGosterilir ? "Taslak video" : kareEtiketi)
                                .padding(Tema.Bosluk.s)
                                .accessibilityHidden(true)
                        }
                        .yukseltiKabi(kose: Tema.Kose.kare)
                }
            }
        }
    }

    @ViewBuilder private var onizleme: some View {
        if videoGosterilir {
            OynaticiGorunumu(oynatici: video.oynatici, denetimler: .none)
                .accessibilityLabel(Text(verbatim: "Sessiz taslak önizleme"))
        } else if let kare {
            Image(kare, scale: 1, label: Text(verbatim: kareEtiketi))
                .resizable()
                .scaledToFit()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Tema.kenar)
        }
    }

    private func etkinAdimKarti(kayit: IsKaydi, etkin: Adim?, gecen: TimeInterval?) -> some View {
        let hataAdimi = o.adimlar.first { $0.isaret == .hata }
        let suAn = o.suAn
        let olaylar = o.gunluk.dropLast(suAn == nil ? 0 : 1)
        return KaydirmaAlani {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    Text(verbatim: "Şu an").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.ortaGumus)
                    HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.m) {
                        Text(verbatim: etkin.map(adimAdi) ?? hataAdimi?.ad ?? o.ilerleme?.adimAdi ?? "Adımlar tamamlandı")
                            .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                            .accessibilityAddTraits(.isHeader)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if let gecen {
                            Text(verbatim: "Geçen: \(gecenSureMetni(gecen))")
                                .font(Tema.Yazi.canliSayac).foregroundStyle(Tema.acik)
                                .fixedSize()
                        }
                    }
                }
                if let ileti = suAn ?? hataAdimi?.ileti ?? o.durumEtiketi {
                    Text(verbatim: ileti)
                        .font(Tema.Yazi.canliAdim).foregroundStyle(hataAdimi != nil && suAn == nil ? Tema.hataMetin : Tema.parlak)
                        .textSelection(.enabled)
                        .id(ileti)
                        .transition(.opacity)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .hareket(Tema.Hareket.kesifGecisi, deger: ileti, azaltincaDurgun: true)
                }
                if kayit.durum == .calisiyor {
                    IlerlemeCizgisi(deger: nil, etiket: "Üretim sürüyor", kalin: Tema.Boy.canliCubuk, yavas: true)
                }
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    ForEach(olaylar.suffix(3).reversed(), id: \.sira) { olay in
                        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                            Text(verbatim: "·").accessibilityHidden(true)
                            Text(verbatim: olay.ileti).textSelection(.enabled)
                        }
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus)
                    }
                }
                if muzikDegistirilebilir(kayit) || stilDegistirilebilir(kayit),
                   let model = kitaplikModeli ?? UygulamaModeli.ortak.acilis.model, let yanit = isOturumu.veri {
                    IsKitaplikKarti(isOturumu: isOturumu, model: model, yanit: yanit)
                }
            }
            .padding(Tema.Bosluk.xl)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private func gunlukCekmecesi(yukseklik: CGFloat) -> some View {
        DisclosureGroup(isExpanded: $gunlukAcik) {
            if o.gunluk.isEmpty {
                Text(verbatim: "Henüz günlük satırı yok").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            } else {
                OlayGunlugu(olaylar: o.gunluk, saatli: true, yukseklik: yukseklik, etiket: "Motor günlüğü")
                    .transaction {
                        $0.animation = nil
                        $0.disablesAnimations = true
                    }
            }
        } label: {
            Text(verbatim: "Günlük (\(o.gunluk.count))")
        }
        .disclosureGroupStyle(TemaAcilirStili())
        .padding(.horizontal, Tema.Bosluk.l)
        .padding(.vertical, Tema.Bosluk.s)
        .yukseltiKabi()
    }
}

private func gecenSureMetni(_ saniye: TimeInterval) -> String {
    sureBicimi(ms: Int(saniye.rounded(.down)) * 1_000)
}

private func uretimAdimiSimgesi(_ adim: Adim) -> String {
    switch adim {
    case .onay: "checkmark.seal"
    case .topla: "arrow.down.to.line"
    case .metin: "doc.text"
    case .seslendir: "mic"
    case .sik: "scissors"
    case .zaman: "clock"
    case .muzik: "music.note"
    case .kurgu: "film"
    case .kur: "play.rectangle"
    case .kontrol: "magnifyingglass"
    case .paket: "shippingbox"
    case .temizlik: "sparkles"
    }
}

private struct UretimSeritKarti: View {
    let o: UretimOturumu
    let serit: Serit

    var body: some View {
        HStack(spacing: Tema.Bosluk.m) {
            IsaretGorunumu(isaret: serit.tur == .hata ? .hata : .bekliyor, boyut: 14)
            Text(verbatim: serit.metin).font(Tema.Yazi.govde).foregroundStyle(Tema.acik).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
            if o.raporDugmesiGorunur {
                Button { o.raporuAc() } label: { Text(verbatim: "Raporu aç") }
                    .dugme(.ikincil, .orta)
            }
            if o.surdurGorunur {
                Button { o.surdur() } label: { Text(verbatim: "Sürdür") }
                    .dugme(.ikincil, .orta)
                    .disabled(!o.surdurEtkin)
            }
            if o.yeniKesifGorunur {
                Button { o.yeniKesif() } label: { Text(verbatim: "Yeni video") }
                    .dugme(.ikincil, .orta)
                    .disabled(!o.yeniKesifEtkin)
            }
        }
        .padding(.horizontal, Tema.Bosluk.l).padding(.vertical, Tema.Bosluk.s)
        .yukseltiKabi()
        .accessibilityElement(children: .contain)
    }
}

/// İlk yanıt gelene dek: yükleniyor; ilk okuma başarısızsa dönen çark yerine "Yeniden oku" (hata iletisi üstte sahnede).
/// Durum her çizimde okunur (gözlem bu görünümde izlenir); iş ve önceki video ekranları ortak kullanır.
struct IlkYukleme: View {
    let durum: @MainActor () -> (hata: String?, okuyor: Bool)
    let yenile: @MainActor () -> Void
    var yuklenemedi = "iş yüklenemedi"

    init<T: Decodable & Sendable>(yukleyici: KayitYukleyici<T>) {
        durum = { (yukleyici.hata, yukleyici.okuyor) }
        yenile = { yukleyici.yenile() }
    }

    init(durum: @escaping @MainActor () -> (hata: String?, okuyor: Bool), yenile: @escaping @MainActor () -> Void, yuklenemedi: String) {
        self.durum = durum; self.yenile = yenile; self.yuklenemedi = yuklenemedi
    }

    var body: some View {
        let ilkDurum = durum()
        VStack(spacing: Tema.Bosluk.m) {
            if ilkDurum.hata == nil || ilkDurum.okuyor {
                ProgressView().controlSize(.small)
                Text(verbatim: "Yükleniyor…").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            } else {
                Text(verbatim: yuklenemedi).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                Button { yenile() } label: { Text(verbatim: "Yeniden oku") }
                    .dugme(.ikincil, .orta)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
