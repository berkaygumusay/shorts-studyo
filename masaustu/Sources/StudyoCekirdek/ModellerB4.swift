import Foundation

public struct DegisimDurumu: Codable, Equatable, Sendable {
    public var durum: String
    public var hata: String?
    public var muzik: IsMuzigi?
    public var sira: Int?
    public var eskiyecekVaryant: Int?

    public var suruyor: Bool { durum == "sirada" || durum == "calisiyor" }

    enum CodingKeys: String, CodingKey { case durum, hata, muzik, sira, eskiyecekVaryant = "eskiyecek_varyant" }

    public init(durum: String, hata: String? = nil, muzik: IsMuzigi? = nil, sira: Int? = nil,
                eskiyecekVaryant: Int? = nil) {
        self.durum = durum
        self.hata = hata
        self.muzik = muzik
        self.sira = sira
        self.eskiyecekVaryant = eskiyecekVaryant
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        durum = try kutu.decode(String.self, forKey: .durum)
        hata = try kutu.decodeIfPresent(String.self, forKey: .hata)
        muzik = try kutu.decodeIfPresent(IsMuzigi.self, forKey: .muzik)
        sira = try kutu.decodeIfPresent(Int.self, forKey: .sira)
        eskiyecekVaryant = try? kutu.decode(Int.self, forKey: .eskiyecekVaryant)
    }
}

public enum DurdurSonucu: Equatable, Sendable {
    case tamam(durum: Int, kayit: IsKaydi, uyari: String?)
    case varyantCalisiyor(String)
    case hata(durum: Int, ileti: String)
}

public struct KanitDefteri: Decodable, Equatable, Sendable {
    public let iddialar: [KanitIddiasi]
    public let cumleler: [String]

    enum CodingKeys: String, CodingKey { case iddialar, cumleler }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        iddialar = kutu.b4Dizisi(KanitIddiasi.self, forKey: .iddialar)
        let cumleler = (try? kutu.decode([B4DiziOgesi<String>].self, forKey: .cumleler)) ?? []
        self.cumleler = cumleler.map { $0.deger ?? "" }
    }
}

public struct KanitIddiasi: Decodable, Equatable, Sendable {
    public let iddia: String
    public let durum: IddiaDurumu
    public let kaynak: String?
    public let zaman: Double?
    public let url: String?
    public let cumleler: [Int]

    enum CodingKeys: String, CodingKey { case iddia, durum, kaynak, zaman, url, cumleler }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        iddia = try kutu.decode(String.self, forKey: .iddia)
        durum = (try? kutu.decode(IddiaDurumu.self, forKey: .durum)) ?? .bilinmiyor
        kaynak = try? kutu.decode(String.self, forKey: .kaynak)
        zaman = try? kutu.decode(Double.self, forKey: .zaman)
        url = try? kutu.decode(String.self, forKey: .url)
        cumleler = kutu.b4Dizisi(Int.self, forKey: .cumleler)
    }
}

public struct YayinPaketi: Codable, Equatable, Sendable {
    public var basliklar: [String]
    public var aciklama: String?
    public var sabitYorum: String?
    public var hashtag: [String]
    public var altyaziSrt: String?
    public var kapakAdaylari: [KapakAdayi]
    public var izinler: [KanalIzni]
    public var varyasyonlar: YayinVaryasyonlari?
    public var secim: YayinSecimi?

    enum CodingKeys: String, CodingKey {
        case basliklar, aciklama, sabitYorum = "sabit_yorum", hashtag, altyaziSrt = "altyazi_srt"
        case kapakAdaylari = "kapak_adaylari", izinler, varyasyonlar, secim
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        basliklar = kutu.b4Dizisi(String.self, forKey: .basliklar)
        aciklama = try? kutu.decode(String.self, forKey: .aciklama)
        sabitYorum = try? kutu.decode(String.self, forKey: .sabitYorum)
        hashtag = kutu.b4Dizisi(String.self, forKey: .hashtag)
        altyaziSrt = try? kutu.decode(String.self, forKey: .altyaziSrt)
        kapakAdaylari = kutu.b4Dizisi(KapakAdayi.self, forKey: .kapakAdaylari)
        izinler = kutu.b4Dizisi(KanalIzni.self, forKey: .izinler)
        varyasyonlar = try? kutu.decode(YayinVaryasyonlari.self, forKey: .varyasyonlar)
        secim = try? kutu.decode(YayinSecimi.self, forKey: .secim)
    }
}

