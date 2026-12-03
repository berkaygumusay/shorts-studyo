import Foundation
import Testing
@testable import ShortsStudyo

struct PAArayuzTestleri {
    @Test func okumaButcesiBoslukVeNoktalamaDahilSiniriKabulEder() {
        let metin = "Örnek cümle."
        #expect(PAMetinKurali.okumaSuresi(metin) == 2)
        #expect(PAMetinKurali.okumaButcesineSigar(metin, sure: 2))
        #expect(!PAMetinKurali.okumaButcesineSigar(metin, sure: 1.99))
    }

    @Test func onAltiKelimeDahilVeBosluklarSayilmaz() {
        let onAlti = Array(repeating: "örnek", count: 16).joined(separator: " \t ")
        #expect(PAMetinKurali.kelimeSayisi("\n" + onAlti + " ") == 16)
        #expect(PAMetinKurali.kelimeSinirinaSigar(onAlti))
        #expect(!PAMetinKurali.kelimeSinirinaSigar(onAlti + "\nkelime"))
    }

    @Test func kunyeYayinSirasiniUcHaneIleGosterir() {
        #expect(PAYayinKunye(sira: 4).metin(seri: "PLAK ARKASI") == "PLAK ARKASI · No. 004")
        #expect(PAYayinKunye(sira: 29).numara == "029")
        #expect(PAYayinKunye(sira: 120).numara == "120")
        #expect(PAYayinKunye(sira: 1000).numara == "1000")
    }

    @Test func degiskenTempoSabitSayiGostermez() {
        #expect(PATempo.degisken.gosterim == "değişken")
        #expect(PATempo.sabit(73.5).gosterim == "73,5 BPM")
        #expect(PATempo.sabit(74).gosterim == "74 BPM")
    }

    @Test(arguments: ["pa-ana", "pa-ana-dosyali", "pa-vurus", "pa-vurus-gecici", "pa-arastirma",
                      "pa-stil", "pa-metin", "pa-kontroller", "pa-paket"])
    func senaryolarKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }

    @Test func kaynaklarYalnizYerelOnizlemeIcerir() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources")
        func oku(_ yol: String) throws -> String {
            try String(contentsOf: kaynak.appendingPathComponent(yol), encoding: .utf8)
        }
        let uygulama = kaynak.appendingPathComponent("ShortsStudyo")
        let dosyalar = try #require(FileManager.default.enumerator(at: uygulama, includingPropertiesForKeys: nil))
        var bulunan = 0
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" && dosya.lastPathComponent.hasPrefix("PA") {
            bulunan += 1
            let metin = try String(contentsOf: dosya, encoding: .utf8)
            for ad in ["Hotel California", "Bohemian Rhapsody", "Stairway to Heaven", "Eagles", "Queen", "Led Zeppelin"] {
                #expect(metin.range(of: ad, options: .caseInsensitive) == nil)
            }
            for yasak in ["StudyoAPI", "URLSession", "http://", "https://", "YouTube"] {
                #expect(metin.range(of: yasak, options: .caseInsensitive) == nil)
            }
        }
        #expect(bulunan > 0)
        let istemci = try oku("StudyoCekirdek/Istemci.swift")
        for yasak in ["plak-arkasi", "/sarki", "sarki_adi", "vurus", "reels"] {
            #expect(istemci.range(of: yasak, options: .caseInsensitive) == nil)
        }
        let paket = try oku("ShortsStudyo/Ekranlar/PAPaketEkrani.swift")
        #expect(paket.contains("Instagram paylaşımını sen yaparsın"))
        let ana = try oku("ShortsStudyo/Ekranlar/PAAnaEkrani.swift")
        #expect(ana.contains("Ses dosyası yalnız bu bilgisayarda vuruş haritası ve şarkılı önizleme için kullanılır; hiçbir yere yüklenmez. Instagram'daki kayıtla aynı sürüm olmalı. Korsan ya da dönüştürücü sitelerden indirilmiş dosya kullanma."))
        #expect(ana.contains("allowedContentTypes: [.audio]"))
    }
}
