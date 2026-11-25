import SwiftUI
import StudyoCekirdek

private struct MetinOturumuKancasiAnahtari: EnvironmentKey { static let defaultValue: (@MainActor (MetinOnayiOturumu) -> Void)? = nil }
extension EnvironmentValues {
    /// Yalnız test/önizleme: ekran kendi oturumunu kurunca bildirilir (uygulamada nil).
    var metinOturumuKancasi: (@MainActor (MetinOnayiOturumu) -> Void)? {
        get { self[MetinOturumuKancasiAnahtari.self] }
        set { self[MetinOturumuKancasiAnahtari.self] = newValue }
    }
}

/// Metin onayı (ücretli kapı). Bütün kararlar `MetinOnayiOturumu`'ndadır; burada yalnız çizilir ve çağrılır.
/// Hiçbir düğmeye kısayol ya da varsayılan eylem bağlı değildir: "Onayla ve üret" yalnız tıklamayla (ya da odaktaki düğmeye Space ile) gider.
/// Yerleşim: üst başlık, orta iki sütun (her biri kendi kaydırmasıyla), altta HER ZAMAN görünen düzeltme/onay çubuğu.
struct MetinOnayiEkrani: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    let isOturumu: IsOturumu
    /// Ekran görününce bir kez kurulur (üst görünümün her çiziminde yeniden kurulmaz); yanıt yoksa kurulmaz.
    @State private var o: MetinOnayiOturumu?
    @Environment(\.metinOturumuKancasi) private var kanca

    init(isOturumu: IsOturumu) {
        self.isOturumu = isOturumu
    }

    var body: some View {
        Group {
            if let o { icerik(o) } else { Color.clear }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .onAppear { if o == nil { o = isOturumu.metinOturumu(); if let o { kanca?(o) } } }
    }

    private func icerik(_ o: MetinOnayiOturumu) -> some View {
        VStack(spacing: 0) {
            ust(o)
            if let h = o.taslakHatasi {
                VStack(alignment: .leading, spacing: 10) {
                    HataKutusu(ileti: h)
                    Button { o.yenidenOku() } label: { Text(verbatim: "Yeniden oku") }
                        .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                }
                .padding(.horizontal, sayfaPayi).padding(.top, 4)
                Spacer(minLength: 0)
            } else {
                HStack(alignment: .top, spacing: 16) {
                    SolSutun(o: o).frame(maxWidth: .infinity)
                    SagSutun(o: o).frame(width: 250)
                }
                .padding(.horizontal, sayfaPayi).padding(.top, 6)
                .frame(maxHeight: .infinity)
            }
            AltCubuk(o: o)
        }
        // Bağlanırken ve her yeni yanıtta: önce kapı durumu, sonra aynı yanıtın anahtarıyla istek kapıları.
        .onChange(of: o.yukleyici.veri, initial: true) { _, _ in o.yanitUygula() }
    }

    private func ust(_ o: MetinOnayiOturumu) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(verbatim: o.baslik).font(Tema.baslik).foregroundStyle(Tema.parlak).lineLimit(1)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 8)
                Text(verbatim: o.sureSatiri).font(.system(size: 12)).foregroundStyle(Tema.ikincil).lineLimit(1)
            }
            if let g = o.geriDonusSatiri { UyariSatiri(metin: g) }
            if let g = o.goruntuYetersizSatiri { UyariSatiri(metin: g) }
        }
        .padding(.horizontal, sayfaPayi).padding(.top, 2).padding(.bottom, 4)
    }
}

// MARK: Sol sütun: metin, önizleme, uyarılar

private struct SolSutun: View {
    let o: MetinOnayiOturumu

