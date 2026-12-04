import Foundation

public struct PABolumListesi: Decodable, Equatable, Sendable {
    public let bolumler: [PABolumSatiri]
}

public struct PABolumSatiri: Decodable, Equatable, Sendable, Identifiable {
    public let bolum: String
    public let asama: String
    public let durum: String
    public let guncelleme: String
    public let eski: Bool
    public let sarki: PASarki?
    public let yayinNo: Int?

    public var id: String { bolum }
    public var baslik: String { sarki?.ad ?? bolum }
    public var altBaslik: String { sarki?.altBaslik ?? "bilinmiyor" }
    public var kunyeMetni: String { PAKunyesi.numara(yayinNo) }

    enum CodingKeys: String, CodingKey {
        case bolum, asama, durum, guncelleme, eski, sarki, yayinNo = "yayin_no"
    }
}

public struct PASarki: Decodable, Equatable, Sendable {
    public let ad: String
    public let sanatci: String
    public let yil: Int
    public let dosya: Dosya?

    public var altBaslik: String { "\(sanatci) · \(yil)" }

    public struct Dosya: Decodable, Equatable, Sendable {
        public let ad: String
        public let tur: String
        public let boyutBayt: Int
        public let sureSn: Double
        public let orneklemeHz: Int
        public let kanalSayisi: Int

        enum CodingKeys: String, CodingKey {
            case ad, tur, boyutBayt = "boyut_bayt", sureSn = "sure_sn"
            case orneklemeHz = "ornekleme_hz", kanalSayisi = "kanal_sayisi"
        }
    }

    public static func girisGecerli(ad: String, sanatci: String, yil: Int, bugun: Date = Date()) -> Bool {
        let buYil = Calendar(identifier: .gregorian).component(.year, from: bugun)
        return [ad, sanatci].allSatisfy { (1...100).contains($0.trimmingCharacters(in: .whitespacesAndNewlines).count) }
            && yil >= 1900 && yil <= buYil
    }
}

public struct PAKunyesi: Decodable, Equatable, Sendable {
    public let yayinNo: Int?
    public let onerilen: Int

    enum CodingKeys: String, CodingKey { case yayinNo = "yayin_no", onerilen }

    public static func numara(_ no: Int?) -> String {
        no.map { "No. " + String(format: "%03d", $0) } ?? "No. —"
    }
}

public struct PAVurusHaritasi: Decodable, Equatable, Sendable {
    public struct Segment: Decodable, Equatable, Sendable {
        public let basSn: Double
        public let sonSn: Double
        public let ad: String
        enum CodingKeys: String, CodingKey { case basSn = "bas_sn", sonSn = "son_sn", ad }
    }

    public struct Vurus: Decodable, Equatable, Sendable {
        public let t: Double
        public let olcuBasi: Bool
        enum CodingKeys: String, CodingKey { case t, olcuBasi = "olcu_basi" }
    }

    public let gecici: Bool
    public let bpm: Double?
    public let tempo: String
    public let olcuSayisi: Int
    public let vokalGirisSn: Double?
    public let segment: Segment
    public let vuruslar: [Vurus]

    enum CodingKeys: String, CodingKey {
        case gecici, bpm, tempo, olcuSayisi = "olcu_sayisi", vokalGirisSn = "vokal_giris_sn", segment, vuruslar
    }
}

public struct PADogrulama: Decodable, Equatable, Sendable {
    public let durum: String
    public let oneri: String?
    public let oneriSha256: String?
    enum CodingKeys: String, CodingKey { case durum, oneri, oneriSha256 = "oneri_sha256" }
}

public struct PAOlgu: Decodable, Equatable, Sendable, Identifiable {
    public struct Kaynak: Decodable, Equatable, Sendable {
        public let url: String
        public let alan: String
    }

    public let id: String
    public let metin: String
    public let tur: String
    public let kaynaklar: [Kaynak]
    public let bagimsizKaynak: Int
    public let dogrulama: PADogrulama

    enum CodingKeys: String, CodingKey { case id, metin, tur, kaynaklar, bagimsizKaynak = "bagimsiz_kaynak", dogrulama }

    public var anlatimdaKullanilabilir: Bool {
        tur == "sarki_icerigi" || (bagimsizKaynak >= 2 && dogrulama.durum == "gecti")
    }
}

