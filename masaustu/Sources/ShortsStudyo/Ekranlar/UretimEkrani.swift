import CoreGraphics
import Foundation
import SwiftUI
import StudyoCekirdek

struct UretimEkrani: View {
    @Environment(\.kanalMedyaOkuyucu) private var kanalMedyaOkuyucu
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
    @State private var hataGunluguAcik = false
    @State private var hataGunluguKimligi = 0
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
            Group {
                if o.kayit != nil || !o.gunluk.isEmpty {
                    icerik(kayit: o.kayit, sureVerisi: sureler.deger)
                } else {
                    IlkYukleme(yukleyici: o.yukleyici)
                }
            }
            .disabled(o.surdurOnayi != nil)
            .allowsHitTesting(o.surdurOnayi == nil)
            .accessibilityHidden(o.surdurOnayi != nil)
            if let onay = o.surdurOnayi { surdurOnaySayfasi(onay) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Tema.tuval)
        .onAppear {
            sureler.baslat()
            taslak.baslat()
            hataGunluguAcik = false
            o.hataKontrolunuGuncelle()
        }
        .onDisappear {
            sureler.durdur()
            taslak.durdur()
            video.kapat()
            kancaKaresi.durdur()
            kontrolKareleri.durdur()
            o.kapat()
        }
        .onChange(of: o.kayit != nil, initial: true) { _, kayitHazir in
            if kayitHazir { kanca?(o) }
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
        .onChange(of: o.hataKontrolKaydi) { _, _ in o.hataKontrolunuGuncelle() }
        .onChange(of: o.hataGorunur) { _, _ in hataGunluguAcik = false }
        .onChange(of: taslakKaynagi, initial: true) { _, kaynak in
            if kaynak != nil, let url = isOturumu.taslakVideoURL() {
                video.ac(url: url, cerez: isOturumu.medyaCerezi(), okuyucu: kanalMedyaOkuyucu, sessizDongu: true)
            } else {
                video.kapat()
            }
        }
        .onChange(of: o.sonKare, initial: true) { _, kare in
            if let kare { o.sonKareYukleyici.yukle(kare) }
            else { o.sonKareYukleyici.durdur() }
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

    private func surdurTiklandi() {
        if o.surdurUcretliMi {
            o.surdurOnayiniAc()
        } else {
            o.surdur()
        }
    }

    private func surdurOnaySayfasi(_ onay: UcretliSurdurOnayi) -> some View {
        AnimasyonOnaySayfasi(baslik: "Ücretli seslendirmeyle sürdür", birincil: "Onayla ve sürdür",
                             etkin: o.surdurOnayiEtkin, bekliyor: false, hata: nil, kapat: o.surdurOnayiniKapat,
                             onayla: { o.surdur(metinSha: onay.metinSha) }) {
            // Gördüğünü onayla: seslendirilecek onaylı metnin tamamı.
            if let metin = onay.metin, !metin.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Text(verbatim: "Seslendirilecek onaylı metin").font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                KaydirmaAlani {
                    Text(verbatim: metin).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        .textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
                }
                .frame(height: Tema.Boy.onayMetinYuksekligi)
            }
            if let karakter = onay.karakterSayisi {
                AnimasyonUcretKutusu(karakterSayisi: karakter, tahminiTutarMetni: nil)
            } else {
                HataKutusu(ileti: "Onaylı metin eksik veya boş. Seslendirilecek karakter sayısı hesaplanamadı.")
            }
            Text(verbatim: "Bu onay ücretli Cartesia seslendirmesini başlatabilir")
                .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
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
        let tahminler = sureVerisi?.tahmin ?? []
        let etkin = kayit?.durum == .calisiyor ? adimlar.first { $0.suruyor && $0.isaret != .hata }?.adim : nil
        let baslangic = etkin.flatMap { uretimAdimiBaslangici($0, sureler: sureVerisi?.adimlar ?? [], olaylar: o.gunluk) }
        let tamamlananSureler = adimlar.filter { $0.isaret == .tamam }.reduce(into: [Adim: Int]()) { sonuc, satir in
            sonuc[satir.adim] = bitenUretimAdimiSuresi(satir.adim, sureler: sureVerisi?.adimlar ?? [], olaylar: o.gunluk)
        }
        return GeometryReader { alan in
            let cizgi = zamanCizgisi(adimlar: adimlar, tamamlananSureler: tamamlananSureler, tahminler: tahminler,
                                     etkin: etkin, baslangic: baslangic, en: alan.size.width - 2 * sayfaPayi)
            SayfaDuzeni {
                if let kayit, o.hataGorunur {
                    ScrollViewReader { vekil in
                        KaydirmaAlani {
                            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                                baslik { EmptyView() }
                                cizgi
                                hataSahnesi(kayit: kayit) {
                                    hataGunluguAcik = true
                                    hataGunluguKimligi += 1
                                }
                                gunlukCekmecesi(yukseklik: nil, acik: $hataGunluguAcik)
                                    .id(hataGunluguKimligi)
                            }
                            .padding(.top, Tema.Bosluk.xs)
                            .padding(.bottom, Tema.Bosluk.l)
                        }
                        .onChange(of: hataGunluguKimligi) { _, kimlik in vekil.scrollTo(kimlik, anchor: .bottom) }
                    }
                } else {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                        if let kayit {
                            baslik {
                                if !o.canliSurecVar, kayit.durum == .calisiyor, !adimlar.contains(where: { $0.isaret == .hata }) {
                                    let kalan = adimlar.filter { $0.durum != .bitti }.map(\.adim)
                                    kalanSureSatiri(durum: kayit.durum, adimlar: kalan, tahminler: tahminler,
                                                     etkin: etkin, baslangic: baslangic)
                                }
                            }
                            cizgi
                            if let serit = o.serit { UretimSeritKarti(o: o, serit: serit, surdur: surdurTiklandi) }
                            if let hata = o.hata { HataKutusu(ileti: hata) }
                            if let bilgi = o.bilgi { BilgiKutusu(metin: bilgi) }
                            sahne(kayit: kayit, etkin: etkin, baslangic: baslangic)
                        } else {
                            IlkYukleme(yukleyici: o.yukleyici)
                        }
                        gunlukCekmecesi(yukseklik: min(260, alan.size.height * 0.30), acik: $gunlukAcik)
                    }
                    .padding(.top, Tema.Bosluk.xs)
                    .padding(.bottom, Tema.Bosluk.l)
                }
            }
        }
    }

