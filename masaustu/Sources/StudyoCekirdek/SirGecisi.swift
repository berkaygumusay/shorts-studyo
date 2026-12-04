import Foundation

public protocol EskiSirDeposu: Sendable {
    /// nil hesap, servis altındaki tek kaydı seçer.
    func eskiOku(servis: String, hesap: String?) throws(SirHatasi) -> Data
    func eskiYoutubeKanalHesaplari() throws(SirHatasi) -> [String]
}

public struct SirGecisi: Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    static let eskiYoutube = "shorts-studyo.youtube"
    static let eskiClaude = "shorts-studyo-claude"
    private static let varsayilanCartesia = "sliverstudio-cartesia"

    public enum Tur: String, Hashable, Sendable {
        case youtubeIstemci = "YouTube istemcisi"
        case youtubeKanal = "YouTube kanalı"
        case claude = "Claude"
        case cartesia = "Cartesia"
    }

    public enum Durum: String, CaseIterable, Hashable, Sendable {
        case tasindi = "taşındı"
        case zatenTasinmis = "zaten taşınmış"
        case guvensizKayit = "güvensiz yeni kayıt; Anahtar Zinciri Erişimi'nde elle sil"
        case eskiKayitYok = "eski kayıt yok"
        case izinVerilmedi = "izin verilmedi"
        case cozulemedi = "çözülemedi"
        case dogrulanamadi = "doğrulanamadı"
        case hata
        case gecersizHesap = "geçersiz hesap adı"
    }

    public struct Satir: Hashable, Sendable {
        public let tur: Tur
        public let durum: Durum
        public let sayi: Int?

        public init(tur: Tur, durum: Durum, sayi: Int? = nil) {
            self.tur = tur
            self.durum = durum
            self.sayi = sayi
        }
    }

    public struct Sonuc: Equatable, Sendable {
        public let satirlar: [Satir]
        public let ayarOkunamadi: Bool

        public init(satirlar: [Satir], ayarOkunamadi: Bool) {
            self.satirlar = satirlar
            self.ayarOkunamadi = ayarOkunamadi
        }
    }

    public struct CartesiaAyari: Sendable {
        let servis: String
        let okunamadi: Bool
    }

    private let eski: any EskiSirDeposu
    private let yeni: any SirDeposu

    public init(eski: any EskiSirDeposu, yeni: any SirDeposu) {
        self.eski = eski
        self.yeni = yeni
    }

    public var description: String { "<sır>" }
    public var debugDescription: String { description }

    public static func cartesiaAyari(_ veri: Data?) -> CartesiaAyari {
        struct Ayar: Decodable {
            struct Seslendir: Decodable {
                struct Cartesia: Decodable {
                    let anahtar_zinciri: String?
                }
                let cartesia: Cartesia?
            }
            let seslendir: Seslendir?
        }
        guard let veri, let ayar = try? JSONDecoder().decode(Ayar.self, from: veri) else {
            return CartesiaAyari(servis: varsayilanCartesia, okunamadi: true)
        }
        let ozel = ayar.seslendir?.cartesia?.anahtar_zinciri
        if let ozel, ozel.isEmpty || ozel.utf8.starts(with: "shorts-studyo.sir.".utf8) || ozel == eskiYoutube || ozel == eskiClaude {
            return CartesiaAyari(servis: varsayilanCartesia, okunamadi: true)
        }
        return CartesiaAyari(servis: ozel ?? varsayilanCartesia, okunamadi: false)
    }

    public static func base64urlCoz(_ kod: String) -> String? {
        let govde = kod.prefix { $0 != "=" }
        guard !govde.isEmpty, govde.utf8.allSatisfy({
            switch $0 {
            case 65...90, 97...122, 48...57, 45, 95: return true
            default: return false
            }
        }) else { return nil }

        let kalan = govde.utf8.count % 4
        guard kalan != 1 else { return nil }
        let dolgu = String(repeating: "=", count: (4 - kalan) % 4)
        let son = kod.dropFirst(govde.count)
        guard son.isEmpty || son == dolgu else { return nil }
        let base64 = govde.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/") + dolgu
        guard let veri = Data(base64Encoded: base64), veri.base64EncodedString() == base64 else { return nil }
        return String(bytes: veri, encoding: .utf8)
    }

    /// Bu çağrı eski kayıtlar için sistem izin penceresini bekleyebilir. Arka planda çağrılır.
    public func tasi(cartesia: CartesiaAyari) -> Sonuc {
        var satirlar = [Satir(tur: .youtubeIstemci, durum: tasi(servis: Self.eskiYoutube, hesap: "istemci", hedef: .youtubeIstemci))]
        satirlar += kanallariTasi()
        satirlar.append(Satir(tur: .claude, durum: tasi(servis: Self.eskiClaude, hesap: nil, hedef: .claude)))
        satirlar.append(Satir(tur: .cartesia, durum: tasi(servis: cartesia.servis, hesap: nil, hedef: .cartesia)))
        return Sonuc(satirlar: satirlar, ayarOkunamadi: cartesia.okunamadi)
    }

    private func kanallariTasi() -> [Satir] {
        let hesaplar: [String]
        do throws(SirHatasi) {
            hesaplar = try eski.eskiYoutubeKanalHesaplari()
        } catch {
            return [Satir(tur: .youtubeKanal, durum: Self.eskiOkumaDurumu(error))]
        }
        var sayilar: [Durum: Int] = [:]
        for hesap in Set(hesaplar).sorted() where hesap.utf8.starts(with: "kanal:".utf8) {
            guard let hedef = SirAdresi.youtubeKanal(hesap: hesap) else {
                sayilar[.gecersizHesap, default: 0] += 1
                continue
            }
            let durum = tasi(servis: Self.eskiYoutube, hesap: hesap, hedef: hedef)
            sayilar[durum, default: 0] += 1
        }
        if sayilar.isEmpty { return [Satir(tur: .youtubeKanal, durum: .eskiKayitYok, sayi: 0)] }
        return Durum.allCases.compactMap { durum in
            sayilar[durum].map { Satir(tur: .youtubeKanal, durum: durum, sayi: $0) }
        }
    }

    private func tasi(servis: String, hesap: String?, hedef: SirAdresi) -> Durum {
        if let durum = hedefDurumu(hedef) { return durum }
        let ham: Data
        do throws(SirHatasi) {
            ham = try eski.eskiOku(servis: servis, hesap: hesap)
        } catch {
            return Self.eskiOkumaDurumu(error)
        }
        guard !ham.isEmpty, let metin = String(bytes: ham, encoding: .utf8),
              let deger = hedef.tur == .youtube ? Self.base64urlCoz(metin) : metin else { return .cozulemedi }
        guard deger.utf8.count <= SirAraciIstegi.degerSiniri else { return .cozulemedi }

        do throws(SirHatasi) {
            guard try yeni.yoksaYaz(servis: hedef.servis, hesap: hedef.hesap, deger: deger) else {
                return hedefDurumu(hedef) ?? .dogrulanamadi
            }
        } catch {
            return yeniKayitHatasi(error, diger: .hata)
        }
        do throws(SirHatasi) {
            let okunan = try yeni.oku(servis: hedef.servis, hesap: hedef.hesap)
            return okunan.utf8.elementsEqual(deger.utf8) ? .tasindi : .dogrulanamadi
        } catch {
            return yeniKayitHatasi(error, diger: .dogrulanamadi)
        }
    }

    private func hedefDurumu(_ hedef: SirAdresi) -> Durum? {
        do throws(SirHatasi) {
            _ = try yeni.oku(servis: hedef.servis, hesap: hedef.hesap)
            return .zatenTasinmis
        } catch {
            return error == .yok ? nil : yeniKayitHatasi(error, diger: .hata)
        }
    }

    private func yeniKayitHatasi(_ hata: SirHatasi, diger: Durum) -> Durum {
        switch hata {
        case .guvensizKayit: return .guvensizKayit
        case .erisimReddedildi: return .izinVerilmedi
        case .yok, .anahtarZinciri: return diger
        }
    }

    private static func eskiOkumaDurumu(_ hata: SirHatasi) -> Durum {
        switch hata {
        case .yok: return .eskiKayitYok
        case .erisimReddedildi: return .izinVerilmedi
        case .anahtarZinciri, .guvensizKayit: return .hata
        }
    }
}
