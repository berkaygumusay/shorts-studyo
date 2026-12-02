import Foundation

public struct AnimasyonSinifi: Codable, Equatable, Sendable, Identifiable {
    public let kimlik: String
    public let ad: String
    public let programAdi: String
    public let acik: Bool
    public var id: String { kimlik }
    enum CodingKeys: String, CodingKey { case kimlik, ad, programAdi = "program_adi", acik }
}

public struct AnimasyonSiniflari: Decodable, Sendable {
    public let siniflar: [AnimasyonSinifi]
}

public struct AnimasyonOnerisi: Codable, Equatable, Sendable {
    public struct Kaynak: Codable, Equatable, Sendable {
        public let url: String
        public var alanAdi: String? {
            guard let adres = URLComponents(string: url), adres.scheme?.lowercased() == "https",
                  adres.user == nil, adres.password == nil, let host = adres.host, !host.isEmpty else { return nil }
            return host.lowercased()
        }
    }
    public let etkinlik: String
    public let tarih: String?
    public let tarihKesin: Bool
    public let kaynaklar: [Kaynak]
    public let neden: String
    enum CodingKeys: String, CodingKey { case etkinlik, tarih, tarihKesin = "tarih_kesin", kaynaklar, neden }
    public var kaynakAlanAdlari: [String] {
        var gorulen: Set<String> = []
        return kaynaklar.compactMap(\.alanAdi).filter { gorulen.insert($0).inserted }
    }
}

public struct AnimasyonOnerileri: Codable, Equatable, Sendable {
    public let durum: String
    public let oneriler: [AnimasyonOnerisi]
    public let hata: String?
}

public struct AnimasyonPlanOgesi: Codable, Equatable, Sendable, Identifiable {
    public let sira: Int
    public let karakter: String
    public let onerilenYayinTarihi: String?
    public let dogrulanamayan: [String]
    public var id: Int { sira }
    enum CodingKeys: String, CodingKey { case sira, karakter, onerilenYayinTarihi = "onerilen_yayin_tarihi", dogrulanamayan }
}

public struct AnimasyonSeriBaslangici: Decodable, Equatable, Sendable {
    public let seri: String
}

public struct AnimasyonSeriPlani: Decodable, Equatable, Sendable {
    public let bolumler: [AnimasyonPlanOgesi]
}

public struct AnimasyonSerisi: Decodable, Equatable, Sendable {
    public let seri: String?
    public let durum: String
    public let sorular: [String]
    public let plan: AnimasyonSeriPlani?
}

public struct AnimasyonSeriOnayi: Decodable, Equatable, Sendable {
    public let seri: String
    public let bolumler: [String]
}

public struct AnimasyonBolumListesi: Decodable, Sendable {
    public let bolumler: [AnimasyonBolumOzeti]
}

public struct AnimasyonBolumOzeti: Codable, Equatable, Sendable, Identifiable {
    public let bolum: String
    public let seri: String
    public let sinif: String
    public let karakter: String
    public let asama: String
    public let durum: String
    public let guncelleme: String
    public var id: String { bolum }
}

public struct AnimasyonStilOnerisi: Codable, Equatable, Sendable, Identifiable {
    public let id: String
    public let ad: String
    public let aciklama: String?
    public let gerekce: String?
}

public struct AnimasyonStili: Decodable, Equatable, Sendable {
    public let oneriler: [AnimasyonStilOnerisi]?
    public let secim: Secim?

    public struct Secim: Decodable, Equatable, Sendable {
        public let id: String
        public init(from decoder: Decoder) throws {
            if let kimlik = try? decoder.singleValueContainer().decode(String.self) { id = kimlik }
            else { id = try decoder.container(keyedBy: Alan.self).decode(String.self, forKey: .id) }
        }
        private enum Alan: String, CodingKey { case id }
    }
}

public struct AnimasyonUcreti: Decodable, Equatable, Sendable {
    public let ucretliKarakter: Int
    public let onbellekKarakter: Int
    public let tahminiTutar: Tutar?
    enum CodingKeys: String, CodingKey {
        case ucretliKarakter = "ucretli_karakter", onbellekKarakter = "onbellek_karakter", tahminiTutar = "tahmini_tutar"
    }

    public struct Tutar: Decodable, Equatable, Sendable {
        public let deger: Double
        public let paraBirimi: String
        enum CodingKeys: String, CodingKey { case deger, paraBirimi = "para_birimi" }
    }

    public var tahminiTutarMetni: String? {
        guard let tahminiTutar else { return nil }
        let bicim = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "tr_TR"))
        return "Tahmini tutar: ~\(tahminiTutar.deger.formatted(bicim)) \(tahminiTutar.paraBirimi) (kendi girdiğin birim fiyattan; doğrulanmadı)"
    }

    public var metin: String {
        let bicim: IntegerFormatStyle<Int> = .number.locale(Locale(identifier: "tr_TR"))
        return "Cartesia: \(ucretliKarakter.formatted(bicim)) ücretli karakter · \(onbellekKarakter.formatted(bicim)) önbellekten"
    }
}

public struct AnimasyonMetni: Decodable, Equatable, Sendable {
    public let narration: String?
    public let sha: String?
    public let ucret: AnimasyonUcreti?

    private struct Anlatim: Decodable {
        let lines: [Cumle]
    }
    private struct Cumle: Decodable { let text: String }
    private enum Alan: String, CodingKey { case narration, sha, ucret }