    /// TEK düzenleyici örneği: çakışmaya girip çıkarken yalnız çevresi değişir (kimlik sabit), böylece odak, geri alma ve bileşim korunur.
    var body: some View {
        let cakisma = o.durum.cakisma
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: 8) {
                if cakisma { UyariSatiri(metin: "metin bu arada değişti") }
                HStack(alignment: .top, spacing: 10) {
                    VStack(alignment: .leading, spacing: 6) {
                        BolumBasligi(metin: cakisma ? "Senin düzenlemen" : "Metin")
                        Duzenleyici(o: o, yukseklik: 190, etiket: cakisma ? "Senin düzenlemen" : "Metin")
                    }
                    if cakisma {
                        VStack(alignment: .leading, spacing: 6) {
                            BolumBasligi(metin: "Yeni taslak")
                            DuzenleyiciKutusu(metin: o.yeniTaslakMetni ?? "", saltOkunur: true, yukseklik: 190, etiket: "Yeni taslak", yaz: { _ in })
                        }
                    }
                }
                if cakisma {
                    Button { o.yeniTaslagiAl() } label: { Text(verbatim: "Yeni taslağı al") }
                        .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                        .disabled(!o.yeniTaslakEtkin)
                }
                BolumBasligi(metin: "Önizleme").padding(.top, 6)
                onizleme
                if !o.uyarilar.isEmpty { uyarilar }
            }
            .padding(.bottom, 12)
            .padding(.trailing, 4)
        }
    }

    /// Uyarılı cümleler altı çizili ve kalın (renk tek başına bilgi vermez); ekran okuyucu için işaretli etiket.
    private var onizleme: some View {
        let parcalar = o.durum.parcalar
        let govde = parcalar.reduce(Text(verbatim: "")) { toplam, p in
            toplam + (p.uyari ? Text(verbatim: p.metin).fontWeight(.semibold).underline(true, pattern: .solid, color: Tema.gumus) : Text(verbatim: p.metin))
        }
        return govde
            .font(Tema.belge).foregroundStyle(Tema.metin).lineSpacing(3)
            .textSelection(.enabled)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(10)
            .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.cizgi, lineWidth: 1) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: "Önizleme. " + onizlemeEtiketi(parcalar)))
    }

    private var uyarilar: some View {
        VStack(alignment: .leading, spacing: 6) {
            BolumBasligi(metin: "Denetim uyarıları (\(o.uyarilar.count))").padding(.top, 6)
            ForEach(Array(o.uyarilar.enumerated()), id: \.offset) { _, u in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    IsaretGorunumu(isaret: .hata, boyut: 11)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: u.cumle).font(.system(size: 12.5)).foregroundStyle(Tema.metin).underline(true, pattern: .solid, color: Tema.gumus)
                        Text(verbatim: u.neden).font(.system(size: 11.5)).foregroundStyle(Tema.ikincil)
                    }
                    .textSelection(.enabled)
                    Spacer(minLength: 0)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel(Text(verbatim: "Uyarı: \(u.cumle). Neden: \(u.neden)"))
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.cizgi, lineWidth: 1) }
    }
}

/// Düzenlenen metin (oturuma bağlı): bekleme sırasında salt okunur.
private struct Duzenleyici: View {
    let o: MetinOnayiOturumu
    let yukseklik: CGFloat
    let etiket: String
    var body: some View {
        DuzenleyiciKutusu(metin: o.durum.metin, saltOkunur: o.duzenlemeKilitli, yukseklik: yukseklik, etiket: etiket, yaz: { o.yaz($0) },
                          modelMetni: { o.durum.metin },
                          baglan: { kimlik, f in if let f { o.canliBagla(kimlik, f) } else { o.canliBirak(kimlik) } },
                          bilesim: { o.bilesimDegisti(metin: $1, kimlik: $0) })
    }
}

private struct DuzenleyiciKutusu: View {
    let metin: String
    let saltOkunur: Bool
    let yukseklik: CGFloat
    let etiket: String
    let yaz: (String) -> Void
    var modelMetni: (() -> String)?
    var baglan: ((UUID, (() -> String?)?) -> Void)?
    var bilesim: ((UUID, Bool) -> Void)?
    @State private var odakta = false

    var body: some View {
        DuzMetinAlani(metin: metin, saltOkunur: saltOkunur, yaz: yaz, etiket: etiket, odakDegisti: { odakta = $0 },
                      modelMetni: modelMetni, baglan: baglan, bilesim: bilesim)
            .frame(height: yukseklik)
            .background(Tema.girisZemin, in: RoundedRectangle(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(odakta ? Tema.seciliCerceve : Tema.girisCizgi, lineWidth: 1) }
            .opacity(saltOkunur ? 0.75 : 1)
    }
}

// MARK: Sağ sütun: iddia → kanıt, kanca seçenekleri

private struct SagSutun: View {
    let o: MetinOnayiOturumu

    var body: some View {
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: 8) {
                BolumBasligi(metin: "İddia → kanıt")
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(Array(o.iddiaSatirlari.enumerated()), id: \.offset) { _, s in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            IsaretGorunumu(isaret: s.isaret)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(verbatim: s.iddia).font(.system(size: 12.5)).foregroundStyle(Tema.metin)
                                Text(verbatim: s.kaynak).font(.system(size: 11.5)).foregroundStyle(Tema.ikincil)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .accessibilityElement(children: .combine)
                    }
                    if o.iddiaSatirlari.isEmpty { Text(verbatim: "İddia yok").font(.system(size: 12)).foregroundStyle(Tema.soluk) }
                }
                .textSelection(.enabled)
                .kutu()

                BolumBasligi(metin: "Kanca seçenekleri").padding(.top, 6)
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(Array(o.kancalar.enumerated()), id: \.offset) { _, k in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                if k.mevcut {
                                    Text(verbatim: "✓").font(.system(size: 12, weight: .semibold)).foregroundStyle(Tema.parlak)
                                        .accessibilityLabel(Text(verbatim: "şu an kullanılıyor"))
                                }
                                Text(verbatim: k.metin).font(.system(size: 12.5)).foregroundStyle(Tema.metin).textSelection(.enabled)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            Button { o.kancaKullan(k.metin) } label: { Text(verbatim: "Bunu kullan").font(.system(size: 11.5)) }
                                .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                                .disabled(!o.kancaEtkin || k.mevcut)
                                .accessibilityLabel(Text(verbatim: "Bunu kullan: \(k.metin)"))
                        }
                    }
                    if o.kancalar.isEmpty { Text(verbatim: "Kanca seçeneği yok").font(.system(size: 12)).foregroundStyle(Tema.soluk) }
                }
                .kutu()
            }
            .padding(.bottom, 12)
        }
    }
}

