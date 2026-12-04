import Foundation
import Testing
@testable import StudyoCekirdek

private final class SahteEskiSirlar: EskiSirDeposu, @unchecked Sendable {
    let oku: (String, String?) throws(SirHatasi) -> Data
    let liste: () throws(SirHatasi) -> [String]

    init(liste: @escaping () throws(SirHatasi) -> [String] = { [] },
         oku: @escaping (String, String?) throws(SirHatasi) -> Data) {
        self.liste = liste
        self.oku = oku
    }

    func eskiOku(servis: String, hesap: String?) throws(SirHatasi) -> Data { try oku(servis, hesap) }
    func eskiYoutubeKanalHesaplari() throws(SirHatasi) -> [String] { try liste() }
}

private struct FarkliSirDeposu: SirDeposu {
    private let bellek = BellekSirDeposu()
    var baskaSurecEkledi = false

    func oku(servis: String, hesap: String) throws(SirHatasi) -> String {
        try bellek.oku(servis: servis, hesap: hesap)
    }
    func yaz(servis: String, hesap: String, deger: String) throws(SirHatasi) { Issue.record("Geçiş kayıt güncellemeye çalıştı") }
    func yoksaYaz(servis: String, hesap: String, deger: String) throws(SirHatasi) -> Bool {
        let eklendi = try bellek.yoksaYaz(servis: servis, hesap: hesap, deger: "farklı")
        return eklendi && !baskaSurecEkledi
    }
    func sil(servis: String, hesap: String) throws(SirHatasi) { Issue.record("Geçiş silmeye çalıştı") }
}

@Suite struct SirGecisiTestleri {
    private let ayar = SirGecisi.cartesiaAyari(nil)

    @Test func base64url_tablosu() {
        for (kod, sonuc) in [("YQ", "a"), ("YQ==", "a"), ("YWI", "ab"), ("YWI=", "ab"),
                              ("YWJj", "abc"), ("w6fwn5iK", "ç😊"), ("4KC_", "࠿"), ("4KC-", "࠾")] {
            let dogru = SirGecisi.base64urlCoz(kod) == sonuc
            #expect(dogru)
        }
        for kod in ["", "!", "A", "YQ=", "YQ===", "YQ==a", "YQ\n", "/w==", "+w", "_w", "YR", "😀"] {
            let reddedildi = SirGecisi.base64urlCoz(kod) == nil
            #expect(reddedildi)
        }
    }

