import CoreFoundation
import Foundation

public enum SirHatasi: String, Error, Sendable {
    case yok
    case erisimReddedildi = "erisim_reddedildi"
    case anahtarZinciri = "anahtar_zinciri"
    case guvensizKayit

    fileprivate var araciKodu: String {
        self == .guvensizKayit ? Self.anahtarZinciri.rawValue : rawValue
    }
}

public protocol SirDeposu: Sendable {
    func oku(servis: String, hesap: String) throws(SirHatasi) -> String
    func yaz(servis: String, hesap: String, deger: String) throws(SirHatasi)
    func yoksaYaz(servis: String, hesap: String, deger: String) throws(SirHatasi) -> Bool
    func sil(servis: String, hesap: String) throws(SirHatasi)
}

/// Test ve önizleme için süreç içi depo.
public final class BellekSirDeposu: SirDeposu, @unchecked Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    private let kilit = NSLock()
    private var kayitlar: [SirDepoAnahtari: String] = [:]

    public init() {}

    public var description: String { "<sır>" }
    public var debugDescription: String { description }

    public func oku(servis: String, hesap: String) throws(SirHatasi) -> String {
        guard let deger = kilit.withLock({ kayitlar[SirDepoAnahtari(servis: servis, hesap: hesap)] }) else { throw .yok }
        return deger
    }

    public func yaz(servis: String, hesap: String, deger: String) throws(SirHatasi) {
        kilit.withLock { kayitlar[SirDepoAnahtari(servis: servis, hesap: hesap)] = deger }
    }

    public func yoksaYaz(servis: String, hesap: String, deger: String) throws(SirHatasi) -> Bool {
        kilit.withLock {
            let anahtar = SirDepoAnahtari(servis: servis, hesap: hesap)
            guard kayitlar[anahtar] == nil else { return false }
            kayitlar[anahtar] = deger
            return true
        }
    }

    public func sil(servis: String, hesap: String) throws(SirHatasi) {
        let onceki = kilit.withLock { kayitlar.removeValue(forKey: SirDepoAnahtari(servis: servis, hesap: hesap)) }
        guard onceki != nil else { throw .yok }
    }

    private struct SirDepoAnahtari: Hashable {
        let servis: String
        let hesap: String
    }
}

public enum SirIslemi: String, Sendable {
    case oku, yaz, sil
}

public enum SirTuru: String, Sendable {
    case youtube, claude, cartesia
}

struct SirAdresi: Sendable {
    let tur: SirTuru
    let hesap: String

    var servis: String { "shorts-studyo.sir.\(tur.rawValue)" }

    static let youtubeIstemci = Self(tur: .youtube, hesap: "istemci")
    static let claude = Self(tur: .claude, hesap: "jeton")
    static let cartesia = Self(tur: .cartesia, hesap: "anahtar")

    static func youtubeKanal(hesap: String) -> Self? {
        let onEk = "kanal:".utf8
        guard hesap.utf8.starts(with: onEk), sirKimligiGecerli(hesap.utf8.dropFirst(onEk.count)) else { return nil }
        return Self(tur: .youtube, hesap: hesap)
    }

    static func coz(_ ad: String) -> Self? {
        switch ad {
        case "youtube:istemci": return .youtubeIstemci
        case "claude": return .claude
        case "cartesia": return .cartesia
        default:
            guard ad.hasPrefix("youtube:") else { return nil }
            return youtubeKanal(hesap: String(ad.dropFirst("youtube:".count)))
        }
    }

    func izinli(_ islem: SirIslemi) -> Bool { tur == .youtube || islem == .oku }
}

private func sirKimligiGecerli<C: Collection>(_ baytlar: C) -> Bool where C.Element == UInt8 {
    return (1...64).contains(baytlar.count) && baytlar.allSatisfy {
        switch $0 {
        case 65...90, 97...122, 48...57, 45, 95: return true
        default: return false
        }
    }
}

