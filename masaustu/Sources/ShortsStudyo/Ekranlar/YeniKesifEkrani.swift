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
                genislik: Tema.Boy.kesifAramaEn,
                ekran: .yeni,
                otomatikOdak: true,
                sonOyunlariKartGoster: true
            )
        }
    }
}

struct SonOyunIzgarasi: View {
    let model: StudyoModeli
    let oyunlar: [SonOyun]
    let sec: (String) -> Void
    @State private var genislik: CGFloat = 0

    var body: some View {
        let kareKaynagi = oyunKaresiKaynagi(durum: model.durum)
        let sigan = Int((genislik + Tema.Boy.oluk) / (Tema.Boy.sonOyunKartEnAz + Tema.Boy.oluk))
        let sutunlar = Array(repeating: GridItem(.flexible(minimum: 0), spacing: Tema.Boy.oluk),
                             count: min(max(4, sigan), oyunlar.count))
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Son oyunlar")
            LazyVGrid(columns: sutunlar, spacing: Tema.Boy.oluk) {
                ForEach(oyunlar) { oyun in
                    Button { sec(oyun.ad) } label: {
                        VStack(alignment: .leading, spacing: 0) {
                            OyunKaresi(model: model, kaynak: kareKaynagi(oyun.ad), kisaAd: oyun.kisaAd, buyuk: true)
                                .aspectRatio(Tema.Boy.kesifGorselOrani, contentMode: .fit)
                            Text(verbatim: oyun.ad)
                                .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                                .lineLimit(1)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.horizontal, Tema.Bosluk.m)
                                .padding(.vertical, Tema.Bosluk.m)
                        }
                    }
                    .gorselKart(yukseltili: true)
                    .help(Text(verbatim: "\(oyun.ad): alana yaz"))
                    .accessibilityLabel(Text(verbatim: "\(oyun.ad), alana yaz"))
                }
            }
            .focusSection()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            GeometryReader { geometri in
                Color.clear
                    .onChange(of: geometri.size.width, initial: true) { _, yeni in genislik = yeni }
            }
        }
    }
}

private struct OyunKunyesi: View {
    let model: StudyoModeli
    let oyun: Oyun

    var body: some View {
        let kaynak = oyunKaresiKaynagi(durum: model.durum)(oyun.ad)
        HStack(spacing: Tema.Bosluk.l) {
            OyunKaresi(model: model, kaynak: kaynak, kisaAd: oyun.kisaAd.isEmpty ? oyun.ad : oyun.kisaAd, buyuk: true)
                .aspectRatio(Tema.Boy.kesifGorselOrani, contentMode: .fit)
                .frame(width: Tema.Boy.kesifOyunGorseliEn)
                .yukseltiKabi(kose: Tema.Kose.kare)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: oyun.ad).font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak).lineLimit(2)
                if let yayinci = oyun.yayinci {
                    Text(verbatim: yayinci).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

// MARK: Süreç (rota .kesif; konu_bekliyor hariç)

struct KesifSurecEkrani: View {
    let oturum: KesifOturumu
    let model: StudyoModeli
    let kesif: Kesif
    @Environment(\.sayfaPayi) private var sayfaPayi
    @State private var sonEtkinDurum: KesifDurumu? = nil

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
                    OyunKunyesi(model: model, oyun: oyun)
                    turSecimi(turler)
                case .taraniyor(let turAdi, let sirada):
                    taramaDurumu(baslik: turAdi.isEmpty ? "Kaynaklar taranıyor" : "\(turAdi) konuları aranıyor", sirada: sirada)
                case .iptalEdildi:
                    taramaSonucu(hata: nil)
                case .hata(let ileti):
                    taramaSonucu(hata: ileti)
                }

                if let h = oturum.adimIstegi.hata {
                    HataKutusu(ileti: h)
                }
            }

