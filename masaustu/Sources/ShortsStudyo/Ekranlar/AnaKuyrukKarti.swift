import SwiftUI
import StudyoCekirdek

struct AnaKuyrukSatiri: Identifiable {
    enum Kimlik: Hashable { case etiket(String), kayit(Rota) }

    let id: Kimlik
    let sira: Int
    let kayit: KenarKaydi?
    let oge: KuyrukOgesi?

    var ad: String { kayit?.ad ?? oge?.baslik ?? oge?.ad ?? oge?.etiket ?? "" }
    var rota: Rota? { kayit?.rota ?? oge.flatMap(kuyrukRotasi) }
    var isaret: KayitIsareti { kayit?.kayitIsareti ?? (oge?.sira == 0 ? .suruyor : .sirada) }
    var tur: String? { oge.map(\.tur).flatMap { $0 == "is" ? nil : kuyrukTurAdi($0) } }
}

struct AnaKuyrukIcerigi {
    let canliKayit: KenarKaydi?
    let canliOge: KuyrukOgesi?
    let satirlar: [AnaKuyrukSatiri]
    let adet: Int

    init(kayitlar: [KenarKaydi], liste: KuyrukDurumu?, yetenekVar: Bool) {
        let liste = yetenekVar ? liste : nil
        let sirada = kayitlar.filter { $0.kayitIsareti == .sirada }
        let rotayaGore = Dictionary(kayitlar.map { ($0.rota, $0) }, uniquingKeysWith: { ilk, _ in ilk })
        if let liste {
            canliOge = liste.calisan
            canliKayit = liste.calisan.flatMap(kuyrukRotasi).flatMap { rotayaGore[$0] }
        } else {
            canliOge = nil
            canliKayit = kayitlar.first { $0.kayitIsareti == .suruyor }
        }

        let bekleyenler = liste?.bekleyenler ?? []
        let rotalar = Set(bekleyenler.compactMap(kuyrukRotasi))
        let canliRota = canliKayit?.rota
        let yedekler = sirada.filter { !rotalar.contains($0.rota) && $0.rota != canliRota }
        satirlar = bekleyenler.enumerated().map { sira, oge in
            let kayit = kuyrukRotasi(oge).flatMap { rotayaGore[$0] }
            return AnaKuyrukSatiri(id: .etiket(oge.etiket), sira: sira + 1, kayit: kayit, oge: oge)
        } + yedekler.enumerated().map { sira, kayit in
            AnaKuyrukSatiri(id: .kayit(kayit.rota), sira: bekleyenler.count + sira + 1, kayit: kayit, oge: nil)
        }
        adet = (liste?.bekleyenler.count ?? yedekler.count) + (canliKayit != nil || canliOge != nil ? 1 : 0)
    }

    var gorunur: Bool { canliKayit != nil || canliOge != nil || !satirlar.isEmpty }
}

struct SurenKarti: View {
    let model: StudyoModeli
    let kuyruk: KuyrukOturumu
    let icerik: AnaKuyrukIcerigi
    let git: (Rota) -> Void
    let adlandir: (String) -> Void
    var onizlemeEklemeHedefi: String? = nil

    @State private var tumu = false
    private static let ilkSatirSayisi = 5

    var body: some View {
        let satirlar = icerik.satirlar.prefix(tumu ? icerik.satirlar.count : Self.ilkSatirSayisi)
        VStack(spacing: 0) {
            if let kayit = icerik.canliKayit {
                CanliKayitSatiri(model: model, kayit: kayit, ilerleme: model.anaSayfa.ilerleme(kayit: kayit),
                                 git: git, adlandir: adlandir)
            } else if let oge = icerik.canliOge {
                kompaktCanli(oge)
            }
            ForEach(satirlar) { satir in
                if satir.sira > 1 || icerik.canliKayit != nil || icerik.canliOge != nil {
                    Tema.kartCizgi.frame(height: Tema.Boy.anaAyirac)
                }
                SiradaSatiri(model: model, kuyruk: kuyruk, satir: satir, git: git, adlandir: adlandir)
                    .kuyrukBirakma(kuyruk, oge: satir.oge,
                                    onizlemeHedefi: onizlemeEklemeHedefi.map { $0 == satir.oge?.etiket } ?? false)
            }
            // Daraltılmışken son alan gizli öğelerin arkasına koyardı; yalnız tüm liste görünürken var.
            if tumu || icerik.satirlar.count <= Self.ilkSatirSayisi {
                KuyrukSonBirakmaAlani(kuyruk: kuyruk, satirYuksekligi: Tema.Boy.sSatir)
            }
            if icerik.satirlar.count > Self.ilkSatirSayisi {
                Button(tumu ? "Daha az göster" : "Tümünü göster (\(icerik.satirlar.count))") { tumu.toggle() }
                    .dugme(.ikincil, .kucuk)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, Tema.Bosluk.l).padding(.bottom, Tema.Bosluk.s)
            }
        }
        .frame(maxWidth: .infinity)
        .yukseltiKabi()
        .hareket(Tema.Hareket.kesifGecisi, deger: tumu, azaltincaDurgun: true)
    }

    private func kompaktCanli(_ oge: KuyrukOgesi) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            HStack(spacing: Tema.Bosluk.s) {
                if oge.tur != "is" { Rozet(metin: kuyrukTurAdi(oge.tur)) }
                Text(verbatim: oge.baslik ?? oge.ad ?? oge.etiket)
                    .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak).lineLimit(1)
            }
            IlerlemeCizgisi(deger: nil, etiket: "İlerleme", kalin: Tema.Boy.kuyrukCizgi, yavas: true)
        }
        .padding(Tema.Bosluk.l)
    }
}

