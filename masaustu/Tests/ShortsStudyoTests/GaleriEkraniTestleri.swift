import Foundation
import StudyoCekirdek
import Testing
@testable import ShortsStudyo

struct GaleriEkraniTestleri {
    private func kaynak(_ yol: String) throws -> String {
        let dosya = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/\(yol)")
        return try String(contentsOf: dosya, encoding: .utf8)
    }

    @Test func galeriYuklemePaylasmaVeyaKendiSilmeDugmesiniSunmaz() throws {
        let kod = try kaynak("Ekranlar/GaleriEkrani.swift")

        let yasaklar = ["keyboardShortcut", "Yükle", "Paylaş", "Sil", "upload", "NSWorkspace.shared.open", "URLSession"]
        for yasak in yasaklar {
            #expect(!kod.contains(yasak), "\(yasak)")
        }
        #expect(kod.components(separatedBy: ".dugme(.birincil").count <= 2)
        #expect(kod.contains("video.kapat()"))
    }

    @Test func galeriSilmeEylemiOrtakOnaySayfasiniAcar() throws {
        let galeri = try kaynak("Ekranlar/GaleriEkrani.swift")
        let afis = try kaynak("Ekranlar/AnaSayfaSatirlari.swift")
        let kenar = try kaynak("Kabuk/KenarListe.swift")
        let ortakMenu = try #require(afis.range(of: "struct VideoAfisMenuOgeleri"))
        #expect(galeri.contains("VideoAfisMenuOgeleri("))
        #expect(afis[ortakMenu.lowerBound...].contains("kenarMenuOgeleri("))
        #expect(kenar.contains("silmeDugmesi(menu, model: model"))
        #expect(kenar.contains("Button(role: .destructive) { model.silmeyiAc(menu.hedef) }"))
        for kod in [galeri, afis, kenar] {
            #expect(kod.range(of: #"\b(isSil|paketSil)\s*\("#, options: .regularExpression) == nil)
        }
    }

    @Test func hoverOnizlemeSessizDonguIster() throws {
        let galeri = try kaynak("Ekranlar/GaleriEkrani.swift")
        let oynatici = try kaynak("Ekranlar/VideoOynatici.swift")
        #expect(galeri.range(of: #"\.ac\([^\n]+sessizDongu:\s*true\)"#, options: .regularExpression) != nil)
        #expect(oynatici.range(of: #"if sessizDongu\s*\{\s*p\.isMuted = true\s+p\.play\(\)"#, options: .regularExpression) != nil)
    }

    @Test func fareCikincaKlavyeOdagiOnizlemeyiSaklarVeyaGeriGetirir() throws {
        let kod = try kaynak("Ekranlar/GaleriEkrani.swift")
        let baslangic = try #require(kod.range(of: "private func hoverDegisti"))
        let bitis = try #require(kod.range(of: "private func onizlemeyiIste"))
        let hover = kod[baslangic.lowerBound..<bitis.lowerBound]
        #expect(hover.contains("guard fareRotasi == rota"))
        #expect(hover.contains("if onizlemeEtkin, let odak = afisOdagi"))
        #expect(hover.contains("afisIstegi?.rota != odak || afisIstegi?.klavye != true"))
        #expect(hover.contains("AfisIstegi(rota: odak, klavye: true)"))
    }

    @Test func galeriHoverSenaryosuAyniKayitlariKullanir() {
        #expect(Onizleme.ekranlar.contains("galeri-hover"))
        #expect(Onizleme.ayristir(["galeri-hover", "a.png", "--hal", "hover"])?.hal == .hover)
        let durum = OnizlemeVerileri.anaDurum(senaryo: "galeri")
        let paketler = OnizlemeVerileri.anaPaketler(senaryo: "galeri")
        #expect(durum?.isler.isEmpty == false)
        #expect(paketler?.paketler.isEmpty == false)
        #expect(OnizlemeVerileri.anaDurum(senaryo: "galeri-hover") == durum)
        #expect(OnizlemeVerileri.anaPaketler(senaryo: "galeri-hover") == paketler)
    }
}
