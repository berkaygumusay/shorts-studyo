import Foundation

public struct OncelikDurumu: Codable, Equatable, Sendable {
    public let kip: String
    public let aciklama: String

    public init(kip: String, aciklama: String) {
        self.kip = kip
        self.aciklama = aciklama
    }

    public var sessiz: Bool? {
        switch kip {
        case "normal": return false
        case "sessiz": return true
        default: return nil
        }
    }
}

public struct UretimAyari: Codable, Equatable, Sendable {
    public let ayniKonuEnCok: Int

    public let paralel: Bool?

    public init(ayniKonuEnCok: Int, paralel: Bool? = nil) {
        self.ayniKonuEnCok = ayniKonuEnCok
        self.paralel = paralel
    }

    enum CodingKeys: String, CodingKey { case ayniKonuEnCok = "ayni_konu_en_cok", paralel }
}

public enum UretimAyariDegisikligi: Encodable, Sendable {
    case ayniKonuEnCok(Int)
    case paralel(Bool)

    private enum CodingKeys: String, CodingKey { case ayniKonuEnCok = "ayni_konu_en_cok", paralel }

    public func encode(to encoder: Encoder) throws {
        var kutu = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .ayniKonuEnCok(let sinir): try kutu.encode(sinir, forKey: .ayniKonuEnCok)
        case .paralel(let acik): try kutu.encode(acik, forKey: .paralel)
        }
    }
}

public struct BakimOzeti: Codable, Equatable, Sendable {
    public var diskBos: Int64?
    public var toplam: Int64
    public var kalemler: [BakimKalemi]
    public var isler: [BakimIsi]
    public var eksik: Bool

    enum CodingKeys: String, CodingKey { case diskBos = "disk_bos", toplam, kalemler, isler, eksik }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        diskBos = try kutu.decodeIfPresent(Int64.self, forKey: .diskBos)
        toplam = try kutu.decode(Int64.self, forKey: .toplam)
        kalemler = try kutu.decodeIfPresent([BakimKalemi].self, forKey: .kalemler) ?? []
        isler = try kutu.decodeIfPresent([BakimIsi].self, forKey: .isler) ?? []
        eksik = try kutu.decodeIfPresent(Bool.self, forKey: .eksik) ?? false
    }
}

public struct BakimTemizlemeYaniti: Codable, Equatable, Sendable {
    public var kabul: Bool

    public init(kabul: Bool) { self.kabul = kabul }
}

public struct BakimKalemi: Codable, Equatable, Sendable {
    public var anahtar: String
    public var ad: String
    public var boyut: Int64
    public var adet: Int
    public var silinebilir: Bool
    public var aciklama: String

    static func temizlemeAnahtariGecerli(_ anahtar: String) -> Bool {
        anahtar == "kaynaklar" || anahtar == "ara"
    }

    public var temizlenebilir: Bool { silinebilir && Self.temizlemeAnahtariGecerli(anahtar) }
}

public struct BakimIsi: Codable, Equatable, Sendable {
    public var ad: String
    public var boyut: Int64
    public var kaynakBoyut: Int64
    public var durum: String?

    enum CodingKeys: String, CodingKey { case ad, boyut, kaynakBoyut = "kaynak_boyut", durum }
}

public struct AsamaSureleri: Codable, Equatable, Sendable {
    public var adimlar: [AdimSuresi]
    public var toplamMs: Int
    public var tahmin: [AdimTahmini]

    public init(adimlar: [AdimSuresi], toplamMs: Int, tahmin: [AdimTahmini]) {
        self.adimlar = adimlar; self.toplamMs = toplamMs; self.tahmin = tahmin
    }

    enum CodingKeys: String, CodingKey { case adimlar, toplamMs = "toplam_ms", tahmin }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        adimlar = try kutu.decodeIfPresent([AdimSuresi].self, forKey: .adimlar) ?? []
        toplamMs = try kutu.decodeIfPresent(Int.self, forKey: .toplamMs) ?? 0
        tahmin = try kutu.decodeIfPresent([AdimTahmini].self, forKey: .tahmin) ?? []
    }
}

public struct AdimSuresi: Codable, Equatable, Sendable {
    public var adim: String
    public var deneme: Int
    public var baslangic: String
    public var bitis: String?
    public var sureMs: Int?
    public var sonuc: String

    public init(adim: String, deneme: Int, baslangic: String, bitis: String?, sureMs: Int?, sonuc: String) {
        self.adim = adim; self.deneme = deneme; self.baslangic = baslangic
        self.bitis = bitis; self.sureMs = sureMs; self.sonuc = sonuc
    }

