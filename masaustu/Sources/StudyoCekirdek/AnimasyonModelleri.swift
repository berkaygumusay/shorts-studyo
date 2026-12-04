import Darwin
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
    public let sinif: String?
    public let durum: String
    public let oneriler: [AnimasyonOnerisi]
    public let hata: String?
    public let baslatildiMs: Int64?

    enum CodingKeys: String, CodingKey { case sinif, durum, oneriler, hata, baslatildiMs = "baslatildi_ms" }

    var oneriDurumu: AnimasyonOneriDurumu { AnimasyonOneriDurumu(rawValue: durum) ?? .bilinmiyor }
}

enum AnimasyonOneriDurumu: String {
    case bos, sirada, calisiyor, hazir, hata, bilinmiyor
}

public enum AnimasyonOneriBaslatmaSonucu: Sendable {
    case sonuc(ApiSonuc<AnimasyonOnerileri>)
    case suruyor(ileti: String, eskiSunucu: Bool)
}

public enum AnimasyonOneriEylemi: Equatable, Sendable {
    case oner, takibeBaglan, yenidenOner
}

public func animasyonOneriGecenSure(_ saniye: Int) -> String {
    let toplam = max(0, saniye)
    guard toplam >= 60 else { return "\(toplam) sn" }
    let kalan = toplam % 60
    let s = kalan < 10 ? "0\(kalan)" : "\(kalan)"
    return "\(toplam / 60) dk \(s) sn"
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
    public let durum: String
    public let sorular: [String]
    public let plan: AnimasyonSeriPlani?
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
    public let seri: String?
    public let sinif: String
    public let karakter: String?
    public let asama: String
    public let durum: String
    public let guncelleme: String
    public var id: String { bolum }
}

public struct AnimasyonStilPaleti: Decodable, Equatable, Sendable {
    public let zemin: String
    public let murekkep: String
    public let vurgu: String
}

public struct AnimasyonStilOnerisi: Decodable, Equatable, Sendable, Identifiable {
    public let id: String
    public let ad: String
    public let lemoStil: String
    public let gerekce: String
    public let palet: AnimasyonStilPaleti
    public let ornekKareT: Double

    enum CodingKeys: String, CodingKey {
        case id, ad, lemoStil = "lemo_stil", gerekce, palet, ornekKareT = "ornek_kare_t"
    }
}

public struct AnimasyonStili: Decodable, Equatable, Sendable {
    public let oneriler: [AnimasyonStilOnerisi]
    public let secim: Secim?

    public struct Secim: Decodable, Equatable, Sendable {
        public let id: String
        public let ad: String
        public let lemoStil: String
        public let palet: AnimasyonStilPaleti
        public let secen: String
        public let tarih: String

        enum CodingKeys: String, CodingKey { case id, ad, lemoStil = "lemo_stil", palet, secen, tarih }
    }
}

public struct AnimasyonStilSecimYaniti: Decodable, Sendable {
    public let secim: AnimasyonStili.Secim
}

public struct AnimasyonKabulYaniti: Decodable, Sendable {
    public let kabul: Bool
}

public struct AnimasyonMuzikYaniti: Decodable, Sendable {
    public let kimlik: String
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
    public struct Anlatim: Decodable, Equatable, Sendable {
        public struct Satir: Decodable, Equatable, Sendable {
            public let id: String
            public let text: String
            public let say: String?
            public let facts: [String]
        }

        public let baslik: String
        public let lines: [Satir]
        public var ekranMetni: String { lines.map(\.text).joined(separator: "\n\n") }
    }

    /// `script/say.json` satırı: düz okunuş metni ya da `{say?, speed?, emotion?}`.
    public struct Okunus: Decodable, Equatable, Sendable {
        public let say: String?
        public let speed: Double?
        public let emotion: String?

        public init(say: String?, speed: Double? = nil, emotion: String? = nil) {
            self.say = say; self.speed = speed; self.emotion = emotion
        }

