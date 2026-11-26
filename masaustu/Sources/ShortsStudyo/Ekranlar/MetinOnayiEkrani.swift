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
/// Onay yalnız tıklamayla (ya da odaktaki düğmeye Space ile) gider; kısayol veya varsayılan eylem yoktur.
/// Yerleşim: üst başlık, orta iki sütun (her biri kendi kaydırmasıyla), altta HER ZAMAN görünen düzeltme/onay çubuğu.
struct MetinOnayiEkrani: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    let isOturumu: IsOturumu
    /// Ekran görününce bir kez kurulur (üst görünümün her çiziminde yeniden kurulmaz); yanıt yoksa kurulmaz.
    @State private var o: MetinOnayiOturumu?
    @Environment(\.metinOturumuKancasi) private var kanca
    @Environment(\.isKitaplikOnizlemeModeli) private var kitaplikModeli

    init(isOturumu: IsOturumu) {
        self.isOturumu = isOturumu
    }

    var body: some View {
        Group {
            if let o { icerik(o) } else { Tema.tuval }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Tema.tuval)
        .onAppear { if o == nil { o = isOturumu.metinOturumu(); if let o { kanca?(o) } } }
    }

    private func icerik(_ o: MetinOnayiOturumu) -> some View {
        VStack(spacing: 0) {
            ust(o)
            if let hata = o.taslakHatasi {
                BosDurum(simge: "doc.text.magnifyingglass", baslik: "Taslak okunamadı", aciklama: hata,
                         eylem: AramaEylemi(baslik: "Yeniden oku") { o.yenidenOku() })
                    .padding(.horizontal, sayfaPayi)
                    .frame(maxHeight: .infinity)
            } else {
                GeometryReader { alan in
                    let sagSutunEni = alan.size.width < Tema.Boy.metinDarEsik ? Tema.Boy.metinSagSutunDar : Tema.Boy.metinSagSutun
                    HStack(alignment: .top, spacing: Tema.Boy.oluk) {
                        SolSutun(o: o).frame(maxWidth: .infinity)
                        SagSutun(o: o, isOturumu: isOturumu, model: kitaplikModeli ?? UygulamaModeli.ortak.acilis.model)
                            .frame(width: sagSutunEni)
                    }
                }
                .padding(.horizontal, sayfaPayi)
            }
            AltCubuk(o: o)
        }
        // Bağlanırken ve her yeni yanıtta: önce kapı durumu, sonra aynı yanıtın anahtarıyla istek kapıları.
        .onChange(of: o.yukleyici.veri, initial: true) { _, _ in o.yanitUygula() }
    }

    private func ust(_ o: MetinOnayiOturumu) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(alignment: .top, spacing: Tema.Boy.oluk) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: o.durum.yanit.kayit.baslik)
                        .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak).lineLimit(1)
                        .accessibilityAddTraits(.isHeader)
                    Text(verbatim: o.altBaslik).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                SureOlceri(saniye: o.durum.tahminiSaniye, kelime: o.durum.kelimeSayisi)
            }
            if let g = o.geriDonusSatiri { UyariSatiri(metin: g) }
            if let g = o.goruntuYetersizSatiri { UyariSatiri(metin: g) }
        }
        .padding(.horizontal, sayfaPayi).padding(.vertical, Tema.Bosluk.m)
    }
}

private struct SureOlceri: View {
    let saniye: Int
    let kelime: Int

    private let altSinir = 25
    private let ustSinir = 45
    private let olcekSonu = 60

    private func konum(_ deger: Int) -> CGFloat {
        Tema.Boy.sureOlcerEn * CGFloat(min(max(deger, 0), olcekSonu)) / CGFloat(olcekSonu)
    }

