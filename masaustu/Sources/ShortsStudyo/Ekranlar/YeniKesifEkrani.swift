import SwiftUI
import StudyoCekirdek

private struct AkisSayfasi<I: View>: View {
    @ViewBuilder let icerik: () -> I

    var body: some View {
        KaydirmaAlani {
            SayfaDuzeni {
                VStack(alignment: .leading, spacing: Tema.Boy.bolumAra) { icerik() }
                    .padding(.top, Tema.Boy.kahramanUstPay)
                    .padding(.bottom, Tema.Bosluk.xxl)
            }
        }
        .background(Tema.tuval)
    }
}

// MARK: Giriş (rota .yeni)

struct YeniKesifEkrani: View {
    private let model: StudyoModeli
    private let onek: String?

    init(model: StudyoModeli, onek: String?) {
        self.model = model
        self.onek = onek
    }

    var body: some View {
        let son = sonOyunlar(durum: model.durum)
        AkisSayfasi {
            OyunKahramani(
                model: model,
                baslik: "Hangi oyunun videosunu yapıyoruz?",
                sonOyunlar: son,
                ornekler: son.isEmpty ? ["GTA 6", "Red Dead Redemption 2", "Zelda", "Elden Ring"] : [],
                baslangic: oyunAdiSinirla(onek ?? ""),
                genislik: Tema.Boy.kahramanEnCok,
                ekran: .yeni,
                otomatikOdak: true
            )
            .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)

            HStack(spacing: Tema.Bosluk.s) {
                Text(verbatim: "Kaynak").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                Rozet(metin: "Oyun", tur: .parlak)
                    .accessibilityLabel(Text(verbatim: "Kaynak: oyun, seçili"))
                    .accessibilityAddTraits(.isSelected)
                Rozet(metin: "Film ve dizi yakında", tur: .bilinmiyor, simge: "lock")
                    .accessibilityLabel(Text(verbatim: "Film ve dizi, yakında, kilitli"))
            }

            AnaSayfaAdimlari(genislik: Tema.Boy.kahramanEnCok)
        }
    }
}

private struct OyunKunyesi: View {
    let oyun: Oyun

    var body: some View {
        let sekil = RoundedRectangle(cornerRadius: Tema.Kose.kart)
        HStack(alignment: .center, spacing: Tema.Bosluk.l) {
            Text(verbatim: oyun.kisaAd)
                .font(Tema.Yazi.kutuAd).foregroundStyle(Tema.acik)
                .minimumScaleFactor(0.6).lineLimit(2).multilineTextAlignment(.center)
                .padding(.horizontal, Tema.Bosluk.xs)
                .frame(width: Tema.Boy.anaKutu, height: Tema.Boy.anaKutu)
                .background(Tema.yuzey2, in: sekil)
                .overlay { sekil.strokeBorder(Tema.kartCizgi, lineWidth: 1) }

            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: oyun.ad).font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak).lineLimit(2)
                HStack(spacing: Tema.Bosluk.s) {
                    Rozet(metin: "Tanındı", tur: .notr, simge: "checkmark")
                    if let yayinci = oyun.yayinci {
                        Text(verbatim: yayinci).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    }
                }
            }
        }
        .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "Tanınan oyun: \(oyun.ad)" + (oyun.yayinci.map { ", \($0)" } ?? "")))
    }
}

// MARK: Süreç (rota .kesif; konu_bekliyor hariç)

struct KesifSurecEkrani: View {
    let oturum: KesifOturumu
    let model: StudyoModeli
    let kesif: Kesif
    @Environment(\.sayfaPayi) private var sayfaPayi

    var body: some View {
        let gorunum = yeniKesifGorunumu(kesif: kesif, sira: model.durum?.sira)
        VStack(spacing: 0) {
            AkisSayfasi {
                switch gorunum {
                case .giris:
                    EmptyView()
                case .calisiyor(let sirada):
                    taramaDurumu(baslik: "Oyun aranıyor", sirada: sirada)
                case .oyunSecimi(let secenekler):
                    oyunSecimi(secenekler)
                case .turSecimi(let oyun, let turler):
                    OyunKunyesi(oyun: oyun)
                    turSecimi(turler)
                case .taraniyor(let turAdi, let sirada):
                    taramaDurumu(baslik: "\(turAdi) konuları aranıyor", sirada: sirada)
                case .iptalEdildi:
                    taramaSonucu(hata: nil)
                case .hata(let ileti):
                    taramaSonucu(hata: ileti)
                }

                if let h = oturum.adimIstegi.hata {
                    HataKutusu(ileti: h)
                        .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
                }
            }

            if case .turSecimi(_, let turler) = gorunum {
                altCubuk(turler)
            }
        }
    }