    enum CodingKeys: String, CodingKey { case adim, deneme, baslangic, bitis, sureMs = "sure_ms", sonuc }
}

public struct AdimTahmini: Codable, Equatable, Sendable {
    public var adim: String
    public var ortancaMs: Int
    public var ornek: Int

    public init(adim: String, ortancaMs: Int, ornek: Int) {
        self.adim = adim; self.ortancaMs = ortancaMs; self.ornek = ornek
    }

    enum CodingKeys: String, CodingKey { case adim, ortancaMs = "ortanca_ms", ornek }
}

public struct TaslakOnizlemeDurumu: Codable, Equatable, Sendable {
    public var durum: String
    public var uretim: String?
    public var cekimlerSha: String?

    enum CodingKeys: String, CodingKey { case durum, uretim, cekimlerSha = "cekimler_sha" }
}

public struct KontrolRaporuV3: Codable, Equatable, Sendable {
    public var varMi: Bool
    public var video: String?
    public var gecti: Bool?
    public var maddeler: [KontrolMaddesi]
    public var liste: [KontrolSorusu]
    public var dusen: [String]
    public var uyari: [String]

    public init(varMi: Bool, video: String?, gecti: Bool?, maddeler: [KontrolMaddesi], liste: [KontrolSorusu],
                dusen: [String], uyari: [String]) {
        self.varMi = varMi; self.video = video; self.gecti = gecti; self.maddeler = maddeler
        self.liste = liste; self.dusen = dusen; self.uyari = uyari
    }

    enum CodingKeys: String, CodingKey { case varMi = "var", video, gecti, maddeler, liste, dusen, uyari }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        varMi = try kutu.decode(Bool.self, forKey: .varMi)
        video = try kutu.decodeIfPresent(String.self, forKey: .video)
        gecti = try kutu.decodeIfPresent(Bool.self, forKey: .gecti)
        maddeler = try kutu.decodeIfPresent([KontrolMaddesi].self, forKey: .maddeler) ?? []
        liste = try kutu.decodeIfPresent([KontrolSorusu].self, forKey: .liste) ?? []
        dusen = try kutu.decodeIfPresent([String].self, forKey: .dusen) ?? []
        uyari = try kutu.decodeIfPresent([String].self, forKey: .uyari) ?? []
    }
}

public enum KontrolSonucu: Sendable, Equatable { case evet, hayir, uyari, bilgi, yok, bilinmiyor }

public struct KontrolMaddesi: Codable, Equatable, Sendable {
    public var madde: String
    public var sonuc: String
    public var ayrinti: String

    public init(madde: String, sonuc: String, ayrinti: String) {
        self.madde = madde; self.sonuc = sonuc; self.ayrinti = ayrinti
    }

    public var tur: KontrolSonucu {
        switch sonuc {
        case "EVET": return .evet
        case "HAYIR": return .hayir
        case "UYARI": return .uyari
        case "BİLGİ", "BILGI": return .bilgi
        case "—": return .yok
        default: return .bilinmiyor
        }
    }

    enum CodingKeys: String, CodingKey { case madde, sonuc, ayrinti }
}

public struct KontrolSorusu: Codable, Equatable, Sendable {
    public var no: String
    public var soru: String
    public var cevap: String

    public init(no: String, soru: String, cevap: String) {
        self.no = no; self.soru = soru; self.cevap = cevap
    }

    enum CodingKeys: String, CodingKey { case no, soru, cevap }
}

public struct CekimListesi: Codable, Equatable, Sendable {
    public var varMi: Bool
    public var sha: String?
    public var sureSn: Double?
    public var kaynaklarVar: Bool
    public var kaynaklar: [CekimKaynagi]
    public var cekimler: [Cekim]

    public init(varMi: Bool, sha: String?, sureSn: Double?, kaynaklarVar: Bool, kaynaklar: [CekimKaynagi], cekimler: [Cekim]) {
        self.varMi = varMi; self.sha = sha; self.sureSn = sureSn; self.kaynaklarVar = kaynaklarVar
        self.kaynaklar = kaynaklar; self.cekimler = cekimler
    }

