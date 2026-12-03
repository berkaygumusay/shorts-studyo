import Foundation
import Testing

struct ErisilebilirlikTestleri {
    @Test func kabukOdakKapsami() throws {
        let kod = try kaynakKodu("Kabuk/AnaPencere.swift")
        #expect(kod.contains("focusScope"))
        #expect(kod.contains("resetFocus"))
    }

    @Test func kilitPerdesiDuyurusu() throws {
        let kod = try kaynakKodu("Kabuk/KilitPerdesi.swift")
        #expect(kod.contains("accessibilityHidden(true)"))
        #expect(kod.contains("Announcement(\"Sunucu kilitli\")"))
    }

    @Test func hataKutusuDuyurusu() throws {
        let kod = try kaynakKodu("Tasarim/Kutular.swift")
        #expect(kod.contains("Announcement"))
    }

    @Test func tehlikeDugmesiYaziRengi() throws {
        let kod = try kaynakKodu("Tasarim/DugmeStili.swift")
        let satir = try #require(kod.split(separator: "\n").first { $0.contains("case .tehlike:") })
        #expect(satir.contains("h.hover"))
        #expect(satir.contains("Tema.hataMetin"))
    }

    @Test func acilirBolumHareketTercihi() throws {
        let kod = try kaynakKodu("Ekranlar/Parcalar.swift")
        #expect(kod.contains("accessibilityReduceMotion"))
    }

    @Test func galeriVeAyarlarMetinleriVerbatim() throws {
        for dosya in ["Ekranlar/GaleriEkrani.swift", "Ekranlar/AyarlarEkrani.swift"] {
            let kod = try kaynakKodu(dosya)
            #expect(!kod.contains("Text(\""), "\(dosya)")
        }
    }

    @Test func youtubeKaldirmaOdagiAlanaVeGeriDugmeyeGider() throws {
        let kod = try kaynakKodu("Ekranlar/YoutubeAyarSayfasi.swift")
        #expect(kod.contains("@FocusState private var odak"))
        #expect(kod.contains("odak = .kaldirmaOnayi(kanal.id)"))
        #expect(kod.contains(".focused($odak, equals: .kaldirmaOnayi(kanal.id))"))
        #expect(kod.contains(".focused($odak, equals: .kaldir(kanal.id))"))
        #expect(kod.contains("odak = .kaldir(kimlik)"))
        #expect(kod.contains(".onExitCommand(perform: kaldirmayiKapat)"))
    }

    @Test func youtubeIzinDugmeleriOdaklanirVeBeklemeDuyurulur() throws {
        let kod = try kaynakKodu("Ekranlar/YoutubeAyarSayfasi.swift")
        #expect(kod.contains(".onChange(of: oturum.izinBekleniyor)"))
        #expect(kod.contains(".focused($odak, equals: .vazgec)"))
        #expect(kod.contains(".focused($odak, equals: .bagla)"))
        #expect(kod.contains("odak = .vazgec"))
        #expect(kod.contains("odak = .bagla"))
        #expect(kod.contains("AccessibilityNotification.Announcement(izinBeklemeMetni).post()"))
    }

    @Test func youtubeYuklemeDurumuDuyurulurVeSayfaKapanincaOdakDoner() throws {
        let kod = try kaynakKodu("Ekranlar/YayinYoutubeBolumu.swift")
        #expect(kod.contains(".onChange(of: oturum.durum?.durum)"))
        #expect(kod.contains("AccessibilityNotification.Announcement(metin).post()"))
        #expect(kod.contains("HataKutusu(ileti: metin)"))
        #expect(kod.contains(".sheet(item: $onay, onDismiss:"))
        #expect(kod.contains(".focused($odak, equals: .durum)"))
        #expect(kod.contains(".focused($odak, equals: .eylem)"))
    }

    @Test func youtubeYuklemeYuzdesiTekErisilebilirOgedir() throws {
        let kod = try kaynakKodu("Ekranlar/YayinYoutubeBolumu.swift")
        let ilerleme = try bolum(kod, "private func ilerleme(", "private func tamamlandi(")
        #expect(ilerleme.contains(".accessibilityElement(children: .ignore)"))
        #expect(ilerleme.contains(#".accessibilityLabel(Text(verbatim: "YouTube yükleme ilerlemesi"))"#))
        #expect(ilerleme.contains(".accessibilityValue(Text(verbatim:"))
    }