    @Test func cartesia_servis_tablosu() {
        for (servis, reddedilir) in [("", true), ("shorts-studyo.sir.", true), ("shorts-studyo.sir.baska", true),
                                     ("shorts-studyo.sir.\u{301}", true),
                                     ("shorts-studyo.youtube", true), ("shorts-studyo-claude", true),
                                     ("sliverstudio-cartesia", false), ("ozel-cartesia", false)] {
            let veri = Data(#"{"seslendir":{"cartesia":{"anahtar_zinciri":"\#(servis)"}}}"#.utf8)
            let okunan = SirGecisi.cartesiaAyari(veri)
            #expect(okunan.okunamadi == reddedilir)
            #expect(okunan.servis == (reddedilir ? "sliverstudio-cartesia" : servis))
        }
    }

    @Test func var_olan_hedef_korunur_yoksa_yazilir() throws {
        let eski = SahteEskiSirlar { _, hesap throws(SirHatasi) in
            Data((hesap == nil ? "ornek" : "YQ==").utf8)
        }
        let yeni = BellekSirDeposu()
        let claude = SirAdresi.claude
        let cartesia = SirAdresi.cartesia
        try yeni.yaz(servis: claude.servis, hesap: claude.hesap, deger: "korunan")

        let sonuc = SirGecisi(eski: eski, yeni: yeni).tasi(cartesia: ayar)
        #expect(sonuc.satirlar.contains(.init(tur: .claude, durum: .zatenTasinmis)))
        #expect(sonuc.satirlar.contains(.init(tur: .cartesia, durum: .tasindi)))
        let korundu = try yeni.oku(servis: claude.servis, hesap: claude.hesap) == "korunan"
        let yazildi = try yeni.oku(servis: cartesia.servis, hesap: cartesia.hesap) == "ornek"
        #expect(korundu && yazildi)
    }

    @Test func bos_eski_degerler_yazilmaz() {
        let eski = SahteEskiSirlar { _, _ throws(SirHatasi) in Data() }
        let sonuc = SirGecisi(eski: eski, yeni: BellekSirDeposu()).tasi(cartesia: ayar)
        for tur in [SirGecisi.Tur.youtubeIstemci, .claude, .cartesia] {
            #expect(sonuc.satirlar.contains(.init(tur: tur, durum: .cozulemedi)))
        }
    }

    @Test func eszamanli_eklenen_hedef_guncellenmez() throws {
        let eski = SahteEskiSirlar { _, _ throws(SirHatasi) in Data("YQ==".utf8) }
        let yeni = FarkliSirDeposu(baskaSurecEkledi: true)
        let sonuc = SirGecisi(eski: eski, yeni: yeni).tasi(cartesia: ayar)
        #expect(sonuc.satirlar.contains(.init(tur: .claude, durum: .zatenTasinmis)))
        let claude = SirAdresi.claude
        let korundu = try yeni.oku(servis: claude.servis, hesap: claude.hesap) == "farklı"
        #expect(korundu)
    }

    @Test func hedef_okuma_hatasinda_yazilmaz() {
        for (hata, durum) in [(SirHatasi.guvensizKayit, SirGecisi.Durum.guvensizKayit),
                              (.erisimReddedildi, .izinVerilmedi), (.anahtarZinciri, .hata)] {
            let eski = SahteEskiSirlar { _, _ throws(SirHatasi) in Data("YQ==".utf8) }
            let sonuc = SirGecisi(eski: eski, yeni: YazmaReddedilenDepo(okumaHatasi: hata)).tasi(cartesia: ayar)
            for tur in [SirGecisi.Tur.youtubeIstemci, .claude, .cartesia] {
                #expect(sonuc.satirlar.contains(.init(tur: tur, durum: durum)))
            }
        }
    }

    @Test func tasima_ve_hesaplar() throws {
        let eski = SahteEskiSirlar(liste: { ["kanal:UC-1", "kanal:UC_2", "kanal:geçersiz!", "istemci", "kanal:"] }) {
            servis, hesap throws(SirHatasi) in
            switch (servis, hesap) {
            case ("shorts-studyo.youtube", "istemci"): return Data("YXNk".utf8)
            case ("shorts-studyo.youtube", "kanal:UC-1"): return Data("YQ==".utf8)
            case ("shorts-studyo.youtube", "kanal:UC_2"): return Data("Yg".utf8)
            case ("shorts-studyo-claude", nil): return Data("claude-testi".utf8)
            case ("ozel-cartesia", nil): return Data("cartesia-testi".utf8)
            default: Issue.record("Beklenmeyen eski kayıt okuması"); throw .yok
            }
        }
        let ayar = SirGecisi.cartesiaAyari(Data(#"{"seslendir":{"cartesia":{"anahtar_zinciri":"ozel-cartesia"}}}"#.utf8))
        let yeni = BellekSirDeposu()
        let sonuc = SirGecisi(eski: eski, yeni: yeni).tasi(cartesia: ayar)
        #expect(!sonuc.ayarOkunamadi)
        #expect(sonuc.satirlar == [
            .init(tur: .youtubeIstemci, durum: .tasindi),
            .init(tur: .youtubeKanal, durum: .tasindi, sayi: 2),
            .init(tur: .youtubeKanal, durum: .gecersizHesap, sayi: 2),
            .init(tur: .claude, durum: .tasindi),
            .init(tur: .cartesia, durum: .tasindi)
        ])
        for (servis, hesap, deger) in [("shorts-studyo.sir.youtube", "istemci", "asd"),
                                        ("shorts-studyo.sir.youtube", "kanal:UC-1", "a"),
                                        ("shorts-studyo.sir.youtube", "kanal:UC_2", "b"),
                                        ("shorts-studyo.sir.claude", "jeton", "claude-testi"),
                                        ("shorts-studyo.sir.cartesia", "anahtar", "cartesia-testi")] {
            let dogru = try yeni.oku(servis: servis, hesap: hesap) == deger
            #expect(dogru)
        }
        let maskeli = !String(describing: sonuc).contains("UC-1") && !String(reflecting: sonuc).contains("claude-testi")
        #expect(maskeli)
    }

    @Test func durumlar_ve_ayar_varsayilani() {
        let eski = SahteEskiSirlar(liste: { ["kanal:X", "kanal:Y", "kanal:Z"] }) { servis, hesap throws(SirHatasi) in
            switch (servis, hesap) {
            case ("shorts-studyo.youtube", "istemci"): throw .yok
            case ("shorts-studyo.youtube", "kanal:X"): return Data("!!!".utf8)
            case ("shorts-studyo.youtube", "kanal:Y"): throw .erisimReddedildi
            case ("shorts-studyo.youtube", "kanal:Z"): throw .anahtarZinciri
            case ("shorts-studyo-claude", nil): return Data([0xFF])
            case ("sliverstudio-cartesia", nil): return Data("test".utf8)
            default: Issue.record("Beklenmeyen eski kayıt okuması"); throw .yok
            }
        }
        let sonuc = SirGecisi(eski: eski, yeni: FarkliSirDeposu()).tasi(cartesia: ayar)
        #expect(sonuc.ayarOkunamadi)
        #expect(Set(sonuc.satirlar) == [
            .init(tur: .youtubeIstemci, durum: .eskiKayitYok),
            .init(tur: .youtubeKanal, durum: .cozulemedi, sayi: 1),
            .init(tur: .youtubeKanal, durum: .izinVerilmedi, sayi: 1),
            .init(tur: .youtubeKanal, durum: .hata, sayi: 1),
            .init(tur: .claude, durum: .cozulemedi),
            .init(tur: .cartesia, durum: .dogrulanamadi)
        ])

