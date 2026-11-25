import SwiftUI
import StudyoCekirdek

/// Tek sütun, en çok 520 pt: mockup'taki `.pad` (ekranlar-native.html, 1).
private struct TekSutun<I: View>: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    @ViewBuilder let icerik: () -> I
    var body: some View {
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: 0) { icerik() }
                .frame(maxWidth: 520, alignment: .leading)
                .padding(.horizontal, sayfaPayi).padding(.top, 4).padding(.bottom, 20)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// Üstte "Oyun" seçili, "Film / dizi · yakında" kilitli.
private struct KaynakTuruSatiri: View {
    var body: some View {
        HStack(spacing: 8) {
            HStack(spacing: 5) {
                Text(verbatim: "●").font(.system(size: 9)).accessibilityHidden(true)
                Text(verbatim: "Oyun")
            }
            .font(.system(size: 12, weight: .medium)).foregroundStyle(Tema.parlak)
            .padding(.horizontal, 12).padding(.vertical, 6)
            .background(Tema.dugmeZemin, in: RoundedRectangle(cornerRadius: 6))
            .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Tema.seciliCerceve, lineWidth: 1) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: "Oyun"))
            .accessibilityAddTraits(.isSelected)
            Text(verbatim: "Film / dizi · yakında")
                .font(.system(size: 12, weight: .medium)).foregroundStyle(Tema.soluk)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(Tema.dugmeZemin.opacity(0.5), in: RoundedRectangle(cornerRadius: 6))
                .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Tema.cizgi, lineWidth: 1) }
                .accessibilityLabel(Text(verbatim: "Film ve dizi, yakında, kilitli"))
        }
    }
}

private func bolum(_ ad: String) -> some View {
    BolumBasligi(metin: ad).padding(.top, 14).padding(.bottom, 6)
}

// MARK: Giriş (rota .yeni)

struct YeniKesifEkrani: View {
    @State private var giris: KesifBaslatici
    @State private var metin: String
    @FocusState private var odakta: Bool

    init(model: StudyoModeli, onek: String?) {
        _giris = State(initialValue: model.kesifBaslatici())
        _metin = State(initialValue: oyunAdiSinirla(onek ?? ""))
    }

    var body: some View {
        TekSutun {
            KaynakTuruSatiri()
            bolum("Oyun")
            HStack(spacing: 8) {
                TextField("", text: $metin, prompt: Text(verbatim: "Oyun adı").foregroundStyle(Tema.solukGumus))
                    .alan().focused($odakta)
                    .accessibilityLabel(Text(verbatim: "Oyun adı"))
                    .onSubmit { giris.ara(metin) }   // Return yalnız aramayı başlatır
                    .onChange(of: metin) { _, yeni in
                        let s = oyunAdiSinirla(yeni)
                        if s != yeni { metin = s }
                    }
                Button { giris.ara(metin) } label: { Text(verbatim: "Ara") }
                    .buttonStyle(BirincilDugmeStili()).focusEffectDisabled()
                    .disabled(!giris.araEtkin(metin))
            }
            if let h = giris.istek.hata { HataKutusu(ileti: h).padding(.top, 12) }
        }
        .onAppear { giris.gorunduYa(); odakta = metin.isEmpty }   // dolu alan seçili açılmasın
        .onDisappear { giris.ayrildi() }
    }
}

// MARK: Süreç (rota .kesif; konu_bekliyor hariç)

struct KesifSurecEkrani: View {
    let oturum: KesifOturumu
    let model: StudyoModeli
    let kesif: Kesif

