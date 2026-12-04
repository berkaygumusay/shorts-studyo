import Foundation

public struct KanalListesi: Decodable, Equatable, Sendable {
    public let varsayilan: String?
    public let kanallar: [Kanal]

    public init(varsayilan: String?, kanallar: [Kanal]) {
        self.varsayilan = varsayilan
        self.kanallar = kanallar
    }
}

public struct Kanal: Decodable, Equatable, Identifiable, Sendable {
    public var id: String { kimlik }
    public let kimlik: String
    public let ad: String
    public let kullaniciAdi: String?
    public let platformlar: [String]
    public let dil: String
    public let diller: [String]
    public let akis: String?
    public let uretimTuru: String
    public let logo: String?
    public let renkler: [String: String]

    public init(kimlik: String, ad: String, kullaniciAdi: String?, platformlar: [String], dil: String,
                diller: [String], uretimTuru: String, logo: String?, renkler: [String: String], akis: String? = nil) {
        self.kimlik = kimlik
        self.ad = ad
        self.kullaniciAdi = kullaniciAdi
        self.platformlar = platformlar
        self.dil = dil
        self.diller = diller
        self.uretimTuru = uretimTuru
        self.akis = akis
        self.logo = logo
        self.renkler = renkler
    }

    enum CodingKeys: String, CodingKey {
        case kimlik, ad, kullaniciAdi = "kullanici_adi", platformlar, dil, diller, uretimTuru = "uretim_turu", logo, renkler, akis
    }
}

public func kanaldanBagimsizMi(yol: String) -> Bool {
    switch yol {
    case "/api/oturum", "/api/yetenekler", "/api/kanallar", "/api/oncelik", "/api/uretim", "/api/ajan/modeller":
        return true
    default:
        return yol.hasPrefix("/api/kanal/") || yol.hasPrefix("/api/muzik") || yol.hasPrefix("/api/youtube")
    }
}

enum KanalIstegiHatasi: Sendable {
    case kanalYok
    case uretimTuru
}
