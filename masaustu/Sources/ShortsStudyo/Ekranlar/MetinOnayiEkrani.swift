import Foundation
import SwiftUI
import StudyoCekirdek

private struct MetinOturumuKancasiAnahtari: EnvironmentKey { static let defaultValue: (@MainActor (MetinOnayiOturumu) -> Void)? = nil }
private struct MetinBaslangiciAnahtari: EnvironmentKey { static let defaultValue: MetinBaslangici? = nil }

enum MetinBaslangici: Equatable, Sendable { case kanitBagi, not, muzik }
private enum MetinSekmesi: Hashable { case kanitlar, kancalar, not }

extension EnvironmentValues {
    /// Yalnız test/önizleme: ekran kendi oturumunu kurunca bildirilir (uygulamada nil).
    var metinOturumuKancasi: (@MainActor (MetinOnayiOturumu) -> Void)? {
        get { self[MetinOturumuKancasiAnahtari.self] }
        set { self[MetinOturumuKancasiAnahtari.self] = newValue }
    }

    var metinBaslangici: MetinBaslangici? {
        get { self[MetinBaslangiciAnahtari.self] }
        set { self[MetinBaslangiciAnahtari.self] = newValue }
    }
}

/// Metin onayı (ücretli kapı). Bütün kararlar `MetinOnayiOturumu`'ndadır; burada yalnız çizilir ve çağrılır.
struct MetinOnayiEkrani: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    let isOturumu: IsOturumu
    /// Ekran görününce bir kez kurulur (üst görünümün her çiziminde yeniden kurulmaz); yanıt yoksa kurulmaz.
    @State private var o: MetinOnayiOturumu?
    @State private var sekme = MetinSekmesi.kanitlar
    @State private var kanitOkumasi: (anahtar: String, metin: String?, veri: KanitDefteri, araliklar: [Int: NSRange])?
    @State private var uzerindekiIddia: Int?
    @State private var imlec: Int?
    @Environment(\.metinOturumuKancasi) private var kanca
    @Environment(\.metinBaslangici) private var baslangic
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
        .onAppear {
            guard o == nil else { return }
            if baslangic == .not { sekme = .not }
            if baslangic == .muzik { sekme = .kancalar }
            o = isOturumu.metinOturumu()
            if let o { kanca?(o) }
        }
    }

    private func icerik(_ o: MetinOnayiOturumu) -> some View {
        let kanitAnahtari = isOturumu.kanitDefteriVar && o.taslakHatasi == nil
            ? metinIstekAnahtari(ad: o.ad, yanit: o.durum.yanit) : nil
        let sunucuMetni = o.durum.yanit.onayliMetin ?? o.durum.yanit.taslak?.cikti.metin
        let kanit = kanitOkumasi?.anahtar == kanitAnahtari ? kanitOkumasi : nil
        let kaynakMetni = kanit?.metin
        let eslesiyor = !o.metinBilesimiAcik && (kaynakMetni.map { tamEsit(o.durum.metin, $0) } ?? false)
        let araliklar = eslesiyor ? (kanit?.araliklar ?? [:]) : [:]
        let imlecDegisti: ((Int?) -> Void)? = kaynakMetni.map { kaynak in
            { konum in imlec = o.canliMetin.map { tamEsit($0, kaynak) } == true ? konum : nil }
        }
        let seciliIddia = sekme == .kanitlar ? (uzerindekiIddia ?? (baslangic == .kanitBagi ? 1 : nil)) : nil
        return VStack(spacing: 0) {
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
                        SolSutun(o: o, vurgular: vurgular(kanit?.veri, seciliIddia, metin: kaynakMetni, araliklar: araliklar),
                                 imlecDegisti: imlecDegisti)
                            .frame(maxWidth: .infinity)
                        SagSutun(o: o, isOturumu: isOturumu, model: kitaplikModeli ?? UygulamaModeli.ortak.acilis.model,
                                 sekme: $sekme, defter: kanit?.veri, araliklar: araliklar, imlec: eslesiyor ? imlec : nil,
                                 seciliIddia: seciliIddia, iddiaUzerinde: { dizin, uzerinde in
                                     if uzerinde { uzerindekiIddia = dizin }
                                     else if uzerindekiIddia == dizin { uzerindekiIddia = nil }
                                 })
                            .frame(width: sagSutunEni)
                    }
                }
                .padding(.horizontal, sayfaPayi).padding(.bottom, Tema.Bosluk.m)
            }
            AltCubuk(o: o)
        }
        // Bağlanırken ve her yeni yanıtta: önce kapı durumu, sonra aynı yanıtın anahtarıyla istek kapıları.
        .onChange(of: o.yukleyici.veri, initial: true) { _, _ in o.yanitUygula() }
        .onChange(of: sekme) { _, _ in uzerindekiIddia = nil }
        .task(id: kanitAnahtari) {
            guard !Task.isCancelled else { return }
            kanitOkumasi = nil
            uzerindekiIddia = nil
            imlec = nil
            guard let kanitAnahtari, let veri = await isOturumu.kanitDefteriOku(), !Task.isCancelled else { return }
            let araliklar = sunucuMetni.map { cumleAraliklari(metin: $0, cumleler: veri.cumleler) } ?? [:]
            kanitOkumasi = (kanitAnahtari, sunucuMetni, veri, araliklar)
        }
    }

    private func vurgular(_ defter: KanitDefteri?, _ secim: Int?, metin kaynak: String?,
                          araliklar: [Int: NSRange]) -> ((String) -> [DuzMetinVurgusu])? {
        guard let kaynak, let defter, let secim, defter.iddialar.indices.contains(secim) else { return nil }
        let iddia = defter.iddialar[secim]
        return { metin in
            guard tamEsit(metin, kaynak) else { return [] }
            return iddia.cumleler.compactMap { dizin in
                araliklar[dizin].map { DuzMetinVurgusu(aralik: $0, bilinmiyor: iddia.durum == .bilinmiyor) }
            }
        }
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
            if let hata = o.hata { HataKutusu(ileti: hata) }
            if let neden = o.bilesimNedeni { Text(verbatim: neden).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus) }
            if o.bekliyor { Text(verbatim: "Sunucu yanıtı bekleniyor…").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus) }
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
    let vurgular: ((String) -> [DuzMetinVurgusu])?
    let imlecDegisti: ((Int?) -> Void)?

    /// TEK düzenleyici örneği: çakışmaya girip çıkarken yalnız çevresi değişir (kimlik sabit), böylece odak, geri alma ve bileşim korunur.
    var body: some View {
        let cakisma = o.durum.cakisma
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        Text(verbatim: cakisma ? "Senin düzenlemen" : "Anlatım metni")
                            .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik).lineLimit(1)
                            .accessibilityAddTraits(.isHeader)
                        Duzenleyici(o: o, etiket: cakisma ? "Senin düzenlemen" : "Metin",
                                    vurgular: vurgular, imlecDegisti: imlecDegisti)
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
            if !o.uyarilar.isEmpty {
                KaydirmaAlani { uyarilar }
                    .frame(maxHeight: Tema.Boy.metinUyariListesi)
                    .yukseltiKabi()
            }
        }
        .frame(maxHeight: .infinity)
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
    }
}