public struct PAKontrol: Decodable, Equatable, Sendable {
    public let ad: String
    public let durum: String
    public let ileti: String
}

public struct PAStili: Decodable, Equatable, Sendable {
    public let oneriler: [PAStilOnerisi]
    public let secim: PAStilSecimi?
}

public struct PAStilOnerisi: Decodable, Equatable, Sendable, Identifiable {
    public let id: String
    public let ad: String
    public let lemoStil: String
    public let gerekce: String
    public let palet: AnimasyonStilPaleti
    public let yaziTipi: String?
    public let ornek: String?

    enum CodingKeys: String, CodingKey {
        case id, ad, lemoStil = "lemo_stil", gerekce, palet, yaziTipi = "yazi_tipi", ornek
    }
}

public struct PAStilSecimi: Decodable, Equatable, Sendable {
    public let id: String
    public let ad: String
    public let lemoStil: String
    public let palet: AnimasyonStilPaleti
    public let yaziTipi: String?
    public let secen: String
    public let tarih: String

    enum CodingKeys: String, CodingKey {
        case id, ad, lemoStil = "lemo_stil", palet, yaziTipi = "yazi_tipi", secen, tarih
    }
}

public struct PAStilSecimYaniti: Decodable, Sendable {
    public let secim: PAStilSecimi
}

public struct PAPaketi: Decodable, Equatable, Sendable {
    public let caption: String
    public let altText: String
    public let yayinNo: Int
    public let eski: Bool

    enum CodingKeys: String, CodingKey {
        case caption, altText = "alt_text", yayinNo = "yayin_no", eski
    }

    public var eskiUyarisi: String? {
        eski ? "Paket eski. Güncel metinleri kopyalamak için “Paketi yeniden yap”ı kullan." : nil
    }
}

public struct PAMetinEkrani: Decodable, Equatable, Sendable {
    public let bolum: String
    public let ekran: Int
    public let olcuBas: Int
    public let olcuSayisi: Int
    public let cumleler: [PACumle]

    enum CodingKeys: String, CodingKey {
        case bolum, ekran, olcuBas = "olcu_bas", olcuSayisi = "olcu_sayisi", cumleler
    }
}

public struct PACumle: Decodable, Equatable, Sendable, Identifiable {
    public let id: String
    public let metin: String
    public let kelime: Int
    public let sureSn: Double
    public let gerekenSn: Double
    public let sesSn: Double?
    public let sigiyor: Bool
    public let olgular: [String]
    public let dogrulama: PADogrulama?

    enum CodingKeys: String, CodingKey {
        case id, metin, kelime, sureSn = "sure_sn", gerekenSn = "gereken_sn", sesSn = "ses_sn", sigiyor, olgular, dogrulama
    }

    public static func kimlikGecerli(_ id: String) -> Bool {
        id.range(of: #"^[a-z0-9][a-z0-9_-]{0,63}\z"#, options: .regularExpression) != nil
    }

    public var oneriUygulanabilir: Bool {
        Self.kimlikGecerli(id) && dogrulama?.oneri?.isEmpty == false && dogrulama?.oneriSha256.map(animasyonShaGecerli) == true
    }
}

public enum PAAsamasi: String, CaseIterable, Sendable {
    case sarki, vurus, arastirma, stil, metin, dogrulama, sahne, ucret, ses, zamanlama, kunye, yapim, kontroller, seslendir, paket

    public var ad: String {
        switch self {
        case .sarki: "Şarkı"
        case .vurus: "Vuruş"
        case .dogrulama: "Doğrulama"
        case .kunye: "Künye"
        case .kontroller: "Kontroller"
        case .seslendir: "Seslendir"
        default: AnimasyonAsamasi(rawValue: rawValue)?.ad ?? "bilinmiyor"
        }
    }
}

public struct PABolumu: Decodable, Equatable, Sendable {
    public let bolum: String
    public let kanal: String
    public let akis: String
    public let eski: Bool
    public let asama: String
    public let durum: String
    public let adimlar: [AnimasyonAdimi]
    public let stil: PAStili
    public let metin: AnimasyonMetni?
    public let medya: [String: String]
    public let sarki: PASarki?
    public let kunye: PAKunyesi
    public let vurus: PAVurusHaritasi?
    public let olgular: [PAOlgu]
    public let kontroller: [PAKontrol]
    public let paket: PAPaketi?
    public let yerelMedya: [String]