    var body: some View {
        let yarimIsaret = Tema.Boy.sureOlcerIsaretEn / 2
        let isaretX = min(max(konum(saniye) - yarimIsaret, 0), Tema.Boy.sureOlcerEn - Tema.Boy.sureOlcerIsaretEn)
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                Text(verbatim: "\(saniye) sn").font(Tema.Yazi.canliSayac).foregroundStyle(Tema.parlak)
                Text(verbatim: "\(kelime) kelime").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
            }
            ZStack(alignment: .leading) {
                Rectangle().fill(Tema.cizgiBelirgin)
                    .frame(width: Tema.Boy.sureOlcerEn, height: Tema.Boy.alanCerceve)
                Rectangle().fill(Tema.yuzey3)
                    .frame(width: konum(ustSinir) - konum(altSinir), height: Tema.Boy.sureOlcerBant)
                    .offset(x: konum(altSinir))
                Rectangle().fill(Tema.parlak)
                    .frame(width: Tema.Boy.sureOlcerIsaretEn, height: Tema.Boy.sureOlcerIsaretBoy)
                    .offset(x: isaretX)
            }
            Text(verbatim: "Önerilen aralık \(altSinir)–\(ustSinir) sn")
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "Tahmini süre \(saniye) saniye, \(kelime) kelime; önerilen aralık \(altSinir) ile \(ustSinir) saniye"))
    }
}

// MARK: Sol sütun: metin ve uyarılar

private struct SolSutun: View {
    let o: MetinOnayiOturumu

    /// TEK düzenleyici örneği: çakışmaya girip çıkarken yalnız çevresi değişir (kimlik sabit), böylece odak, geri alma ve bileşim korunur.
    var body: some View {
        let cakisma = o.durum.cakisma
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.xs) {
                                Text(verbatim: cakisma ? "Senin düzenlemen" : "Anlatım metni")
                                    .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik).lineLimit(1)
                                    .accessibilityAddTraits(.isHeader)
                                    .layoutPriority(1)
                                Spacer(minLength: 0)
                                Text(verbatim: o.duzenlemeKilitli ? "Sunucu yanıtı bekleniyor" : "Düzenleyebilirsin")
                                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).lineLimit(1)
                            }
                            Duzenleyici(o: o, etiket: cakisma ? "Senin düzenlemen" : "Metin")
                        }
                        if cakisma {
                            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                                Text(verbatim: "Yeni taslak").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                                    .lineLimit(1).accessibilityAddTraits(.isHeader)
                                DuzenleyiciKutusu(metin: o.yeniTaslakMetni ?? "", saltOkunur: true, etiket: "Yeni taslak", yaz: { _ in })
                            }
                        }
                    }
                    if cakisma {
                        UyariSatiri(metin: "metin bu arada değişti")
                        Button { o.yeniTaslagiAl() } label: { Text(verbatim: "Yeni taslağı al") }
                            .dugme(.ikincil, .orta)
                            .disabled(!o.yeniTaslakEtkin)
                    }
                }
                .padding(Tema.Bosluk.l)
                .yukseltiKabi()
                if !o.uyarilar.isEmpty { uyarilar }
            }
            .padding(.bottom, Tema.Bosluk.m)
            .padding(.trailing, Tema.Bosluk.xs)
        }
    }

    private var uyarilar: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "Denetim uyarıları (\(o.uyarilar.count))")
                .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik).monospacedDigit()
                .accessibilityAddTraits(.isHeader)
            ForEach(Array(o.uyarilar.enumerated()), id: \.offset) { _, uyari in
                HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                    IsaretGorunumu(isaret: .hata, boyut: Tema.Boy.metinUyarisininIsareti)
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: "“\(uyari.cumle)”").font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        Text(verbatim: uyari.neden).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                    .textSelection(.enabled)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel(Text(verbatim: "Uyarı: \(uyari.cumle). Neden: \(uyari.neden)"))
            }
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }
}

/// Düzenlenen metin (oturuma bağlı): bekleme sırasında salt okunur.
private struct Duzenleyici: View {
    let o: MetinOnayiOturumu
    let etiket: String
    var body: some View {
        DuzenleyiciKutusu(metin: o.durum.metin, saltOkunur: o.duzenlemeKilitli, etiket: etiket, yaz: { o.yaz($0) },
                          modelMetni: { o.durum.metin },
                          baglan: { kimlik, f in if let f { o.canliBagla(kimlik, f) } else { o.canliBirak(kimlik) } },
                          bilesim: { o.bilesimDegisti(metin: $1, kimlik: $0) })
    }
}

private struct DuzenleyiciKutusu: View {
    let metin: String
    let saltOkunur: Bool
    let etiket: String
    let yaz: (String) -> Void
    var modelMetni: (() -> String)?
    var baglan: ((UUID, (() -> String?)?) -> Void)?
    var bilesim: ((UUID, Bool) -> Void)?
    @State private var odakta = false