/// Düzenlenen metin (oturuma bağlı): bekleme sırasında salt okunur.
private struct Duzenleyici: View {
    let o: MetinOnayiOturumu
    let etiket: String
    let vurgular: ((String) -> [DuzMetinVurgusu])?
    let imlecDegisti: ((Int?) -> Void)?
    var body: some View {
        DuzenleyiciKutusu(metin: o.durum.metin, saltOkunur: o.duzenlemeKilitli, etiket: etiket, yaz: { o.yaz($0) },
                          modelMetni: { o.durum.metin },
                          baglan: { kimlik, f in if let f { o.canliBagla(kimlik, f) } else { o.canliBirak(kimlik) } },
                          bilesim: { o.bilesimDegisti(metin: $1, kimlik: $0) },
                          vurgular: vurgular, imlecDegisti: imlecDegisti)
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
    var vurgular: ((String) -> [DuzMetinVurgusu])?
    var imlecDegisti: ((Int?) -> Void)?
    @State private var odakta = false

    var body: some View {
        DuzMetinAlani(metin: metin, saltOkunur: saltOkunur, yaz: yaz, etiket: etiket, odakDegisti: { odakta = $0 },
                      modelMetni: modelMetni, baglan: baglan, bilesim: bilesim,
                      vurgular: vurgular, imlecDegisti: imlecDegisti)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .overlay {
                RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
                    .strokeBorder(odakta ? Tema.seciliCerceve : Tema.cizgiBelirgin, lineWidth: Tema.Boy.alanCerceve)
            }
            .opacity(saltOkunur ? 0.75 : 1)
    }
}

// MARK: Sağ sütun

private struct SagSutun: View {
    let o: MetinOnayiOturumu
    let isOturumu: IsOturumu
    let model: StudyoModeli?
    @Binding var sekme: MetinSekmesi
    let defter: KanitDefteri?
    let araliklar: [Int: NSRange]
    let imlec: Int?
    let seciliIddia: Int?
    let iddiaUzerinde: (Int, Bool) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Segment(secenekler: [(.kanitlar, "Kanıtlar (\(satirlar.count))"), (.kancalar, "Kancalar (\(o.kancalar.count))"), (.not, "Not")],
                    secim: $sekme, etiket: "Metin onayı sekmeleri")
                .padding(.horizontal, Tema.Bosluk.s)
            ZStack(alignment: .topLeading) {
                sekmeGovdesi(.kanitlar) { iddialar }
                sekmeGovdesi(.kancalar) {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                        kancaSecenekleri
                        if let model, let yanit = isOturumu.veri {
                            IsKitaplikKarti(isOturumu: isOturumu, model: model, yanit: yanit, odaklanabilir: sekme == .kancalar)
                        }
                    }
                }
                sekmeGovdesi(.not) { DuzeltmeNotu(o: o, etkin: sekme == .not) }
            }
        }
        .padding(.top, Tema.Bosluk.s)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .yukseltiKabi()
    }

    private func sekmeGovdesi<Icerik: View>(_ hedef: MetinSekmesi, @ViewBuilder icerik: () -> Icerik) -> some View {
        let etkin = sekme == hedef
        return KaydirmaAlani {
            icerik()
                .padding(Tema.Bosluk.m)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .opacity(etkin ? 1 : 0)
        .allowsHitTesting(etkin)
        .accessibilityHidden(!etkin)
        .focusable(etkin)
    }

    private var satirlar: [(satir: IddiaSatiri, cumleler: [Int])] {
        guard let defter, !defter.iddialar.isEmpty else { return o.iddiaSatirlari.map { ($0, []) } }
        return defter.iddialar.map { iddia in
            (iddiaSatiri(Iddia(iddia: iddia.iddia, kaynak: iddia.kaynak, zaman: iddia.zaman, durum: iddia.durum)), iddia.cumleler)
        }
    }

    private var iddialar: some View {
        let satirlar = self.satirlar
        let bilinmeyen = satirlar.filter { $0.satir.isaret == .bilinmiyor }.count
        let kanitli = satirlar.count - bilinmeyen
        let cumle = imlec.flatMap { konum in araliklar.first { NSLocationInRange(konum, $0.value) }?.key }
        let parlaklar = Set(satirlar.indices.filter { dizin in cumle.map { satirlar[dizin].cumleler.contains($0) } ?? false })
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: "\(kanitli) kanıtlı, \(bilinmeyen) bilinmiyor")
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit().lineLimit(1)
            ForEach(satirlar.indices, id: \.self) { dizin in
                let oge = satirlar[dizin]
                let satir = oge.satir
                let bagli = oge.cumleler.contains { araliklar[$0] != nil }
                let secili = bagli && seciliIddia == dizin
                let parlak = parlaklar.contains(dizin)
                HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                    IsaretGorunumu(isaret: satir.isaret)
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: satir.iddia).font(Tema.Yazi.ikincil)
                            .foregroundStyle(parlak || secili || satir.isaret == .bilinmiyor ? Tema.parlak : Tema.acik)
                        Text(verbatim: satir.kaynak).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
                    }
                    .textSelection(.enabled)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(Tema.Bosluk.s)
                .background(secili ? Tema.yuzey3 : Color.clear, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
                .opacity(parlaklar.isEmpty || parlak ? 1 : 0.5)
                .contentShape(Rectangle())
                .onHover { uzerinde in if bagli || !uzerinde { iddiaUzerinde(dizin, uzerinde) } }
                .accessibilityElement(children: .combine)
            }
            if satirlar.isEmpty { Text(verbatim: "İddia yok").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus) }
        }
    }

    private var kancaSecenekleri: some View {
        let kancalar = o.kancalar
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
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
                            .focusable(sekme == .kancalar)
                            .accessibilityLabel(Text(verbatim: "Bunu kullan: \(kanca.metin)"))
                    }
                }
                .padding(Tema.Bosluk.m)
                .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.kartCizgi, lineWidth: Tema.Boy.alanCerceve) }
            }
            if kancalar.isEmpty { Text(verbatim: "Kanca seçeneği yok").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct DuzeltmeNotu: View {
    let o: MetinOnayiOturumu
    let etkin: Bool

    var body: some View {
        VStack(alignment: .trailing, spacing: Tema.Bosluk.s) {
            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.xs) {
                Text(verbatim: "Düzeltme notu").font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.acik)
                Spacer(minLength: 0)
                Text(verbatim: o.notSayaci).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).monospacedDigit()
                    .fixedSize()
            }
            NotAlani(o: o, etkin: etkin)
            Button { o.yenidenYaz() } label: { Text(verbatim: "Notla yeniden yaz") }
                .dugme(.ikincil, .orta)
                .disabled(!o.duzeltEtkin)
                .focusable(etkin)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct AltCubuk: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    let o: MetinOnayiOturumu

    var body: some View {
        HStack(spacing: Tema.Bosluk.m) {
            let bilinmeyen = o.durum.bilinmiyorSayisi
            OnayKutusu(metin: o.durum.okudumEtiketi, kisaMetin: bilinmeyen > 0 ? "Metni okudum (\(bilinmeyen) kanıtsız)" : "Metni okudum",
                       acik: o.durum.okudum, etkin: !o.bekliyor && !o.kilitli && o.okudumGorunur,
                       degistir: { o.okudumDegistir($0) })
            if o.uyariKutusuGorunur {
                OnayKutusu(metin: o.durum.uyariEtiketi, kisaMetin: "Uyarıyı gördüm", acik: o.durum.uyariyiGordum, etkin: !o.bekliyor && !o.kilitli,
                           uyari: true, degistir: { o.uyariyiGordumDegistir($0) })
            }
            Spacer(minLength: 0)
            onayDugmesi
        }
        .padding(.horizontal, sayfaPayi).padding(.vertical, Tema.Bosluk.m)
        .background(Tema.tuval)
        .overlay(alignment: .top) { Rectangle().fill(Tema.cizgi).frame(height: Tema.Boy.alanCerceve) }
    }

    private var onayDugmesi: some View {
        VStack(alignment: .trailing, spacing: Tema.Bosluk.xs) {
            if let karakter = seslendirmeKarakterSayisi(o.durum.metin) {
                let bicim: IntegerFormatStyle<Int> = .number.locale(Locale(identifier: "tr_TR"))
                Text(verbatim: "Cartesia: \(karakter.formatted(bicim)) ücretli karakter")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.acik)
            }
            Button { o.onayla() } label: { Text(verbatim: "Onayla ve üret") }
                .dugme(.birincil, .buyuk)
                .disabled(!o.onaylaEtkin)
                .focusable(false)
                .fixedSize()
        }
    }
}