    enum CodingKeys: String, CodingKey {
        case bolum, kanal, akis, eski, asama, durum, adimlar, stil, metin, medya, sarki, kunye, vurus, olgular, kontroller
        case paket, yerelMedya = "yerel_medya"
    }

    public init(from decoder: Decoder) throws {
        let alanlar = try decoder.container(keyedBy: CodingKeys.self)
        bolum = try alanlar.decode(String.self, forKey: .bolum)
        kanal = try alanlar.decode(String.self, forKey: .kanal)
        akis = try alanlar.decode(String.self, forKey: .akis)
        eski = try alanlar.decode(Bool.self, forKey: .eski)
        asama = try alanlar.decode(String.self, forKey: .asama)
        durum = try alanlar.decode(String.self, forKey: .durum)
        adimlar = try AnimasyonAdimi.oku(alanlar.nestedUnkeyedContainer(forKey: .adimlar)) { PAAsamasi(rawValue: $0) != nil }
        stil = try alanlar.decode(PAStili.self, forKey: .stil)
        metin = try alanlar.decodeIfPresent(AnimasyonMetni.self, forKey: .metin)
        medya = try alanlar.decode([String: String].self, forKey: .medya)
        sarki = try alanlar.decodeIfPresent(PASarki.self, forKey: .sarki)
        kunye = try alanlar.decode(PAKunyesi.self, forKey: .kunye)
        vurus = try alanlar.decodeIfPresent(PAVurusHaritasi.self, forKey: .vurus)
        olgular = try alanlar.decode([PAOlgu].self, forKey: .olgular)
        kontroller = try alanlar.decode([PAKontrol].self, forKey: .kontroller)
        paket = try alanlar.decodeIfPresent(PAPaketi.self, forKey: .paket)
        yerelMedya = try alanlar.decode([String].self, forKey: .yerelMedya)
    }

    public var baslik: String { sarki?.ad ?? bolum }
    public var altBaslik: String { sarki?.altBaslik ?? "bilinmiyor" }
    public var cumleler: [PACumle] { metin?.ekranlar?.flatMap(\.cumleler) ?? [] }
    public var ekrandakiOlguKimlikleri: Set<String> { Set(cumleler.flatMap(\.olgular)) }

    public func olguEkranda(_ olgu: PAOlgu) -> Bool {
        ekrandakiOlguKimlikleri.contains(olgu.id)
    }

    public func olguAciklamayaGirer(_ olgu: PAOlgu) -> Bool {
        olgu.dogrulama.durum == "gecti" && olgu.bagimsizKaynak >= 2
    }

    public var arastirmaOlguGruplari: (ekrandaki: [PAOlgu], ekranDisi: [PAOlgu]) {
        let ekrandaki = ekrandakiOlguKimlikleri
        return (olgular.filter { ekrandaki.contains($0.id) }, olgular.filter { !ekrandaki.contains($0.id) })
    }

    public var metinOnayiBekliyor: Bool { asama == "ucret" && durum == "hazir" }
    public var stilOnayiBekliyor: Bool { asama == "stil" && durum == "bekliyor" && stil.secim == nil }
    public var paketHazir: Bool {
        asama == "paket" && durum == "bitti" && paket?.eski != true && !kontroller.contains { $0.durum == "kaldi" }
    }
    public var gorunenPaket: PAPaketi? { !eski && (paketHazir || paket?.eski == true) ? paket : nil }
    public var paketMetniKopyalanabilir: Bool { gorunenPaket?.eski == false }
    public var paketYayinNoUyarisi: String? {
        guard let paket = gorunenPaket, let yayinNo = kunye.yayinNo, paket.yayinNo != yayinNo else { return nil }
        return "Künye \(PAKunyesi.numara(yayinNo)) · Paket \(PAKunyesi.numara(paket.yayinNo))"
    }

    public func adimDurumu(_ asama: String) -> String? { adimlar.last { $0.asama == asama }?.durum }

    public var seritAdimlari: [(asama: PAAsamasi, durum: String?)] {
        PAAsamasi.allCases.map { asama in (asama, adimDurumu(asama.rawValue)) }
    }