public struct YayinVaryasyonlari: Codable, Equatable, Sendable {
    public var basliklar: [String]
    public var aciklamalar: [String]
    public var hashtag: [HashtagOnerisi]
}

public struct HashtagOnerisi: Codable, Equatable, Sendable {
    public enum Kaynak: String, Codable, Equatable, Sendable { case konu, guncel }

    public var etiket: String
    public var neden: String
    public var kaynak: Kaynak
}

public struct YayinSecimi: Codable, Equatable, Sendable {
    public var baslik: String
    public var aciklama: String
    public var hashtag: [String]
    public var kapak: Int
}

public struct YayinSecimGovdesi: Encodable, Equatable, Sendable {
    public var baslik: String?
    public var aciklama: String?
    public var hashtag: [String]?
    public var kapak: Int?

    public init(baslik: String? = nil, aciklama: String? = nil, hashtag: [String]? = nil, kapak: Int? = nil) {
        self.baslik = baslik
        self.aciklama = aciklama
        self.hashtag = hashtag
        self.kapak = kapak
    }

    public func degisenAlanlar(onceki: Self) -> Self {
        .init(baslik: baslik == onceki.baslik ? nil : baslik,
              aciklama: aciklama == onceki.aciklama ? nil : aciklama,
              hashtag: hashtag == onceki.hashtag ? nil : hashtag,
              kapak: kapak == onceki.kapak ? nil : kapak)
    }
}

public func yayinSecimHatasi(_ govde: YayinSecimGovdesi) -> String? {
    if let baslik = govde.baslik, baslik.utf16.count > 100 { return "Başlık en çok 100 karakter olabilir." }
    if let aciklama = govde.aciklama, aciklama.utf16.count > 5000 { return "Açıklama en çok 5000 karakter olabilir." }
    if let hashtag = govde.hashtag {
        if hashtag.count > 15 { return "En çok 15 hashtag seçilebilir." }
        if !hashtag.allSatisfy(yayinHashtagiGecerli) {
            return "Hashtag # ile başlamalı, yalnız harf ve rakam içermeli ve en çok 40 karakter olmalı."
        }
    }
    return nil
}

private func yayinHashtagiGecerli(_ etiket: String) -> Bool {
    guard etiket.first == "#", (2...40).contains(etiket.count) else { return false }
    return etiket.dropFirst().unicodeScalars.allSatisfy {
        switch $0.properties.generalCategory {
        case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter, .decimalNumber: true
        default: false
        }
    }
}

public struct KapakAdayi: Codable, Equatable, Sendable {
    public var zaman: Double?
    public var medya: String?
    public var netlik: Double?

    /// Sunucu eksik adayları atlayabildiğinden paket numarası dizi konumundan ayrı tutulur.
    public var sira: Int? {
        guard let parca = medya?.split(separator: "/").last, parca.hasPrefix("kapak-"),
              let sira = Int(parca.dropFirst("kapak-".count)), (1...6).contains(sira) else { return nil }
        return sira
    }

    public init(zaman: Double?, medya: String?, netlik: Double?) {
        self.zaman = zaman
        self.medya = medya
        self.netlik = netlik
    }
}

public struct KanalIzni: Codable, Equatable, Sendable {
    public var kanal: String?
    public var url: String?
    public var durum: String
    public var istekTarihi: String?
    public var cevap: String?

    enum CodingKeys: String, CodingKey { case kanal, url, durum, istekTarihi = "istek_tarihi", cevap }
}

public struct TodoListesi: Codable, Equatable, Sendable {
    public var ogeler: [Todo]
    public var oneriler: [TodoOnerisi]

    enum CodingKeys: String, CodingKey { case ogeler, oneriler }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        ogeler = kutu.b4Dizisi(Todo.self, forKey: .ogeler)
        oneriler = kutu.b4Dizisi(TodoOnerisi.self, forKey: .oneriler)
    }
}

public struct Todo: Codable, Equatable, Sendable {
    public var kimlik: String
    public var metin: String
    public var bitti: Bool
    public var `is`: String?
    public var sira: Int
    public var olusturma: String
    public var guncelleme: String

