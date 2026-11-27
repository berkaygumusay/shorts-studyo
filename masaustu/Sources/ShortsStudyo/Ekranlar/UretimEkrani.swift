import SwiftUI
import StudyoCekirdek

struct UretimEkrani: View {
    private let isOturumu: IsOturumu
    @State private var o: UretimOturumu
    @State private var sureler: YetenekliOkuma<AsamaSureleri>
    @Environment(\.uretimKancasi) private var kanca
    @Environment(\.isKitaplikOnizlemeModeli) private var kitaplikModeli

    init(isOturumu: IsOturumu) {
        self.isOturumu = isOturumu
        _o = State(initialValue: isOturumu.uretimOturumu())
        _sureler = State(initialValue: isOturumu.sureOkuma())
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
        }
        .onDisappear {
            sureler.durdur()
            o.kapat()
        }
        .onChange(of: o.yukleyici.veri, initial: true) { onceki, yeni in
            o.yanitUygula()
            if onceki != yeni { sureler.yenile() }
        }
    }

    private func icerik(kayit: IsKaydi?, sureVerisi: AsamaSureleri?) -> some View {
        SayfaDuzeni {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                if let kayit {
                    canliKart(kayit: kayit, sureVerisi: sureVerisi)
                    if let serit = o.serit { UretimSeritKarti(o: o, serit: serit) }
                    if let hata = o.hata { HataKutusu(ileti: hata) }
                    if let bilgi = o.bilgi { BilgiKutusu(metin: bilgi) }
                } else {
                    IlkYukleme(yukleyici: o.yukleyici)
                        .fixedSize(horizontal: false, vertical: true)
                }
                HStack(alignment: .top, spacing: Tema.Boy.oluk) {
                    KaydirmaAlani { UretimGunlukKarti(olaylar: o.gunluk) }
                        .frame(maxWidth: .infinity)
                    if let kayit {
                        KaydirmaAlani {
                            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                                AsamaZamanCizgisi(adimlar: o.adimlar, sureler: sureVerisi)
                                if muzikDegistirilebilir(kayit) || stilDegistirilebilir(kayit),
                                   let model = kitaplikModeli ?? UygulamaModeli.ortak.acilis.model, let yanit = isOturumu.veri {
                                    IsKitaplikKarti(isOturumu: isOturumu, model: model, yanit: yanit)
                                }
                            }
                        }
                        .frame(width: Tema.Boy.metinSagSutun)
                    }
                }
                .frame(maxHeight: .infinity, alignment: .top)
            }
            .padding(.top, Tema.Bosluk.xs)
            .padding(.bottom, Tema.Bosluk.l)
        }
    }

    private func canliKart(kayit: IsKaydi, sureVerisi: AsamaSureleri?) -> some View {
        let ilerleme = o.ilerleme
        let b = baslikBol(o.baslik)
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            HStack(spacing: Tema.Bosluk.m) {
                HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                    Text(verbatim: b.ana).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                    if let alt = b.alt {
                        Text(verbatim: alt).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    }
                }
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
                if let etiket = o.durumEtiketi { Rozet(metin: etiket).fixedSize() }
                if o.durdurGorunur {
                    Button { o.durdur() } label: { Text(verbatim: "Durdur") }
                        .dugme(.ikincil, .orta)
                        .disabled(!o.durdurEtkin)
                }
            }
            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.l) {
                Text(verbatim: ilerleme?.adimAdi ?? "Adımlar tamamlandı")
                    .font(Tema.Yazi.goruntu).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                if let ilerleme {
                    Text(verbatim: ilerleme.etiket).font(Tema.Yazi.canliSayac).foregroundStyle(Tema.acik)
                        .fixedSize()
                }
            }
            if let ilerleme {
                IlerlemeCizgisi(deger: ilerleme.oran, etiket: "İlerleme", kalin: Tema.Boy.canliCubuk)
            }
            if let sureVerisi {
                HStack(spacing: Tema.Bosluk.xl) {
                    sureSayaci(etiket: "Geçen", ms: sureVerisi.toplamMs)
                    let kalan = kalanTahmini(sureler: sureVerisi, gorunenAdimlar: gorunenAdimlar(kayit).map(\.rawValue))
                    sureSayaci(etiket: "Kalan yaklaşık", ms: kalan)
                        .help(Text(verbatim: "Bu bilgisayardaki önceki işlerin ortancası"))
                }
            }
            if let suAn = o.suAn {
                Text(verbatim: suAn).font(Tema.Yazi.canliAdim).foregroundStyle(Tema.parlak)
                    .textSelection(.enabled)
            }
        }
        .padding(Tema.Bosluk.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    private func sureSayaci(etiket: String, ms: Int?) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
            Text(verbatim: etiket).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            if let ms {
                Text(verbatim: sureBicimi(ms: ms)).font(Tema.Yazi.canliSayac).foregroundStyle(Tema.acik)
            } else {
                Text(verbatim: "bilinmiyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
        }
        .accessibilityElement(children: .combine)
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

private struct UretimGunlukKarti: View {
    let olaylar: [Olay]

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            HStack(spacing: Tema.Bosluk.s) {
                Text(verbatim: "Motor günlüğü").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                    .accessibilityAddTraits(.isHeader)
                Text(verbatim: "\(olaylar.count) satır").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
            if olaylar.isEmpty {
                Text(verbatim: "Henüz günlük satırı yok").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            } else {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    ForEach(olaylar.suffix(6).reversed(), id: \.sira) { olay in
                        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                            Text(verbatim: saatBicimi(olay.zaman)).font(Tema.gunlukKucuk).foregroundStyle(Tema.solukGumus)
                                .fixedSize()
                                .help(Text(verbatim: tarihBicimi(olay.zaman)))
                                .accessibilityLabel(Text(verbatim: tarihBicimi(olay.zaman)))
                            Text(verbatim: olay.ileti).font(Tema.Yazi.ikincil)
                                .foregroundStyle(olay.tur == .hata ? Tema.hataMetin : Tema.acik)
                                .textSelection(.enabled)
                        }
                    }
                }
                .transaction {
                    $0.animation = nil
                    $0.disablesAnimations = true
                }
                if olaylar.count > 6 {
                    DisclosureGroup {
                        OlayGunlugu(olaylar: olaylar, saatli: true, yukseklik: 260, etiket: "Motor günlüğü")
                            .transaction {
                                $0.animation = nil
                                $0.disablesAnimations = true
                            }
                    } label: {
                        Text(verbatim: "Bütün günlük")
                    }
                    .disclosureGroupStyle(TemaAcilirStili())
                }
            }
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }
}