    enum CodingKeys: String, CodingKey { case varMi = "var", sha, sureSn = "sure_sn", kaynaklarVar = "kaynaklar_var", kaynaklar, cekimler }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        varMi = try kutu.decode(Bool.self, forKey: .varMi)
        sha = try kutu.decodeIfPresent(String.self, forKey: .sha)
        sureSn = try kutu.decodeIfPresent(Double.self, forKey: .sureSn)
        kaynaklarVar = try kutu.decodeIfPresent(Bool.self, forKey: .kaynaklarVar) ?? false
        kaynaklar = try kutu.decodeIfPresent([CekimKaynagi].self, forKey: .kaynaklar) ?? []
        cekimler = try kutu.decodeIfPresent([Cekim].self, forKey: .cekimler) ?? []
    }
}

public struct CekimKaynagi: Codable, Equatable, Sendable {
    public var harf: String
    public var kanal: String?
    public var etiket: String?
    public var url: String?

    public init(harf: String, kanal: String?, etiket: String?, url: String?) {
        self.harf = harf; self.kanal = kanal; self.etiket = etiket; self.url = url
    }

    enum CodingKeys: String, CodingKey { case harf, kanal, etiket, url }
}

public struct Cekim: Codable, Equatable, Sendable {
    public var sira: Int
    public var bas: Double?
    public var son: Double?
    public var kaynak: String?
    public var kt: Double?
    public var hiz: Double
    public var altyazi: Bool
    public var katmanlar: [String]
    public var kadraj: [KadrajNoktasi]
    public var oneriler: [CekimOnerisi]

    public init(sira: Int, bas: Double?, son: Double?, kaynak: String?, kt: Double?, hiz: Double, altyazi: Bool,
                katmanlar: [String], kadraj: [KadrajNoktasi], oneriler: [CekimOnerisi]) {
        self.sira = sira; self.bas = bas; self.son = son; self.kaynak = kaynak; self.kt = kt; self.hiz = hiz
        self.altyazi = altyazi; self.katmanlar = katmanlar; self.kadraj = kadraj; self.oneriler = oneriler
    }

    public var sure: Double? {
        guard let bas, let son else { return nil }
        return max(0, son - bas)
    }

    enum CodingKeys: String, CodingKey { case sira, bas, son, kaynak, kt, hiz, altyazi, katmanlar, kadraj, oneriler }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        sira = try kutu.decode(Int.self, forKey: .sira)
        bas = try kutu.decodeIfPresent(Double.self, forKey: .bas)
        son = try kutu.decodeIfPresent(Double.self, forKey: .son)
        kaynak = try kutu.decodeIfPresent(String.self, forKey: .kaynak)
        kt = try kutu.decodeIfPresent(Double.self, forKey: .kt)
        hiz = try kutu.decode(Double.self, forKey: .hiz)
        altyazi = try kutu.decode(Bool.self, forKey: .altyazi)
        katmanlar = try kutu.decodeIfPresent([String].self, forKey: .katmanlar) ?? []
        let noktalar = try kutu.decodeIfPresent([KadrajOgesi].self, forKey: .kadraj) ?? []
        kadraj = noktalar.compactMap(\.nokta)
        oneriler = try kutu.decodeIfPresent([CekimOnerisi].self, forKey: .oneriler) ?? []
    }

    // Sunucu kadraj dizisinin öğelerini doğrulamadan iletir.
    private struct KadrajOgesi: Decodable {
        let nokta: KadrajNoktasi?

        init(from decoder: Decoder) throws {
            nokta = try? KadrajNoktasi(from: decoder)
        }
    }
}

public struct KadrajNoktasi: Codable, Equatable, Sendable {
    public var u: Double?
    public var t: Double?
    public var x: Double
    public var y: Double
    public var z: Double

    public init(u: Double? = nil, t: Double? = nil, x: Double, y: Double, z: Double) {
        self.u = u; self.t = t; self.x = x; self.y = y; self.z = z
    }

    enum CodingKeys: String, CodingKey { case u, t, x, y, z }
}

public struct CekimOnerisi: Codable, Equatable, Sendable {
    public var tur: String
    public var aciklama: String

    public init(tur: String, aciklama: String) {
        self.tur = tur; self.aciklama = aciklama
    }

    enum CodingKeys: String, CodingKey { case tur, aciklama }
}

public func sureBicimi(ms: Int) -> String {
    let milisaniye = max(0, ms)
    let saniye = milisaniye / 1_000
    if milisaniye < 60_000 { return "\(saniye + (milisaniye % 1_000 >= 500 ? 1 : 0)) sn" }
    if milisaniye < 3_600_000 { return "\(saniye / 60) dk \(String(format: "%02d", saniye % 60)) sn" }
    return "\(saniye / 3_600) sa \(String(format: "%02d", saniye / 60 % 60)) dk"
}