    @ViewBuilder
    private func kalanSureSatiri(durum: IsDurumu, adimlar: [Adim], tahminler: [AdimTahmini], etkin: Adim?, baslangic: Date?) -> some View {
        if let baslangic {
            TimelineView(.periodic(from: .now, by: 1)) { zaman in
                kalanSureEtiketi(kalanSureYazisi(durum: durum, adimlar: adimlar, tahmin: tahminler, etkinAdim: etkin,
                                                gecen: zaman.date.timeIntervalSince(baslangic)))
            }
        } else {
            kalanSureEtiketi(kalanSureYazisi(durum: durum, adimlar: adimlar, tahmin: tahminler, etkinAdim: etkin, gecen: nil))
        }
    }

    @ViewBuilder
    private func kalanSureEtiketi(_ metin: String?) -> some View {
        if let metin {
            Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                .help(Text(verbatim: "Bu bilgisayardaki önceki işlerin ortancası"))
        }
    }

    private func baslik<Kalan: View>(@ViewBuilder kalanSure: () -> Kalan) -> some View {
        let parcalar = baslikBol(o.baslik)
        return HStack(spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: parcalar.ana).font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                    .lineLimit(2)
                    .accessibilityAddTraits(.isHeader)
                if !o.hataGorunur, let alt = parcalar.alt {
                    Text(verbatim: alt).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                        .lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if !o.hataGorunur, let ilerleme = o.ilerleme {
                VStack(alignment: .trailing, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: ilerleme.etiket).font(Tema.Yazi.canliSayac).foregroundStyle(Tema.acik)
                    kalanSure()
                }
                .fixedSize()
            }
            if !o.hataGorunur, let etiket = o.durumEtiketi { Rozet(metin: etiket).fixedSize() }
            if o.durdurGorunur {
                Button { o.durdur() } label: { Text(verbatim: "Durdur") }
                    .dugme(.ikincil, .orta)
                    .disabled(!o.durdurEtkin)
            }
        }
    }

    private func zamanCizgisi(adimlar: [AdimSatiri], tamamlananSureler: [Adim: Int], tahminler: [AdimTahmini],
                              etkin: Adim?, baslangic: Date?, en: CGFloat) -> some View {
        let asamalar = adimlar.map { satir in
            let durum: AsamaSeridi.Durum
            let ayrinti: String?
            var yardim = o.hataGorunur ? nil : satir.ileti
            if satir.isaret == .hata {
                durum = .hata
                ayrinti = nil
            } else if satir.isaret == .tamam {
                durum = .tamam
                ayrinti = tamamlananSureler[satir.adim].map { sureBicimi(ms: $0) }
            } else if satir.adim == etkin {
                durum = .etkin
                let ortanca = tahminler.first { $0.adim == satir.adim.rawValue && $0.ornek > 0 && $0.ortancaMs >= 0 }
                ayrinti = ortanca.map { "~\(sureBicimi(ms: $0.ortancaMs))" }
                yardim = ortanca.map { "Tahmini adım süresi: bu bilgisayardaki \($0.ornek) örneğin ortancası" }
            } else {
                durum = .bekliyor
                ayrinti = nil
            }
            return AsamaSeridi.Asama(ad: satir.ad, simge: uretimAdimiSimgesi(satir.adim), durum: durum, ayrinti: ayrinti,
                                    yardim: yardim, gecenBaslangici: durum == .etkin ? baslangic : nil)
        }
        let enAz = CGFloat(asamalar.count) * 72
        let odak = etkin ?? adimlar.first { $0.isaret == .hata }?.adim
        let gorunecek = en < enAz ? adimlar.firstIndex { $0.adim == odak } : nil
        return ScrollViewReader { vekil in
            ScrollView(.horizontal) {
                AsamaSeridi(asamalar: asamalar, etiket: "Üretim aşamaları", aralik: Tema.Bosluk.s,
                            adlarBelirgin: o.hataGorunur)
                    .frame(width: max(en, enAz))
            }
            .onChange(of: gorunecek, initial: true) { _, sira in
                if let sira { vekil.scrollTo(sira, anchor: .center) }
            }
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private var videoGosterilir: Bool { taslakKaynagi != nil && video.hazir && video.hata == nil }

    private func hataSahnesi(kayit: IsKaydi, gunlugeGit: @escaping () -> Void) -> some View {
        let hataDurumu = kayit.durum == .hata
        let baslik = o.hataAdimi.map { "\(adimAdi($0)) adımında durdu" } ?? "Üretim durdu"
        let ileti = kayit.hata?.ileti ?? o.serit?.metin ?? "Sunucu hata iletisi paylaşmadı."
        let oneri = o.hataIcinOneri
        let kenar = CharacterSet.whitespacesAndNewlines.union(.punctuationCharacters)
        func iletiTekrari(_ metin: String) -> Bool {
            metin.trimmingCharacters(in: kenar).caseInsensitiveCompare(ileti.trimmingCharacters(in: kenar)) == .orderedSame
        }
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    HStack(spacing: Tema.Bosluk.s) {
                        Image(systemName: hataDurumu ? "exclamationmark.circle.fill" : "info.circle")
                            .font(Tema.Yazi.durumSimgesi)
                            .foregroundStyle(hataDurumu ? Tema.hata : Tema.ortaGumus)
                            .accessibilityHidden(true)
                        Text(verbatim: baslik)
                            .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                            .accessibilityAddTraits(.isHeader)
                        if o.surdurGorunur, let oneri, !oneri.eylemler.contains(.surdur) {
                            Spacer(minLength: 0)
                            hataEylemDugmesi(.surdur, aile: .ikincil, gunlugeGit: gunlugeGit)
                        }
                    }
                    Text(verbatim: ileti)
                        .font(Tema.Yazi.canliAdim).foregroundStyle(hataDurumu ? Tema.hataMetin : Tema.acik)
                        .textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let oneri {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        Text(verbatim: "Ne yapabilirsin")
                            .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                            .accessibilityAddTraits(.isHeader)
                        if !iletiTekrari(oneri.aciklama) {
                            Text(verbatim: oneri.aciklama)
                                .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                                .lineLimit(2)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        AkisDuzeni(aralik: Tema.Bosluk.s) {
                            ForEach(oneri.eylemler, id: \.self) { eylem in
                                hataEylemDugmesi(eylem, aile: eylem == oneri.eylemler.first ? .birincil : .ikincil,
                                                 gunlugeGit: gunlugeGit)
                            }
                        }
                    }
                }
                if let hata = o.hata, !iletiTekrari(hata) { HataKutusu(ileti: hata) }
                if let bilgi = o.bilgi, !iletiTekrari(bilgi), bilgi != o.hata { BilgiKutusu(metin: bilgi) }
            }
            .padding(Tema.Bosluk.l)
            .frame(maxWidth: .infinity, alignment: .leading)
            .yukseltiKabi()
            if let rapor = o.hataKontrolRaporu {
                kontrolMaddeleriKarti(rapor)
            }
        }
    }

    @ViewBuilder
    private func hataEylemDugmesi(_ eylem: HataEylemi, aile: DugmeStili.Aile, gunlugeGit: @escaping () -> Void) -> some View {
        let dugme: (ad: String, etkin: Bool, calistir: () -> Void)? = switch eylem {
        case .surdur: ("Sürdür", o.surdurEtkin, surdurTiklandi)
        case .kontrolRaporu: ("Kontrol raporunu aç", o.raporDugmesiGorunur, { o.raporuAc() })
        case .gunlugeBak: ("Günlüğe bak", true, gunlugeGit)
        case .yeniKesif: ("Yeni video", o.yeniKesifEtkin, { o.yeniKesif() })
        case .finderdaGoster: nil
        }
        if let dugme {
            Button(action: dugme.calistir) { Text(verbatim: dugme.ad) }
                .dugme(aile, .orta)
                .disabled(!dugme.etkin)
        }
    }

    private func kontrolMaddeleriKarti(_ rapor: KontrolRaporuV3) -> some View {
        let dusen = rapor.maddeler.filter { $0.tur == .hayir }
        let uyarilar = rapor.maddeler.filter { $0.tur == .uyari }
        let dusenMaddeler = dusen.isEmpty ? rapor.dusen.map { KontrolMaddesi(madde: $0, sonuc: "HAYIR", ayrinti: "") } : dusen
        let uyariMaddeleri = uyarilar.isEmpty ? rapor.uyari.map { KontrolMaddesi(madde: $0, sonuc: "UYARI", ayrinti: "") } : uyarilar
        return VStack(alignment: .leading, spacing: 20) {
            HStack(spacing: Tema.Bosluk.s) {
                Text(verbatim: "Kontrol raporu")
                    .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Button { o.raporuAc() } label: { Text(verbatim: "Tüm raporu aç") }
                    .dugme(.sessiz, .kucuk)
            }
            if !dusenMaddeler.isEmpty { kontrolMaddeleri(dusenMaddeler, baslik: "Düşen maddeler") }
            if !uyariMaddeleri.isEmpty { kontrolMaddeleri(uyariMaddeleri, baslik: "Uyarılar") }
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    private func kontrolMaddeleri(_ maddeler: [KontrolMaddesi], baslik: String) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: baslik)
                .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                .accessibilityAddTraits(.isHeader)
            ForEach(maddeler.indices, id: \.self) { sira in
                KontrolMaddesiSatiri(madde: maddeler[sira])
            }
        }
    }

    private func sahne(kayit: IsKaydi, etkin: Adim?, baslangic: Date?) -> some View {
        GeometryReader { alan in
            HStack(spacing: Tema.Boy.oluk) {
                etkinAdimKarti(kayit: kayit, etkin: etkin, baslangic: baslangic)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .yukseltiKabi()
                if canliKareKimligi != nil || videoGosterilir || (kareAnahtari != nil && kare != nil) {
                    let oran = Tema.Boy.afisOrani
                    let en = min(alan.size.width * Tema.Boy.uretimOnizlemePayi, alan.size.height * oran)
                    ZStack { onizleme }
                        .hareket(Tema.Hareket.kesifGecisi, deger: canliKareKimligi, azaltincaDurgun: true)
                        .frame(width: en, height: en / oran)
                        .clipped()
                        .overlay(alignment: .topLeading) {
                            Rozet(metin: onizlemeEtiketi)
                                .padding(Tema.Bosluk.s)
                                .accessibilityHidden(true)
                        }
                        .yukseltiKabi(kose: Tema.Kose.kare)
                }
            }
        }
    }

    private var canliKareKimligi: SonKare? { o.sonKare == nil ? nil : o.sonKareYukleyici.gosterilen }
    private var onizlemeEtiketi: String {
        if canliKareKimligi != nil { return "Son kare" }
        return videoGosterilir ? "Taslak video" : kareEtiketi
    }

    @ViewBuilder private var onizleme: some View {
        if let kimlik = canliKareKimligi, let canliKare = o.sonKareYukleyici.gorsel {
            Image(canliKare, scale: 1, label: Text(verbatim: "Son render karesi"))
                .resizable()
                .scaledToFit()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Tema.kenar)
                .id(kimlik)
                .transition(.opacity)
        } else if videoGosterilir {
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

    private func etkinAdimKarti(kayit: IsKaydi, etkin: Adim?, baslangic: Date?) -> some View {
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
                        if let baslangic {
                            GecenSureYazisi(baslangic: baslangic, onEk: "Geçen: ")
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
                    let yuzde = o.canliYuzde
                    HStack(spacing: Tema.Bosluk.m) {
                        IlerlemeCizgisi(deger: yuzde.map { $0 / 100 }, etiket: "Üretim sürüyor", kalin: Tema.Boy.canliCubuk, yavas: true)
                        if let yuzde {
                            Text(verbatim: (yuzde / 100).formatted(.percent.precision(.fractionLength(0))))
                                .font(Tema.Yazi.ikincilKalin.monospacedDigit()).foregroundStyle(Tema.acik)
                                .fixedSize()
                                .accessibilityHidden(true)
                        }
                        if let tahmin = o.canliKalanSure {
                            CanliKalanSureYazisi(tahmin: tahmin, sonEk: " kaldı")
                        }
                    }
                }
                if let tepeler = o.sesZarfi {
                    HStack(spacing: Tema.Bosluk.m) {
                        Text(verbatim: "Seslendirme").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                        MuzikDalgaGorunumu(tepeler: tepeler, ilerleme: 0, sar: nil, yukseklik: Tema.Boy.canliSesZarfiBoy)
                    }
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

    private func gunlukCekmecesi(yukseklik: CGFloat?, acik: Binding<Bool>) -> some View {
        DisclosureGroup(isExpanded: acik) {
            if o.gunluk.isEmpty {
                Text(verbatim: "Henüz günlük satırı yok").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            } else {
                OlayGunlugu(olaylar: o.gunluk, saatli: true, yukseklik: yukseklik, etiket: "Motor günlüğü",
                            kaydirilabilir: yukseklik != nil)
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

private struct KontrolMaddesiSatiri: View {
    let madde: KontrolMaddesi
    @State private var acik = false

    private var ozet: String? {
        let ayrinti = madde.ayrinti.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        guard !ayrinti.isEmpty else { return nil }
        let son = ayrinti.range(of: #"[.!?](?=\s|$)"#, options: .regularExpression)?.upperBound
        let cumle = son.map { String(ayrinti[..<$0]) } ?? ayrinti
        // Motorun ölçümleri, ham listeleri ve dosya adları yalnız açıldığında okunur.
        let teknik = #"(?i)\d\s*(?:[x×/]\s*\d|sn\b|mb\b|fps\b|lufs\b|db(?:tp|fs)?\b|%)|%\s*\d|\[[^\]]*\]|https?://|[\w.]+=\S|\b[\w.-]+\.(?:json|txt|md)\b"#
        guard cumle.range(of: teknik, options: .regularExpression) == nil else { return nil }
        return son != nil || cumle.count <= 80 ? cumle : String(cumle.prefix(80)) + "…"
    }

    var body: some View {
        let aciklama = ozet
        let ayrinti = madde.ayrinti.trimmingCharacters(in: .whitespacesAndNewlines)
        let acilabilir = !ayrinti.isEmpty && ayrinti != aciklama
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            if acilabilir {
                Button { acik.toggle() } label: { satir(aciklama, acilabilir: true) }
                    .buttonStyle(.plain)
                    .accessibilityValue(Text(verbatim: acik ? "Ayrıntılar açık" : "Ayrıntılar kapalı"))
                if acik {
                    Text(verbatim: ayrinti)
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                        .textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.leading, Tema.Boy.kareSimge + Tema.Bosluk.s)
                }
            } else {
                satir(aciklama, acilabilir: false)
            }
        }
        .onChange(of: madde) { _, _ in acik = false }
    }

    private func satir(_ aciklama: String?, acilabilir: Bool) -> some View {
        let dustu = madde.tur == .hayir
        return HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
            Group {
                if dustu {
                    Image(systemName: "xmark.circle.fill").foregroundStyle(Tema.hata)
                } else {
                    Image(systemName: "exclamationmark.triangle").foregroundStyle(Tema.ortaGumus)
                }
            }
            .font(Tema.Yazi.durumSimgesiKucuk)
            .frame(width: Tema.Boy.kareSimge, alignment: .leading)
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: madde.madde)
                    .font(dustu ? Tema.Yazi.govdeKalin : Tema.Yazi.govde)
                    .foregroundStyle(dustu ? Tema.parlak : Tema.acik)
                    .lineLimit(1)
                    .help(Text(verbatim: madde.madde))
                if let aciklama {
                    Text(verbatim: aciklama)
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                        .lineLimit(1)
                        .help(Text(verbatim: madde.ayrinti))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if acilabilir {
                Image(systemName: acik ? "chevron.down" : "chevron.right")
                    .font(Tema.Yazi.simge13).foregroundStyle(Tema.ortaGumus)
                    .accessibilityHidden(true)
            }
        }
        .contentShape(Rectangle())
    }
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
    let surdur: () -> Void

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
                Button(action: surdur) { Text(verbatim: "Sürdür") }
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