            if case .turSecimi(_, let turler) = gorunum {
                altCubuk(turler)
            }
        }
        .onChange(of: kesif.durum, initial: true) { onceki, yeni in
            let bilinen = yeni == .hata ? onceki : yeni
            sonEtkinDurum = bilinen == .calisiyor || bilinen == .taraniyor ? bilinen : nil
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
                            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                                Text(verbatim: b.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                                Text(verbatim: b.aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").foregroundStyle(Tema.solukGumus)
                        }
                        .padding(.horizontal, Tema.Bosluk.l)
                        .frame(minHeight: Tema.Boy.kesifOyunSatiri)
                    }
                    .gorselKart()
                    .disabled(oturum.yenidenKapali)
                    .accessibilityLabel(Text(verbatim: "\(b.ad). \(b.aciklama)"))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func turSecimi(_ turler: [KesifTuru]) -> some View {
        let kilitliler = turler.filter(\.kilitli)
        let acikTurler = turler.filter { !$0.kilitli }
        let sutunlar = Array(repeating: GridItem(.flexible(minimum: 0), spacing: Tema.Boy.oluk, alignment: .top),
                             count: max(1, min(3, acikTurler.count)))
        return VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            SayfaBolumu(metin: "Tür seç")
            LazyVGrid(columns: sutunlar, spacing: Tema.Boy.oluk) {
                ForEach(acikTurler, id: \.anahtar) { t in
                    let secili = oturum.isaretliTur == t.anahtar
                    let simge = turSimgesi(t.anahtar)
                    Button { oturum.turIsaretle(t.anahtar) } label: {
                        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                            Image(systemName: simge)
                                .font(Tema.Yazi.turSimgesi).foregroundStyle(secili ? Tema.parlak : Tema.acik)
                                .accessibilityHidden(true)
                            Spacer(minLength: Tema.Bosluk.m)
                            Text(verbatim: t.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                                .lineLimit(1)
                            Text(verbatim: t.aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                                .lineLimit(1)
                        }
                        .padding(Tema.Bosluk.xl)
                        .frame(height: Tema.Boy.turKart)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .gorselKart(secili: secili, yukseltili: true)
                    .overlay {
                        Image(systemName: simge)
                            .symbolRenderingMode(.monochrome)
                            .font(Tema.Yazi.turFiligrani).foregroundStyle(Tema.filigran)
                            .opacity(Tema.filigranOpaklik)
                            .offset(x: Tema.Bosluk.l, y: Tema.Bosluk.l)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kart))
                            .accessibilityHidden(true)
                            .allowsHitTesting(false)
                    }
                    .help(Text(verbatim: "\(t.ad) · \(t.aciklama)"))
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
        .overlay(alignment: .top) { Rectangle().fill(Tema.cizgi).frame(height: Tema.Boy.inceCizgi) }
    }

    private func taramaDurumu(baslik: String, sirada: Bool) -> some View {
        let olaylar = oturum.olaylar
        let etkin = kesifAsamasi(durum: kesif.durum, olaylar: olaylar)
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
            HStack(alignment: .top, spacing: Tema.Bosluk.l) {
                if let oyun = kesif.oyun {
                    OyunKunyesi(model: model, oyun: oyun)
                } else {
                    Text(verbatim: kesif.girdi)
                        .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                        .lineLimit(2)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityAddTraits(.isHeader)
                }
                Button { oturum.iptal() } label: { Text(verbatim: "İptal") }
                    .dugme(.sessiz, .kucuk)
                    .disabled(oturum.yenidenKapali)
            }
            KesifAsamaCizgisi(etkin: etkin, hata: false)
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                HStack(spacing: Tema.Bosluk.l) {
                    let metin = sirada ? "Sırada" : (olaylar.last?.ileti ?? baslik)
                    Text(verbatim: metin)
                        .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                        .id(metin)
                        .transition(.opacity)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .hareket(Tema.Hareket.kesifGecisi, deger: metin, azaltincaDurgun: true)
                    if let baslangic = isoTarih(kesif.olusturma) {
                        KesifGecenSure(baslangic: baslangic)
                    }
                    if !sirada {
                        IlerlemeCizgisi(deger: nil, etiket: "Araştırma sürüyor", yavas: true)
                            .frame(width: Tema.Boy.kesifTaramaCizgisiEn)
                    }
                }
                .padding(.bottom, Tema.Bosluk.xs)

                if sirada {
                    Text(verbatim: "Süren üretim bitince tarama kendiliğinden başlar.")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                } else if olaylar.count > 1 {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        ForEach(olaylar.dropLast().suffix(3).reversed(), id: \.sira) { olay in
                            Text(verbatim: olay.ileti)
                                .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                                .lineLimit(1)
                        }
                    }
                }
                gunluk(olaylar)
            }
        }
        .padding(Tema.Bosluk.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    @ViewBuilder
    private func taramaSonucu(hata: String?) -> some View {
        let hataAsamasi = sonEtkinDurum.map { kesifAsamasi(durum: $0, olaylar: oturum.olaylar) }
        if let hata { HataKutusu(ileti: hata) }

        VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
            if let oyun = kesif.oyun { OyunKunyesi(model: model, oyun: oyun) }

            if hata != nil {
                KesifAsamaCizgisi(etkin: hataAsamasi, hata: true)
            }

            Text(verbatim: hata == nil ? "Tarama iptal edildi" : "Tarama tamamlanamadı")
                .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            if hata != nil && hataAsamasi == nil {
                Text(verbatim: "Hata aşaması bilinmiyor")
                    .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }

            HStack(spacing: Tema.Bosluk.m) {
                Button { oturum.yeniKesif(ayniOyunla: true) } label: { Text(verbatim: "Aynı oyunla yeniden") }
                    .dugme(.birincil, .orta)
                Button { oturum.yeniKesif(ayniOyunla: false) } label: { Text(verbatim: "Başka oyun") }
                    .dugme(.ikincil, .orta)
            }
            gunluk(oturum.olaylar)
        }
        .padding(Tema.Bosluk.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    @ViewBuilder
    private func gunluk(_ olaylar: [Olay]) -> some View {
        if !olaylar.isEmpty {
            DisclosureGroup {
                OlayGunlugu(olaylar: olaylar)
            } label: {
                Text(verbatim: "Günlük (\(olaylar.count))")
            }
            .disclosureGroupStyle(TemaAcilirStili())
        }
    }
}

private struct KesifAsamaCizgisi: View {
    let etkin: Int?
    let hata: Bool

    private static let asamalar = [
        (ad: "Oyunu tanı", simge: "scope"),
        (ad: "Kaynakları tara", simge: "safari"),
        (ad: "Videoları ele", simge: "line.3.horizontal.decrease"),
        (ad: "Konuları kümele", simge: "square.stack.3d.up"),
        (ad: "Hazır", simge: "checkmark"),
    ]

    var body: some View {
        HStack(alignment: .top, spacing: Tema.Bosluk.m) {
            ForEach(Self.asamalar.indices, id: \.self) { sira in
                let asama = Self.asamalar[sira]
                let simdiki = etkin == sira
                let tamam = etkin.map { sira < $0 } ?? false
                let hatali = simdiki && hata
                let vurgu = hatali ? Tema.hata : Tema.parlak
                let erisilebilirDurum = etkin == nil ? "Bilinmiyor"
                    : hatali ? "Son bilinen aşama, hata"
                    : simdiki ? "Etkin"
                    : tamam ? "Tamamlandı" : "Bekliyor"
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    Image(systemName: hatali ? "exclamationmark" : (tamam ? "checkmark" : asama.simge))
                        .font(Tema.Yazi.durumSimgesiKucuk)
                        .foregroundStyle(simdiki ? vurgu : (tamam ? Tema.acik : Tema.solukGumus))
                        .frame(width: Tema.Boy.kesifAsamaIsareti, height: Tema.Boy.kesifAsamaIsareti)
                        .background(simdiki ? Tema.yuzey3 : Tema.yuzey1, in: Circle())
                        .overlay { Circle().strokeBorder(simdiki ? vurgu : Tema.cizgiBelirgin, lineWidth: Tema.Boy.inceCizgi) }
                    Capsule()
                        .fill(simdiki ? vurgu : (tamam ? Tema.ortaGumus : Tema.cizgiBelirgin))
                        .frame(height: Tema.Boy.ilerlemeCubuk)
                        .shadow(color: simdiki && !hata ? Tema.gumusParlama : .clear, radius: Tema.Boy.kesifParlama)
                    Text(verbatim: asama.ad)
                        .font(simdiki ? Tema.Yazi.ikincilKalin : Tema.Yazi.ikincil)
                        .foregroundStyle(simdiki ? Tema.parlak : (tamam ? Tema.ortaGumus : Tema.solukGumus))
                        .lineLimit(2)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: asama.ad))
                .accessibilityValue(Text(verbatim: erisilebilirDurum))
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: "Araştırma aşamaları"))
        .hareket(Tema.Hareket.kesifGecisi, deger: etkin, azaltincaDurgun: true)
    }
}