    var body: some View {
        DuzMetinAlani(metin: metin, saltOkunur: saltOkunur, yaz: yaz, etiket: etiket, odakDegisti: { odakta = $0 },
                      modelMetni: modelMetni, baglan: baglan, bilesim: bilesim)
            .frame(maxWidth: .infinity)
            .frame(height: Tema.Boy.metinEditor)
            .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .overlay {
                RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
                    .strokeBorder(odakta ? Tema.seciliCerceve : Tema.cizgiBelirgin, lineWidth: Tema.Boy.alanCerceve)
            }
            .opacity(saltOkunur ? 0.75 : 1)
    }
}

// MARK: Sağ sütun: iddialar ve kanca seçenekleri

private struct SagSutun: View {
    let o: MetinOnayiOturumu
    let isOturumu: IsOturumu
    let model: StudyoModeli?

    var body: some View {
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                iddialar
                kancaSecenekleri
                if let model, let yanit = isOturumu.veri {
                    IsKitaplikKarti(isOturumu: isOturumu, model: model, yanit: yanit)
                }
            }
            .padding(.bottom, Tema.Bosluk.m)
        }
    }

    private var iddialar: some View {
        let satirlar = o.iddiaSatirlari
        let bilinmeyen = satirlar.filter { $0.isaret == .bilinmiyor }.count
        let kanitli = satirlar.count - bilinmeyen
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                Text(verbatim: "İddialar ve kanıt").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Text(verbatim: "\(kanitli) kanıtlı, \(bilinmeyen) bilinmiyor")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
            }
            ForEach(Array(satirlar.enumerated()), id: \.offset) { _, satir in
                HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                    IsaretGorunumu(isaret: satir.isaret)
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: satir.iddia).font(Tema.Yazi.ikincil)
                            .foregroundStyle(satir.isaret == .bilinmiyor ? Tema.parlak : Tema.acik)
                        Text(verbatim: satir.kaynak).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
                    }
                    .textSelection(.enabled)
                }
                .accessibilityElement(children: .combine)
            }
            if satirlar.isEmpty { Text(verbatim: "İddia yok").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus) }
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    private var kancaSecenekleri: some View {
        let kancalar = o.kancalar
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "Kanca seçenekleri").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                .accessibilityAddTraits(.isHeader)
            ForEach(Array(kancalar.enumerated()), id: \.offset) { _, kanca in
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                        Text(verbatim: kanca.metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                            .textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if kanca.mevcut { Rozet(metin: "Kullanılıyor", tur: .parlak).fixedSize() }
                    }
                    if !kanca.mevcut {
                        Button { o.kancaKullan(kanca.metin) } label: { Text(verbatim: "Bunu kullan") }
                            .dugme(.sessiz, .kucuk)
                            .disabled(!o.kancaEtkin)
                            .accessibilityLabel(Text(verbatim: "Bunu kullan: \(kanca.metin)"))
                    }
                }
                .padding(Tema.Bosluk.m)
                .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.kartCizgi, lineWidth: Tema.Boy.alanCerceve) }
            }
            if kancalar.isEmpty { Text(verbatim: "Kanca seçeneği yok").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus) }
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }
}

// MARK: Alt çubuk: not, onay kutuları, düğmeler (her zaman görünür)

