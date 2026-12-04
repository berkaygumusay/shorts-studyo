import Foundation
import Testing

/// Kaynak taraması: ajan metni markdown/yerelleştirme anahtarı olarak yorumlanmaz; kalıcı depo yalnız ayar hattında.
@Suite struct KaynakTestleri {
    static let kaynaklar = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("Sources")

    static func dosyalar() throws -> [(ad: String, metin: String, yol: String)] {
        let sayac = try #require(FileManager.default.enumerator(at: kaynaklar, includingPropertiesForKeys: nil))
        var cikti: [(String, String, String)] = []
        for case let url as URL in sayac where url.pathExtension == "swift" {
            let yol = String(url.path.dropFirst(kaynaklar.path.count + 1))
            cikti.append((url.lastPathComponent, try String(contentsOf: url, encoding: .utf8), yol))
        }
        return cikti
    }

    /// Satır yorumları atılmış kod (tam satır `//` ve satır sonu ` // …`; tırnak içinde `//` taşıyan satıra dokunulmaz).
    static func kod(_ metin: String) -> String {
        metin.split(separator: "\n", omittingEmptySubsequences: false).compactMap { satir -> String? in
            if satir.drop(while: { $0 == " " }).hasPrefix("//") { return nil }
            if !satir.contains("\"//"), let r = satir.range(of: " //") { return String(satir[..<r.lowerBound]) }
            return String(satir)
        }.joined(separator: "\n")
    }

    // Kalıcı depo kuralı. Adlar dosya adıdır.
    /// `UserDefaults` türü yalnız ayar hattında anılır (bir model parametresi ve açılış kuruculari dahil).
    static let userDefaultsDosyalari: Set<String> = ["StudyoAyarlari.swift", "Kabuk.swift"]
    /// `.standard` kısayolu (örn. `StudyoAyarlari.oku(.standard)`) yalnız uygulama açılışında.
    static let standardDosyalari: Set<String> = ["AcilisModeli.swift"]
    /// Yazma (`set`/`setValue(forKey:)`/`removeObject`/`register(defaults:)`) yalnız burada, izinli anahtarlarla.
    static let yazanDosya = "StudyoAyarlari.swift"
    static let izinliAnahtarlar: Set<String> = ["port", "kenarSabit", "seciliKanal"]
    static let anahtarZinciriDosyasi = "StudyoCekirdek/AnahtarZinciriDeposu.swift"