/// Düzeltme notu: 500 sınırı çekirdekte (`notYaz`) ve düzenleyicide (yapıştırma kısaltılır); bekleme sırasında salt okunur.
private struct NotAlani: View {
    let o: MetinOnayiOturumu
    let etkin: Bool
    @State private var odakta = false

    var body: some View {
        ZStack(alignment: .topLeading) {
            DuzMetinAlani(metin: o.not, saltOkunur: o.notKilitli, yaz: { o.notYaz($0) }, font: Tema.notYazisiNS,
                          enCok: NOT_EN_COK, etiket: "Düzeltme notu", odakDegisti: { odakta = $0 },
                          modelMetni: { o.not }, bilesim: { o.bilesimDegisti(not: $1, kimlik: $0) }, gizli: !etkin)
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
    let kisaMetin: String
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
                Text(verbatim: kisaMetin).font(Tema.Yazi.kucuk).foregroundStyle(Tema.acik).monospacedDigit().lineLimit(1)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(KartDugmeStili()).focusEffectDisabled()
        .disabled(!etkin)
        .help(metin)
        .accessibilityLabel(Text(verbatim: metin))
        .accessibilityValue(Text(verbatim: acik ? "işaretli" : "işaretsiz"))
        .accessibilityAddTraits(.isToggle)
    }
}
