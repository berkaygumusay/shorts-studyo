import Foundation

public struct StilListesi: Codable, Equatable, Sendable {
    public var ogeler: [StilHazirAyari]

    enum CodingKeys: String, CodingKey { case ogeler }

    public init(ogeler: [StilHazirAyari]) {
        self.ogeler = ogeler
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        ogeler = (try? kutu.decodeIfPresent([StilHazirAyari].self, forKey: .ogeler)) ?? []
    }
}

public struct StilHazirAyari: Codable, Equatable, Sendable {
    public var kimlik: String
    public var ad: String
    public var aciklama: String
    public var hazir: Bool
    public var varsayilan: Bool
    public var renkler: [String: String]
    public var altyazi: StilAltyazi

    public var vurgu: String? { renkler["vurgu"] }

    enum CodingKeys: String, CodingKey { case kimlik, ad, aciklama, hazir, varsayilan, renkler, altyazi }

    public init(kimlik: String, ad: String, aciklama: String, hazir: Bool, varsayilan: Bool,
                renkler: [String: String], altyazi: StilAltyazi) {
        self.kimlik = kimlik
        self.ad = ad
        self.aciklama = aciklama
        self.hazir = hazir
        self.varsayilan = varsayilan
        self.renkler = renkler
        self.altyazi = altyazi
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        kimlik = (try? kutu.decodeIfPresent(String.self, forKey: .kimlik)) ?? ""
        ad = (try? kutu.decodeIfPresent(String.self, forKey: .ad)) ?? ""
        aciklama = (try? kutu.decodeIfPresent(String.self, forKey: .aciklama)) ?? ""
        hazir = (try? kutu.decodeIfPresent(Bool.self, forKey: .hazir)) ?? false
        varsayilan = (try? kutu.decodeIfPresent(Bool.self, forKey: .varsayilan)) ?? false
        altyazi = (try? kutu.decodeIfPresent(StilAltyazi.self, forKey: .altyazi)) ?? StilAltyazi()
        renkler = [:]
        if let renkKutusu = try? kutu.nestedContainer(keyedBy: RenkAnahtari.self, forKey: .renkler) {
            for anahtar in renkKutusu.allKeys {
                if let renk = try? renkKutusu.decode(String.self, forKey: anahtar), renkGecerli(renk) {
                    renkler[anahtar.rawValue] = renk
                }
            }
        }
    }

    private enum RenkAnahtari: String, CodingKey {
        case vurgu, beyaz, gri, kirmizi, siyah, panelZemin = "panel_zemin"
    }
}

public struct StilAltyazi: Codable, Equatable, Sendable {
    public var boyut: Double?
    public var buyukHarf: Bool?
    public var agirlik: String?
    public var etkinRenk: String?
    public var ek: [String: String]

    enum CodingKeys: String, CodingKey {
        case boyut, buyukHarf = "buyuk_harf", agirlik, etkinRenk = "etkin_renk"
    }

    public init(boyut: Double? = nil, buyukHarf: Bool? = nil, agirlik: String? = nil,
                etkinRenk: String? = nil, ek: [String: String] = [:]) {
        self.boyut = boyut
        self.buyukHarf = buyukHarf
        self.agirlik = agirlik
        self.etkinRenk = etkinRenk
        self.ek = ek
    }

    /// Mevcut önizleme verilerinin kullandığı kurucu.
    public init(boy: Int?, buyukHarf: Bool? = nil, ek: [String: String] = [:]) {
        self.init(boyut: boy.map { Double($0) }, buyukHarf: buyukHarf, ek: ek)
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        boyut = try? kutu.decodeIfPresent(Double.self, forKey: .boyut)
        buyukHarf = try? kutu.decodeIfPresent(Bool.self, forKey: .buyukHarf)
        agirlik = try? kutu.decodeIfPresent(String.self, forKey: .agirlik)
        etkinRenk = try? kutu.decodeIfPresent(String.self, forKey: .etkinRenk)
        ek = [:]

        let acikKutu = try decoder.container(keyedBy: KitaplikAnahtari.self)
        for anahtar in acikKutu.allKeys where CodingKeys(rawValue: anahtar.stringValue) == nil {
            if let dize = try? acikKutu.decode(String.self, forKey: anahtar) {
                ek[anahtar.stringValue] = dize
            } else if let mantik = try? acikKutu.decode(Bool.self, forKey: anahtar) {
                ek[anahtar.stringValue] = String(mantik)
            } else if let tamsayi = try? acikKutu.decode(Int64.self, forKey: anahtar) {
                ek[anahtar.stringValue] = String(tamsayi)
            } else if let sayi = try? acikKutu.decode(Double.self, forKey: anahtar) {
                ek[anahtar.stringValue] = String(sayi)
            }
        }
    }

