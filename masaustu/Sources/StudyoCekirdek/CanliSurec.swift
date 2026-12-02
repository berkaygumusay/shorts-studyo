import Foundation

public struct OlayIlerlemesi: Codable, Equatable, Sendable {
    public let yuzde: Double?
    public let kalanSureTahminiMs: Double?

    public init(yuzde: Double? = nil, kalanSureTahminiMs: Double? = nil) {
        self.yuzde = yuzde.flatMap { (0...100).contains($0) ? $0 : nil }
        self.kalanSureTahminiMs = kalanSureTahminiMs.flatMap { $0.isFinite && $0 >= 0 ? $0 : nil }
    }

    private enum CodingKeys: String, CodingKey { case yuzde, kalanSureTahminiMs = "kalan_sure_tahmini_ms" }

    public init(from decoder: Decoder) throws {
        let alanlar = try decoder.container(keyedBy: CodingKeys.self)
        self.init(yuzde: try? alanlar.decode(Double.self, forKey: .yuzde),
                  kalanSureTahminiMs: try? alanlar.decode(Double.self, forKey: .kalanSureTahminiMs))
    }

    public func encode(to encoder: Encoder) throws {
        var alanlar = encoder.container(keyedBy: CodingKeys.self)
        try alanlar.encode(yuzde, forKey: .yuzde)
        try alanlar.encode(kalanSureTahminiMs, forKey: .kalanSureTahminiMs)
    }
}

public struct BulunanVideo: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let baslik: String
    public let kanal: String
    public let url: String
    private let kucukResimUrl: String

    public var kucukResimURL: URL? { kucukResim(id) }

    public init(id: String, baslik: String, kanal: String, url: String, kucukResimUrl: String) {
        self.id = id; self.baslik = baslik; self.kanal = kanal; self.url = url; self.kucukResimUrl = kucukResimUrl
    }

    private enum CodingKeys: String, CodingKey { case id, baslik, kanal, url, kucukResimUrl = "kucuk_resim_url" }
}

public enum OlayEki: Codable, Equatable, Sendable {
    case bulunanVideo(BulunanVideo)
    case kesifAsamasi(String)
    case sonKare(anahtar: String, zaman: String)
    case sesZarfi(aralikMs: Int, tepeler: [Float])
    case bilinmeyen(String)

    private enum CodingKeys: String, CodingKey {
        case cesit, asama, anahtar = "medya_anahtari", zaman = "uretim_zamani"
        case aralikMs = "ornek_araligi_ms", tepeler = "tepe_degerleri"
    }

    public init(from decoder: Decoder) throws {
        let alanlar = try decoder.container(keyedBy: CodingKeys.self)
        switch try alanlar.decode(String.self, forKey: .cesit) {
        case "bulunan_video":
            let video = try BulunanVideo(from: decoder)
            guard video.kucukResimURL != nil else { throw Self.gecersiz(.cesit, alanlar) }
            self = .bulunanVideo(video)
        case "kesif_asamasi":
            self = .kesifAsamasi(try alanlar.decode(String.self, forKey: .asama))
        case "son_kare":
            let anahtar = try alanlar.decode(String.self, forKey: .anahtar)
            let zaman = try alanlar.decode(String.self, forKey: .zaman)
            guard medyaAnahtariGecerli(anahtar) else { throw Self.gecersiz(.anahtar, alanlar) }
            guard isoTarih(zaman) != nil else { throw Self.gecersiz(.zaman, alanlar) }
            self = .sonKare(anahtar: anahtar, zaman: zaman)
        case "ses_zarfi":
            let aralik = try alanlar.decode(Int.self, forKey: .aralikMs)
            guard aralik > 0 else { throw Self.gecersiz(.aralikMs, alanlar) }
            var dizi = try alanlar.nestedUnkeyedContainer(forKey: .tepeler)
            var tepeler: [Float] = []
            while !dizi.isAtEnd && tepeler.count < 600 {
                let deger = try dizi.decode(Double.self)
                tepeler.append(Float(min(1, max(0, deger))))
            }
            self = .sesZarfi(aralikMs: aralik, tepeler: tepeler)
        case let cesit:
            self = .bilinmeyen(cesit)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var alanlar = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .bulunanVideo(let video):
            try alanlar.encode("bulunan_video", forKey: .cesit)
            try video.encode(to: encoder)
        case .kesifAsamasi(let asama):
            try alanlar.encode("kesif_asamasi", forKey: .cesit)
            try alanlar.encode(asama, forKey: .asama)
        case .sonKare(let anahtar, let zaman):
            try alanlar.encode("son_kare", forKey: .cesit)
            try alanlar.encode(anahtar, forKey: .anahtar)
            try alanlar.encode(zaman, forKey: .zaman)
        case .sesZarfi(let aralik, let tepeler):
            try alanlar.encode("ses_zarfi", forKey: .cesit)
            try alanlar.encode(aralik, forKey: .aralikMs)
            try alanlar.encode(tepeler, forKey: .tepeler)
        case .bilinmeyen(let cesit):
            try alanlar.encode(cesit, forKey: .cesit)
        }
    }