    @Test func paralelUretimAnahtariYalnizBilinenAyardaVar() throws {
        let kod = try kaynakKodu("Ekranlar/AyarlarEkrani.swift")
        let satir = try bolum(kod, "private func paralelUretimSatiri", "private var gelismis")
        #expect(satir.range(of: #"case \.hazir\(let ayar\):\s+if let paralel = ayar\.paralel \{\s+Toggle"#,
                            options: .regularExpression) != nil)
        #expect(satir.contains(#"bilgi("Yükleniyor…")"#))
        #expect(satir.contains(#"bilgi("bilinmiyor")"#))
        #expect(!satir.contains("?? false"))
    }

    @Test func kompaktCanliSatirTekEtiketVeAdaOzelIlerlemeSunar() throws {
        let kod = try kaynakKodu("Ekranlar/AnaKuyrukKarti.swift")
        let satir = try bolum(kod, "private func kompaktCanli", "private func canliAd")
        #expect(satir.contains(".focusEffectDisabled()"))
        #expect(satir.contains(".accessibilityLabel(Text(verbatim: etiket))"))
        #expect(satir.contains("KayitIsareti.suruyor.erisilebilirlik"))
        #expect(satir.contains("ilerleme?.yazi"))
        #expect(satir.contains("serit.map(kuyrukSeritAdi)"))
        #expect(satir.contains(#"etiket: "\(satir.ad) ilerlemesi""#))
    }

    @Test func animasyonKenarSatiriAdiAsamayiVeSecimiBildirir() throws {
        let kod = try kaynakKodu("Kabuk/KenarListe.swift")
        let satir = try bolum(kod, "private func animasyonSatiri", "private func listeOgeleri")
        #expect(satir.contains(".focusEffectDisabled()"))
        #expect(satir.contains(".accessibilityAddTraits(secili ? .isSelected : [])"))
        #expect(satir.contains(#".accessibilityLabel(Text(verbatim: "\(ad), \(asama)"))"#))
    }

    @Test func kanalMenusuOdakHalkasiniDugmeStilindeCizer() throws {
        let kod = try kaynakKodu("Kabuk/HesapDegistirici.swift")
        let satir = try bolum(kod, "private struct KanalMenuSatiri", "private struct KanalMenuSatirStili")
        let stil = try bolum(kod, "private struct KanalMenuSatirStili", "private func kanalTuruEtiketi")
        #expect(satir.contains(".buttonStyle(KanalMenuSatirStili(secili: secili))"))
        #expect(satir.contains(".focusEffectDisabled()"))
        #expect(stil.contains(#"@Environment(\.isFocused)"#))
        #expect(stil.contains(".strokeBorder(Tema.acik"))
        #expect(stil.contains("azaltincaDurgun: true"))
        #expect(kod.components(separatedBy: "KanalLogosu(kanal:").count == 3)
    }

    @Test func kardesVideoSutunuVeDegerSatirlariGruplanir() throws {
        let kod = try kaynakKodu("Ekranlar/KonuKarsilastirmaEkrani.swift")
        let sutun = try bolum(kod, "private struct KonuKardesSutunu", "private var ozgunluk")
        let olcumler = try bolum(kod, "ForEach(isOzeti.ozgunluk.indices", "private func alan(")
        let alan = try bolum(kod, "private func alan(", "private func olcumDegeri(")
        #expect(sutun.contains(".accessibilityElement(children: .contain)"))
        #expect(sutun.contains(".accessibilityLabel(Text(verbatim: isOzeti.baslik))"))
        #expect(olcumler.contains(".accessibilityElement(children: .combine)"))
        #expect(alan.contains(".accessibilityElement(children: .combine)"))
    }

    private func bolum(_ kod: String, _ baslangic: String, _ bitis: String) throws -> Substring {
        let bas = try #require(kod.range(of: baslangic))
        let son = try #require(kod.range(of: bitis, range: bas.upperBound..<kod.endIndex))
        return kod[bas.lowerBound..<son.lowerBound]
    }

    private func kaynakKodu(_ dosya: String) throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/\(dosya)")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }
}
