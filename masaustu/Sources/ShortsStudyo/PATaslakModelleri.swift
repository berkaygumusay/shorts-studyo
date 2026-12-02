import Foundation

// Yalnız önizlemenin saf girdi modelleri. PA sözleşmesi gelince çekirdeğe taşınacak.
struct PASarkiTaslagi {
    let ad: String
    let sanatci: String
    let yil: Int
}

struct PASesDosyasi {
    let ad: String
    let sure: Double
}

enum PAAsama: String, CaseIterable {
    case sarki = "Şarkı", vurus = "Vuruş haritası", arastirma = "Araştırma", dogrulama = "Doğrulama"
    case stil = "Stil", metin = "Metin", ucret = "Ücret", ses = "Ses", zamanlama = "Zamanlama"
    case yapim = "Yapım", kontroller = "Kontroller", ocr = "OCR", paket = "Paket"

    var simge: String {
        switch self {
        case .sarki: "music.note"
        case .vurus: "metronome"
        case .arastirma: "magnifyingglass"
        case .dogrulama: "checkmark.seal"
        case .stil: "paintpalette"
        case .metin: "text.alignleft"
        case .ucret: "number"
        case .ses: "waveform"
        case .zamanlama: "timer"
        case .yapim: "film"
        case .kontroller: "checklist"
        case .ocr: "text.viewfinder"
        case .paket: "shippingbox"
        }
    }
}

struct PAYayinKunye {
    let sira: Int

    var numara: String {
        let rakamlar = String(sira)
        return String(repeating: "0", count: max(0, 3 - rakamlar.count)) + rakamlar
    }

    func metin(seri: String) -> String { "\(seri) · No. \(numara)" }
}

struct PABolumOzeti: Identifiable {
    let kunye: PAYayinKunye
    let sarki: PASarkiTaslagi
    let asama: PAAsama
    let yayinDurumu: String

    var id: Int { kunye.sira }
}

enum PATempo {
    case sabit(Double), degisken

    var gosterim: String {
        switch self {
        case .sabit(let bpm): "\(PASureBicimi.sayi(bpm)) BPM"
        case .degisken: "değişken"
        }
    }
}

enum PASureBicimi {
    static func sayi(_ deger: Double) -> String {
        deger.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "tr_TR")))
    }

    static func saniye(_ deger: Double) -> String { "\(sayi(deger)) sn" }
}

struct PAVurusHaritasi {
    struct Vurus {
        let saniye: Double
        let olcuBaslangici: Bool
    }

    let tempo: PATempo
    let olcuSayisi: Int
    let vokalGirisi: Double?
    let segment: ClosedRange<Double>
    let segmentAdi: String
    let vuruslar: [Vurus]
    let gecici: Bool

    var segmentMetni: String {
        "\(PASureBicimi.sayi(segment.lowerBound))–\(PASureBicimi.saniye(segment.upperBound)) \(segmentAdi), \(olcuSayisi) ölçü"
    }
}

struct PAOlgu: Identifiable {
    enum Tur: String { case sarkiIcerigi = "Şarkı içeriği", tarihce = "Tarihçe", yorum = "Yorum" }
    enum Dogrulama { case gecti, ifadeOnerisi(String) }

    let id: Int
    let metin: String
    let tur: Tur
    let alanAdlari: [String]
    // Alan adlarının farklı olması, kaynakların birbirinden bağımsız olduğunu tek başına göstermez.
    let bagimsizKaynakSayisi: Int
    let dogrulama: Dogrulama
}

struct PAStilOnerisi: Identifiable {
    enum Cizim { case plak, baski, iz }

    let id: Int
    let ad: String
    let gerekce: String
    let palet: [String]
    let cizim: Cizim
}

enum PAMetinKurali {
    static let kelimeSiniri = 16

    static func okumaSuresi(_ metin: String) -> Double { Double(metin.count) / 12 + 1 }
    static func okumaButcesineSigar(_ metin: String, sure: Double) -> Bool { sure >= okumaSuresi(metin) }
    static func kelimeSayisi(_ metin: String) -> Int { metin.split(whereSeparator: \.isWhitespace).count }
    static func kelimeSinirinaSigar(_ metin: String) -> Bool { kelimeSayisi(metin) <= kelimeSiniri }
}

struct PACumleTaslagi {
    let metin: String
    let ayrilanSure: Double

    var onaylanabilir: Bool {
        !metin.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && PAMetinKurali.kelimeSinirinaSigar(metin)
            && PAMetinKurali.okumaButcesineSigar(metin, sure: ayrilanSure)
    }
}

struct PAMetinEkraniTaslagi {
    let birinci: PACumleTaslagi
    let ikinci: PACumleTaslagi

    var cumleler: [PACumleTaslagi] { [birinci, ikinci] }
}

struct PAMetinBolumu: Identifiable {
    enum Baslik: String, CaseIterable { case baslik = "Başlık", tarihce = "Tarihçe", anlam = "Anlam", kapanis = "Kapanış" }

    let id: Baslik
    let ekranlar: [PAMetinEkraniTaslagi]
}

struct PAUcretTaslagi {
    let karakterSayisi: Int
    let tahminiTutarMetni: String?
}

struct PAKontrol: Identifiable {
    let id: String
    let ad: String
    let gecti: Bool
}

struct PAOCRDenetimi {
    struct Bulgu {
        let saniye: Double?
        let metin: String
        let ileti: String
    }

    let hata: String?
    let bulgular: [Bulgu]
}

struct PAPaketTaslagi {
    let kunye: PAYayinKunye
    let seriKunyeAdi: String
    let aciklama: String
}

struct PABolumTaslagi {
    let sarki: PASarkiTaslagi
    let sesDosyasi: PASesDosyasi?
    var vurus: PAVurusHaritasi? = nil
    var olgular: [PAOlgu] = []
    var stiller: [PAStilOnerisi] = []
    var metin: [PAMetinBolumu] = []
    var ucret: PAUcretTaslagi? = nil
    var kontroller: [PAKontrol] = []
    var ocr: PAOCRDenetimi? = nil
    var paket: PAPaketTaslagi? = nil

    var metinOnaylanabilir: Bool {
        guard let ucret, ucret.karakterSayisi >= 0, metin.map(\.id) == PAMetinBolumu.Baslik.allCases else { return false }
        return metin.allSatisfy { bolum in
            !bolum.ekranlar.isEmpty && bolum.ekranlar.allSatisfy { $0.cumleler.allSatisfy(\.onaylanabilir) }
        }
    }
}
