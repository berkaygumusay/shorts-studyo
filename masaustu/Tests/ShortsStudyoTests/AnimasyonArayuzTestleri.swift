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
                      "animasyon-oner-suruyor", "animasyon-oner-hazir", "animasyon-oner-arka",
                      "anim-metin-ucretsiz", "anim-paket", "anim-eski-ocr",
                      "anim-yukle", "anim-surdur-ucretli"])
    func senaryolarKayitli(ad: String) {
        #expect(Onizleme.ekranlar.contains(ad))
        #expect(Onizleme.ayristir([ad, "a.png"])?.ad == ad)
    }

    @Test(arguments: [("animasyon-oner-suruyor", "calisiyor"), ("animasyon-oner-arka", "calisiyor"),
                      ("animasyon-oner-hazir", "hazir")])
    func oneriSahneleriSahteApiDurumunuOkur(ad: String, durum: String) async throws {
        let api = AnimasyonOnizlemeAPI(sahne: ad)
        let kayit = try #require(await api.animasyonOnerileri().veri)
        #expect(kayit.durum == durum && kayit.sinif == "ornek")
        #expect(durum == "hazir" ? !kayit.oneriler.isEmpty : kayit.baslatildiMs != nil)
    }

    @Test(arguments: ["anim-ocr", "anim-ocr-katman", "anim-ocr-uyari"])
    func eskiSahnelerKayitliDegil(ad: String) {
        #expect(!Onizleme.ekranlar.contains(ad))
    }

    @MainActor @Test func eskiPaketOnizlemesiAyniSeridiVeTeslimiGosterir() async throws {
        let kimlik = AnimasyonOnizlemeAPI.bolumKimligi
        let eskiYanit = await AnimasyonOnizlemeAPI(sahne: "anim-eski-ocr").animasyonBolumOku(bolum: kimlik)
        let yeniYanit = await AnimasyonOnizlemeAPI(sahne: "anim-paket").animasyonBolumOku(bolum: kimlik)
        let teslimYanit = await AnimasyonOnizlemeAPI(sahne: "anim-yukle").animasyonBolumOku(bolum: kimlik)
        let eski = try #require(eskiYanit.veri)
        let yeni = try #require(yeniYanit.veri)
        let teslim = try #require(teslimYanit.veri)
        #expect(eski == yeni)
        let serit = AnimasyonBolumEkrani.seritAsamalari(eski)
        #expect(serit.map(\.ad) == ["Araştırma", "Stil", "Sahne", "Metin", "Ücret", "Ses", "Zamanlama",
                                    "Müzik", "Yapım", "Karıştırma", "Paket"])
        #expect(serit.allSatisfy { $0.durum == .tamam })
        #expect(eski.paketHazir && eski.youtubeTeslimiHazir)
        #expect(teslim.youtubeTeslimiHazir && teslim.medyaVar("instagram") && teslim.medyaVar("kapak"))
    }

    @Test func bilinmeyenAsamalarGenelEtiketAlir() {
        #expect(AnimasyonAsamasi(rawValue: "ocr") == nil)
        #expect(AnimasyonAsamasi.gosterimAdi("ocr") == "Yapım sonrası adım")
        #expect(AnimasyonAsamasi.gosterimAdi("gelecek") == "Yapım sonrası adım")
        #expect(AnimasyonAsamasi.gosterimAdi("paket") == "Paket")
    }

    @Test func kaynaklardaYalnizEskiSunucuUyumuKalir() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources")
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynak, includingPropertiesForKeys: nil))
        var izinliSatirlar: [String: Set<String>] = [
            "StudyoCekirdek/AnimasyonModelleri.swift": [
                #"durum == "hata" && ["ses", "zamanlama", "muzik", "yapim", "ocr", "karistir", "paket"].contains(asama)"#,
            ],
            "ShortsStudyo/Onizleme/AnimasyonOnizlemesi.swift": [
                #"static let eskiSunucuSahnesi = "anim-eski-ocr""#,
                ##"return #"{"asama":"ocr","durum":"hata"},"# + kayit"##,
                #""ocr":{"durum":"ret","zaman":null,"kare_sayisi":1,"bulgular":["#,
            ],
        ]
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            let yol = String(dosya.path.dropFirst(kaynak.path.count + 1))
            let kod = try String(contentsOf: dosya, encoding: .utf8)
            for (sira, kaynakSatiri) in kod.split(separator: "\n", omittingEmptySubsequences: false).enumerated() {
                let satir = String(kaynakSatiri).trimmingCharacters(in: .whitespaces)
                guard !satir.hasPrefix("//"), satir.range(of: "ocr", options: .caseInsensitive) != nil else { continue }
                let izinli = izinliSatirlar[yol]?.remove(satir) != nil
                #expect(izinli, "\(yol):\(sira + 1) \(satir)")
            }
        }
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
