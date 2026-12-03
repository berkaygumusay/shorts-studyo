import Foundation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

struct PAArayuzTestleri {
    @Test func kunyeYayinSirasiniUcHaneIleGosterir() {
        #expect(PAKunyesi.numara(4) == "No. 004")
        #expect(PAKunyesi.numara(29) == "No. 029")
        #expect(PAKunyesi.numara(120) == "No. 120")
        #expect(PAKunyesi.numara(nil) == "No. —")
    }

    @Test func asamaSeridiSozlesmeSirasinda() {
        #expect(PAAsamasi.allCases.map(\.rawValue) == [
            "sarki", "vurus", "arastirma", "stil", "sahne", "metin", "dogrulama", "ucret",
            "ses", "zamanlama", "kunye", "yapim", "kontroller", "seslendir", "paket",
        ])
    }

    @Test(arguments: [11, 15])
    func asamaSeridiSatirlariSirayiKorur(adimSayisi: Int) {
        let satirlar = AsamaSeridi.satirAraliklari(adimSayisi: adimSayisi)
        let beklenen = adimSayisi == 15 ? [0..<8, 8..<15] : [0..<11]
        #expect(satirlar == beklenen)
        #expect(satirlar.flatMap { $0 } == Array(0..<adimSayisi))
    }

    @Test(arguments: ["pa-ana", "pa-ana-dosyali", "pa-vurus", "pa-vurus-gecici", "pa-arastirma", "pa-stil",
                      "pa-metin", "pa-kontroller", "pa-paket", "pa-eski", "pa-kunye", "pa-oneri", "pa-gecici-vurus"])
    func senaryolarKayitliVeGercekModellerleCozulur(ad: String) throws {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
        let sahne = try #require(PAOnizlemesi.Sahne(rawValue: ad))
        let liste = try #require(PAOnizlemeFiksturu.liste(sahne: sahne).veri)
        #expect(!liste.bolumler.isEmpty)
        guard let kimlik = sahne.ilkBolum else { return }
        let bolum = try #require(PAOnizlemeFiksturu.bolum(kimlik, sahne: sahne).veri)
        #expect(bolum.asama == sahne.asama.rawValue)
        switch sahne {
        case .eski: #expect(bolum.eski && !bolum.medyaVar("onizleme"))
        case .paket: #expect(bolum.paketHazir && bolum.teslimMedyasiVar("final"))
        case .kunye: #expect(bolum.kunye.yayinNo == nil && (1...999).contains(bolum.kunye.onerilen))
        case .oneri: #expect(bolum.cumleler.contains { $0.oneriUygulanabilir })
        case .gecici, .geciciVurus: #expect(bolum.vurus?.gecici == true && bolum.sarki?.dosya == nil)
        case .vurus: #expect(bolum.vurus?.tempo == "degisken" && bolum.vurus?.bpm == nil)
        case .metin: #expect(bolum.cumleler.contains { !$0.sigiyor } && !bolum.metinOnaylanabilir)
        default: break
        }
    }

    @Test func kaynaklarYerelMedyayiTeslimdenAyirir() throws {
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
            for yasak in ["Hotel California", "Bohemian Rhapsody", "Stairway to Heaven", "Eagles", "Queen", "Led Zeppelin",
                          "URLSession", "YouTube", "/yukle", "bolumYukle", "ShareLink", "NSPasteboard", "AnimasyonPaketMetni"] {
                #expect(metin.range(of: yasak, options: .caseInsensitive) == nil)
            }
        }
        #expect(bulunan > 0)
        let oturum = try oku("StudyoCekirdek/PAOturumlari.swift")
        for yasak in ["/yukle", "bolumYukle", "bolumYuklemeDurumu", "animasyonMuzikSec"] {
            #expect(!oturum.contains(yasak))
        }
        let istemci = try oku("StudyoCekirdek/Istemci.swift")
        let paUclari = try #require(istemci.components(separatedBy: "public protocol PAAPI:").last)
        #expect(!paUclari.contains("/yukle"))
        let paket = try oku("ShortsStudyo/Ekranlar/PAPaketEkrani.swift")
        #expect(paket.contains("Instagram paylaşımını sen yaparsın."))
        #expect(paket.contains(#"bolum.yerelMi("onizleme")"#))
        for anahtar in ["final", "kapak", "contact"] {
            #expect(paket.contains("bolum.teslimMedyasiVar(\"\(anahtar)\")"))
        }
        #expect(paket.contains(#"yerel: anahtar == "onizleme""#))
        let oynatici = try oku("ShortsStudyo/Ekranlar/VideoOynatici.swift")
        #expect(oynatici.contains("v.showsSharingServiceButton = false"))
        #expect(oynatici.contains("v.allowsVideoFrameAnalysis = false"))
        let ana = try oku("ShortsStudyo/Ekranlar/PAAnaEkrani.swift")
        #expect(ana.contains("Ses dosyası yalnız bu bilgisayarda vuruş haritası ve şarkılı önizleme için kullanılır"))
        #expect(!ana.contains("AVURLAsset"))
        #expect(ana.contains(#"["mp3", "m4a", "aac", "wav", "flac"]"#))
    }
}
