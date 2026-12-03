import Foundation
import StudyoCekirdek
import Testing
@testable import ShortsStudyo

struct AnimasyonArayuzTestleri {
    @Test func imzaliAnlatimBasligiVeFactKimlikleriOnaydaGorunur() throws {
        let dosya = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/AnimasyonOnaySayfalari.swift")
        let kod = try String(contentsOf: dosya, encoding: .utf8)
        let baslangic = try #require(kod.range(of: "struct AnimasyonOnaylananMetin: View"))
        let gorunum = kod[baslangic.lowerBound...]
        let baslik = try #require(gorunum.range(of: "Text(verbatim: anlatim.baslik)"))
        let satir = try #require(gorunum.range(of: "Text(verbatim: satir.text)"))
        #expect(baslik.lowerBound < satir.lowerBound)
        #expect(gorunum[satir.upperBound...].contains("if !satir.facts.isEmpty"))
        #expect(gorunum.contains("Rozet(metin: fact)"))
    }

    @Test func kanalRozetHarfiTurkceBuyur() {
        #expect(kanalRozetHarfi("  inci\n") == "İ")
        #expect(kanalRozetHarfi("ışık") == "I")
        #expect(kanalRozetHarfi("  ") == "")
    }

    @Test func kapilarYalnizOnaySayfalarindaVeKaynaklarDuzMetin() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynak, includingPropertiesForKeys: nil))
        var kapilar: [String] = []
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            let metin = try String(contentsOf: dosya, encoding: .utf8)
            if [".seriOnayiniGonder()", ".stilOnayiniGonder()", ".metinOnayiniGonder()", ".muzikTekrarOnayiniGonder()", ".sesTekrarOnayiniGonder()"].contains(where: { metin.contains($0) }) {
                kapilar.append(dosya.lastPathComponent)
                #expect(!metin.contains("keyboardShortcut"))
            }
            if dosya.lastPathComponent.hasPrefix("Animasyon") {
                for yasak in ["openURL", "Link(", "NSWorkspace.shared.open(", "LocalizedStringKey(", "before-it-drops", "plak-arkasi", "Easter Egg Lab"] {
                    #expect(!metin.contains(yasak))
                }
            }
        }
        #expect(kapilar == ["AnimasyonOnaySayfalari.swift"])
    }

    @Test func hesapDegistiriciIkiKenarGorunumundeVeKomutlarMenude() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
        func oku(_ yol: String) throws -> String {
            try String(contentsOf: kaynak.appendingPathComponent(yol), encoding: .utf8)
        }
        let ustCubuk = try oku("Kabuk/UstCubuk.swift")
        #expect(!ustCubuk.contains("HesapDegistirici"))
        let kenar = try oku("Kabuk/KenarListe.swift")
        // Kullanıcı kararı (b): üst satırda yalnız sabitle düğmesi; değiştirici altında kendi satırında, "Ana sayfa"dan önce.
        let ust = try #require(kenar.range(of: "            sabitlemeDugmesi\n            hesapSatiri\n"))
        let anaSayfa = try #require(kenar.range(of: "ad: \"Ana sayfa\""))
        #expect(ust.lowerBound < anaSayfa.lowerBound)
        let sabitSatir = try #require(kenar.components(separatedBy: "private var sabitlemeDugmesi:").last?.components(separatedBy: "private var hesapSatiri").first)
        #expect(!sabitSatir.contains("HesapDegistirici"))
        let pencere = try oku("Kabuk/AnaPencere.swift")
        #expect(pencere.components(separatedBy: "KenarListe(uygulama:").count == 3)
        let komutlar = try oku("ShortsStudyoUygulamasi.swift")
        let kanalKomutlari = try #require(komutlar.components(separatedBy: "private struct KanalKomutlari").last)
        #expect(kanalKomutlari.contains("prefix(9)"))
        #expect(kanalKomutlari.contains("modifiers: [.control, .command]"))
        #expect(!kanalKomutlari.contains("kenarGorunumu"))
    }

    @Test func ucretVeYuklemeGorunumKosullari() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar")
        let bolum = try String(contentsOf: kaynak.appendingPathComponent("AnimasyonBolumEkrani.swift"), encoding: .utf8)
        let onay = try String(contentsOf: kaynak.appendingPathComponent("AnimasyonOnaySayfalari.swift"), encoding: .utf8)
        #expect(bolum.contains("if let tutar = ucret.tahminiTutarMetni"))
        #expect(onay.contains("AnimasyonUcretKutusu(ucret: metin.ucret)"))
        #expect(bolum.contains("YayinYoutubeBolumu("))
        #expect(bolum.contains("oturum.okumaBasarili"))
        #expect(!bolum.contains("yakında"))
        #expect(bolum.contains("bolum.youtubeTeslimiHazir"))
        #expect(bolum.contains("model.animasyonAkisi"))
        #expect(onay.contains("AnimasyonUcretKutusu(ucret: tekrar.ucret)"))
        #expect(onay.contains("Ücretli seslendirmeyi yeniden dene"))
    }

    @Test(arguments: ["anim-ana", "anim-kapsam", "anim-seri", "anim-seri-onay", "anim-stil", "anim-metin",
                      "anim-metin-ucretsiz", "anim-paket", "anim-ocr", "anim-ocr-katman", "anim-ocr-uyari",
                      "anim-yukle", "anim-surdur-ucretli"])
    func senaryolarKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }

    @Test func katmanOcrOnizlemeleriOrtakKareVeBagimsizUyariSunar() async throws {
        let kimlik = AnimasyonOnizlemeAPI.bolumKimligi
        let retYanit = await AnimasyonOnizlemeAPI(sahne: "anim-ocr-katman").animasyonBolumOku(bolum: kimlik)
        let retBolumu = try #require(retYanit.veri)
        let ret = try #require(retBolumu.ocr)
        #expect(ret.kip == "katman" && ret.durum == "ret")
        #expect(ret.bulgular.count == 3)
        #expect(ret.bulgular.filter { $0.t == nil }.count == 1)
        #expect(ret.bulgular.map { retBolumu.ocrRetKaresiAnahtari($0) } == ["ocr-ret-1", "ocr-ret-1", nil])
        #expect(ret.uyarilar.count == 1)

        let uyariYanit = await AnimasyonOnizlemeAPI(sahne: "anim-ocr-uyari").animasyonBolumOku(bolum: kimlik)
        let gectiBolumu = try #require(uyariYanit.veri)
        let gecti = try #require(gectiBolumu.ocr)
        #expect(gecti.durum == "gecti" && gecti.bulgular.isEmpty && gecti.uyarilar.count == 1)
        #expect(gectiBolumu.ocrPaneliGorunur && gectiBolumu.ocrUyarisi == nil && gectiBolumu.paketHazir)
    }

    @Test func yeniBolumOnizlemeleriFarkliTeslimDurumlariGosterir() async throws {
        let kimlik = AnimasyonOnizlemeAPI.bolumKimligi
        let reddedilenYanit = await AnimasyonOnizlemeAPI(sahne: "anim-ocr").animasyonBolumOku(bolum: kimlik)
        let teslimYanit = await AnimasyonOnizlemeAPI(sahne: "anim-yukle").animasyonBolumOku(bolum: kimlik)
        let reddedilen = try #require(reddedilenYanit.veri)
        let teslim = try #require(teslimYanit.veri)
        #expect(reddedilen.ocrReddedildi && !reddedilen.youtubeTeslimiHazir)
        let bulgular = reddedilen.ocrBulgulari(olaylar: [])
        #expect(bulgular.map(\.tur) == ["onaysiz", "guvenli_alan"])
        #expect(bulgular.allSatisfy { !$0.ileti.isEmpty })
        #expect(teslim.youtubeTeslimiHazir && teslim.medyaVar("instagram") && teslim.medyaVar("kapak"))
    }

    @MainActor @Test func ucretliSurdurOnizlemesiOnayIcinTahminSunar() async throws {
        let api = AnimasyonOnizlemeAPI(sahne: "anim-surdur-ucretli")
        let oturum = BolumOturumu(api: api, kimlik: AnimasyonOnizlemeAPI.bolumKimligi, akisAcik: false)
        await oturum.baslat()
        #expect(oturum.bolum?.adimDurumu("ses") == "hata")
        #expect(oturum.sesTekrarOnaylanabilir && !oturum.ucretsizSurdurulebilir)
        oturum.sesTekrarOnayiniAc()
        let ucret = try #require(oturum.sesTekrarOnayi?.ucret)
        #expect(ucret.ucretliKarakter == 1240 && ucret.onbellekKarakter == 300)
        #expect(ucret.tahminiTutar?.deger == 1.24)
        #expect(ucret.tahminiTutarMetni?.contains("doğrulanmadı") == true)
    }
}