    private static func gecersiz(_ anahtar: CodingKeys, _ alanlar: KeyedDecodingContainer<CodingKeys>) -> DecodingError {
        .dataCorruptedError(forKey: anahtar, in: alanlar, debugDescription: "Geçersiz canlı olay alanı")
    }
}

public struct SonKare: Hashable, Sendable {
    public let anahtar: String
    public let zaman: String

    public init(anahtar: String, zaman: String) {
        self.anahtar = anahtar; self.zaman = zaman
    }
}

/// Yerel saat üzerinden ilerleyen, sunucudan alınmış bir süre tahmini.
public struct CanliSureTahmini: Equatable, Sendable {
    private let saniye: TimeInterval
    private let alindi: Date

    init?(ms: Double?, alindi: Date) {
        guard let ms, ms.isFinite, ms >= 0 else { return nil }
        self.saniye = ms / 1_000
        self.alindi = alindi
    }

    public func kalan(simdi: Date) -> TimeInterval {
        max(0, saniye - max(0, simdi.timeIntervalSince(alindi)))
    }
}

/// SSE günlüğünden ayrı, her kayıt bağlantısının canlı verisi.
struct CanliSurec: Equatable {
    struct Asama: Equatable {
        let ad: String
        let zaman: Date
    }

    struct Ilerleme: Equatable {
        let deger: OlayIlerlemesi
        let adim: Adim?
        let kalanSure: CanliSureTahmini?
    }

    private(set) var asama: Asama?
    private(set) var bulunanVideolar: [BulunanVideo] = []
    private(set) var ilerleme: Ilerleme?
    private(set) var sonKare: SonKare?
    private(set) var sesZarfi: [Float]?

    init(sesZarfi: [Float]? = nil) { self.sesZarfi = sesZarfi }

    mutating func uygula(_ olay: Olay, alindi: Date) {
        if let deger = olay.ilerleme {
            ilerleme = Ilerleme(deger: deger, adim: olay.adim,
                                kalanSure: CanliSureTahmini(ms: deger.kalanSureTahminiMs, alindi: alindi))
        }
        switch olay.ek {
        case .bulunanVideo(let video):
            guard !bulunanVideolar.contains(where: { $0.id == video.id }) else { return }
            bulunanVideolar.append(video)
            if bulunanVideolar.count > 24 { bulunanVideolar.removeFirst() }
        case .kesifAsamasi(let ad):
            guard let zaman = isoTarih(olay.zaman), asama.map({ $0.zaman <= zaman }) ?? true else { return }
            asama = Asama(ad: ad, zaman: zaman)
        case .sonKare(let anahtar, let zaman):
            if let onceki = sonKare, let oncekiZaman = isoTarih(onceki.zaman),
               let yeniZaman = isoTarih(zaman), yeniZaman < oncekiZaman { return }
            sonKare = SonKare(anahtar: anahtar, zaman: zaman)
        case .sesZarfi(_, let tepeler):
            sesZarfi = tepeler
        case .bilinmeyen, nil:
            break
        }
    }
}
