import Foundation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

struct BittiB4Testleri {
    private func kaynakKodu() throws -> String {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/BittiB4.swift")
        return try String(contentsOf: kaynak, encoding: .utf8)
    }

    @Test func b4BirincilDugmeDiyalogVeyaDogrudanAgIstegiKullanmaz() throws {
        let kod = try kaynakKodu()
        for yasak in ["keyboardShortcut", "confirmationDialog", "alert(", "ucretli_onay", "URLSession", ".dugme(.birincil"] {
            #expect(!kod.contains(yasak), "BittiB4 içinde bulundu: \(yasak)")
        }
        #expect(kod.contains("Tutar burada hesaplanmaz"))
    }

    @Test func yazmaIstekleriYalnizIlgiliOnayDugmesindenGider() throws {
        let kod = try kaynakKodu()
        try onayDugmesiniDogrula(kod, istek: "oturum.uret(kanca:", dugme: "Ücretli üret")
        try onayDugmesiniDogrula(kod, istek: "degistir(", dugme: "Evet, müziği değiştir")
    }

    @Test func siradakiKosularYalnizIptalEtDugmesindenIptalEdilir() throws {
        let kod = try kaynakKodu()
        let baslangic = try #require(kod.range(of: "struct B4DurdurmaNotu: View"))
        let bitis = try #require(kod.range(of: "\nstruct YayinPaketiAyrintilari: View"))
        let bolum = String(kod[baslangic.lowerBound..<bitis.lowerBound])
        try onayDugmesiniDogrula(bolum, istek: "oturum.durdur()", dugme: "İptal et")

        // Eylemin doğrudan düğmeye verilmesi de (`action: oturum.durdur`) çağrı sayılır.
        let kalip = try NSRegularExpression(pattern: #"\.\s*(?:iptal|durdur)\b|\b(?:iptal|durdur)\s*(?=\()"#)
        let cagrilar = kalip.matches(in: bolum, range: NSRange(bolum.startIndex..<bolum.endIndex, in: bolum))
        #expect(cagrilar.count == 1)
        for cagri in cagrilar {
            let aralik = try #require(Range(cagri.range, in: bolum))
            #expect(bolum[..<aralik.lowerBound].suffix(200).contains(#"Button("İptal et")"#))
        }
        for metin in ["Taslak önizleme", "Müzik değişimi", "Çekim yeniden üretme",
                      "Kanca varyantı (başlamamış ücretli seslendirme iptal edilir)", "Çalışan varyant durdurulmaz."] {
            #expect(bolum.contains(metin), "\(metin)")
        }
    }

    @Test func ucretOnayiKarakterSayisiniAdayVeGuncelKancaylaHesaplar() throws {
        let kod = try kaynakKodu()
        #expect(kod.contains("varyantKarakterSayisi(kanca: kanca, aday: aday, ucret: ucret)"))
        #expect(!kod.contains("ucret.karakter"))
        #expect(kod.contains(#"ucret.saglayici ?? "bilinmiyor""#))
        #expect(kod.contains(#"Seslendirilecek metin: \($0) karakter."#))
        #expect(kod.contains("Seslendirilecek karakter sayısı bilinmiyor."))
        #expect(kod.contains("Tutar burada hesaplanmaz; sağlayıcının fiyatına göre faturalanır."))
    }

    @Test func eskiVaryantOynatilamaz() throws {
        let kod = try kaynakKodu()
        let baslangic = try #require(kod.range(of: "private struct VaryantKarti: View"))
        let bitis = try #require(kod.range(of: "\nfunc varyantUcretOnayMetni("))
        let kart = String(kod[baslangic.lowerBound..<bitis.lowerBound])
        #expect(kart.contains(#"case "eski": Rozet(metin: "Eski", tur: .bilinmiyor)"#))
        #expect(kart.contains("Ana video değişti; bu varyant artık geçerli değil ve oynatılamaz."))

        let oynatmaDali = try #require(kart.range(
            of: #"(?ms)^([ \t]*)(?:\} else )?if varyant\.durum == "bitti" \{\s*Button\(oynaticiAcik \? "Kapat" : "Oynat"\).*?^\1\}"#,
            options: .regularExpression
        ))
        let oynatmaDisi = kart.replacingCharacters(in: oynatmaDali, with: "")
        #expect(!oynatmaDisi.contains(#""Oynat""#))
        #expect(!oynatmaDisi.contains("video.ac("))
    }

    @Test func backendOrnegiyleVaryantOnayi() throws {
        let ornek = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Ornekler/v3/varyantlar.json")
        let liste = try StudyoJSON.coz(VaryantListesi.self, Data(contentsOf: ornek))
        let aday = try #require(liste.adaylar.first)
        #expect(liste.ucret.govdeKarakter == 603)
        #expect(varyantKarakterSayisi(kanca: aday.kanca, aday: aday, ucret: liste.ucret) == 612)
        #expect(varyantKarakterSayisi(kanca: "Yeni kanca.", aday: aday, ucret: liste.ucret) == 615)
        let ekUcretMetni = "Her yeni varyant yeniden seslendirilir ve ayrıca ücretlendirilir; aynı kanca metni de yeniden ücretlidir."
        #expect(varyantUcretOnayMetni(kanca: aday.kanca, aday: aday, ucret: liste.ucret)
            == "Sağlayıcı: cartesia. Seslendirilecek metin: 612 karakter. Tutar burada hesaplanmaz; sağlayıcının fiyatına göre faturalanır. \(ekUcretMetni)")
        #expect(varyantUcretOnayMetni(kanca: "Yeni kanca.", aday: aday, ucret: liste.ucret)
            == "Sağlayıcı: cartesia. Seslendirilecek metin: 615 karakter. Tutar burada hesaplanmaz; sağlayıcının fiyatına göre faturalanır. \(ekUcretMetni)")
    }

    private func onayDugmesiniDogrula(_ kod: String, istek: String, dugme: String) throws {
        // Düğmenin eylemi, açıldığı girintideki ilk kapanış ayracına kadar sürer.
        let baslik = NSRegularExpression.escapedPattern(for: dugme)
        let kalip = #"(?ms)^([ \t]*)Button\(""# + baslik + #""\) \{.*?^\1\}"#
        let eylem = try #require(kod.range(of: kalip, options: .regularExpression))
        let dugmeDisi = kod.replacingCharacters(in: eylem, with: "")
        #expect(!dugmeDisi.contains(istek))
        let icerik = kod[eylem]
        #expect(String(icerik).components(separatedBy: istek).count == 2)
        let cagri = try #require(icerik.range(of: istek))
        let onceki = icerik[..<cagri.lowerBound].suffix(200)
        #expect(onceki.contains("\"\(dugme)\""))
    }
}
