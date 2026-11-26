import SwiftUI
import StudyoCekirdek

/// Üretim: solda şimdiki adım, ilerleme, "Şu an" ve motor günlüğü; sağda bütün adımlar. Bütün kararlar `UretimOturumu`'nda;
/// "Durdur", "Sürdür" ve "Yeni video" yalnız tıklamayla gider (kısayol ya da varsayılan eylem yok).
struct UretimEkrani: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    @State private var o: UretimOturumu
    @Environment(\.uretimKancasi) private var kanca

    init(isOturumu: IsOturumu) {
        _o = State(initialValue: isOturumu.uretimOturumu())
    }

    var body: some View {
        ZStack {
            if o.kayit == nil {
                IlkYukleme(yukleyici: o.yukleyici)
            } else {
                icerik
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .onAppear { kanca?(o) }
        .onDisappear { o.kapat() }
        // Bağlanırken ve her yeni yanıtta: yanıtın anahtarı durdur ve sürdür kapılarına bildirilir.
        .onChange(of: o.yukleyici.veri, initial: true) { _, _ in o.yanitUygula() }
    }

    private var icerik: some View {
        VStack(alignment: .leading, spacing: 10) {
            ust
            if let s = o.serit { SeritGorunumu(o: o, serit: s) }
            if let h = o.hata { HataKutusu(ileti: h) }
            HStack(alignment: .top, spacing: 16) {
                SolSutun(o: o).frame(maxWidth: .infinity)
                AdimListesi(o: o).frame(width: 230)
            }
            .frame(maxHeight: .infinity)
        }
        .padding(.horizontal, sayfaPayi).padding(.top, 2).padding(.bottom, 16)
    }

    // (rapor sayfası kabukta barındırılır: `KabukIcerigi`)
    private var ust: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(verbatim: o.baslik).font(.system(size: 12)).foregroundStyle(Tema.ikincil).lineLimit(1)
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(verbatim: o.ilerleme?.adimAdi ?? "Adımlar tamamlandı").font(Tema.baslik).foregroundStyle(Tema.parlak)
                    .lineLimit(1).accessibilityAddTraits(.isHeader)
                if let i = o.ilerleme { Text(verbatim: "· \(i.etiket)").font(.system(size: 12)).foregroundStyle(Tema.ikincil) }
                if let e = o.durumEtiketi { Etiket(metin: e) }
                Spacer(minLength: 8)
                if o.durdurGorunur {
                    Button { o.durdur() } label: { Text(verbatim: "Durdur") }
                        .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                        .disabled(!o.durdurEtkin)
                }
            }
        }
    }
}

/// Üretim şeridi: durdurulmuş, yarıda, hata ya da güvenlik uyarısı. Kırmızı yalnız hata türünde ve yalnız ✕ işaretidir.
private struct SeritGorunumu: View {
    let o: UretimOturumu
    let serit: Serit

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            IsaretGorunumu(isaret: serit.tur == .hata ? .hata : .bekliyor)
            Text(verbatim: serit.metin).font(.system(size: 12)).foregroundStyle(Tema.metin).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
            if o.raporDugmesiGorunur {
                Button { o.raporuAc() } label: { Text(verbatim: "Raporu aç") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
            }
            if o.surdurGorunur {
                Button { o.surdur() } label: { Text(verbatim: "Sürdür") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                    .disabled(!o.surdurEtkin)
            }
            if o.yeniKesifGorunur {
                Button { o.yeniKesif() } label: { Text(verbatim: "Yeni video") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                    .disabled(!o.yeniKesifEtkin)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.dugmeCizgi, lineWidth: 1) }
        .accessibilityElement(children: .contain)
    }
}

private struct SolSutun: View {
    let o: UretimOturumu

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let i = o.ilerleme {
                ProgressView(value: i.oran).progressViewStyle(InceIlerleme())
                    .accessibilityLabel(Text(verbatim: "İlerleme")).accessibilityValue(Text(verbatim: i.etiket))
            }
            if let s = o.suAn {
                (Text(verbatim: "Şu an: ").foregroundStyle(Tema.ikincil) + Text(verbatim: s).foregroundStyle(Tema.metin))
                    .font(.system(size: 12)).textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            BolumBasligi(metin: "Günlük").padding(.top, 4)
            if o.gunluk.isEmpty {
                Text(verbatim: "henüz günlük satırı yok").font(.system(size: 12)).foregroundStyle(Tema.soluk)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Spacer(minLength: 0)
            } else {
                OlayGunlugu(olaylar: o.gunluk, saatli: true, yukseklik: nil, etiket: "Motor günlüğü")
            }
        }
    }
}

/// İnce (3 pt) ilerleme çubuğu: gümüş dolgu, koyu iz.
private struct InceIlerleme: ProgressViewStyle {
    func makeBody(configuration: Configuration) -> some View {
        let oran = configuration.fractionCompleted ?? 0
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Tema.ustCizgi)
                Capsule().fill(Tema.gumus).frame(width: max(0, g.size.width * oran))
            }
        }
        .frame(height: 3)
    }
}

private struct AdimListesi: View {
    let o: UretimOturumu

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            BolumBasligi(metin: "Adımlar")
            ViewThatFits(in: .vertical) {
                liste
                KaydirmaAlani { liste }
            }
            Spacer(minLength: 0)
        }
    }

    private var liste: some View {
        VStack(alignment: .leading, spacing: 5) {
            ForEach(o.adimlar, id: \.adim) { a in
                VStack(alignment: .leading, spacing: 2) {
                    // Sabit işaret kutusu + ortalı hizalama: ○ ile ✓ aynı eksende, satır yükseklikleri eşit.
                    HStack(alignment: .center, spacing: 8) {
                        IsaretGorunumu(isaret: a.isaret, boyut: 11).frame(width: 13, height: 16)
                        Text(verbatim: a.ad).font(.system(size: 12.5, weight: a.suruyor ? .semibold : .regular))
                            .foregroundStyle(a.suruyor ? Tema.parlak : (a.durum == .bitti || a.isaret == .hata ? Tema.metin : Tema.soluk))
                    }
                    if let m = a.ileti {
                        Text(verbatim: m).font(.system(size: 11.5)).foregroundStyle(Tema.hataMetin).textSelection(.enabled)
                            .fixedSize(horizontal: false, vertical: true).padding(.leading, 21)
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 10))
        .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Tema.cizgi, lineWidth: 1) }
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
        let d = durum()
        VStack(spacing: 10) {
            if d.hata == nil || d.okuyor {
                ProgressView().controlSize(.small)
                Text(verbatim: "Yükleniyor…").font(Tema.govde).foregroundStyle(Tema.ikincil)
            } else {
                Text(verbatim: yuklenemedi).font(Tema.govde).foregroundStyle(Tema.ikincil)
                Button { yenile() } label: { Text(verbatim: "Yeniden oku") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
