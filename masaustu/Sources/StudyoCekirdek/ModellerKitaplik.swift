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
        if let renkKutusu = try? kutu.nestedContainer(keyedBy: KitaplikAnahtari.self, forKey: .renkler) {
            for anahtar in renkKutusu.allKeys {
                renkler[anahtar.stringValue] = try? renkKutusu.decode(String.self, forKey: anahtar)
            }
        }
    }
}

public struct StilAltyazi: Codable, Equatable, Sendable {
    public var boy: Int?
    public var buyukHarf: Bool?
    public var ek: [String: String]

    enum CodingKeys: String, CodingKey { case boy, buyukHarf = "buyuk_harf" }

    public init(boy: Int? = nil, buyukHarf: Bool? = nil, ek: [String: String] = [:]) {
        self.boy = boy
        self.buyukHarf = buyukHarf
        self.ek = ek
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        boy = try? kutu.decodeIfPresent(Int.self, forKey: .boy)
        buyukHarf = try? kutu.decodeIfPresent(Bool.self, forKey: .buyukHarf)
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
        var kutu = encoder.container(keyedBy: KitaplikAnahtari.self)
        try kutu.encodeIfPresent(boy, forKey: KitaplikAnahtari(stringValue: CodingKeys.boy.rawValue))
        try kutu.encodeIfPresent(buyukHarf, forKey: KitaplikAnahtari(stringValue: CodingKeys.buyukHarf.rawValue))
        for (anahtar, deger) in ek where CodingKeys(rawValue: anahtar) == nil {
            try kutu.encode(deger, forKey: KitaplikAnahtari(stringValue: anahtar))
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

    enum CodingKeys: String, CodingKey { case stil, vurgu, acilis, not }

    public init(stil: String?, vurgu: String?, acilis: String?, not: String) {
        self.stil = stil
        self.vurgu = vurgu
        self.acilis = acilis
        self.not = not
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        stil = try? kutu.decodeIfPresent(String.self, forKey: .stil)
        vurgu = try? kutu.decodeIfPresent(String.self, forKey: .vurgu)
        acilis = try? kutu.decodeIfPresent(String.self, forKey: .acilis)
        not = (try? kutu.decodeIfPresent(String.self, forKey: .not)) ?? ""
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

    enum CodingKeys: String, CodingKey { case kimlik, ad, sanatci, sureSn = "sure_sn", lisans, bpm, kullanim, eklendi }

    public init(kimlik: String, ad: String, sanatci: String, sureSn: Double?, lisans: MuzikLisansi,
                bpm: Double?, kullanim: Int, eklendi: String) {
        self.kimlik = kimlik
        self.ad = ad
        self.sanatci = sanatci
        self.sureSn = sureSn
        self.lisans = lisans
        self.bpm = bpm
        self.kullanim = kullanim
        self.eklendi = eklendi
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
    public var ad: String
    public var gecici: Bool

    enum CodingKeys: String, CodingKey { case kimlik, ad, gecici }

    public init(kimlik: String?, ad: String, gecici: Bool) {
        self.kimlik = kimlik
        self.ad = ad
        self.gecici = gecici
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        kimlik = try? kutu.decodeIfPresent(String.self, forKey: .kimlik)
        ad = try kutu.decode(String.self, forKey: .ad)
        gecici = try kutu.decode(Bool.self, forKey: .gecici)
    }
}

public func renkGecerli(_ hex: String?) -> Bool {
    hex?.range(of: #"^#[0-9A-Fa-f]{6}\z"#, options: .regularExpression) != nil
}