public func kalanSureTahmini(adimlar: [Adim], tahmin: [AdimTahmini], etkinAdim: Adim?, gecen: TimeInterval) -> TimeInterval? {
    var toplam: TimeInterval = 0
    for adim in adimlar {
        guard let ortanca = tahmin.first(where: { $0.adim == adim.rawValue && $0.ornek > 0 && $0.ortancaMs >= 0 }) else { return nil }
        let saniye = TimeInterval(ortanca.ortancaMs) / 1_000
        toplam += adim == etkinAdim ? max(0, saniye - max(0, gecen)) : saniye
    }
    return toplam
}

public func kalanSureYazisi(durum: IsDurumu, adimlar: [Adim], tahmin: [AdimTahmini],
                            etkinAdim: Adim?, gecen: TimeInterval?) -> String? {
    guard durum == .calisiyor, !adimlar.isEmpty, etkinAdim == nil || gecen != nil else { return nil }
    let azKaldi = "az kaldı (tahmini)"
    if let etkinAdim, let gecen, adimlar.contains(etkinAdim),
       let ortanca = tahmin.first(where: { $0.adim == etkinAdim.rawValue && $0.ornek > 0 && $0.ortancaMs >= 0 }),
       gecen > TimeInterval(ortanca.ortancaMs) / 1_000 {
        return azKaldi
    }
    guard let kalan = kalanSureTahmini(adimlar: adimlar, tahmin: tahmin, etkinAdim: etkinAdim, gecen: gecen ?? 0) else { return nil }
    return kalan == 0 ? azKaldi : "~\(Int((kalan / 60).rounded(.up))) dk kaldı (tahmini)"
}

private func sonUretimAdimiOlayi(_ adim: Adim, olaylar: [Olay]) -> Olay? {
    olaylar.last {
        $0.adim == adim && $0.tur == .adim &&
            ($0.ileti == "\(adim.rawValue) başlıyor" || $0.ileti == "\(adim.rawValue) bitti")
    }
}

public func uretimAdimiBaslangici(_ adim: Adim, sureler: [AdimSuresi], olaylar: [Olay]) -> Date? {
    let kayit = sureler.last { $0.adim == adim.rawValue }
    let kayitZamani = kayit.flatMap { isoTarih($0.bitis ?? $0.baslangic) }
    if let olay = sonUretimAdimiOlayi(adim, olaylar: olaylar), let zaman = isoTarih(olay.zaman),
       zaman >= (kayitZamani ?? .distantPast) {
        return olay.ileti == "\(adim.rawValue) başlıyor" ? zaman : nil
    }
    return kayit?.sonuc == "suruyor" ? kayitZamani : nil
}

public func bitenUretimAdimiSuresi(_ adim: Adim, sureler: [AdimSuresi], olaylar: [Olay]) -> Int? {
    let kayit = sureler.last { $0.adim == adim.rawValue }
    let kayitSuresi = kayit?.sonuc == "bitti" || kayit?.sonuc == "taslaktan" ? kayit?.sureMs : nil
    let kayitZamani = kayit.flatMap { isoTarih($0.bitis ?? $0.baslangic) }
    if let olay = sonUretimAdimiOlayi(adim, olaylar: olaylar), let zaman = isoTarih(olay.zaman),
       zaman >= (kayitZamani ?? .distantPast) {
        guard olay.ileti == "\(adim.rawValue) bitti" else { return nil }
        if let sure = olay.sureMs { return sure }
        let sonBaslangic = olaylar.last { $0.adim == adim && $0.tur == .adim && $0.ileti == "\(adim.rawValue) başlıyor" }
        if let baslangic = sonBaslangic.flatMap({ isoTarih($0.zaman) }), let kayitZamani, baslangic > kayitZamani { return nil }
    }
    return kayitSuresi
}

public func kalanTahmini(sureler: AsamaSureleri, gorunenAdimlar: [String]) -> Int? {
    let bitenler = Set(sureler.adimlar.filter { $0.sonuc == "bitti" }.map(\.adim))
    var toplam = 0
    for adim in gorunenAdimlar {
        guard let tahmin = sureler.tahmin.first(where: { $0.adim == adim }) else { return nil }
        guard !bitenler.contains(adim) else { continue }
        var kalan = max(0, tahmin.ortancaMs)
        if let suren = sureler.adimlar.last(where: { $0.adim == adim && $0.sonuc == "suruyor" }) {
            guard let gecen = suren.sureMs else { return nil }
            kalan -= max(0, gecen)
            guard kalan > 0 else { return nil }
        }
        toplam += kalan
    }
    return toplam
}
