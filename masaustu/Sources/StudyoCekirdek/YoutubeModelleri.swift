import Foundation

public struct YoutubeDurumu: Codable, Equatable, Sendable {
    public let istemciVar: Bool
    public let kanallar: [YoutubeKanali]
    public let kota: YoutubeKotasi

    public init(istemciVar: Bool, kanallar: [YoutubeKanali], kota: YoutubeKotasi) {
        self.istemciVar = istemciVar
        self.kanallar = kanallar
        self.kota = kota
    }

    enum CodingKeys: String, CodingKey { case istemciVar = "istemci_var", kanallar, kota }
}

public struct YoutubeKanali: Codable, Equatable, Identifiable, Sendable {
    public let kanalKimligi: String
    public let baslik: String
    public let etiket: String
    public var id: String { kanalKimligi }

    enum CodingKeys: String, CodingKey { case kanalKimligi = "kanal_kimligi", baslik, etiket }
}

public struct YoutubeKotasi: Codable, Equatable, Sendable {
    public let gunluk: Int
    public let yuklemeMaliyeti: Int
    public let bugunHarcananTahmini: Int

    enum CodingKeys: String, CodingKey {
        case gunluk, yuklemeMaliyeti = "yukleme_maliyeti", bugunHarcananTahmini = "bugun_harcanan_tahmini"
    }
}

public struct YoutubeIstemciYaniti: Codable, Equatable, Sendable {
    public let istemciVar: Bool
    public init(istemciVar: Bool) { self.istemciVar = istemciVar }
    enum CodingKeys: String, CodingKey { case istemciVar = "istemci_var" }
}

public struct YoutubeBaglaYaniti: Codable, Equatable, Sendable {
    public let yetkiURL: String
    public init(yetkiURL: String) { self.yetkiURL = yetkiURL }
    enum CodingKeys: String, CodingKey { case yetkiURL = "yetki_url" }
}

public struct YoutubeBaglamaDurumu: Codable, Equatable, Sendable {
    public let durum: String
    public let hata: YoutubeHatasi?
    public init(durum: String, hata: YoutubeHatasi? = nil) { self.durum = durum; self.hata = hata }
}

public struct YoutubeKaldirmaYaniti: Codable, Equatable, Sendable {
    public let kaldirildi: Bool
    public init(kaldirildi: Bool) { self.kaldirildi = kaldirildi }
}

public struct YoutubeHatasi: Codable, Equatable, Sendable {
    public let kod: String
    public let ileti: String

    public init(kod: String, ileti: String) { self.kod = kod; self.ileti = ileti }
    public var metin: String { yuklemeHataMetni(kod: kod, ileti: ileti) }
}

public struct YuklemeDurumu: Codable, Equatable, Sendable {
    public let durum: String
    public let yuzde: Double?
    public let hata: YoutubeHatasi?
    public let yukleme: YuklemeKaydi?

    public init(durum: String, yuzde: Double? = nil, hata: YoutubeHatasi? = nil, yukleme: YuklemeKaydi? = nil) {
        self.durum = durum
        self.yuzde = yuzde
        self.hata = hata
        self.yukleme = yukleme
    }

    public var suruyor: Bool { ["sirada", "yukleniyor", "isleniyor"].contains(durum) }
}

/// Yükleme POST'unda HTTP durumunun yanında sunucunun eylem kodu da gerekir.
public enum YuklemeBaslatmaSonucu: Sendable {
    case tamam(durum: Int, veri: YuklemeDurumu)
    case hata(durum: Int, ileti: String, kod: String?)
}

public func yuklemeOnayiTutar(yazilan: String, ad: String) -> Bool { yazilan == ad }

public func studioAdresi(videoId: String) -> URL? {
    guard videoId.range(of: #"^[A-Za-z0-9_-]{11}\z"#, options: .regularExpression) != nil else { return nil }
    return URL(string: "https://studio.youtube.com/video/\(videoId)/edit")
}

public func yetkiAdresiGuvenli(_ adres: String) -> URL? {
    guard adres.hasPrefix("https://accounts.google.com/"),
          let bilesenler = URLComponents(string: adres),
          bilesenler.scheme == "https", bilesenler.host == "accounts.google.com",
          bilesenler.user == nil, bilesenler.password == nil, bilesenler.port == nil
    else { return nil }
    return bilesenler.url
}

public func yuklemeHataMetni(kod: String, ileti: String) -> String {
    switch kod {
    case "istemci_yok": "Google Cloud istemci dosyası eksik."
    case "yetki_gerekli": "Kanalın YouTube izni yenilenmeli."
    case "kota_doldu": "YouTube kotası doldu. Pasifik saatiyle gece yarısında yenilenir."
    case "yukleme_siniri": "Kanalın günlük YouTube yükleme sınırı doldu."
    case "youtube_reddetti": ileti.isEmpty ? "YouTube yüklemeyi reddetti." : ileti
    case "ag_hatasi": "YouTube bağlantısı tamamlanamadı."
    case "zaten_yuklendi": "Bu video daha önce yüklendi."
    case "kayit_yazilamadi": "Video yüklendi, yerel kayıt yazılamadı."
    case "onay_tutmadi": "Yazılan ad iş adıyla eşleşmiyor."
    default: ileti
    }
}