    public init(from decoder: Decoder) throws {
        let alanlar = try decoder.container(keyedBy: Alan.self)
        if let metin = try? alanlar.decode(String.self, forKey: .narration) { narration = metin }
        else if let satirlar = try? alanlar.decode([Cumle].self, forKey: .narration) { narration = satirlar.map(\.text).joined(separator: "\n\n") }
        else if let belge = try? alanlar.decode(Anlatim.self, forKey: .narration) { narration = belge.lines.map(\.text).joined(separator: "\n\n") }
        else { narration = nil }
        sha = try? alanlar.decode(String.self, forKey: .sha)
        ucret = try? alanlar.decode(AnimasyonUcreti.self, forKey: .ucret)
    }
}

public struct AnimasyonPaketi: Codable, Equatable, Sendable {
    public let platformlar: [String: String]?
    public let kapak: String?
    public let baslik: String?
    public let aciklama: String?
    public let hashtag: [String]?
}

public struct AnimasyonMedyasi: Decodable, Equatable, Sendable {
    public let anahtarlar: Set<String>
    public let paket: AnimasyonPaketi?

    public init(from decoder: Decoder) throws {
        if let liste = try? decoder.singleValueContainer().decode([String].self) {
            anahtarlar = Set(liste.filter(bolumMedyaAnahtariGecerli)); paket = nil
            return
        }
        let alanlar = try decoder.container(keyedBy: Alan.self)
        anahtarlar = Set(alanlar.allKeys.compactMap { alan in
            guard alan.stringValue != "paket", bolumMedyaAnahtariGecerli(alan.stringValue),
                  (try? alanlar.decode(Bool.self, forKey: alan)) == true || (try? alanlar.decode(String.self, forKey: alan))?.isEmpty == false
            else { return nil }
            return alan.stringValue
        })
        paket = try? alanlar.decode(AnimasyonPaketi.self, forKey: Alan(stringValue: "paket"))
    }

    private struct Alan: CodingKey {
        let stringValue: String
        var intValue: Int? { nil }
        init(stringValue: String) { self.stringValue = stringValue }
        init?(intValue: Int) { return nil }
    }
}

public struct AnimasyonBolumu: Decodable, Equatable, Sendable {
    public let bolum: String
    public let kanal: String
    public let sinif: String
    public let asama: String
    public let durum: String
    private let adimlarVerisi: Adimlar?
    public var adimlar: [String: String]? { adimlarVerisi?.durumlar }

    private enum CodingKeys: String, CodingKey {
        case bolum, kanal, sinif, asama, durum, adimlarVerisi = "adimlar", stil, metin, medya, paket, karakter
    }

    private struct Adimlar: Decodable, Equatable, Sendable {
        let durumlar: [String: String]

        init(from decoder: Decoder) throws {
            // Mevcut bölüm iskeleti boş bir dizi döndürür.
            if let liste = try? decoder.unkeyedContainer(), liste.isAtEnd {
                durumlar = [:]
            } else {
                durumlar = try decoder.singleValueContainer().decode([String: String].self)
            }
        }
    }
    public let stil: AnimasyonStili?
    public let metin: AnimasyonMetni?
    public let medya: AnimasyonMedyasi?
    public let paket: AnimasyonPaketi?
    public let karakter: String?
    public var yayinPaketi: AnimasyonPaketi? { paket ?? medya?.paket }
    public var stilOnayiBekliyor: Bool { ["stil", "stil_onayi"].contains(asama) && durum == "bekliyor" && stil?.secim == nil }
    public var metinOnayiBekliyor: Bool { asama == "metin_onayi" && durum == "bekliyor" }
    public var paketHazir: Bool { asama == "bitti" || (asama == "paket" && durum == "bitti") }
}

public enum AnimasyonAsamasi: String, CaseIterable, Sendable {
    case arastirma, stil, metin, ucret, ses, zamanlama, muzik, render, paket

    public init?(sunucu: String) {
        switch sunucu {
        case "stil_onayi": self = .stil
        case "metin_onayi", "ucret_tahmini": self = .ucret
        case "seslendirme", "seslendir": self = .ses
        case "bitti": self = .paket
        default: self.init(rawValue: sunucu)
        }
    }

    public var ad: String {
        switch self {
        case .arastirma: "Araştırma"
        case .stil: "Stil"
        case .metin: "Metin"
        case .ucret: "Ücret"
        case .ses: "Ses"
        case .zamanlama: "Zamanlama"
        case .muzik: "Müzik"
        case .render: "Render"
        case .paket: "Paket"
        }
    }
}

public func metinOnayiGonderilebilir(bolum: AnimasyonBolumu?, istekSuruyor: Bool = false, kilitli: Bool = false) -> Bool {
    guard !istekSuruyor, !kilitli, bolum?.metinOnayiBekliyor == true, let metin = bolum?.metin,
          let sha = metin.sha, animasyonShaGecerli(sha), let narration = metin.narration,
          !narration.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
          let ucret = metin.ucret, ucret.ucretliKarakter >= 0, ucret.onbellekKarakter >= 0 else { return false }
    return true
}

func animasyonShaGecerli(_ sha: String) -> Bool {
    sha.utf8.count == 64 && sha.utf8.allSatisfy { (48...57).contains($0) || (97...102).contains($0) || (65...70).contains($0) }
}

public func seriOnayiTutar(yazilan: String, seri: String) -> Bool {
    !seri.isEmpty && yazilan.utf8.elementsEqual(seri.utf8)
}

public func bolumMedyaAnahtariGecerli(_ anahtar: String) -> Bool { Istemci.adGecerli(anahtar) }

public enum AnimasyonMetinOnaySonucu: Sendable {
    case sonuc(ApiSonuc<Bos>)
    case metinDegisti
}