    var body: some View {
        let gorunum = yeniKesifGorunumu(kesif: kesif, sira: model.durum?.sira)
        TekSutun {
            KaynakTuruSatiri()
            switch gorunum {
            case .giris:
                EmptyView()
            case .calisiyor(let sirada):
                kutu {
                    durumSatiri(sirada: sirada, metin: "Oyun aranıyor…")
                    iptalDugmesi
                }.padding(.top, 14)
            case .oyunSecimi(let secenekler):
                Text(verbatim: "Hangisini kastettin?").font(Tema.baslik).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader).padding(.top, 14).padding(.bottom, 8)
                kartlar {
                    ForEach(Array(secenekler.enumerated()), id: \.offset) { _, b in
                        SecimKarti(baslik: b.ad, aciklama: b.aciklama, secili: false, kilitli: false) { oturum.oyunSec(b.ad) }
                            .disabled(oturum.yenidenKapali)
                    }
                }
            case .turSecimi(let oyun, let turler):
                tanindi(oyun)
                bolum("Tür")
                kartlar {
                    ForEach(turler, id: \.anahtar) { t in
                        SecimKarti(baslik: t.ad, aciklama: turKartAciklamasi(t), secili: oturum.isaretliTur == t.anahtar, kilitli: t.kilitli) {
                            oturum.turIsaretle(t.anahtar)
                        }
                    }
                }
                HStack(spacing: 12) {
                    Button { oturum.taramayiBaslat() } label: { Text(verbatim: "Taramayı başlat") }
                        .buttonStyle(BirincilDugmeStili()).focusEffectDisabled()
                        .disabled(!oturum.taramaEtkin)
                }.padding(.top, 18)
            case .taraniyor(let turAdi, let sirada):
                if let o = kesif.oyun { tanindi(o) }
                kutu {
                    durumSatiri(sirada: sirada, metin: "\(turAdi) · konular aranıyor…")
                    if !oturum.olaylar.isEmpty { OlayGunlugu(olaylar: oturum.olaylar) }
                    iptalDugmesi
                }.padding(.top, 12)
            case .iptalEdildi:
                BilgiKutusu(metin: "iptal edildi").padding(.top, 14)
                yeniKesifDugmesi
            case .hata(let ileti):
                HataKutusu(ileti: ileti).padding(.top, 14)
                yeniKesifDugmesi
            }
            if let h = oturum.adimIstegi.hata { HataKutusu(ileti: h).padding(.top, 12) }
        }
    }

    private func tanindi(_ o: Oyun) -> some View {
        Text(verbatim: tanindiSatiri(o)).font(.system(size: 12)).foregroundStyle(Tema.ikincil).textSelection(.enabled)
            .padding(.top, 14)
    }

    private func kutu<I: View>(@ViewBuilder _ icerik: () -> I) -> some View {
        VStack(alignment: .leading, spacing: 12) { icerik() }
            .frame(maxWidth: .infinity, alignment: .leading).kart()
    }

    private func kartlar<I: View>(@ViewBuilder _ icerik: () -> I) -> some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10, alignment: .top), GridItem(.flexible(), spacing: 10, alignment: .top)], alignment: .leading, spacing: 10) {
            icerik()
        }
    }

    @ViewBuilder
    private func durumSatiri(sirada: Bool, metin: String) -> some View {
        if sirada {
            Text(verbatim: "sırada — üretim bitince başlar").font(Tema.govde).foregroundStyle(Tema.orta)
        } else {
            HStack(spacing: 8) {
                ProgressView().controlSize(.small).tint(Tema.gumus)
                Text(verbatim: metin).font(Tema.govde).foregroundStyle(Tema.metin)
            }
            .accessibilityElement(children: .combine)
        }
    }

    private var iptalDugmesi: some View {
        Button { oturum.iptal() } label: { Text(verbatim: "İptal") }
            .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
            .disabled(oturum.yenidenKapali)
    }

    private var yeniKesifDugmesi: some View {
        Button { oturum.yeniKesif(ayniOyunla: false) } label: { Text(verbatim: "Yeni video") }
            .buttonStyle(IkincilDugmeStili()).focusEffectDisabled().padding(.top, 12)
    }
}

/// Oyun ya da tür kartı: tek tıklama seçer; seçili kart gümüş çerçeveli. Aynı satırdaki kartlar eşit yükseklikte.
private struct SecimKarti: View {
    let baslik: String
    let aciklama: String
    let secili: Bool
    let kilitli: Bool
    let eylem: () -> Void

    var body: some View {
        Button(action: eylem) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    if secili { Text(verbatim: "●").font(.system(size: 9)).foregroundStyle(Tema.parlak).accessibilityHidden(true) }
                    Text(verbatim: baslik).font(Tema.govdeKalin).foregroundStyle(Tema.parlak)
                    Spacer(minLength: 0)
                }
                Text(verbatim: aciklama).font(.system(size: 12)).foregroundStyle(Tema.ikincil)
                    .frame(maxWidth: .infinity, alignment: .leading).fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .kart(secili: secili)
        }
        .buttonStyle(KartDugmeStili(secili: secili, kose: Tema.Kose.kart)).focusEffectDisabled()
        .disabled(kilitli)
        // `.ignore` düğmenin basma eylemini de düşürürdü: yalnız etiket verilir, eylem korunur.
        .accessibilityLabel(Text(verbatim: kilitli ? "\(baslik), yakında, kilitli" : "\(baslik). \(aciklama)"))
        .accessibilityAddTraits(secili ? [.isButton, .isSelected] : .isButton)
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