        let yok = SahteEskiSirlar(liste: { () throws(SirHatasi) -> [String] in throw .yok }) {
            _, _ throws(SirHatasi) in throw .yok
        }
        let okunanAyar = SirGecisi.cartesiaAyari(Data("{}".utf8))
        #expect(okunanAyar.servis == "sliverstudio-cartesia")
        #expect(!okunanAyar.okunamadi)
        #expect(SirGecisi.cartesiaAyari(Data("{".utf8)).okunamadi)
        #expect(SirGecisi.cartesiaAyari(Data(#"{"seslendir":{"cartesia":{"anahtar_zinciri":1}}}"#.utf8)).okunamadi)
        let yokSonuc = SirGecisi(eski: yok, yeni: BellekSirDeposu()).tasi(cartesia: okunanAyar)
        #expect(yokSonuc.satirlar.count == 4 && yokSonuc.satirlar.allSatisfy { $0.durum == .eskiKayitYok })
    }

    @Test func yazma_reddi_ve_listeleme_hatasi() {
        let eski = SahteEskiSirlar(liste: { () throws(SirHatasi) -> [String] in throw .erisimReddedildi }) {
            _, hesap throws(SirHatasi) in
            Data((hesap == nil ? "deneme" : "YQ==").utf8)
        }
        let sonuc = SirGecisi(eski: eski, yeni: YazmaReddedilenDepo()).tasi(cartesia: ayar)
        #expect(sonuc.satirlar.count == 4)
        #expect(sonuc.satirlar.allSatisfy { $0.durum == .izinVerilmedi })
    }
}

private struct YazmaReddedilenDepo: SirDeposu {
    var okumaHatasi: SirHatasi = .yok

    func oku(servis: String, hesap: String) throws(SirHatasi) -> String { throw okumaHatasi }
    func yaz(servis: String, hesap: String, deger: String) throws(SirHatasi) { Issue.record("Geçiş kayıt güncellemeye çalıştı") }
    func yoksaYaz(servis: String, hesap: String, deger: String) throws(SirHatasi) -> Bool {
        if okumaHatasi != .yok { Issue.record("Hedef okuma hatasına rağmen yazma denendi") }
        throw .erisimReddedildi
    }
    func sil(servis: String, hesap: String) throws(SirHatasi) { Issue.record("Geçiş silmeye çalıştı") }
}
