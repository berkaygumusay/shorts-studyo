import Foundation
import Testing

struct KenarMenusuEkraniTestleri {
    @Test func silmeYalnizKaliciSilDugmesindenBaslar() throws {
        let kod = try kaynakKodu("SilmeOnaySayfasi.swift")
        #expect(kod.components(separatedBy: "\"Kalıcı olarak sil\"").count == 2)
        #expect(kod.components(separatedBy: ".sil()").count == 2)
        #expect(kod.range(
            of: #"Button\("Kalıcı olarak sil"\)\s*\{\s*oturum\.sil\(\)\s*\}"#,
            options: .regularExpression
        ) != nil)
        #expect(kod.contains("keyboardShortcut(.cancelAction)"))
        for yasak in ["keyboardShortcut(.defaultAction)", "onSubmit", "confirmationDialog", ".alert(",
                      ".sheet(", "NSAlert", "FileManager", "removeItem"] {
            #expect(!kod.contains(yasak), "\(yasak)")
        }
    }

    @Test func komutPaletindeSilmeVeAdlandirmaYok() throws {
        let kod = try kaynakKodu("KomutPaleti.swift")
        for yasak in ["silmeyiAc", "baslikDuzenlemeyiAc", "isSil", "paketSil"] {
            #expect(!kod.contains(yasak), "\(yasak)")
        }
    }

    @Test func baslikEnterIleKaydedilirEscIleKapatilir() throws {
        let kod = try kaynakKodu("BaslikDuzenlemeSatiri.swift")
        #expect(kod.range(of: #"\.onSubmit\s*\{\s*oturum\.kaydet\("#, options: .regularExpression) != nil)
        #expect(kod.contains("onExitCommand"))
    }

    @Test func baslikOdakKaybindaKaydedilmez() throws {
        let kod = try kaynakKodu("BaslikDuzenlemeSatiri.swift")
        #expect(kod.components(separatedBy: "kaydet(").count == 2)
        #expect(kod.range(of: #"\.onSubmit\s*\{\s*oturum\.kaydet\("#, options: .regularExpression) != nil)
    }

    @Test func kenarMenusuSilmeOgesiniIkiMenuyeOrtakVerir() throws {
        let kod = try kaynakKodu("KenarListe.swift")
        #expect(kod.contains("kenarMenusu("))
        #expect(kod.contains(".contextMenu"))
        #expect(kod.components(separatedBy: "silmeyiAc(").count == 2)
        #expect(kod.range(
            of: #"Button\(role: \.destructive\)\s*\{\s*model\.silmeyiAc\("#,
            options: .regularExpression
        ) != nil)
    }

    @Test func kenarSiralamaEylemleriGorunenSatirlarinSirasiniAlir() throws {
        let kod = try kaynakKodu("KenarListe.swift")
        let menu = try kaynakKodu("KuyrukSiralama.swift")
        #expect(kod.contains(#"let gorunenEtiketler = sirada.kayitlar.compactMap"#))
        #expect(kod.contains("gorunenEtiketler: gorunenEtiketler"))
        #expect(menu.components(separatedBy: "gorunenEtiketler: gorunenEtiketler").count == 3)
    }

    @Test func yeniGorunumlerDuzMetinKullanir() throws {
        for dosya in ["BaslikDuzenlemeSatiri.swift", "SilmeOnaySayfasi.swift"] {
            let kod = try kaynakKodu(dosya)
            for yasak in ["LocalizedStringKey(", "Text(\"", "UserDefaults"] {
                #expect(!kod.contains(yasak), "\(dosya): \(yasak)")
            }
        }
    }

    private func kaynakKodu(_ dosya: String) throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Kabuk/\(dosya)")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }
}
