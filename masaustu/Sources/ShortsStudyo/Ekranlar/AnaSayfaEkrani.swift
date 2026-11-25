import SwiftUI
import AppKit
import StudyoCekirdek

/// Ana sayfa (T2a: basit ama çalışan yerleşim; T3 tasarlar). Yalnız gezinir: satırlar ve kartlar `git(rota)` çağırır,
/// hiçbir konu/metin kapısını açmaz, hiçbir şey başlatmaz. İçerik `anaSayfa(durum:paketler:)` saf türetiminden gelir.
struct AnaSayfaEkrani: View {
    let model: StudyoModeli
    let git: (Rota) -> Void

    var body: some View {
        let paketler = model.paketListesi
        let durum = anaSayfaDurumu(durum: model.durum, ulasilamiyor: model.ulasilamiyor, hata: model.hata,
                                   paketlerYuklendi: paketler.yuklendi, paketler: paketler.paketler)
        ScrollView {
            SayfaDuzeni {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                    Text(verbatim: "Ana sayfa").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
                    switch durum {
                    case .yukleniyor:
                        YukleniyorDurumu(satir: 4, kareli: true)
                    case .hata:
                        // Hatanın kendisi kabuğun uyarı satırında zaten görünür (tekrar edilmez); sunucu 3 sn'de bir yeniden denenir.
                        BosDurum(simge: "exclamationmark.triangle", baslik: "Kayıtlar okunamadı",
                                 aciklama: "Ayrıntı üstteki uyarıda; sunucu yeniden denenir.",
                                 eylem: AramaEylemi(baslik: "Şimdi dene") { model.yenile() })
                    case .bos:
                        BosDurum(simge: "film", baslik: "Henüz video yok", aciklama: "Bir oyun seç; Shorts için konular burada çıksın.",
                                 eylem: AramaEylemi(baslik: "Yeni video") { git(.yeni(oyun: nil)) })
                    case .dolu:
                        icerik(anaSayfa(durum: model.durum, paketler: paketler.paketler))
                    }
                }
                .padding(.vertical, Tema.Bosluk.xl)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    @ViewBuilder
    private func icerik(_ s: AnaSayfa) -> some View {
        HStack(alignment: .center, spacing: Tema.Bosluk.s) {
            Button { git(.yeni(oyun: nil)) } label: { Text(verbatim: "Yeni video") }.dugme(.birincil, .orta)
            ForEach(s.sonOyunlar) { o in
                Cip(metin: o.kisaAd) { git(o.rota) }.help(Text(verbatim: o.ad))
            }
            Spacer(minLength: 0)
        }
        bolum("Senden bekleyen", s.bekleyenler)
        bolum("Sürüyor", s.surenler)
        bolum("Tamamlanmayan", s.tamamlanmayanlar)
        if !s.sonVideolar.isEmpty {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                SayfaBolumu(metin: "Son videolar")
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(alignment: .top, spacing: Tema.Bosluk.m) {
                        ForEach(s.sonVideolar) { k in VideoKarti(model: model, kayit: k, git: git) }
                    }
                    .padding(.vertical, Tema.Bosluk.xs)
                }
            }
        }
    }

    @ViewBuilder
    private func bolum(_ baslik: String, _ kayitlar: [KenarKaydi]) -> some View {
        if !kayitlar.isEmpty {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                SayfaBolumu(metin: baslik)
                ForEach(kayitlar) { k in
                    AnaSatir(kayit: k, ilerleme: ilerleme(k), git: git)
                }
            }
        }
    }

    /// Yalnız çalışan işin okunmuş ilerlemesi; başka satırda ya da okuma yokken nil (uydurulmaz).
    private func ilerleme(_ k: KenarKaydi) -> IsIlerlemesi? {
        guard case .isKaydi(let ad) = k.rota, let i = model.anaSayfa.ilerleme, i.ad == ad else { return nil }
        return i
    }
}

/// Bekleyen, süren ve tamamlanmayan kayıt satırı: işaret, ad, oyun · durum; süren çalışan işte sağda ilerleme.
private struct AnaSatir: View {
    let kayit: KenarKaydi
    let ilerleme: IsIlerlemesi?
    let git: (Rota) -> Void

