import Foundation

public let YOUTUBE_NOTU = "YouTube'a yüklenmiş videolar silinmez"

public struct SilmeOgesi: Decodable, Equatable, Sendable {
    public var yol: String
    public var dizin: Bool
    public var boyut: Int64?

    public init(yol: String, dizin: Bool, boyut: Int64?) {
        self.yol = yol
        self.dizin = dizin
        self.boyut = boyut
    }

    private enum CodingKeys: String, CodingKey { case yol, tur, boyut }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        yol = try c.decode(String.self, forKey: .yol)
        dizin = (try? c.decode(String.self, forKey: .tur)) == "dizin"
        boyut = try? c.decode(Int64.self, forKey: .boyut)
    }
}

public struct SilmeOnizlemesi: Decodable, Equatable, Sendable {
    public var kimlik: String
    public var baslik: String?
    public var ogeler: [SilmeOgesi]
    public var toplamBayt: Int64?
    public var paketVar: Bool?
    public var uyarilar: [String]

    /// Sunucu YouTube notuyla başlayan bir uyarı zaten verdiyse yazımını korur.
    public var gosterilecekUyarilar: [String] {
        let turkce = Locale(identifier: "tr")
        let secenekler: String.CompareOptions = [.anchored, .caseInsensitive]
        let youtubeNotuVar = uyarilar.contains { uyari in
            let metin = uyari.trimmingCharacters(in: .whitespacesAndNewlines)
            return metin.range(of: YOUTUBE_NOTU, options: secenekler) != nil
                || metin.range(of: YOUTUBE_NOTU, options: secenekler, locale: turkce) != nil
        }
        return youtubeNotuVar ? uyarilar : [YOUTUBE_NOTU] + uyarilar
    }

    public init(kimlik: String, baslik: String?, ogeler: [SilmeOgesi], toplamBayt: Int64?, paketVar: Bool?, uyarilar: [String]) {
        self.kimlik = kimlik
        self.baslik = baslik
        self.ogeler = ogeler
        self.toplamBayt = toplamBayt
        self.paketVar = paketVar
        self.uyarilar = uyarilar
    }

    private enum CodingKeys: String, CodingKey {
        case ad, kimlik, baslik, ogeler, toplamBayt = "toplam_bayt", paketVar = "paket_var", uyari
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        kimlik = try (try? c.decode(String.self, forKey: .kimlik)) ?? c.decode(String.self, forKey: .ad)
        let paketAdi = c.contains(.kimlik) ? (try? c.decode(String.self, forKey: .ad)) : nil
        baslik = (try? c.decode(String.self, forKey: .baslik)) ?? paketAdi
        ogeler = c.b4Dizisi(SilmeOgesi.self, forKey: .ogeler)
        toplamBayt = try? c.decode(Int64.self, forKey: .toplamBayt)
        paketVar = try? c.decode(Bool.self, forKey: .paketVar)
        uyarilar = c.b4Dizisi(String.self, forKey: .uyari)
    }
}

public struct SilmeYaniti: Decodable, Equatable, Sendable {
    public var silindi: Bool

    public init(silindi: Bool) { self.silindi = silindi }

    private enum CodingKeys: String, CodingKey { case silindi }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        silindi = (try? c.decode(Bool.self, forKey: .silindi)) ?? false
    }
}

public struct BaslikYaniti: Decodable, Equatable, Sendable {
    public var ad: String
    public var baslik: String

    public init(ad: String, baslik: String) {
        self.ad = ad
        self.baslik = baslik
    }
}

public enum SilmeHedefi: Hashable, Sendable {
    case `is`(ad: String, baslik: String)
    case paket(kimlik: String, ad: String)

    public var kimlik: String {
        switch self {
        case .is(let ad, _): return ad
        case .paket(let kimlik, _): return kimlik
        }
    }

    public var gorunenAd: String {
        switch self {
        case .is(_, let baslik): return baslik
        case .paket(_, let ad): return ad
        }
    }

    public var rota: Rota {
        switch self {
        case .is(let ad, _): return .isKaydi(ad)
        case .paket(let kimlik, _): return .paket(kimlik)
        }
    }

    public var yetenek: String {
        switch self {
        case .is: return "is_sil"
        case .paket: return "paket_sil"
        }
    }
}

public enum SilmeUygunlugu: Equatable, Sendable {
    case uygun, calisiyor, sirada

    var neden: String? {
        switch self {
        case .calisiyor: return "Çalışan iş silinemez"
        case .sirada: return "Kuyruktaki iş silinemez; önce kuyruktan çıkar"
        case .uygun: return nil
        }
    }
}

public struct KenarMenusu: Equatable, Sendable {
    public var yenidenAdlandir: Bool
    public var sil: SilmeUygunlugu?
    public var hedef: SilmeHedefi

    public var silmeNedeni: String? { sil?.neden }
}

public func kenarMenusu(kayit: KenarKaydi, durum: DurumYaniti?, yetenek: (String) -> Bool) -> KenarMenusu? {
    guard durum?.kilitli != true, kayit.bolum == .tamamlanmayan || kayit.bolum == .video else { return nil }
    let hedef: SilmeHedefi
    let yenidenAdlandir: Bool
    let uygunluk: SilmeUygunlugu
    switch kayit.rota {
    case .isKaydi(let ad):
        hedef = .is(ad: ad, baslik: kayit.ad)
        yenidenAdlandir = yetenek("is_yeniden_adlandir")
        uygunluk = isSilmeUygunlugu(ad: ad, durum: durum)
    case .paket(let kimlik):
        hedef = .paket(kimlik: kimlik, ad: kayit.ad)
        yenidenAdlandir = false
        uygunluk = .uygun
    default:
        return nil
    }
    let sil = yetenek(hedef.yetenek) ? uygunluk : nil
    guard yenidenAdlandir || sil != nil else { return nil }
    return KenarMenusu(yenidenAdlandir: yenidenAdlandir, sil: sil, hedef: hedef)
}

func isSilmeUygunlugu(ad: String, durum: DurumYaniti?) -> SilmeUygunlugu {
    if durum?.sira.calisanEtiketleri.contains(where: { siraEtiketiIsAdi($0) == ad }) == true { return .calisiyor }
    if durum?.sira.bekleyenler.contains(where: { siraEtiketiIsAdi($0) == ad }) == true { return .sirada }
    switch durum?.isler.first(where: { $0.ad == ad })?.durum {
    case .calisiyor: return .calisiyor
    case .sirada: return .sirada
    default: return .uygun
    }
}

func siraEtiketiIsAdi(_ etiket: String) -> String? {
    let alanlar = etiket.split(separator: ":", maxSplits: 2, omittingEmptySubsequences: false)
    guard alanlar.count >= 2, !alanlar[1].isEmpty else { return nil }
    switch alanlar[0] {
    case "is", "taslak", "muzik", "varyant": return String(alanlar[1])
    default: return nil
    }
}
