import Foundation
import Testing
@testable import ShortsStudyo

struct AnimasyonArayuzTestleri {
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
    }

    @Test(arguments: ["anim-ana", "anim-kapsam", "anim-seri", "anim-seri-onay", "anim-stil", "anim-metin",
                      "anim-metin-ucretsiz", "anim-paket", "anim-ocr", "anim-yukle"])
    func senaryolarKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }

    @Test func yeniBolumOnizlemeleriFarkliTeslimDurumlariGosterir() async throws {
        let kimlik = AnimasyonOnizlemeAPI.bolumKimligi
        let reddedilenYanit = await AnimasyonOnizlemeAPI(sahne: "anim-ocr").animasyonBolumOku(bolum: kimlik)
        let teslimYanit = await AnimasyonOnizlemeAPI(sahne: "anim-yukle").animasyonBolumOku(bolum: kimlik)
        let reddedilen = try #require(reddedilenYanit.veri)
        let teslim = try #require(teslimYanit.veri)
        #expect(reddedilen.ocrReddedildi && !reddedilen.youtubeTeslimiHazir)
        #expect(teslim.youtubeTeslimiHazir && teslim.medyaVar("instagram") && teslim.medyaVar("kapak"))
    }
}