private struct AsamaZamanCizgisi: View {
    let adimlar: [AdimSatiri]
    let sureler: AsamaSureleri?

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "Aşamalar").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: 0) {
                ForEach(adimlar, id: \.adim) { adim in
                    let kayit = sureler?.adimlar.last { $0.adim == adim.adim.rawValue }
                    let tahmin = sureler?.tahmin.first { $0.adim == adim.adim.rawValue }
                    AsamaSatiri(adim: adim, kayit: kayit, tahmin: tahmin, sonrakiVar: adim.adim != adimlar.last?.adim)
                }
            }
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }
}

private struct AsamaSatiri: View {
    let adim: AdimSatiri
    let kayit: AdimSuresi?
    let tahmin: AdimTahmini?
    let sonrakiVar: Bool

    var body: some View {
        HStack(alignment: .top, spacing: Tema.Bosluk.s) {
            IsaretGorunumu(isaret: adim.isaret, boyut: 12).frame(width: 20)
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                    Text(verbatim: adim.ad).font(adim.suruyor ? Tema.Yazi.ikincilKalin : Tema.Yazi.ikincil)
                        .foregroundStyle(adRengi)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if let sureMetni {
                        Text(verbatim: sureMetni).font(Tema.gunlukKucuk).foregroundStyle(Tema.solukGumus)
                            .fixedSize()
                    }
                    if let deneme = kayit?.deneme, deneme > 1 {
                        Rozet(metin: "\(deneme). deneme").fixedSize()
                    }
                }
                if let ileti = adim.ileti {
                    Text(verbatim: ileti).font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin)
                        .textSelection(.enabled)
                }
            }
        }
        .padding(.bottom, sonrakiVar ? Tema.Bosluk.s : 0)
        .background(alignment: .topLeading) {
            if sonrakiVar {
                Rectangle().fill(Tema.cizgiBelirgin).frame(width: 1)
                    .padding(.top, Tema.Bosluk.l)
                    .frame(width: 20)
                    .accessibilityHidden(true)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: erisilebilirlikMetni))
        .accessibilityHint(Text(verbatim: adim.ileti ?? ""))
    }

    private var adRengi: Color {
        if adim.suruyor { return Tema.parlak }
        return adim.durum == .bitti || adim.isaret == .hata ? Tema.acik : Tema.solukGumus
    }

    private var sureMetni: String? {
        if let ms = kayit?.sureMs { return sureBicimi(ms: ms) }
        if adim.suruyor, let tahmin { return "~" + sureBicimi(ms: tahmin.ortancaMs) }
        return nil
    }

    private var erisilebilirlikMetni: String {
        let durum = adim.isaret == .henuzDegil ? "bekliyor" : adim.isaret.erisilebilirlik
        let adVeDurum = "\(adim.ad), \(durum)"
        guard let sureMetni else { return adVeDurum }
        let okunacakSure = sureMetni.hasPrefix("~") ? "yaklaşık \(sureMetni.dropFirst())" : sureMetni
        return "\(adVeDurum), \(okunacakSure)"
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
