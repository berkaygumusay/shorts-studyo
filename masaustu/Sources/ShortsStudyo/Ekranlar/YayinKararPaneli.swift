import SwiftUI
import StudyoCekirdek

struct YayinKararPaneli: View {
    let oturum: YayinOturumu?
    let metinler: YayinMetinleri
    let yukleme: YuklemeKaydi?
    let kapakAdayiOku: (@Sendable (Int) async -> ApiSonuc<Data>)?
    let kapakSurumu: Int
    let youtube: BittiB4Oturumlari?
    let youtubeIsEngeli: String?
    let kardesGrubu: String?

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            if let yukleme, yukleme.gorunurluk == "gizli" {
                YuklemeKaydiSatiri(kayit: yukleme)
            }
            Text(verbatim: "Son karar").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            switch oturum?.okuma.durum {
            case .yukleniyor?: YukleniyorDurumu()
            case .hata(let hata)?:
                HataKutusu(ileti: hata)
                if let oturum {
                    Button("Yeniden dene") { oturum.yenile() }
                        .dugme(.ikincil, .kucuk)
                }
            default: EmptyView()
            }
            YayinKararFormu(paket: oturum?.okuma.deger, metinler: metinler,
                            oturum: oturum, kapakAdayiOku: kapakAdayiOku, kapakSurumu: kapakSurumu,
                            youtube: youtube, youtubeIsEngeli: youtubeIsEngeli, kardesGrubu: kardesGrubu)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct YuklemeKaydiSatiri: View {
    let kayit: YuklemeKaydi

    var body: some View {
        let tarih = isoTarih(kayit.zaman)?.formatted(.dateTime.day().month(.abbreviated).year()
            .locale(Locale(identifier: "tr_TR"))) ?? kayit.zaman
        let metin = "YouTube'a yüklendi (Gizli) · \(tarih)"
        Group {
            if let url = kayit.url.flatMap(guvenliBaglanti) {
                Link(destination: url) {
                    Label { Text(verbatim: metin) } icon: { Image(systemName: "arrow.up.right") }
                }
            } else {
                Text(verbatim: metin)
            }
        }
        .font(Tema.Yazi.ikincilKalin)
        .foregroundStyle(Tema.acik)
    }
}

private struct YayinKararFormu: View {
    let paket: YayinPaketi?
    let metinler: YayinMetinleri
    let oturum: YayinOturumu?
    let kapakAdayiOku: (@Sendable (Int) async -> ApiSonuc<Data>)?
    let kapakSurumu: Int
    let youtube: BittiB4Oturumlari?
    let youtubeIsEngeli: String?
    let kardesGrubu: String?

    @Environment(\.bittiOnizlemeBaslangici) private var onizleme
    @State private var degisiklik = YayinSecimGovdesi()
    @State private var baslikOnerisi: String?
    @State private var aciklamaOnerisi: String?
    @State private var yeniEtiket = ""
    @State private var etiketHatasi: String?
    @State private var aciklamaBilesimi: UUID?

    private var duzenlenebilir: Bool { paket != nil && oturum?.duzenlenebilir == true }
    private var varyasyonlar: YayinVaryasyonlari? { duzenlenebilir ? paket?.varyasyonlar : nil }
    private var secim: YayinSecimi? { duzenlenebilir ? paket?.secim : nil }
    private var kapaklar: [(sira: Int, aday: KapakAdayi)] {
        (paket?.kapakAdaylari ?? []).compactMap { aday in
            aday.sira.map { (sira: $0, aday: aday) }
        }
    }

    private var basliklar: [String] { varyasyonlar?.basliklar ?? paket?.basliklar ?? metinler.basliklar ?? [] }
    private var aciklamalar: [String] {
        if let varyasyonlar { return varyasyonlar.aciklamalar }
        return (paket?.aciklama ?? metinler.aciklama).map { [$0] } ?? []
    }

    private var ilkDegerler: YayinSecimGovdesi {
        let kayitliKapak = kapaklar.first { $0.sira == secim?.kapak }?.sira
        let kapak = kayitliKapak ?? kapaklar.first?.sira
        return .init(baslik: secim?.baslik ?? basliklar.first,
                     aciklama: secim?.aciklama ?? aciklamalar.first,
                     hashtag: Array((secim?.hashtag ?? paket?.hashtag ?? []).prefix(15)), kapak: kapak)
    }