    public init(kimlik: String, metin: String, bitti: Bool, is isAdi: String?, sira: Int, olusturma: String, guncelleme: String) {
        self.kimlik = kimlik
        self.metin = metin
        self.bitti = bitti
        self.is = isAdi
        self.sira = sira
        self.olusturma = olusturma
        self.guncelleme = guncelleme
    }
}

public struct TodoOnerisi: Codable, Equatable, Sendable {
    public var tur: String
    public var metin: String
    public var `is`: String?

    public init(tur: String, metin: String, is isAdi: String?) {
        self.tur = tur
        self.metin = metin
        self.is = isAdi
    }
}

public struct KuyrukDurumu: Codable, Equatable, Sendable {
    public var calisan: KuyrukOgesi?
    public var bekleyenler: [KuyrukOgesi]
    public var calisanlar: [KuyrukOgesi]?

    enum CodingKeys: String, CodingKey { case calisan, bekleyenler, calisanlar }

    public init(calisan: KuyrukOgesi?, bekleyenler: [KuyrukOgesi], calisanlar: [KuyrukOgesi]? = nil) {
        self.calisan = calisan
        self.bekleyenler = bekleyenler
        self.calisanlar = calisanlar
    }

    public var etkinCalisanlar: [KuyrukOgesi] { calisanlar ?? calisan.map { [$0] } ?? [] }

    /// Sunucu bekleyen etiketlerin tamamını, tekrarlarıyla birlikte doğrular.
    public var siralamaEtiketleri: [String] { bekleyenler.filter(\.siralanabilir).map(\.etiket) }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        calisan = try? kutu.decode(KuyrukOgesi.self, forKey: .calisan)
        calisanlar = try? kutu.decodeIfPresent([KuyrukOgesi].self, forKey: .calisanlar)
        bekleyenler = kutu.b4Dizisi(KuyrukOgesi.self, forKey: .bekleyenler)
    }
}

public struct KuyrukOgesi: Codable, Equatable, Sendable {
    public var etiket: String
    public var tur: String
    public var ad: String?
    public var baslik: String?
    public var sira: Int
    public var asama: String?
    public var tahminMs: Int?
    public var serit: String?
    public var siralanabilir: Bool { sira != 0 }

    enum CodingKeys: String, CodingKey { case etiket, tur, ad, baslik, sira, asama, serit, tahminMs = "tahmin_ms" }

    public init(etiket: String, tur: String, ad: String?, baslik: String?, sira: Int, asama: String?, tahminMs: Int?, serit: String? = nil) {
        self.etiket = etiket
        self.tur = tur
        self.ad = ad
        self.baslik = baslik
        self.sira = sira
        self.asama = asama
        self.tahminMs = tahminMs
        self.serit = serit
    }
}

public struct VaryantListesi: Codable, Equatable, Sendable {
    public static let VARYANT_EN_COK = 3

    public var ogeler: [Varyant]
    public var adaylar: [VaryantAdayi]
    public var ucret: VaryantUcreti
    public var kaynaklarVar: Bool

    enum CodingKeys: String, CodingKey { case ogeler, adaylar, ucret, kaynaklarVar = "kaynaklar_var" }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        ogeler = kutu.b4Dizisi(Varyant.self, forKey: .ogeler)
        adaylar = kutu.b4Dizisi(VaryantAdayi.self, forKey: .adaylar)
        ucret = (try? kutu.decode(VaryantUcreti.self, forKey: .ucret)) ?? VaryantUcreti(saglayici: nil, karakter: nil)
        kaynaklarVar = (try? kutu.decode(Bool.self, forKey: .kaynaklarVar)) ?? false
    }
}

/// Ana video değişince eskiyecek (geçersiz olacak) bitmiş kanca varyantı sayısı.
/// `sunucu` verilirse o kullanılır (negatifse 0); yoksa listedeki `durum == "bitti"` öğeler sayılır; liste de yoksa nil.
public func eskiyecekVaryantSayisi(sunucu: Int? = nil, liste: VaryantListesi?) -> Int? {
    if let sunucu { return max(0, sunucu) }
    return liste?.ogeler.filter { $0.durum == "bitti" }.count
}

/// Sayı > 0 ise uyarı metni, değilse nil.
public func varyantEskimeUyarisi(_ sayi: Int?) -> String? {
    guard let sayi, sayi > 0 else { return nil }
    return "Bu işlem \(sayi) bitmiş kanca varyantını geçersiz yapar; videoları silinir ve kullanılan haklar geri gelmez. Ücretli sesler korunur ama şimdilik yeniden kullanılamaz."
}

