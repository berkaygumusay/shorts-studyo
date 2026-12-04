import Foundation
import Security
import Testing
@testable import StudyoCekirdek

private func cevap(_ araci: SirAraci, _ satir: String) throws -> [String: Any] {
    let bayt = try #require(araci.yanitla(satir: Data(satir.utf8)))
    #expect(bayt.last == 0x0A)
    return try #require(try JSONSerialization.jsonObject(with: bayt) as? [String: Any])
}

private struct HataliSirDeposu: SirDeposu {
    let hata: SirHatasi
    func oku(servis: String, hesap: String) throws(SirHatasi) -> String { throw hata }
    func yaz(servis: String, hesap: String, deger: String) throws(SirHatasi) { throw hata }
    func yoksaYaz(servis: String, hesap: String, deger: String) throws(SirHatasi) -> Bool { throw hata }
    func sil(servis: String, hesap: String) throws(SirHatasi) { throw hata }
}

@Suite struct SirAraciTestleri {
    @Test func gecersiz_satirlar_ve_kimlik() throws {
        let araci = SirAraci(depo: BellekSirDeposu())
        let gecersiz: [(String, String?)] = [
            ("{", nil),
            ("[]", nil),
            (#"{"v":1,"kimlik":5,"islem":"oku","sir":"claude"}"#, nil),
            (#"{"v":1,"islem":"oku","sir":"claude"}"#, nil),
            (#"{"v":2,"kimlik":"r-17","islem":"oku","sir":"claude"}"#, "r-17"),
            (#"{"v":true,"kimlik":"r-17","islem":"oku","sir":"claude"}"#, "r-17"),
            (#"{"v":"1","kimlik":"r-17","islem":"oku","sir":"claude"}"#, "r-17"),
            (#"{"v":1,"kimlik":"a!","islem":"oku","sir":"claude"}"#, "a!"),
            (#"{"v":1,"kimlik":"\u00e9","islem":"oku","sir":"claude"}"#, "é"),
            (#"{"v":1,"kimlik":"","islem":"oku","sir":"claude"}"#, ""),
            (#"{"v":1,"kimlik":"r-17","islem":"ekle","sir":"claude"}"#, "r-17"),
            (#"{"v":1,"kimlik":"r-17","islem":"oku","sir":"claude","ek":0}"#, "r-17"),
            (#"{"v":1,"kimlik":"r-17","islem":"oku","sir":"claude","deger":null}"#, "r-17"),
            (#"{"v":1,"kimlik":"r-17","islem":"sil","sir":"youtube:istemci","deger":""}"#, "r-17"),
            (#"{"v":1,"kimlik":"r-17","islem":"yaz","sir":"youtube:istemci"}"#, "r-17"),
            (#"{"v":1,"kimlik":"r-17","islem":"yaz","sir":"youtube:istemci","deger":1}"#, "r-17")
        ]
        for (satir, kimlik) in gecersiz {
            let sonuc = try cevap(araci, satir)
            #expect(Set(sonuc.keys) == ["v", "kimlik", "tamam", "hata"])
            #expect(sonuc["v"] as? Int == 1)
            #expect(sonuc["tamam"] as? Bool == false)
            #expect(sonuc["hata"] as? String == "gecersiz")
            if let kimlik {
                #expect(sonuc["kimlik"] as? String == kimlik)
            } else {
                #expect(sonuc["kimlik"] is NSNull)
            }
        }
        #expect(try cevap(araci, #"{"v":1,"kimlik":"r-17","islem":"oku","sir":"claude"}"#)["hata"] as? String == "yok")
        let utf16 = try #require(#"{"v":1,"kimlik":"r-17","islem":"oku","sir":"claude"}"#.data(using: .utf16LittleEndian))
        let bayt = try #require(araci.yanitla(satir: utf16))
        let sonuc = try #require(try JSONSerialization.jsonObject(with: bayt) as? [String: Any])
        #expect(sonuc["hata"] as? String == "gecersiz")
        let onEk = #"{"kimlik":""#
        let buyukKimlik = onEk + String(repeating: "a", count: 64 * 1024 - onEk.utf8.count - 2) + #""}"#
        #expect(try cevap(araci, buyukKimlik)["kimlik"] is NSNull)
    }

    @Test func satir_ve_deger_bayt_sinirlari() throws {
        let araci = SirAraci(depo: BellekSirDeposu())
        let bos = #"{"v":1,"kimlik":"r","islem":"oku","sir":"claude"}"#
        let tam = bos + String(repeating: " ", count: 64 * 1024 - bos.utf8.count)
        #expect(try cevap(araci, tam)["hata"] as? String == "yok")
        #expect(araci.yanitla(satir: Data((tam + " ").utf8)) == nil)
        let kimlik = String(repeating: "a", count: 64)
        let deger = String(repeating: "é", count: 8192)
        let yaz = #"{"v":1,"kimlik":"\#(kimlik)","islem":"yaz","sir":"youtube:istemci","deger":"\#(deger)"}"#
        #expect(try cevap(araci, yaz)["tamam"] as? Bool == true)
        #expect(try cevap(araci, yaz.replacingOccurrences(of: deger, with: deger + "a"))["hata"] as? String == "gecersiz")
        #expect(try cevap(araci, yaz.replacingOccurrences(of: kimlik, with: kimlik + "a"))["hata"] as? String == "gecersiz")
        let okunan = try cevap(araci, #"{"v":1,"kimlik":"r","islem":"oku","sir":"youtube:istemci"}"#)
        let ayni = okunan["deger"] as? String == deger
        #expect(ayni)
    }

    @Test func bozuk_utf8_kimliksiz_gecersiz_yanitlanir() throws {
        let araci = SirAraci(depo: BellekSirDeposu())
        var satir = Data(#"{"v":1,"kimlik":"r","islem":"oku","sir":""#.utf8)
        satir.append(contentsOf: [0xC0, 0xAF])
        satir.append(contentsOf: #""}"#.utf8)
        let bayt = try #require(araci.yanitla(satir: satir))
        let sonuc = try #require(try JSONSerialization.jsonObject(with: bayt) as? [String: Any])
        #expect(sonuc["kimlik"] is NSNull)
        #expect(sonuc["tamam"] as? Bool == false)
        #expect(sonuc["hata"] as? String == "gecersiz")
    }

    @Test func kapali_liste_ve_depo_eslemesi() throws {
        let depo = BellekSirDeposu()
        let araci = SirAraci(depo: depo)
        let hesaplar = [
            ("youtube:istemci", "shorts-studyo.sir.youtube", "istemci", true),
            ("youtube:kanal:UC_Test-1", "shorts-studyo.sir.youtube", "kanal:UC_Test-1", true),
            ("youtube:kanal:" + String(repeating: "K", count: 64), "shorts-studyo.sir.youtube",
             "kanal:" + String(repeating: "K", count: 64), true),
            ("claude", "shorts-studyo.sir.claude", "jeton", false),
            ("cartesia", "shorts-studyo.sir.cartesia", "anahtar", false)
        ]
        for (sir, servis, hesap, yazilabilir) in hesaplar {
            try depo.yaz(servis: servis, hesap: hesap, deger: "eski\nDEĞER")
            for islem in ["oku", "yaz", "sil"] {
                let deger = islem == "yaz" ? #","deger":"yeni""# : ""
                let satir = #"{"v":1,"kimlik":"r","islem":"\#(islem)","sir":"\#(sir)"\#(deger)}"#
                let sonuc = try cevap(araci, satir)
                #expect(sonuc["tamam"] as? Bool == (islem == "oku" || yazilabilir))
                if islem == "oku" {
                    let ayni = sonuc["deger"] as? String == "eski\nDEĞER"
                    #expect(ayni)
                } else if yazilabilir {
                    #expect(sonuc.keys.sorted() == ["kimlik", "tamam", "v"])
                    if islem == "yaz" {
                        let yazildi = try depo.oku(servis: servis, hesap: hesap) == "yeni"
                        #expect(yazildi)
                    } else {
                        #expect(throws: SirHatasi.yok) { try depo.oku(servis: servis, hesap: hesap) }
                    }
                } else {
                    #expect(sonuc["hata"] as? String == "izinsiz")
                }
            }
        }
        for sir in ["youtube", "youtube:kanal:", "youtube:kanal:a:b", "youtube:kanal:ü", "youtube:kanal:a/b",
                    "youtube:kanal:" + String(repeating: "a", count: 65), "youtube:istemci:x", "claude:jeton", "Cartesia"] {
            for islem in ["oku", "yaz", "sil"] {
                let deger = islem == "yaz" ? #","deger":"x""# : ""
                #expect(try cevap(araci, #"{"v":1,"kimlik":"r","islem":"\#(islem)","sir":"\#(sir)"\#(deger)}"#)["hata"] as? String == "izinsiz")
            }
        }
    }

    @Test func depo_hata_kodlari_ve_silme_yok() throws {
        for (hata, kod) in [(SirHatasi.yok, "yok"), (.erisimReddedildi, "erisim_reddedildi"),
                            (.anahtarZinciri, "anahtar_zinciri"), (.guvensizKayit, "anahtar_zinciri")] {
            let araci = SirAraci(depo: HataliSirDeposu(hata: hata))
            for islem in ["oku", "yaz", "sil"] {
                let deger = islem == "yaz" ? #","deger":"x""# : ""
                let sonuc = try cevap(araci, #"{"v":1,"kimlik":"r","islem":"\#(islem)","sir":"youtube:istemci"\#(deger)}"#)
                if islem == "sil", hata == .yok {
                    #expect(sonuc["tamam"] as? Bool == true)
                    #expect(sonuc["hata"] == nil)
                } else {
                    #expect(sonuc["tamam"] as? Bool == false)
                    #expect(sonuc["hata"] as? String == kod)
                }
            }
        }
    }

    @Test func guvensiz_kayit_gunlugu_sozlesme_kodunu_kullanir() throws {
        let gunluk = GunlukYakalayici()
        let araci = SirAraci(depo: HataliSirDeposu(hata: .guvensizKayit)) { gunluk.ekle($0) }
        let sonuc = try cevap(araci, #"{"v":1,"kimlik":"r","islem":"oku","sir":"claude"}"#)
        #expect(sonuc["deger"] == nil)
        #expect(gunluk.satirlar == ["oku claude anahtar_zinciri"])
    }

    @Test func acl_uygulama_listeleri_tablosu() {
        let uygulama = Data([1])
        let baska = Data([2])
        let tablo: [([[Data]?], Bool)] = [
            ([], false), ([nil], false), ([[]], false), ([[uygulama]], true),
            ([[uygulama, baska]], false), ([[baska]], false),
            ([[uygulama], [uygulama]], true), ([[uygulama], nil], false)
        ]
        for (listeler, beklenen) in tablo {
            #expect(AnahtarZinciriDeposu.aclGuvenli(listeler, uygulama: uygulama) == beklenen)
        }
    }

    @Test func osstatus_kodlari_saf_esleme() throws {
        try AnahtarZinciriDeposu.denetle(errSecSuccess)
        for (durum, hata) in [(errSecItemNotFound, SirHatasi.yok), (errSecAuthFailed, .erisimReddedildi),
                              (errSecUserCanceled, .erisimReddedildi), (errSecInteractionNotAllowed, .erisimReddedildi),
                              (errSecParam, .anahtarZinciri)] {
            #expect(throws: hata) { try AnahtarZinciriDeposu.denetle(durum) }
        }
    }

    @Test func aciklamalar_ve_gunluk_sir_tasimaz() throws {
        let kanal = "KANAL_KIMLIGI_TEST"
        let sir = "SIR_DEGERI_TEST"
        let satir = #"{"v":1,"kimlik":"r","islem":"yaz","sir":"youtube:kanal:\#(kanal)","deger":"\#(sir)"}"#
        let istek = try #require(SirAraciIstegi.coz(Data(satir.utf8)).istek)
        let depo = BellekSirDeposu()
        try depo.yaz(servis: "s", hesap: kanal, deger: sir)
        for aciklama in [String(describing: istek), String(reflecting: istek),
                         String(describing: depo), String(reflecting: depo)] {
            let maskeli = !aciklama.contains(sir) && !aciklama.contains(kanal) && aciklama == "<sır>"
            #expect(maskeli)
        }
        let gunluk = GunlukYakalayici()
        let araci = SirAraci(depo: HataliSirDeposu(hata: .erisimReddedildi)) { gunluk.ekle($0) }
        _ = try cevap(araci, satir)
        _ = try cevap(araci, satir.replacingOccurrences(of: #""v":1"#, with: #""v":0"#))
        _ = try cevap(araci, "{")
        let maskeli = gunluk.satirlar.allSatisfy { !$0.contains(kanal) && !$0.contains(sir) }
        #expect(maskeli)
        let beklenen = gunluk.satirlar == ["yaz youtube erisim_reddedildi", "gecersiz", "gecersiz"]
        #expect(beklenen)
    }
}

private final class GunlukYakalayici: @unchecked Sendable {
    private let kilit = NSLock()
    private var kayitlar: [String] = []
    var satirlar: [String] { kilit.withLock { kayitlar } }
    func ekle(_ olay: SirAraciGunlugu) { kilit.withLock { kayitlar.append(olay.description) } }
}