        enum CodingKeys: String, CodingKey { case say, speed, emotion }

        public init(from decoder: Decoder) throws {
            if let metin = try? decoder.singleValueContainer().decode(String.self) {
                self.init(say: metin)
                return
            }
            let k = try decoder.container(keyedBy: CodingKeys.self)
            self.init(say: try? k.decodeIfPresent(String.self, forKey: .say),
                      speed: try? k.decodeIfPresent(Double.self, forKey: .speed),
                      emotion: try? k.decodeIfPresent(String.self, forKey: .emotion))
        }
    }

    public let narration: Anlatim?
    /// Ayrıştırılmış `script/say.json` (yoksa nil). Sha'ya girer; onay sayfası bunu da gösterir.
    public let okunus: [String: Okunus]?
    public let sha: String?
    /// Sha'ya giren dosyalar (sırayla).
    public let shaGirdileri: [String]
    public let ucret: AnimasyonUcreti?

    public let ekranlar: [PAMetinEkrani]?

    enum CodingKeys: String, CodingKey { case narration, okunus, sha, shaGirdileri = "sha_girdileri", ucret, ekranlar }

    public init(narration: Anlatim?, okunus: [String: Okunus]? = nil, sha: String?, shaGirdileri: [String] = [], ucret: AnimasyonUcreti?, ekranlar: [PAMetinEkrani]? = nil) {
        self.ekranlar = ekranlar
        self.narration = narration; self.okunus = okunus; self.sha = sha; self.shaGirdileri = shaGirdileri; self.ucret = ucret
    }

    public init(from decoder: Decoder) throws {
        let k = try decoder.container(keyedBy: CodingKeys.self)
        narration = try k.decodeIfPresent(Anlatim.self, forKey: .narration)
        okunus = try? k.decodeIfPresent([String: Okunus].self, forKey: .okunus)
        sha = try k.decodeIfPresent(String.self, forKey: .sha)
        shaGirdileri = (try? k.decodeIfPresent([String].self, forKey: .shaGirdileri)) ?? []
        ucret = try k.decodeIfPresent(AnimasyonUcreti.self, forKey: .ucret)
        ekranlar = try k.decodeIfPresent([PAMetinEkrani].self, forKey: .ekranlar)
    }

    /// Cartesia'nın okuyacağı metin: seslendirme aracıyla aynı öncelik (`tts_cartesia.py`: say.json `say` > anlatım `say` > `text`).
    public func soylenenMetin(_ satir: Anlatim.Satir) -> String { okunus?[satir.id]?.say ?? satir.say ?? satir.text }

    /// Sha'ya okunuş dosyası giriyorsa okunuş da yanıtta olmalı ("gördüğünü onayla").
    public var okunusTam: Bool { !shaGirdileri.contains("script/say.json") || okunus != nil }

    func onaySha(guncel: AnimasyonMetni?) -> String? { self == guncel ? sha : nil }

    var guncelUcretVar: Bool {
        guard let sha, animasyonShaGecerli(sha), let narration, okunusTam,
              !narration.ekranMetni.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let ucret, ucret.ucretliKarakter >= 0, ucret.onbellekKarakter >= 0 else { return false }
        return true
    }
}

/// Bölüm ayrıntısındaki medya haritasından ayrı, bölüm kökündeki paket.json.
public struct AnimasyonPaketi: Decodable, Equatable, Sendable {
    public struct Platformlar: Decodable, Equatable, Sendable {
        public let youtube: String?
        public let instagram: String?
    }

    public let platformlar: Platformlar
    public let kapak: String
    public let baslik: String
    public let aciklama: String
    public let hashtag: [String]
}

public struct AnimasyonAdimi: Decodable, Equatable, Sendable {
    public let asama: String
    public let durum: String

    fileprivate enum CodingKeys: String, CodingKey { case asama, durum }