public struct Varyant: Codable, Equatable, Sendable {
    public var kimlik: String
    public var kanca: String
    public var durum: String
    public var sureSn: Double?
    public var kontrol: VaryantKontrol?
    public var hata: String?
    public var medya: String?
    public var olusturma: String

    enum CodingKeys: String, CodingKey { case kimlik, kanca, durum, sureSn = "sure_sn", kontrol, hata, medya, olusturma }

    public init(kimlik: String, kanca: String, durum: String, sureSn: Double?, kontrol: VaryantKontrol?, hata: String?,
                medya: String?, olusturma: String) {
        self.kimlik = kimlik
        self.kanca = kanca
        self.durum = durum
        self.sureSn = sureSn
        self.kontrol = kontrol
        self.hata = hata
        self.medya = medya
        self.olusturma = olusturma
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        kimlik = try kutu.decode(String.self, forKey: .kimlik)
        kanca = try kutu.decode(String.self, forKey: .kanca)
        durum = try kutu.decode(String.self, forKey: .durum)
        sureSn = try? kutu.decode(Double.self, forKey: .sureSn)
        kontrol = try? kutu.decode(VaryantKontrol.self, forKey: .kontrol)
        hata = try? kutu.decode(String.self, forKey: .hata)
        medya = try? kutu.decode(String.self, forKey: .medya)
        olusturma = try kutu.decode(String.self, forKey: .olusturma)
    }
}

public struct VaryantKontrol: Codable, Equatable, Sendable {
    public var gecti: Bool?
    public var dusen: Int
    public var uyari: Int
}

public struct VaryantAdayi: Codable, Equatable, Sendable {
    public var sira: Int
    public var kanca: String
    public var gecerli: Bool
    public var neden: String?
    public var karakter: Int?

    public init(sira: Int, kanca: String, gecerli: Bool, neden: String?, karakter: Int? = nil) {
        self.sira = sira
        self.kanca = kanca
        self.gecerli = gecerli
        self.neden = neden
        self.karakter = karakter
    }
}

public struct VaryantUcreti: Codable, Equatable, Sendable {
    public var saglayici: String?
    public var karakter: Int?
    public var govdeKarakter: Int?

    enum CodingKeys: String, CodingKey { case saglayici, karakter, govdeKarakter = "govde_karakter" }

    public init(saglayici: String?, karakter: Int?, govdeKarakter: Int? = nil) {
        self.saglayici = saglayici
        self.karakter = karakter
        self.govdeKarakter = govdeKarakter
    }
}

public func kancaTekCumleMi(_ s: String) -> Bool {
    let metin = jsKirp(s)
    guard !metin.isEmpty, s.rangeOfCharacter(from: .newlines) == nil else { return false }
    // Boşluk ve büyük harfle başlayan devamı ikinci cümle say; 3.5 içindeki noktayı ayırma.
    let ikinciCumleVeyaIsaretObegi = #"[.!?…]\s+(?:\p{Lu}|[.!?…]+$)"#
    return metin.range(of: ikinciCumleVeyaIsaretObegi, options: .regularExpression) == nil
}

public func varyantKarakterSayisi(kanca: String, aday: VaryantAdayi, ucret: VaryantUcreti) -> Int? {
    if tamEsit(kanca, aday.kanca) { return aday.karakter }
    guard let govdeKarakter = ucret.govdeKarakter else { return nil }
    // Sunucu Array.from ile Unicode kod noktalarını ve gövde boşken de ayırıcı boşluğu sayar.
    return jsKirp(kanca).unicodeScalars.count + 1 + govdeKarakter
}

// Çözülemeyen tek bir öğe dizinin kalanını düşürmez.
private struct B4DiziOgesi<T: Decodable>: Decodable {
    let deger: T?

    init(from decoder: Decoder) throws {
        deger = try? T(from: decoder)
    }
}

extension KeyedDecodingContainer {
    func b4Dizisi<T: Decodable>(_ tur: T.Type, forKey anahtar: Key) -> [T] {
        let ogeler = (try? decode([B4DiziOgesi<T>].self, forKey: anahtar)) ?? []
        return ogeler.compactMap(\.deger)
    }
}