private struct KesifGecenSure: View {
    let baslangic: Date

    var body: some View {
        TimelineView(.periodic(from: baslangic, by: 1)) { zaman in
            let metin = bicimle(zaman.date)
            Text(verbatim: metin)
                .font(Tema.Yazi.canliSayac).foregroundStyle(Tema.acik)
                .fixedSize()
                .help(Text(verbatim: "Keşif oluşturulalı geçen süre"))
                .accessibilityLabel(Text(verbatim: "Keşif oluşturulalı \(metin)"))
        }
    }

    private func bicimle(_ simdi: Date) -> String {
        let saniye = max(0, Int(simdi.timeIntervalSince(baslangic)))
        let saat = saniye / 3600, dakika = (saniye / 60) % 60
        let kalan = "\(saniye % 60) sn"
        if saat > 0 { return "\(saat) sa \(dakika) dk \(kalan)" }
        if dakika > 0 { return "\(dakika) dk \(kalan)" }
        return kalan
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
    var yukseklik: CGFloat? = Tema.Boy.olayGunluguBoy
    var etiket = "Tarama günlüğü"
    @State private var altta = true
    private static let son = "olay-gunlugu-son"

    var body: some View {
        ScrollViewReader { vekil in
            KaydirmaAlani {
                LazyVStack(alignment: .leading, spacing: Tema.Boy.olayGunluguSatirAra) {
                    ForEach(olaylar, id: \.sira) { o in
                        HStack(alignment: .firstTextBaseline, spacing: Tema.Boy.olayGunluguSimgeAra) {
                            if o.tur == .hata { IsaretGorunumu(isaret: .hata, boyut: Tema.Boy.olayGunluguSimge) }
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
                    Color.clear.frame(height: Tema.Boy.inceCizgi).id(Self.son)
                        .onAppear { altta = true }
                        .onDisappear { altta = false }
                }
                .padding(.horizontal, Tema.Boy.olayGunluguYanPay).padding(.vertical, Tema.Bosluk.s)
            }
            .onAppear { vekil.scrollTo(Self.son, anchor: .bottom) }
            .onChange(of: olaylar.last?.sira) { _, _ in if altta { vekil.scrollTo(Self.son, anchor: .bottom) } }
        }
        .frame(height: yukseklik)
        .frame(maxHeight: yukseklik == nil ? .infinity : nil)
        .background(Tema.kenar, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.ustCizgi, lineWidth: Tema.Boy.inceCizgi) }
        .accessibilityLabel(Text(verbatim: etiket))
    }
}