    var body: some View {
        Button { git(kayit.rota) } label: {
            HStack(spacing: Tema.Bosluk.m) {
                IsaretGorunumu(isaret: kayit.isaret).frame(width: 14)
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak).lineLimit(1).truncationMode(.tail)
                    Text(verbatim: altSatir).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1).truncationMode(.tail)
                }
                .layoutPriority(1)
                Spacer(minLength: Tema.Bosluk.m)
                if let i = ilerleme {
                    VStack(alignment: .trailing, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: i.yazi).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).monospacedDigit().lineLimit(1).fixedSize()
                        IlerlemeCizgisi(deger: i.oran, etiket: "İlerleme").frame(width: 140)
                    }
                    .layoutPriority(2)
                }
                Image(systemName: "chevron.right").font(.system(size: 11, weight: .semibold)).foregroundStyle(Tema.solukGumus).accessibilityHidden(true)
            }
            .padding(.horizontal, Tema.Bosluk.m).padding(.vertical, Tema.Bosluk.s + 2)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(KartDugmeStili(kose: Tema.Kose.kontrol)).focusEffectDisabled()
        .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.cizgi, lineWidth: 1).allowsHitTesting(false) }
        .help(Text(verbatim: "\(kayit.ad) · \(altSatir)"))
        .accessibilityLabel(Text(verbatim: etiket))
    }

    private var altSatir: String { [kayit.oyunAdi, kayit.durum].compactMap { $0 }.joined(separator: " · ") }
    private var etiket: String {
        [kayit.isaret.erisilebilirlik, kayit.ad, altSatir, ilerleme?.yazi].compactMap { $0 }.joined(separator: ", ")
    }
}

/// Son videolar şeridindeki 9:16 kare kartı: kare görünür olunca yüklenir, görünürden çıkınca durur.
private struct VideoKarti: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    let git: (Rota) -> Void

    var body: some View {
        Button { git(kayit.rota) } label: {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                if let kare = kayit.kare {
                    AnaKare(model: model, kaynak: kare, etiket: kayit.ad)
                } else {
                    KareGorsel(oran: .dikey, durum: .bos, etiket: kayit.ad)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.parlak).lineLimit(1).truncationMode(.tail)
                    Text(verbatim: kayit.durum).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                }
            }
            .frame(width: 126, alignment: .leading)
            .padding(Tema.Bosluk.s)
        }
        .buttonStyle(KartDugmeStili(kose: Tema.Kose.kart)).focusEffectDisabled()
        .help(Text(verbatim: "\(kayit.ad) · \(kayit.durum)"))
        .accessibilityLabel(Text(verbatim: "\(kayit.ad), \(kayit.durum)"))
    }
}

private struct AnaKare: View {
    let model: StudyoModeli
    let kaynak: MedyaKaynagi
    let etiket: String
    @Environment(\.gorselYukle) private var yukle
    @Environment(\.onizlemeGorseli) private var onizleme
    @State private var yukleyici: MedyaYukleyici?
    @State private var resim: Image?

    private var anahtar: String {
        switch kaynak { case .isKaydi(let a): a; case .paket(let k): k }
    }

    private var durum: KareGorsel.Durum {
        if let r = resim { return .hazir(r) }
        if let o = onizleme, let ns = o(anahtar, 9.0 / 16.0) { return .hazir(Image(nsImage: ns)) }
        switch yukleyici?.durum {
        case .hazir?: return .yukleniyor
        case .yukleniyor?: return .yukleniyor
        case .hata?: return .bos   // karesi yok ya da okunamadı: boş kare, hata yüzü yok
        case .bos?, nil: return onizleme == nil && yukle ? .yukleniyor : .bos
        }
    }

    var body: some View {
        KareGorsel(oran: .dikey, durum: durum, etiket: etiket)
            .onAppear { if onizleme == nil && yukle { yukleyici = model.anaSayfa.kareIste(kaynak) } }
            .onDisappear { model.anaSayfa.kareBirak(kaynak) }
            .task(id: yukleyici?.durum) {
                guard case .hazir(let veri)? = yukleyici?.durum else { return }
                let g = await Task.detached(priority: .userInitiated) { gorselCoz(veri, enCokPiksel: 400) }.value
                guard !Task.isCancelled, let g else { return }
                resim = Image(decorative: g, scale: 1)
            }
    }
}