    private func oyunSecimi(_ secenekler: [Belirsiz]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: "Hangisini kastettin?")
                    .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                Text(verbatim: "“\(kesif.girdi)” için birden çok oyun bulundu.")
                    .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }

            VStack(spacing: Tema.Bosluk.s) {
                ForEach(Array(secenekler.enumerated()), id: \.offset) { _, b in
                    Button { oturum.oyunSec(b.ad) } label: {
                        HStack(spacing: Tema.Bosluk.s) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(verbatim: b.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                                Text(verbatim: b.aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").foregroundStyle(Tema.solukGumus)
                        }
                        .padding(.horizontal, Tema.Bosluk.l)
                        .frame(minHeight: 64)
                    }
                    .gorselKart()
                    .disabled(oturum.yenidenKapali)
                    .accessibilityLabel(Text(verbatim: "\(b.ad). \(b.aciklama)"))
                }
            }
        }
        .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
    }

    private func turSecimi(_ turler: [KesifTuru]) -> some View {
        let kilitliler = turler.filter(\.kilitli)
        return VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            SayfaBolumu(metin: "Tür seç")
            LazyVGrid(
                columns: [GridItem(.adaptive(minimum: Tema.Boy.anaKartEnAz), spacing: Tema.Boy.oluk, alignment: .top)],
                alignment: .leading,
                spacing: Tema.Boy.oluk
            ) {
                ForEach(turler.filter { !$0.kilitli }, id: \.anahtar) { t in
                    let secili = oturum.isaretliTur == t.anahtar
                    Button { oturum.turIsaretle(t.anahtar) } label: {
                        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                            Image(systemName: turSimgesi(t.anahtar))
                                .font(Tema.Yazi.durumSimgesi).foregroundStyle(secili ? Tema.parlak : Tema.acik)
                            Text(verbatim: t.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                                .fixedSize(horizontal: false, vertical: true)
                            Text(verbatim: t.aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(Tema.Bosluk.l)
                        .frame(maxWidth: .infinity, minHeight: Tema.Boy.turKart, alignment: .topLeading)
                    }
                    .gorselKart(secili: secili)
                    .accessibilityLabel(Text(verbatim: "\(t.ad). \(t.aciklama)"))
                    .accessibilityAddTraits(secili ? .isSelected : [])
                }
            }
            .focusSection()
            if !kilitliler.isEmpty {
                let adlar = kilitliler.map(\.ad).joined(separator: ", ")
                Label {
                    Text(verbatim: "Yakında: \(adlar)")
                } icon: {
                    Image(systemName: "lock")
                }
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                .lineLimit(1)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: "Yakında, kilitli: \(adlar)"))
            }
        }
    }

    private func altCubuk(_ turler: [KesifTuru]) -> some View {
        let secili = turler.first { $0.anahtar == oturum.isaretliTur }
        return HStack(spacing: Tema.Bosluk.m) {
            Text(verbatim: secili.map { "Seçili tür: \($0.ad)" } ?? "Bir tür seç")
                .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button { oturum.taramayiBaslat() } label: { Text(verbatim: "Taramayı başlat") }
                .dugme(.birincil, .buyuk)
                .disabled(!oturum.taramaEtkin)
        }
        .padding(.horizontal, sayfaPayi)
        .padding(.vertical, Tema.Bosluk.m)
        .background(Tema.tuval)
        .overlay(alignment: .top) { Rectangle().fill(Tema.cizgi).frame(height: 1) }
    }

    @ViewBuilder
    private func taramaDurumu(baslik: String, sirada: Bool) -> some View {
        let olaylar = oturum.olaylar
        if let oyun = kesif.oyun { OyunKunyesi(oyun: oyun) }

        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                Text(verbatim: sirada ? "Sırada" : baslik)
                    .font(Tema.Yazi.canliAd).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                if sirada {
                    Text(verbatim: "Süren üretim bitince tarama kendiliğinden başlar.")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                } else {
                    IlerlemeCizgisi(deger: nil, etiket: "Tarama sürüyor")
                }

                if let o = olaylar.last {
                    Text(verbatim: o.ileti).font(Tema.Yazi.canliAdim)
                        .foregroundStyle(o.tur == .hata ? Tema.hataMetin : Tema.parlak)
                }
                ForEach(olaylar.dropLast().suffix(4).reversed(), id: \.sira) { o in
                    HStack(spacing: Tema.Bosluk.s) {
                        Text(verbatim: saatBicimi(o.zaman))
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
                        Text(verbatim: o.ileti).font(Tema.Yazi.ikincil)
                            .foregroundStyle(o.tur == .hata ? Tema.hataMetin : Tema.ortaGumus).lineLimit(1)
                    }
                }
                if olaylar.count > 5 {
                    DisclosureGroup {
                        OlayGunlugu(olaylar: olaylar)
                    } label: {
                        Text(verbatim: "Bütün günlük (\(olaylar.count))")
                    }
                    .disclosureGroupStyle(TemaAcilirStili())
                }
            }
            .padding(Tema.Bosluk.xl)
            .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
            .yukseltiKabi()

            Button { oturum.iptal() } label: { Text(verbatim: "İptal") }
                .dugme(.sessiz, .orta)
                .disabled(oturum.yenidenKapali)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
        .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
    }

    @ViewBuilder
    private func taramaSonucu(hata: String?) -> some View {
        if let oyun = kesif.oyun { OyunKunyesi(oyun: oyun) }

        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Label {
                Text(verbatim: hata == nil ? "Tarama iptal edildi" : "Tarama tamamlanamadı")
            } icon: {
                Image(systemName: hata == nil ? "stop.circle" : "xmark.octagon")
                    .foregroundStyle(hata == nil ? Tema.acik : Tema.hata)
            }
            .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
            .accessibilityAddTraits(.isHeader)

            if let hata {
                HataKutusu(ileti: hata)
                Text(verbatim: "Aynı oyunla yeniden deneyebilir ya da başka bir oyun arayabilirsin.")
                    .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }

            HStack(spacing: Tema.Bosluk.m) {
                Button { oturum.yeniKesif(ayniOyunla: true) } label: { Text(verbatim: "Aynı oyunla yeniden") }
                    .dugme(.birincil, .orta)
                Button { oturum.yeniKesif(ayniOyunla: false) } label: { Text(verbatim: "Başka oyun") }
                    .dugme(.ikincil, .orta)
            }
        }
        .padding(Tema.Bosluk.xl)
        .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
        .yukseltiKabi()
    }
}