    static func oku(_ kayitlar: UnkeyedDecodingContainer, bilinen: (String) -> Bool) throws -> [Self] {
        var kayitlar = kayitlar
        var adimlar: [Self] = []
        while !kayitlar.isAtEnd {
            let kayit = try kayitlar.nestedContainer(keyedBy: CodingKeys.self)
            let asama = try kayit.decode(String.self, forKey: .asama)
            guard bilinen(asama) else { continue }
            adimlar.append(Self(asama: asama, durum: try kayit.decode(String.self, forKey: .durum)))
        }
        return adimlar
    }
}

public struct AnimasyonBolumu: Decodable, Equatable, Sendable {
    public let bolum: String
    public let kanal: String
    public let sinif: String
    public let asama: String
    public let durum: String
    public let adimlar: [AnimasyonAdimi]
    public let stil: AnimasyonStili
    public let metin: AnimasyonMetni
    public let medya: [String: String]

    enum CodingKeys: String, CodingKey { case bolum, kanal, sinif, asama, durum, adimlar, stil, metin, medya }

    public init(from decoder: Decoder) throws {
        let alanlar = try decoder.container(keyedBy: CodingKeys.self)
        bolum = try alanlar.decode(String.self, forKey: .bolum)
        kanal = try alanlar.decode(String.self, forKey: .kanal)
        sinif = try alanlar.decode(String.self, forKey: .sinif)
        asama = try alanlar.decode(String.self, forKey: .asama)
        durum = try alanlar.decode(String.self, forKey: .durum)
        adimlar = try AnimasyonAdimi.oku(alanlar.nestedUnkeyedContainer(forKey: .adimlar)) {
            AnimasyonAsamasi(rawValue: $0) != nil
        }
        stil = try alanlar.decode(AnimasyonStili.self, forKey: .stil)
        metin = try alanlar.decode(AnimasyonMetni.self, forKey: .metin)
        medya = try alanlar.decode([String: String].self, forKey: .medya)
    }

    public func adimDurumu(_ asama: String) -> String? { adimlar.last { $0.asama == asama }?.durum }

    public func medyaVar(_ anahtar: String) -> Bool {
        bolumMedyaAnahtariGecerli(anahtar) && medya[anahtar] == "/api/bolum/\(bolum)/medya/\(anahtar)"
    }

    public var stilOnayiBekliyor: Bool { asama == "stil" && durum == "bekliyor" && stil.secim == nil }
    public var metinOnayiBekliyor: Bool { asama == "ucret" && durum == "hazir" }
    public var paketHazir: Bool { asama == "paket" && durum == "bitti" }
    public var youtubeTeslimiHazir: Bool { paketHazir && medyaVar("youtube") }
    var yapimDurdu: Bool {
        // Eski bölüm OCR’da durmuş olabilir. Sürdürmeyi sunucu karara bağlar.
        durum == "hata" && ["ses", "zamanlama", "muzik", "yapim", "ocr", "karistir", "paket"].contains(asama)
    }
    var sesTekrariGerekli: Bool { asama == "ses" && durum == "hata" && adimDurumu("ses") != "bitti" }
    public var muzikDegistirilebilir: Bool {
        adimDurumu("zamanlama") == "bitti" && (paketHazir || yapimDurdu)
    }

    public func paketKlasoru(depo: URL) -> URL? {
        guard paketHazir else { return nil }
        return animasyonPaketKlasoru(depo: depo, kanal: kanal, bolum: bolum)
    }