private struct AltCubuk: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    let o: MetinOnayiOturumu

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            if let hata = o.hata { HataKutusu(ileti: hata) }
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .bottom, spacing: Tema.Boy.oluk) {
                    duzeltme(notEnAz: Tema.Boy.notAlaniEnAz)
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        onayKutulari
                        HStack(spacing: Tema.Bosluk.s) {
                            onayDurumu
                            Spacer(minLength: 0)
                            onayDugmesi
                        }
                    }
                    .frame(maxWidth: Tema.Boy.metinOnaySutun, alignment: .leading)
                }
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    duzeltme()
                    HStack(alignment: .bottom, spacing: Tema.Boy.oluk) {
                        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                            onayKutulari
                            onayDurumu
                        }
                        Spacer(minLength: 0)
                        onayDugmesi
                    }
                }
            }
        }
        .padding(.horizontal, sayfaPayi).padding(.vertical, Tema.Bosluk.m)
        .background(Tema.tuval)
        .overlay(alignment: .top) { Rectangle().fill(Tema.cizgi).frame(height: Tema.Boy.alanCerceve) }
    }

    private func duzeltme(notEnAz: CGFloat? = nil) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.xs) {
                Text(verbatim: "Düzeltme notu").font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.acik)
                Spacer(minLength: 0)
                Text(verbatim: o.notSayaci).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
                    .fixedSize()
            }
            HStack(alignment: .bottom, spacing: Tema.Bosluk.s) {
                NotAlani(o: o)
                    .frame(minWidth: notEnAz, maxWidth: .infinity)
                Button { o.yenidenYaz() } label: { Text(verbatim: "Notla yeniden yaz") }
                    .dugme(.ikincil, .orta)
                    .disabled(!o.duzeltEtkin)
                    .layoutPriority(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var onayKutulari: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            OnayKutusu(metin: o.durum.okudumEtiketi, acik: o.durum.okudum, etkin: !o.bekliyor && !o.kilitli && o.okudumGorunur,
                       degistir: { o.okudumDegistir($0) })
            if o.uyariKutusuGorunur {
                OnayKutusu(metin: o.durum.uyariEtiketi, acik: o.durum.uyariyiGordum, etkin: !o.bekliyor && !o.kilitli,
                           uyari: true, degistir: { o.uyariyiGordumDegistir($0) })
            }
        }
    }

    private var onayDurumu: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            if let neden = o.bilesimNedeni { Text(verbatim: neden) }
            if o.bekliyor { Text(verbatim: "Sunucu yanıtı bekleniyor…") }
        }
        .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
        .fixedSize(horizontal: false, vertical: true)
    }

    private var onayDugmesi: some View {
        Button { o.onayla() } label: { Text(verbatim: "Onayla ve üret") }
            .dugme(.birincil, .buyuk)
            .disabled(!o.onaylaEtkin)
            .fixedSize()
    }
}

/// Düzeltme notu: 500 sınırı çekirdekte (`notYaz`) ve düzenleyicide (yapıştırma kısaltılır); bekleme sırasında salt okunur.
private struct NotAlani: View {
    let o: MetinOnayiOturumu
    @State private var odakta = false

    var body: some View {
        ZStack(alignment: .topLeading) {
            DuzMetinAlani(metin: o.not, saltOkunur: o.notKilitli, yaz: { o.notYaz($0) }, font: Tema.notYazisiNS,
                          enCok: NOT_EN_COK, etiket: "Düzeltme notu", odakDegisti: { odakta = $0 },
                          modelMetni: { o.not }, bilesim: { o.bilesimDegisti(not: $1, kimlik: $0) })
            if o.not.isEmpty {
                Text(verbatim: "Kancayı biraz daha merak uyandırıcı yap…").font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus)
                    .lineLimit(2)
                    .padding(.horizontal, Tema.Boy.notYerTutucuYatayPay).padding(.vertical, Tema.Bosluk.s)
                    .allowsHitTesting(false).accessibilityHidden(true)
            }
        }
        .frame(height: Tema.Boy.notAlani)
        .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        .overlay {
            RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
                .strokeBorder(odakta ? Tema.seciliCerceve : Tema.cizgiBelirgin, lineWidth: Tema.Boy.alanCerceve)
        }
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
        let sekil = RoundedRectangle(cornerRadius: Tema.Kose.tus)
        Button { degistir(!acik) } label: {
            HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                ZStack {
                    if acik {
                        sekil.fill(Tema.metal)
                        Image(systemName: "checkmark").font(Tema.Yazi.onayIsareti).foregroundStyle(Tema.siyahMetin)
                            .accessibilityHidden(true)
                    } else {
                        sekil.fill(Tema.yuzey2)
                        sekil.strokeBorder(Tema.cizgiBelirgin, lineWidth: Tema.Boy.alanCerceve)
                    }
                }
                .frame(width: Tema.Boy.onayKutusu, height: Tema.Boy.onayKutusu)
                if uyari { IsaretGorunumu(isaret: .hata, boyut: Tema.Boy.metinUyarisininIsareti) }
                Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).monospacedDigit()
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