public struct SirAraciIstegi: Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    public static let satirSiniri = 64 * 1024
    static let degerSiniri = 16 * 1024

    public let kimlik: String
    public let islem: SirIslemi
    public let sir: String
    public let deger: String?

    public var description: String { "<sır>" }
    public var debugDescription: String { description }

    public static func coz(_ satir: Data) -> (kimlik: String?, istek: Self?) {
        // JSONSerialization UTF-16/32 de kabul eder. Soket sözleşmesi yalnız UTF-8'dir.
        guard satir.count <= satirSiniri, !satir.contains(0), String(bytes: satir, encoding: .utf8) != nil,
              let alan = (try? JSONSerialization.jsonObject(with: satir)) as? [String: Any] else { return (nil, nil) }
        let kimlik = alan["kimlik"] as? String
        guard let kimlik, sirKimligiGecerli(kimlik.utf8),
              let v = alan["v"] as? NSNumber, CFGetTypeID(v) != CFBooleanGetTypeID(),
              v.compare(NSNumber(value: 1)) == .orderedSame,
              let ad = alan["islem"] as? String, let islem = SirIslemi(rawValue: ad),
              let sir = alan["sir"] as? String else { return (kimlik, nil) }

        let deger = alan["deger"] as? String
        switch islem {
        case .yaz:
            guard alan.count == 5, let deger, deger.utf8.count <= degerSiniri else { return (kimlik, nil) }
        case .oku, .sil:
            guard alan.count == 4, alan["deger"] == nil else { return (kimlik, nil) }
        }
        return (kimlik, Self(kimlik: kimlik, islem: islem, sir: sir, deger: deger))
    }
}

public enum SirAraciGunlugu: Sendable, CustomStringConvertible {
    case gecersiz
    case izinsiz(SirIslemi, SirTuru?)
    case depoHatasi(SirIslemi, SirTuru, SirHatasi)

    public var description: String {
        switch self {
        case .gecersiz: return "gecersiz"
        case .izinsiz(let islem, let tur):
            return [islem.rawValue, tur?.rawValue, "izinsiz"].compactMap { $0 }.joined(separator: " ")
        case .depoHatasi(let islem, let tur, let hata):
            return "\(islem.rawValue) \(tur.rawValue) \(hata.araciKodu)"
        }
    }
}

public struct SirAraci: Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    private let depo: any SirDeposu
    private let gunluk: @Sendable (SirAraciGunlugu) -> Void

    public init(depo: any SirDeposu, gunluk: @escaping @Sendable (SirAraciGunlugu) -> Void = { _ in }) {
        self.depo = depo
        self.gunluk = gunluk
    }

    public var description: String { "<sır>" }
    public var debugDescription: String { description }

    /// Girdi çerçevenin LF'sini içermez. Çıktı yazılmaya hazırdır. nil bağlantının bozulduğunu belirtir.
    public func yanitla(satir: Data) -> Data? {
        guard satir.count <= SirAraciIstegi.satirSiniri else {
            gunluk(.gecersiz)
            return nil
        }
        let (kimlik, istek) = SirAraciIstegi.coz(satir)
        guard let istek else {
            gunluk(.gecersiz)
            // Bozuk bir kimlik tek başına yanıt çerçevesini doldurursa null kullan.
            return Self.yanit(kimlik, hata: "gecersiz") ?? Self.yanit(nil, hata: "gecersiz")
        }
        let adres = SirAdresi.coz(istek.sir)
        guard let adres, adres.izinli(istek.islem) else {
            gunluk(.izinsiz(istek.islem, adres?.tur))
            return Self.yanit(kimlik, hata: "izinsiz")
        }
        do throws(SirHatasi) {
            switch istek.islem {
            case .oku:
                let deger = try depo.oku(servis: adres.servis, hesap: adres.hesap)
                if deger.utf8.count <= SirAraciIstegi.degerSiniri,
                   let yanit = Self.yanit(kimlik, deger: deger) { return yanit }
                gunluk(.gecersiz)
                return Self.yanit(kimlik, hata: "gecersiz")
            case .yaz:
                guard let deger = istek.deger else { return Self.yanit(kimlik, hata: "gecersiz") }
                try depo.yaz(servis: adres.servis, hesap: adres.hesap, deger: deger)
            case .sil:
                try depo.sil(servis: adres.servis, hesap: adres.hesap)
            }
        } catch {
            if istek.islem == .sil, error == .yok { return Self.yanit(kimlik) }
            gunluk(.depoHatasi(istek.islem, adres.tur, error))
            return Self.yanit(kimlik, hata: error.araciKodu)
        }
        return Self.yanit(kimlik)
    }

    private static func yanit(_ kimlik: String?, deger: String? = nil, hata: String? = nil) -> Data? {
        var nesne: [String: Any] = ["v": 1, "kimlik": kimlik.map { $0 as Any } ?? NSNull(), "tamam": hata == nil]
        nesne["deger"] = deger
        nesne["hata"] = hata
        guard var veri = try? JSONSerialization.data(withJSONObject: nesne, options: [.withoutEscapingSlashes]),
              veri.count <= SirAraciIstegi.satirSiniri else { return nil }
        veri.append(0x0A)
        return veri
    }
}
