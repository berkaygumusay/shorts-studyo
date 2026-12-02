import Foundation

public struct KardesIs: Codable, Equatable, Sendable {
    public let grup: String
    public let sira: Int

    public init(grup: String, sira: Int) {
        self.grup = grup
        self.sira = sira
    }
}

public struct KarsilastirmaYaniti: Decodable, Equatable, Sendable {
    public let grup: String
    public let isler: [KarsilastirmaIsi]
}

public struct KarsilastirmaIsi: Decodable, Equatable, Sendable, Identifiable {
    public let ad: String
    public let baslik: String
    public let asama: Asama
    public let durum: IsDurumu
    public let kanca: String?
    public let sure: Double?
    public let kontrol: KarsilastirmaKontrolu?
    public let ozgunluk: [KarsilastirmaOlcumu]
    public let kaynakOrtusme: Double?
    public let yukleme: YuklemeKaydi?

    public var id: String { ad }

    enum CodingKeys: String, CodingKey {
        case ad, baslik, asama, durum, kanca, sure, kontrol, ozgunluk, yukleme
        case kaynakOrtusme = "kaynak_ortusme"
    }
}

public struct KarsilastirmaKontrolu: Decodable, Equatable, Sendable {
    public let dusen: Int
    public let uyari: Int
}

public struct KarsilastirmaOlcumu: Decodable, Equatable, Sendable {
    public let ad: String
    public let deger: Deger?
    public let birim: String

    public enum Deger: Decodable, Equatable, Sendable {
        case sayi(Double), metin(String)

        public init(from decoder: Decoder) throws {
            let kutu = try decoder.singleValueContainer()
            if let sayi = try? kutu.decode(Double.self) {
                self = .sayi(sayi)
            } else {
                self = .metin(try kutu.decode(String.self))
            }
        }
    }

    public var etiket: String {
        switch ad {
        case "analiz_katmani": "Analiz katmanı"
        case "cekim_sayisi": "Çekim sayısı"
        case "ortalama_cekim_sn": "Ortalama çekim süresi"
        case "cekim_sure_ss": "Çekim sürelerinin standart sapması"
        case "katmanli_pay": "Katmanlı çekim payı"
        case "kart_sayisi": "Kanıt kartı sayısı"
        case "acilis": "Açılış kalıbı"
        case "ritim": "Ritim kalıbı"
        case "kart": "Kart kalıbı"
        case "stil_hazir": "Hazır stil"
        case "muzik": "Müzik"
        default: ad
        }
    }
}

public func ekVideoAcilabilir(ayar: UretimAyari?, kardesSayisi: Int, yetenek: Bool, kilitli: Bool) -> Bool {
    yetenek && ekVideoNedeni(ayar: ayar, kardesSayisi: kardesSayisi, yetenek: yetenek, kilitli: kilitli) == nil
}

public func ekVideoNedeni(ayar: UretimAyari?, kardesSayisi: Int, yetenek: Bool, kilitli: Bool) -> String? {
    guard yetenek else { return nil }
    if kilitli { return "Sunucu kilitli" }
    guard let sinir = ayar?.ayniKonuEnCok, (1...3).contains(sinir) else { return "Üretim ayarı okunamadı" }
    if sinir == 1 { return "Ayarlar'da aynı konudan video 1" }
    if kardesSayisi >= sinir { return "Bu konudan en çok \(sinir) video" }
    return nil
}

public struct EkVideoYaniti: Equatable, Sendable {
    /// POST başarılıdır. Yeni kayıt durum okumasında henüz bulunamadıysa ad yoktur.
    public let ad: String?
}

/// §4.17 adının 64 karakterlik sunucu sınırına sığdırılmış biçimi.
func ekVideoAdi(grup: String, sira: Int) -> String {
    func kes(_ ad: String, uzunluk: Int) -> String {
        var taban = String(ad.prefix(uzunluk))
        while taban.last == "-" { taban.removeLast() }
        return taban
    }
    let sonek = "-\(sira)"
    let ad = kes(grup, uzunluk: 64 - sonek.count) + sonek
    // Sunucu varyantlara ayrılan `-v-2` / `-v-3` sonunu iş adında `-k` ile ayırır.
    let varyantSoneki = "-v" + sonek
    if ad.hasSuffix(varyantSoneki) {
        return kes(String(ad.dropLast(varyantSoneki.count)), uzunluk: 64 - varyantSoneki.count - 2) + varyantSoneki + "-k"
    }
    return ad
}