    private static let onayliAsamalar: Set<String> = ["ses", "zamanlama", "kunye", "yapim", "kontroller", "seslendir", "paket"]
    public var metinOnayli: Bool {
        switch PAAsamasi(rawValue: asama) {
        case .metin, .dogrulama: false
        case .ucret: durum == "onayli"
        default: Self.onayliAsamalar.contains(asama) || adimDurumu("ses") == "bitti"
        }
    }

    var yapimDurdu: Bool { durum == "hata" && Self.onayliAsamalar.contains(asama) }
    var sesTekrariGerekli: Bool { yapimDurdu && adimDurumu("ses") != "bitti" }

    public var dogrulanmamisCumleler: [String] {
        let uygun = Set(olgular.filter(\.anlatimdaKullanilabilir).map(\.id))
        return cumleler.filter { !$0.olgular.allSatisfy(uygun.contains) }.map(\.id)
    }

    public var metinOnayEngelleri: [String] {
        var engeller: [String] = []
        if eski { engeller.append("Eski bölüm · salt okunur") }
        if !metinOnayiBekliyor { engeller.append("Bölüm metin onay aşamasında değil.") }
        if cumleler.isEmpty { engeller.append("Metin cümleleri henüz hazır değil.") }
        let sigmayan = cumleler.filter { !$0.sigiyor }.map(\.id)
        if !sigmayan.isEmpty { engeller.append("Sığmayan cümleler · \(sigmayan.joined(separator: ", "))") }
        if vurus == nil { engeller.append("Gerçek vuruş haritası henüz hazır değil.") }
        else if vurus?.gecici == true { engeller.append("Geçici vuruş haritasıyla metin onaylanamaz.") }
        let dogrulanmamis = dogrulanmamisCumleler
        if !dogrulanmamis.isEmpty { engeller.append("Doğrulanmamış olgu içeren cümleler · \(dogrulanmamis.joined(separator: ", "))") }
        if metin?.okunusTam == false { engeller.append("Okunuş dosyası okunamadı.") }
        if metin?.sha.map(animasyonShaGecerli) != true { engeller.append("Güncel metin özeti henüz hazır değil.") }
        return engeller
    }

    public var metinOnaylanabilir: Bool { metinOnayEngelleri.isEmpty }

    public func yerelMi(_ anahtar: String) -> Bool { yerelMedya.contains(anahtar) }

    public func medyaVar(_ anahtar: String) -> Bool {
        Istemci.adGecerli(bolum) && paMedyaAnahtariGecerli(anahtar)
            && (!eski || Self.teslimAnahtarlari.contains(anahtar))
            && medya[anahtar] == "/api/bolum/\(bolum)/medya/\(anahtar)"
    }

    public func stilOrnekAnahtari(_ stil: PAStilOnerisi) -> String? {
        let anahtar = "stil-\(stil.id)"
        guard let ornek = stil.ornek, medyaVar(anahtar), ornek == medya[anahtar] else { return nil }
        return anahtar
    }

    static let teslimAnahtarlari: Set<String> = ["final", "kapak", "contact"]

    public func teslimMedyasiVar(_ anahtar: String) -> Bool {
        Self.teslimAnahtarlari.contains(anahtar) && !yerelMi(anahtar) && medyaVar(anahtar)
    }

    public func paketKlasoru(depo: URL) -> URL? {
        guard paketHazir, !eski, !Self.teslimAnahtarlari.contains(where: yerelMi) else { return nil }
        return animasyonPaketKlasoru(depo: depo, kanal: kanal, bolum: bolum)
    }
}

func paMedyaAnahtariGecerli(_ anahtar: String) -> Bool {
    switch anahtar {
    case "onizleme", "vurus-tik": true
    case "youtube", "instagram": false
    default: bolumMedyaAnahtariGecerli(anahtar)
    }
}

public struct PABolumAcmaYaniti: Decodable, Equatable, Sendable {
    public let bolum: String
}

public enum PASesIslemiSonucu: Sendable {
    case sonuc(ApiSonuc<AnimasyonKabulYaniti>)
    case sesSigmiyor(cumleler: [String])
}

/// Gerçek harita için başlangıç tercihi.
public enum PAVurusBaslangici: Encodable, Equatable, Sendable {
    case otomatik, saniye(Double)

    public func encode(to encoder: Encoder) throws {
        var alan = encoder.singleValueContainer()
        switch self {
        case .otomatik: try alan.encode("auto")
        case .saniye(let deger): try alan.encode(deger)
        }
    }
}