    public func encode(to encoder: Encoder) throws {
        var kutu = encoder.container(keyedBy: CodingKeys.self)
        try kutu.encodeIfPresent(boyut, forKey: .boyut)
        try kutu.encodeIfPresent(buyukHarf, forKey: .buyukHarf)
        try kutu.encodeIfPresent(agirlik, forKey: .agirlik)
        try kutu.encodeIfPresent(etkinRenk, forKey: .etkinRenk)
        var acikKutu = encoder.container(keyedBy: KitaplikAnahtari.self)
        for (anahtar, deger) in ek where CodingKeys(rawValue: anahtar) == nil {
            try acikKutu.encode(deger, forKey: KitaplikAnahtari(stringValue: anahtar))
        }
    }
}

private struct KitaplikAnahtari: CodingKey {
    let stringValue: String
    var intValue: Int? { nil }

    init(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { return nil }
}

public struct MarkaSeti: Codable, Equatable, Sendable {
    public var stil: String?
    public var vurgu: String?
    public var acilis: String?
    public var not: String
    public var sfx: MarkaSfx?

    enum CodingKeys: String, CodingKey { case stil, vurgu, acilis, not, sfx }

    public init(stil: String?, vurgu: String?, acilis: String?, not: String, sfx: MarkaSfx? = nil) {
        self.stil = stil
        self.vurgu = vurgu
        self.acilis = acilis
        self.not = not
        self.sfx = sfx
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        stil = try? kutu.decodeIfPresent(String.self, forKey: .stil)
        vurgu = try? kutu.decodeIfPresent(String.self, forKey: .vurgu)
        acilis = try? kutu.decodeIfPresent(String.self, forKey: .acilis)
        not = (try? kutu.decodeIfPresent(String.self, forKey: .not)) ?? ""
        sfx = try? kutu.decodeIfPresent(MarkaSfx.self, forKey: .sfx)
    }
}

public struct MarkaSfx: Codable, Equatable, Sendable {
    public static let varsayilan = MarkaSfx(kimlik: nil, db: -18)
    public static let dbAraligi: ClosedRange<Double> = -30 ... -6

    public var kimlik: String?
    public var db: Double

    enum CodingKeys: String, CodingKey { case kimlik, db }

    public init(kimlik: String?, db: Double) {
        self.kimlik = kimlik
        self.db = db
    }

    public func encode(to encoder: Encoder) throws {
        var kutu = encoder.container(keyedBy: CodingKeys.self)
        try kutu.encode(kimlik, forKey: .kimlik)
        try kutu.encode(db, forKey: .db)
    }
}

public struct IsSfxSecimi: Codable, Equatable, Sendable {
    public var kimlik: String?
    public var db: Double?

    enum CodingKeys: String, CodingKey { case kimlik, db }

    public init(kimlik: String?, db: Double? = nil) {
        self.kimlik = kimlik
        self.db = db
    }

    public func encode(to encoder: Encoder) throws {
        var kutu = encoder.container(keyedBy: CodingKeys.self)
        try kutu.encode(kimlik, forKey: .kimlik)
        try kutu.encodeIfPresent(db, forKey: .db)
    }
}

public struct MuzikKitapligi: Codable, Equatable, Sendable {
    public var gelenDizin: String
    public var ogeler: [MuzikParcasi]
    public var gelen: [GelenDosya]

    enum CodingKeys: String, CodingKey { case gelenDizin = "gelen_dizin", ogeler, gelen }

    public init(gelenDizin: String, ogeler: [MuzikParcasi], gelen: [GelenDosya]) {
        self.gelenDizin = gelenDizin
        self.ogeler = ogeler
        self.gelen = gelen
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        gelenDizin = (try? kutu.decodeIfPresent(String.self, forKey: .gelenDizin)) ?? ""
        ogeler = (try? kutu.decodeIfPresent([MuzikParcasi].self, forKey: .ogeler)) ?? []
        gelen = (try? kutu.decodeIfPresent([GelenDosya].self, forKey: .gelen)) ?? []
    }
}

public struct MuzikParcasi: Codable, Equatable, Sendable {
    public var kimlik: String
    public var ad: String
    public var sanatci: String
    public var sureSn: Double?
    public var lisans: MuzikLisansi
    public var bpm: Double?
    public var kullanim: Int
    public var eklendi: String
    public var tur: String

    public var isteSecilebilir: Bool { tur == "muzik" }
    static let isteSecilemezIletisi = "Ses efekti işe müzik olarak seçilemez"