private extension View {
    func kutu() -> some View {
        frame(maxWidth: .infinity, alignment: .leading)
            .padding(10)
            .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 8))
            .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.cizgi, lineWidth: 1) }
    }
}

// MARK: Alt çubuk: not, onay kutuları, düğmeler (her zaman görünür)

private struct AltCubuk: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    let o: MetinOnayiOturumu

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let h = o.hata { HataKutusu(ileti: h) }
            HStack(alignment: .bottom, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        BolumBasligi(metin: "Düzeltme notu")
                        Spacer()
                        Text(verbatim: o.notSayaci).font(.system(size: 10.5)).foregroundStyle(Tema.soluk).monospacedDigit()
                    }
                    NotAlani(o: o)
                }
                Button { o.yenidenYaz() } label: { Text(verbatim: "Notla yeniden yaz") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                    .disabled(!o.duzeltEtkin)
            }
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    OnayKutusu(metin: o.durum.okudumEtiketi, acik: o.durum.okudum, etkin: !o.bekliyor && !o.kilitli && o.okudumGorunur,
                               degistir: { o.okudumDegistir($0) })
                    if o.uyariKutusuGorunur {
                        OnayKutusu(metin: o.durum.uyariEtiketi, acik: o.durum.uyariyiGordum, etkin: !o.bekliyor && !o.kilitli,
                                   uyari: true, degistir: { o.uyariyiGordumDegistir($0) })
                    }
                }
                Spacer(minLength: 8)
                if let n = o.bilesimNedeni { Text(verbatim: n).font(.system(size: 12)).foregroundStyle(Tema.ikincil).multilineTextAlignment(.trailing) }
                if o.bekliyor { Text(verbatim: "Sunucu yanıtı bekleniyor…").font(.system(size: 12)).foregroundStyle(Tema.ikincil) }
                Button { o.onayla() } label: { Text(verbatim: "Onayla ve üret") }
                    .buttonStyle(BirincilDugmeStili()).focusEffectDisabled()
                    .disabled(!o.onaylaEtkin)
            }
        }
        .padding(.horizontal, sayfaPayi).padding(.vertical, 10)
        .background(Tema.zemin)
        .overlay(alignment: .top) { Rectangle().fill(Tema.ustCizgi).frame(height: 1) }
    }
}

/// Düzeltme notu: 500 sınırı çekirdekte (`notYaz`) ve düzenleyicide (yapıştırma kısaltılır); bekleme sırasında salt okunur.
private struct NotAlani: View {
    let o: MetinOnayiOturumu
    @State private var odakta = false

    var body: some View {
        ZStack(alignment: .topLeading) {
            DuzMetinAlani(metin: o.not, saltOkunur: o.notKilitli, yaz: { o.notYaz($0) }, font: .systemFont(ofSize: 12.5),
                          enCok: NOT_EN_COK, etiket: "Düzeltme notu", odakDegisti: { odakta = $0 },
                          modelMetni: { o.not }, bilesim: { o.bilesimDegisti(not: $1, kimlik: $0) })
            if o.not.isEmpty {
                Text(verbatim: "Kancayı biraz daha merak uyandırıcı yap…").font(.system(size: 12.5)).foregroundStyle(Tema.soluk)
                    .padding(.horizontal, 13).padding(.vertical, 8).allowsHitTesting(false).accessibilityHidden(true)
            }
        }
        .frame(height: 50)
        .background(Tema.girisZemin, in: RoundedRectangle(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(odakta ? Tema.seciliCerceve : Tema.girisCizgi, lineWidth: 1) }
    }
}

/// Onay kutusu: kutu + etiket tek düğme. Kısayol ya da varsayılan eylem yok; yalnız tıklama (ya da odakta Space) değiştirir.
private struct OnayKutusu: View {
    let metin: String
    let acik: Bool
    let etkin: Bool
    var uyari = false
    let degistir: (Bool) -> Void

    var body: some View {
        Button { degistir(!acik) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                ZStack {
                    RoundedRectangle(cornerRadius: 4).fill(acik ? AnyShapeStyle(Tema.gumusAcik) : AnyShapeStyle(Tema.girisZemin))
                    RoundedRectangle(cornerRadius: 4).strokeBorder(acik ? Color.clear : Tema.dugmeCizgi, lineWidth: 1)
                    if acik { Text(verbatim: "✓").font(.system(size: 10, weight: .bold)).foregroundStyle(Tema.birincilMetin) }
                }
                .frame(width: 15, height: 15)
                .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 2 }
                if uyari { IsaretGorunumu(isaret: .hata, boyut: 11) }
                Text(verbatim: metin).font(.system(size: 12.5)).foregroundStyle(Tema.metin)
                    .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(KartDugmeStili()).focusEffectDisabled()
        .disabled(!etkin)
        .accessibilityLabel(Text(verbatim: metin))
        .accessibilityValue(Text(verbatim: acik ? "işaretli" : "işaretsiz"))
        .accessibilityAddTraits(.isToggle)
    }
}