    public func yayinPaketiOku(depo: URL) -> AnimasyonPaketi? {
        guard paketHazir, let yol = animasyonBolumKlasoru(depo: depo, kanal: kanal, bolum: bolum)?.appendingPathComponent("paket.json").path else { return nil }
        let tanimlayici = open(yol, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        guard tanimlayici >= 0 else { return nil }
        let dosya = FileHandle(fileDescriptor: tanimlayici, closeOnDealloc: true)
        let sinir = 1024 * 1024
        var bilgi = stat()
        guard fstat(tanimlayici, &bilgi) == 0,
              bilgi.st_mode & mode_t(S_IFMT) == mode_t(S_IFREG), bilgi.st_nlink == 1,
              bilgi.st_size > 0, bilgi.st_size <= sinir,
              let veri = try? dosya.read(upToCount: sinir + 1), veri.count <= sinir,
              let paket = try? StudyoJSON.coz(AnimasyonPaketi.self, veri),
              paket.kapak == "publish/cover.jpg",
              paket.platformlar.youtube.map({ $0 == "publish/youtube.mp4" }) != false,
              paket.platformlar.instagram.map({ $0 == "publish/instagram.mp4" }) != false else { return nil }
        return paket
    }
}

private func animasyonBolumKlasoru(depo: URL, kanal: String, bolum: String) -> URL? {
    guard Istemci.adGecerli(kanal), Istemci.adGecerli(bolum) else { return nil }
    let kok = depo.resolvingSymlinksInPath().standardizedFileURL
    let klasor = kok.appendingPathComponent("kanallar/\(kanal)/bolumler/\(bolum)", isDirectory: true)
    return klasor.resolvingSymlinksInPath().path == klasor.path ? klasor : nil
}

func animasyonPaketKlasoru(depo: URL, kanal: String, bolum: String) -> URL? {
    guard let klasor = animasyonBolumKlasoru(depo: depo, kanal: kanal, bolum: bolum)?.appendingPathComponent("publish", isDirectory: true),
          klasor.resolvingSymlinksInPath().path == klasor.path else { return nil }
    return klasor
}

public enum AnimasyonAsamasi: String, CaseIterable, Sendable {
    case arastirma, stil, sahne, metin, ucret, ses, zamanlama, muzik, yapim, karistir, paket

    public var ad: String {
        switch self {
        case .arastirma: "Araştırma"
        case .stil: "Stil"
        case .sahne: "Sahne"
        case .metin: "Metin"
        case .ucret: "Ücret"
        case .ses: "Ses"
        case .zamanlama: "Zamanlama"
        case .muzik: "Müzik"
        case .yapim: "Yapım"
        case .karistir: "Karıştırma"
        case .paket: "Paket"
        }
    }

    public static func gosterimAdi(_ asama: String) -> String {
        Self(rawValue: asama)?.ad ?? "Yapım sonrası adım"
    }
}

public func metinOnayiGonderilebilir(bolum: AnimasyonBolumu?, istekSuruyor: Bool = false, kilitli: Bool = false) -> Bool {
    !istekSuruyor && !kilitli && bolum?.metinOnayiBekliyor == true && bolum?.metin.guncelUcretVar == true
}

func animasyonShaGecerli(_ sha: String) -> Bool {
    sha.utf8.count == 64 && sha.utf8.allSatisfy { (48...57).contains($0) || (97...102).contains($0) || (65...70).contains($0) }
}

public func seriOnayiTutar(yazilan: String, seri: String) -> Bool {
    !seri.isEmpty && yazilan.utf8.elementsEqual(seri.utf8)
}

public func bolumMedyaAnahtariGecerli(_ anahtar: String) -> Bool {
    switch anahtar {
    case "contact", "kapak", "youtube", "instagram", "final": return true
    case "stil-karsilastirma": return false
    default:
        return anahtar.range(of: #"^(?:stil-[a-z0-9-]{2,30}|kare-[0-9]{1,8}(?:\.[0-9]{1,12})?)\z"#,
                             options: .regularExpression) != nil
    }
}

func animasyonStilKimligiGecerli(_ id: String) -> Bool {
    (2...30).contains(id.utf8.count) && Istemci.adGecerli(id) && id != "karsilastirma"
}

public enum AnimasyonMetinOnaySonucu: Sendable {
    case sonuc(ApiSonuc<AnimasyonKabulYaniti>)
    case metinDegisti
}
