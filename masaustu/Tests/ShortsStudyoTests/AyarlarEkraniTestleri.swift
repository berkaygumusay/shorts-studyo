import Foundation
import Testing

struct AyarlarEkraniTestleri {
    @Test func bakimTemizligiYalnizSatirIciOnaydanSunucuyaGider() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/AyarlarEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("confirmationDialog"))
        #expect(!kod.contains("alert("))
        #expect(!kod.contains("removeItem"))
        #expect(!kod.contains("FileManager"))
        #expect(!kod.contains("FileManager.default.remove"))
        #expect(!kod.contains("POST"))
        #expect(!kod.contains("keyboardShortcut"))
        #expect(kod.contains("bakimOturumu()"))
        #expect(kod.components(separatedBy: "Kalıcı olarak sil").count == 2)
        #expect(kod.components(separatedBy: "temizle(").count == 2)
        #expect(kod.range(of: #"Button\("Kalıcı olarak sil"\)\s*\{[^}]*oturum\.temizle\("#,
                          options: .regularExpression) != nil)
    }

    @Test func bakimTemizligiOnaydaListelenenBitmisIsleriGonderir() throws {
        let kaynaklar = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources")
        let ekran = try String(contentsOf: kaynaklar.appendingPathComponent("ShortsStudyo/Ekranlar/AyarlarEkrani.swift"),
                               encoding: .utf8)
        #expect(ekran.contains(#"let bitmisIsler = isler.filter { $0.durum == "bitti" }"#))
        #expect(ekran.contains(#"ForEach(bitmisIsler, id: \.ad)"#))
        #expect(ekran.contains(#"oturum.temizle(anahtarlar: [anahtar], isler: bitmisIsler.map(\.ad))"#))
        #expect(ekran.contains(".disabled(oturum.bekliyor || bitmisIsler.isEmpty)"))
        #expect(ekran.contains("Süren ya da sırada koşusu olan işler atlanır."))

        let oturum = try String(contentsOf: kaynaklar.appendingPathComponent("StudyoCekirdek/BakimOturumu.swift"),
                                encoding: .utf8)
        let temizle = try #require(oturum.range(
            of: #"(?ms)^    public func temizle\(anahtarlar: \[String\], isler: \[String\]\) \{.*?^    \}"#,
            options: .regularExpression))
        #expect(oturum[temizle].contains("api.bakimTemizle(anahtarlar: anahtarlar, isler: isler)"))
    }

    @Test func ayarlarYaziOlcegiVeKaydirmaCubuguTercihi() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/AyarlarEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("Tema.Yazi.canliAd"))
        #expect(!kod.contains("Tema.Yazi.baslik2"))
        #expect(kod.contains("preferredScrollerStyle"))
    }

    @Test func ayarlar_sekmeleri_bellekte_port_yalniz_gelismis_bolumunde() throws {
        let kaynaklar = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
        let ekran = try String(contentsOf: kaynaklar.appendingPathComponent("Ekranlar/AyarlarEkrani.swift"),
                               encoding: .utf8)
        for dosya in ["Ekranlar/AyarlarEkrani.swift", "Ekranlar/AjanModelleriBolumu.swift", "ShortsStudyoUygulamasi.swift"] {
            let kod = try String(contentsOf: kaynaklar.appendingPathComponent(dosya), encoding: .utf8)
            for yasak in ["UserDefaults", "@AppStorage", "@SceneStorage"] {
                #expect(!kod.contains(yasak), "\(dosya): \(yasak)")
            }
        }
        #expect(ekran.contains("TabView(selection:"))
        #expect(ekran.contains("@FocusState"))
        #expect(ekran.components(separatedBy: "TextField(").count == 2)
        let gelismis = try #require(ekran.range(of: #"(?ms)^    private var gelismis: some View \{.*?^    \}"#,
                                                options: .regularExpression))
        #expect(ekran[gelismis].contains(#"DisclosureGroup(isExpanded: $gelismisAcik)"#))
        #expect(ekran[gelismis].contains(#""Gelişmiş""#))
        #expect(ekran[gelismis].contains(#"TextField("", text: $ayarlar.port)"#))
        #expect(ekran[gelismis].contains("AyarlarModeli.NOT"))
    }
}