func turSimgesi(_ anahtar: String) -> String {
    switch anahtar {
    case "easter-egg", "easter_egg": "sparkles"
    case "gizem": "questionmark.circle"
    case "ufo": "circle.hexagongrid"
    case "hata": "exclamationmark.triangle"
    case "kesilen": "scissors"
    case "hizli": "hare"
    case "kurgu": "text.book.closed"
    default: "square.grid.2x2"
    }
}

/// Taramanın canlı olay satırları: eş aralıklı, en yenisi altta. Açılışta en alta iner; yeni satır gelince yalnız kullanıcı
/// zaten en alttaysa iner (yukarı kaydırmış okuyucu geri çekilmez).
struct OlayGunlugu: View {
    let olaylar: [Olay]
    /// Satır başına yerel tarih/saat (motor günlüğü); tarama günlüğünde kapalı.
    var saatli = false
    /// nil: verilen alanı doldurur (üretim ekranı).
    var yukseklik: CGFloat? = 118
    var etiket = "Tarama günlüğü"
    @State private var altta = true
    private static let son = "olay-gunlugu-son"

    var body: some View {
        ScrollViewReader { vekil in
            KaydirmaAlani {
                LazyVStack(alignment: .leading, spacing: 2) {
                    ForEach(olaylar, id: \.sira) { o in
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            if o.tur == .hata { IsaretGorunumu(isaret: .hata, boyut: 10) }
                            if saatli {
                                // Dar sütun: yalnız saat; tam tarih yardım ve erişilebilirlik metninde.
                                Text(verbatim: saatBicimi(o.zaman)).font(Tema.gunlukKucuk).foregroundStyle(Tema.soluk)
                                    .help(Text(verbatim: tarihBicimi(o.zaman)))
                                    .accessibilityLabel(Text(verbatim: tarihBicimi(o.zaman)))
                            }
                            Text(verbatim: o.ileti).font(Tema.gunlukKucuk).foregroundStyle(Tema.ikincil).textSelection(.enabled)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    // Alt işaretçi: görünürse kullanıcı en alttadır.
                    Color.clear.frame(height: 1).id(Self.son)
                        .onAppear { altta = true }
                        .onDisappear { altta = false }
                }
                .padding(.horizontal, 10).padding(.vertical, 8)
            }
            .onAppear { vekil.scrollTo(Self.son, anchor: .bottom) }
            .onChange(of: olaylar.last?.sira) { _, _ in if altta { vekil.scrollTo(Self.son, anchor: .bottom) } }
        }
        .frame(height: yukseklik)
        .frame(maxHeight: yukseklik == nil ? .infinity : nil)
        .background(Tema.kenar, in: RoundedRectangle(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.ustCizgi, lineWidth: 1) }
        .accessibilityLabel(Text(verbatim: etiket))
    }
}