    enum CodingKeys: String, CodingKey { case kimlik, ad, sanatci, sureSn = "sure_sn", lisans, bpm, kullanim, eklendi, tur }

    public init(kimlik: String, ad: String, sanatci: String, sureSn: Double?, lisans: MuzikLisansi,
                bpm: Double?, kullanim: Int, eklendi: String, tur: String = "muzik") {
        self.kimlik = kimlik
        self.ad = ad
        self.sanatci = sanatci
        self.sureSn = sureSn
        self.lisans = lisans
        self.bpm = bpm
        self.kullanim = kullanim
        self.eklendi = eklendi
        self.tur = tur
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        kimlik = (try? kutu.decodeIfPresent(String.self, forKey: .kimlik)) ?? ""
        ad = (try? kutu.decodeIfPresent(String.self, forKey: .ad)) ?? ""
        sanatci = (try? kutu.decodeIfPresent(String.self, forKey: .sanatci)) ?? ""
        sureSn = try? kutu.decodeIfPresent(Double.self, forKey: .sureSn)
        lisans = (try? kutu.decodeIfPresent(MuzikLisansi.self, forKey: .lisans)) ?? MuzikLisansi()
        bpm = try? kutu.decodeIfPresent(Double.self, forKey: .bpm)
        kullanim = (try? kutu.decodeIfPresent(Int.self, forKey: .kullanim)) ?? 0
        eklendi = (try? kutu.decodeIfPresent(String.self, forKey: .eklendi)) ?? ""
        tur = (try? kutu.decodeIfPresent(String.self, forKey: .tur)) ?? "muzik"
    }
}

public struct MuzikLisansi: Codable, Equatable, Sendable {
    public var tur: String
    public var kaynak: String
    public var not: String

    enum CodingKeys: String, CodingKey { case tur, kaynak, not }

    public init(tur: String = "", kaynak: String = "", not: String = "") {
        self.tur = tur
        self.kaynak = kaynak
        self.not = not
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        tur = (try? kutu.decodeIfPresent(String.self, forKey: .tur)) ?? ""
        kaynak = (try? kutu.decodeIfPresent(String.self, forKey: .kaynak)) ?? ""
        not = (try? kutu.decodeIfPresent(String.self, forKey: .not)) ?? ""
    }
}

public struct GelenDosya: Codable, Equatable, Sendable {
    public var dosya: String
    public var boyut: Int64

    enum CodingKeys: String, CodingKey { case dosya, boyut }

    public init(dosya: String, boyut: Int64) {
        self.dosya = dosya
        self.boyut = boyut
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        dosya = (try? kutu.decodeIfPresent(String.self, forKey: .dosya)) ?? ""
        boyut = (try? kutu.decodeIfPresent(Int64.self, forKey: .boyut)) ?? 0
    }
}

public struct IsMuzigi: Codable, Equatable, Sendable {
    public var kimlik: String?
    public var ad: String?
    public var gecici: Bool

    enum CodingKeys: String, CodingKey { case kimlik, ad, gecici }

    public init(kimlik: String?, ad: String?, gecici: Bool) {
        self.kimlik = kimlik
        self.ad = ad
        self.gecici = gecici
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        kimlik = try? kutu.decodeIfPresent(String.self, forKey: .kimlik)
        ad = try kutu.decodeIfPresent(String.self, forKey: .ad)
        gecici = try kutu.decode(Bool.self, forKey: .gecici)
    }
}

public func renkGecerli(_ hex: String?) -> Bool {
    hex?.range(of: #"^#[0-9A-Fa-f]{6}\z"#, options: .regularExpression) != nil
}

public func stilDegistirilebilir(_ k: IsKaydi) -> Bool {
    k.asama != .bitti && k.adimlar[.kurgu] != .bitti
}

public func muzikDegistirilebilir(_ k: IsKaydi, bitmisteDegistirmeVar: Bool = false) -> Bool {
    if k.asama == .bitti { return bitmisteDegistirmeVar }
    return k.adimlar[.kur] != .bitti
}

public let ACILIS_KALIPLARI: [(kimlik: String, ad: String)] = [
    ("soguk-acilis", "Soğuk açılış"),
    ("yakinlasma", "Yakınlaşma"),
    ("soru-karti", "Soru kartı"),
]

public let MUZIK_DB_ARALIGI: ClosedRange<Double> = -30 ... -6
public let MUZIK_OFSET_ARALIGI: ClosedRange<Double> = 0 ... 600

public func muzikAlGecerli(dosya: String, ad: String, lisansTur: String, lisansKaynak: String) -> Bool {
    !dosya.isEmpty && !ad.isEmpty
        && !lisansTur.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        && !lisansKaynak.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
}