    /// Ayar hattı kuralının ihlalleri (boş = temiz).
    static func depoIhlalleri(ad: String, metin: String, yol: String? = nil) -> [String] {
        let kod = Self.kod(metin)
        var ihlal: [String] = []
        for yasak in ["@AppStorage", "@SceneStorage", "CFPreferences"] where kod.contains(yasak) { ihlal.append("yasak: \(yasak)") }
        if yol != anahtarZinciriDosyasi {
            for yasak in ["SecItem", "SecKeychain", "SecAccess", "SecACL", "SecTrustedApplication"] where kod.contains(yasak) {
                ihlal.append("yasak: \(yasak)")
            }
        }
        if kod.contains("UserDefaults"), !Self.userDefaultsDosyalari.contains(ad) { ihlal.append("UserDefaults ayar hattı dışında") }
        if !Self.eslesmeler(#"(?<![A-Za-z0-9_])(\.standard)\b"#, kod).isEmpty, !Self.standardDosyalari.contains(ad) { ihlal.append(".standard ayar hattı dışında") }
        if ad != Self.yazanDosya {
            for desen in [#"(\.set)\("#, #"(\.setValue)\([^)]*forKey"#, #"(removeObject)\("#, #"(\.register)\(defaults"#] where !Self.eslesmeler(desen, kod).isEmpty {
                ihlal.append("varsayılanlara yazma: \(desen)")
            }
        }
        return ihlal
    }

    @Test func kaynakta_markdown_yorumu_yok() throws {
        let d = try Self.dosyalar()
        #expect(d.count > 10)
        for (ad, metin, _) in d {
            #expect(!metin.contains("AttributedString(markdown"), "\(ad): markdown yorumu")
            #expect(!metin.contains("LocalizedStringKey("), "\(ad): LocalizedStringKey")
        }
    }

    @Test func kanalKimligiVeDepoKurulumuKaynagaGomulmez() throws {
        for (ad, metin, _) in try Self.dosyalar() {
            for yasak in ["Easter Egg Lab", "Before It Drops", "Plak Arkası", "@eastereggLab", "@easteregg_lab", "@plak.arkasi"] {
                #expect(metin.range(of: yasak, options: .caseInsensitive) == nil, "\(ad): \(yasak)")
            }
            #expect(!metin.contains("UserDefaults("), "\(ad): doğrudan ayar deposu")
        }
    }

    @Test func kitaplikta_rastgele_dalga_uretilmez() throws {
        let kaynaklar = try Self.dosyalar().filter { $0.ad.contains("Kitaplik") || $0.ad.hasPrefix("Muzik") }
        #expect(kaynaklar.contains { $0.ad == "MuzikDalgaYukleyici.swift" })
        for kaynak in kaynaklar {
            #expect(Self.kod(kaynak.metin).range(of: #"\.\s*random\s*\("#, options: .regularExpression) == nil, "\(kaynak.ad)")
        }
    }

    @Test func kalici_depo_yalniz_ayar_hattinda() throws {
        let d = try Self.dosyalar()
        for (ad, metin, yol) in d {
            let ihlaller = Self.depoIhlalleri(ad: ad, metin: metin, yol: yol)
            #expect(ihlaller.isEmpty, "\(yol): \(ihlaller)")
        }
        // Hat gerçekten var (tarayıcı boşa dönmüyor).
        #expect(d.contains { $0.ad == "StudyoAyarlari.swift" && Self.kod($0.metin).contains("UserDefaults") })
        // Bu dosya yalnız yorumunda UserDefaults'tan söz eder; kod taramasında görünmemelidir.
        let taslak = try #require(d.first { $0.ad == "TaslakDeposu.swift" })
        #expect(!Self.kod(taslak.metin).contains("UserDefaults"))
    }

    @Test func ayar_yazimi_yalniz_izinli_anahtarlarla() throws {
        let metin = try #require(try Self.dosyalar().first { $0.ad == Self.yazanDosya }?.metin)
        let kod = Self.kod(metin)
        let yazilan = Set(Self.eslesmeler(#"(?:\.set\(|removeObject\(forKey:)[^\n]*?Anahtar\.(\w+)"#, kod))
        #expect(yazilan == Self.izinliAnahtarlar)
        let tanimlar = Set(Self.eslesmeler(#"static let (\w+) = "studyo\.\w+""#, kod))
        #expect(tanimlar == Self.izinliAnahtarlar)
        // Her yazma/silme çağrısı `Anahtar.` sabitiyle yapılır (düz yazı anahtarı üçüncü anahtar sayılmaz, kaçamaz).
        let cagrilar = Self.eslesmeler(#"(?:\.set\(|removeObject\()([^()\n]*)\)"#, kod)
        #expect(cagrilar.count == Self.eslesmeler(#"(\.set\(|removeObject\()"#, kod).count, "çağrı biçimi tanınmadı")
        #expect(cagrilar.count >= 3)
        for c in cagrilar { #expect(c.contains("forKey: Anahtar."), "düz anahtarla yazma: \(c)") }
    }

    @Test func ana_pencere_depo_kullanmaz_ve_kenar_kisayolu_menude() throws {
        let dosyalar = try Self.dosyalar()
        let pencere = try #require(dosyalar.first { $0.ad == "AnaPencere.swift" })
        let uygulama = try #require(dosyalar.first { $0.ad == "ShortsStudyoUygulamasi.swift" })
        #expect(!pencere.metin.contains("UserDefaults"))
        #expect(Self.kod(uygulama.metin).contains(#""s", modifiers: [.command, .control]"#))
    }

    /// Önceki videolar çekirdeği yalnız okur: yazan API çağrısı, istek kapısı (`TekIstek`) ya da POST yolu içermez.
    @Test func onceki_videolar_cekirdegi_yazan_cagri_icermez() throws {
        let d = try Self.dosyalar()
        let paket = try #require(d.first { $0.ad == "PaketModeli.swift" })
        let kod = Self.kod(paket.metin)
        for yasak in ["TekIstek", ".durdur(ad", ".surdur(", "metinOnayla", "metinDuzelt", "konuSec", "kesifBaslat", "oyunSec", "turSec", "kesifIptal",
                      "ajanModelleriKaydet", "isOku(", "onayla", "POST", "URLSession", "UserDefaults"] {
            #expect(!kod.contains(yasak), "PaketModeli.swift: \(yasak)")
        }
    }

    @Test func silme_yazmalari_yalniz_istemci_oturum_ve_onizlemede() throws {
        let dosyalar = try Self.dosyalar()
        let izinli: Set<String> = ["Istemci.swift", "SilmeOturumu.swift", "Onizleme.swift"]
        let desen = #"\b(isSil|paketSil)\s*\("#
        let yazanlar = Set(dosyalar.filter { !Self.eslesmeler(desen, Self.kod($0.metin)).isEmpty }.map(\.ad))
        #expect(yazanlar == izinli)

        let palet = try #require(dosyalar.first { $0.ad == "KomutPaleti.swift" })
        let kod = Self.kod(palet.metin)
        #expect(!kod.contains("silmeyiAc") && !kod.contains("isSil") && !kod.contains("paketSil"))
    }

    @Test func cekim_yeniden_uretimi_yalniz_form_dugmesinden_baslar() throws {
        let dosyalar = try Self.dosyalar()
        let desen = #"\.\s*uret\s*\(\s*(sira)\s*:"#
        let yazanlar = dosyalar.filter { !Self.eslesmeler(desen, Self.kod($0.metin)).isEmpty }
        #expect(yazanlar.map(\.ad) == ["BittiB4.swift"])
        let b4 = try #require(yazanlar.first).metin
        let bas = try #require(b4.range(of: "struct CekimYenidenFormu: View"))
        let son = try #require(b4.range(of: "private struct B4DegisimSeridi: View"))
        let form = String(b4[bas.lowerBound..<son.lowerBound])
        let dugme = try #require(form.range(
            of: #"(?ms)^([ \t]*)Button\("Yeniden üret"\) \{.*?^\1\}"#,
            options: .regularExpression
        ))
        #expect(Self.eslesmeler(desen, b4).count == 1)
        #expect(Self.eslesmeler(desen, String(form[dugme])).count == 1)
        #expect(!form.localizedCaseInsensitiveContains("ucretli"))
        #expect(!form.localizedCaseInsensitiveContains("ücretli"))
        #expect(form.contains("varyantEskimeUyarisi("))
    }

    @Test func tarayici_zararli_ornekleri_yakalar() {
        let kotu: [(String, String)] = [
            ("X.swift", "@AppStorage(\"a\") var a = 1"),
            ("X.swift", "@SceneStorage(\"a\") var a = 1"),
            ("X.swift", "SecItemAdd(q, nil)"),
            ("X.swift", "CFPreferencesSetAppValue(k, v, id)"),
            ("X.swift", "let d = UserDefaults.standard"),
            ("X.swift", "UserDefaults(suiteName: x)!.set(1, forKey: \"k\")"),
            ("X.swift", "ayarlar.set(token, forKey: \"t\")"),
            ("AcilisModeli.swift", "d.setValue(1, forKey: \"k\")"),
            ("AcilisModeli.swift", "d.removeObject(forKey: \"k\")"),
            ("X.swift", "StudyoAyarlari.oku(.standard)"),
            ("Kabuk.swift", "let d: UserDefaults = .standard"),
            ("Kabuk.swift", "d.register(defaults: [:])"),
            ("Kabuk.swift", "d.set(1, forKey: \"k\") // yorum"),
        ]
        for (ad, metin) in kotu { #expect(!Self.depoIhlalleri(ad: ad, metin: metin).isEmpty, "\(ad): \(metin)") }
        let temiz: [(String, String)] = [
            ("X.swift", "// UserDefaults.standard.set(1, forKey: \"k\")"),
            ("X.swift", "FileHandle.standardError.write(Data())"),
            ("X.swift", "r.setValue(\"1\", forHTTPHeaderField: \"X-Arayuz\")"),
            ("Kabuk.swift", "let defaults: UserDefaults"),
            ("AcilisModeli.swift", "StudyoAyarlari.oku(.standard)"),
            ("StudyoAyarlari.swift", "d.set(port, forKey: Anahtar.port)"),
        ]
        for (ad, metin) in temiz { #expect(Self.depoIhlalleri(ad: ad, metin: metin).isEmpty, "\(ad): \(metin)") }
    }

    @Test func anahtar_zinciri_istisnasi_tam_yol_ile_sinirli() throws {
        let depo = try #require(try Self.dosyalar().first { $0.yol == Self.anahtarZinciriDosyasi })
        #expect(Self.kod(depo.metin).contains("SecItemAdd"))
        let ornek = "SecItemAdd(sorgu, nil)"
        #expect(Self.depoIhlalleri(ad: depo.ad, metin: ornek, yol: depo.yol).isEmpty)
        #expect(!Self.depoIhlalleri(ad: depo.ad, metin: ornek).isEmpty)
        #expect(!Self.depoIhlalleri(ad: depo.ad, metin: ornek, yol: "ShortsStudyo/\(depo.ad)").isEmpty)
        #expect(!Self.depoIhlalleri(ad: "Baska.swift", metin: ornek, yol: "StudyoCekirdek/Baska.swift").isEmpty)
        for cagri in ["SecKeychainOpen(yol, &zincir)", "SecAccessCreate(ad, liste, &erisim)",
                      "SecACLCopyContents(acl, &liste, &ad, &secici)",
                      "SecTrustedApplicationCreateFromPath(nil, &uygulama)"] {
            #expect(!Self.depoIhlalleri(ad: "Baska.swift", metin: cagri, yol: "StudyoCekirdek/Baska.swift").isEmpty)
        }
    }

    static func eslesmeler(_ desen: String, _ metin: String) -> [String] {
        guard let re = try? NSRegularExpression(pattern: desen) else { return [] }
        let ns = metin as NSString
        return re.matches(in: metin, range: NSRange(location: 0, length: ns.length)).compactMap {
            $0.numberOfRanges > 1 ? ns.substring(with: $0.range(at: 1)) : nil
        }
    }
}