    private var baslik: String? { degisiklik.baslik ?? ilkDegerler.baslik }
    private var aciklama: String? { degisiklik.aciklama ?? ilkDegerler.aciklama }
    private var hashtag: [String] { degisiklik.hashtag ?? ilkDegerler.hashtag ?? [] }
    private var kapak: Int? { degisiklik.kapak ?? ilkDegerler.kapak }

    private var kaydedilecek: YayinSecimGovdesi {
        yayinKarariDegisiklikleri(degisiklik, ilkDegerler: ilkDegerler, kayitliKapak: secim?.kapak)
    }

    private var kopyalanacak: String {
        [baslik, aciklama, hashtag.joined(separator: " ")].compactMap { $0 }
            .filter { !$0.isEmpty }.joined(separator: "\n\n")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                kapakKarti
                baslikKarti
                aciklamaKarti
                hashtagKarti
            }
            .disabled(oturum?.kaydediyor == true)
            eylemler
            if let youtube {
                YayinYoutubeBolumu(model: youtube.model, oturum: youtube.yukleme, youtube: youtube.youtube,
                                  baslik: paket?.secim?.baslik ?? paket?.basliklar.first ?? metinler.basliklar?.first ?? "Başlık bilinmiyor",
                                  isEngeli: youtubeIsEngeli ?? youtubeYayinEngeli, kardesGrubu: kardesGrubu)
                    .id("youtube-yukleme")
            }
        }
        .onChange(of: duzenlenebilir, initial: true) { _, mevcut in
            if mevcut, case .karar(let duzenlenmisBaslik)? = onizleme, degisiklik.baslik == nil {
                degisiklik.baslik = duzenlenmisBaslik
            }
        }
        .onChange(of: oturum?.kayitSayisi) { _, _ in
            degisiklik = .init()
            baslikOnerisi = nil
            aciklamaOnerisi = nil
        }
        .onChange(of: kapaklar.map { $0.sira }) { _, adaylar in
            if let kapak = degisiklik.kapak, !adaylar.contains(kapak) { degisiklik.kapak = nil }
        }
    }

    private var youtubeYayinEngeli: String? {
        if oturum?.kaydediyor == true || aciklamaBilesimi != nil { return "Yayın seçimi düzenleniyor." }
        if kaydedilecek != .init() { return "Önce yayın seçimini kaydet." }
        return nil
    }

    private var kapakKarti: some View {
        B4Karti {
            kararBasligi("Kapak")
            if let kapakAdayiOku, !kapaklar.isEmpty {
                ScrollView(.horizontal) {
                    HStack(spacing: Tema.Bosluk.s) {
                        let adaylar = kapaklar
                        ForEach(adaylar.indices, id: \.self) { i in
                            let kapak = adaylar[i]
                            kapakDugmesi(kapak.aday, n: kapak.sira, oku: kapakAdayiOku)
                                .id(kapak.sira)
                        }
                    }
                    .padding(Tema.Bosluk.xs)
                }
                .fixedSize(horizontal: false, vertical: true)
            } else {
                B4Notu(metin: "Kapak adayı bilinmiyor")
            }
        }
    }

    private func kapakDugmesi(_ aday: KapakAdayi, n: Int, oku: @escaping @Sendable (Int) async -> ApiSonuc<Data>) -> some View {
        let secili = kapak == n
        let cerceve = RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
        let zaman = aday.zaman.map { "\(cekimSuresi($0)) sn" }
        return Button { degisiklik.kapak = n } label: {
            KapakYukleyici(n: n, oku: oku)
                .id(kapakSurumu)
                .clipShape(cerceve)
                .overlay {
                    cerceve.strokeBorder(secili ? Tema.parlak : Tema.cizgi,
                                         lineWidth: secili ? Tema.Boy.studyoKapakSecimCizgisi : Tema.Boy.studyoCizgi)
                }
                .overlay(alignment: .leading) {
                    if secili { OynatmaCizgisi().padding(.vertical, Tema.Bosluk.m).padding(.leading, 5) }
                }
        }
        .buttonStyle(KartDugmeStili(secili: secili)).focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: zaman.map { "Kapak \(n), \($0)" } ?? "Kapak \(n)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
        .help(Text(verbatim: zaman.map { "Kapak \(n) · \($0)" } ?? "Kapak \(n)"))
    }

    private var baslikKarti: some View {
        B4Karti {
            kararBasligi("Başlık", sayac: duzenlenebilir ? "\(baslik?.utf16.count ?? 0) / 100" : nil)
            if basliklar.isEmpty && !duzenlenebilir { B4Notu(metin: "Başlık bilinmiyor") }
            ForEach(basliklar.indices, id: \.self) { i in
                let oneri = basliklar[i]
                radyo(oneri, secili: (baslikOnerisi ?? baslik) == oneri && basliklar.firstIndex(of: oneri) == i) {
                    baslikOnerisi = oneri
                    degisiklik.baslik = oneri
                }
            }
            if duzenlenebilir {
                TextField("Seçili başlık", text: Binding(get: { baslik ?? "" }, set: {
                    baslikOnerisi = nil
                    degisiklik.baslik = $0
                }))
                    .textFieldStyle(.roundedBorder)
                    .font(Tema.Yazi.govde)
                    .accessibilityLabel(Text(verbatim: "Seçili başlık"))
            }
        }
    }

    private var aciklamaKarti: some View {
        B4Karti {
            kararBasligi("Açıklama", sayac: duzenlenebilir ? "\(aciklama?.utf16.count ?? 0) / 5000" : nil)
            if aciklamalar.count > 1 {
                let secenekler = aciklamalar.indices.map { (deger: $0, baslik: "Seçenek \($0 + 1)") }
                let secim = Binding(get: { aciklamalar.firstIndex(of: aciklamaOnerisi ?? aciklama ?? "") ?? -1 },
                                    set: { i in
                    guard aciklamalar.indices.contains(i) else { return }
                    aciklamaOnerisi = aciklamalar[i]
                    degisiklik.aciklama = aciklamalar[i]
                })
                ScrollView(.horizontal) {
                    Segment(secenekler: secenekler, secim: secim, etiket: "Açıklama seçenekleri")
                }
                .fixedSize(horizontal: false, vertical: true)
            }
            if duzenlenebilir {
                DuzMetinAlani(metin: aciklama ?? "", saltOkunur: oturum?.kaydediyor == true,
                              yaz: {
                                  aciklamaOnerisi = nil
                                  degisiklik.aciklama = $0
                              }, etiket: "Seçili açıklama",
                              modelMetni: { aciklama ?? "" }, bilesim: aciklamaBilesimiDegisti)
                    .frame(height: 82)
                    .background(Tema.yuzey2, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            } else if let aciklama, !aciklama.isEmpty {
                Text(verbatim: aciklama).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                    .textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
            } else {
                B4Notu(metin: "Açıklama bilinmiyor")
            }
        }
    }

    private var hashtagKarti: some View {
        let oneriler = varyasyonlar?.hashtag ?? []
        let kaynakEtiketler = oneriler.map(\.etiket) + (paket?.hashtag ?? []) + (secim?.hashtag ?? [])
        let etiketler = (kaynakEtiketler + hashtag).reduce(into: [String]()) { sonuc, etiket in
            if !sonuc.contains(etiket) { sonuc.append(etiket) }
        }
        return B4Karti {
            kararBasligi("Hashtag", sayac: etiketler.isEmpty && !duzenlenebilir ? nil : "\(hashtag.count) / 15")
            if etiketler.isEmpty && !duzenlenebilir { B4Notu(metin: "Hashtag bilinmiyor") }
            AkisDuzeni(aralik: Tema.Bosluk.xs) {
                ForEach(etiketler, id: \.self) { etiket in
                    let secili = hashtag.contains(etiket)
                    let oneri = oneriler.first { $0.etiket == etiket }
                    Cip(metin: etiket, secili: secili) { etiketDegistir(etiket) }
                        .disabled(!secili && hashtag.count >= 15)
                        .help(Text(verbatim: oneri.map { "\($0.neden) · \($0.kaynak == .guncel ? "güncel" : "konu")" } ?? etiket))
                }
            }
            if duzenlenebilir {
                HStack(spacing: Tema.Bosluk.s) {
                    TextField("#Hashtag", text: $yeniEtiket)
                        .textFieldStyle(.roundedBorder)
                        .accessibilityLabel(Text(verbatim: "Yeni hashtag"))
                        .onSubmit(etiketEkle)
                    Button("Ekle", action: etiketEkle)
                        .dugme(.ikincil, .kucuk)
                        .disabled(yeniEtiket.isEmpty || hashtag.count >= 15)
                }
                if let etiketHatasi { HataKutusu(ileti: etiketHatasi) }
            }
        }
    }

    private var eylemler: some View {
        let hata = yayinSecimHatasi(kaydedilecek)
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            if duzenlenebilir, let hata = hata ?? oturum?.hata { HataKutusu(ileti: hata) }
            AkisDuzeni(aralik: Tema.Bosluk.s) {
                BittiKopyalamaDugmesi(metin: kopyalanacak, baslik: "Hepsini kopyala", tur: .ikincil)
                    .disabled(kopyalanacak.isEmpty || aciklamaBilesimi != nil)
                if duzenlenebilir, let oturum {
                    Button(oturum.oneriyor ? "Öneriliyor…" : "Yeniden öner") { oturum.oner() }
                        .dugme(.sessiz, .kucuk)
                        .disabled(!oturum.yazabilir || oturum.oneriyor || oturum.kaydediyor)
                    Button("Kaydet") {
                        if aciklamaBilesimi == nil { oturum.kaydet(kaydedilecek) }
                    }
                        .dugme(.birincil, .kucuk)
                        .disabled(!oturum.yazabilir || oturum.oneriyor || oturum.kaydediyor
                                  || kaydedilecek == .init() || hata != nil || aciklamaBilesimi != nil)
                }
            }
        }
    }

    private func kararBasligi(_ baslik: String, sayac: String? = nil) -> some View {
        HStack {
            Text(verbatim: baslik).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            if let sayac {
                Spacer()
                Text(verbatim: sayac).font(Tema.gunlukKucuk).foregroundStyle(Tema.ortaGumus)
            }
        }
    }

    private func radyo(_ metin: String, secili: Bool, eylem: @escaping () -> Void) -> some View {
        Button(action: eylem) {
            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                Image(systemName: secili ? "largecircle.fill.circle" : "circle")
                    .accessibilityHidden(true)
                Text(verbatim: metin).fixedSize(horizontal: false, vertical: true)
            }
            .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(KartDugmeStili(secili: secili)).focusEffectDisabled()
        .accessibilityAddTraits(secili ? .isSelected : [])
    }

    private func etiketDegistir(_ etiket: String) {
        etiketHatasi = nil
        if hashtag.contains(etiket) {
            degisiklik.hashtag = hashtag.filter { $0 != etiket }
        } else if hashtag.count < 15 {
            degisiklik.hashtag = hashtag + [etiket]
        }
    }

    private func aciklamaBilesimiDegisti(_ kimlik: UUID, _ acik: Bool) {
        if acik {
            aciklamaBilesimi = kimlik
        } else if aciklamaBilesimi == kimlik {
            aciklamaBilesimi = nil
        }
    }

    private func etiketEkle() {
        guard !yeniEtiket.isEmpty, oturum?.kaydediyor != true else { return }
        let etiketler = hashtag.contains(yeniEtiket) ? hashtag : hashtag + [yeniEtiket]
        etiketHatasi = yayinSecimHatasi(.init(hashtag: etiketler))
        guard etiketHatasi == nil else { return }
        degisiklik.hashtag = etiketler
        yeniEtiket = ""
    }
}

func yayinKarariDegisiklikleri(_ degisiklik: YayinSecimGovdesi, ilkDegerler: YayinSecimGovdesi,
                              kayitliKapak: Int?) -> YayinSecimGovdesi {
    var onceki = ilkDegerler
    onceki.kapak = kayitliKapak
    return degisiklik.degisenAlanlar(onceki: onceki)
}