private struct SiradaSatiri: View {
    let model: StudyoModeli
    let kuyruk: KuyrukOturumu
    let satir: AnaKuyrukSatiri
    let git: (Rota) -> Void
    let adlandir: (String) -> Void

    @Environment(\.zorlaHal) private var zorla
    @State private var uzerinde = false
    @FocusState private var odak: Odak?

    private enum Odak: Hashable { case satir, ac, menu }

    private var eylemlerGorunur: Bool { uzerinde || odak != nil || zorla == .hover || zorla == .odak }
    private var siralanabilir: Bool { (satir.oge?.sira ?? 0) != 0 }
    private var acBasligi: String { satir.kayit?.bolum == .suren ? "Devam ettir" : "Aç" }
    private var tahmin: String? { satir.oge?.tahminMs.map { "≈ \(sureBicimi(ms: $0))" } }

    var body: some View {
        HStack(spacing: Tema.Bosluk.s) {
            if kuyruk.siralamaYapilabilir, siralanabilir, let oge = satir.oge {
                KuyrukTutamagi(etiket: oge.etiket, gorunur: eylemlerGorunur)
            } else if model.yetenek("kuyruk"), kuyruk.okuma.deger != nil {
                Color.clear.frame(width: Tema.Boy.kuyrukTutamak).accessibilityHidden(true)
            }
            gezinme
            if let tahmin {
                Text(verbatim: tahmin).font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(Tema.ortaGumus).fixedSize()
                    .accessibilityHidden(true)
            }
            if eylemlerGorunur {
                if let rota = satir.rota {
                    Button(acBasligi) { git(rota) }.dugme(.ikincil, .kucuk).fixedSize().focused($odak, equals: .ac)
                }
                if satir.rota != nil || siralanabilir {
                    AnaEylemMenusu(ad: satir.ad) { menuOgeleri() }.focused($odak, equals: .menu)
                }
            }
        }
        .padding(.horizontal, Tema.Bosluk.s)
        .frame(height: Tema.Boy.sSatir)
        .contentShape(Rectangle())
        .onHover { uzerinde = $0 }
        .contextMenu { menuOgeleri() }
    }

    private var gezinme: some View {
        Group {
            if let rota = satir.rota {
                Button { git(rota) } label: { bilgi }
                    .buttonStyle(KartIciStili()).focusEffectDisabled()
            } else {
                bilgi.focusable().accessibilityElement(children: .ignore)
            }
        }
        .focused($odak, equals: .satir)
        .help(Text(verbatim: satir.ad))
        .accessibilityLabel(Text(verbatim: ["\(satir.sira). sıra", satir.isaret.erisilebilirlik, satir.ad, satir.tur, tahmin]
            .compactMap { $0 }.joined(separator: ", ")))
        .accessibilityActions { menuOgeleri(yalnizEtkin: true) }
    }

    private var bilgi: some View {
        HStack(spacing: Tema.Bosluk.s) {
            Text(verbatim: "\(satir.sira)").font(Tema.Yazi.ikincil).monospacedDigit().foregroundStyle(Tema.ortaGumus)
                .frame(minWidth: Tema.Boy.kuyrukSiraEn, alignment: .trailing)
            KayitIsaretiGorunumu(isaret: satir.isaret)
            Text(verbatim: satir.ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1)
            if let tur = satir.tur { Rozet(metin: tur).layoutPriority(1) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .contentShape(Rectangle())
    }

    @ViewBuilder
    private func menuOgeleri(yalnizEtkin: Bool = false) -> some View {
        if let rota = satir.rota { Button(acBasligi) { git(rota) } }
        kuyrukSiralamaEylemleri(kuyruk, oge: satir.oge, yalnizEtkin: yalnizEtkin)
        if !model.kilitli, let kayit = satir.kayit, case .isKaydi(let ad) = kayit.rota,
           kenarMenusu(kayit: kayit, durum: model.durum, yetenek: model.yetenek)?.yenidenAdlandir
                ?? model.yetenek("is_yeniden_adlandir") {
            yenidenAdlandirDugmesi(ad, adlandir: adlandir)
        }
    }
}
