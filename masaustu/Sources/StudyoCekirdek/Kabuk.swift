import Foundation
import Observation

// Uygulama kabuğunun kararları: hangi ekran, hangi komut açık, ayar alanları, çıkış sırası. Görünümler yalnız bunları gösterir.

// MARK: Ekran ve komut kapıları

public enum KabukEkrani: Equatable, Sendable {
    case aciliyor
    /// `yenidenDene`: "Yeniden dene" yalnız hata yeniden denenebilirse görünür.
    case hata(AcilisHatasi, durdu: Bool, yenidenDene: Bool)
    case ana
    /// `Asama.kapandi`: çıkış sürüyor; hata ekranı ya da yeniden deneme yok.
    case kapaniyor
}

public func kabukEkrani(asama: AcilisAkisi.Asama) -> KabukEkrani {
    switch asama {
    case .basliyor: return .aciliyor
    case .hazir: return .ana
    case .acilamadi(let h): return .hata(h, durdu: false, yenidenDene: h.yenidenDenenebilir)
    case .durdu(let h): return .hata(h, durdu: true, yenidenDene: h.yenidenDenenebilir)
    case .kapandi: return .kapaniyor
    }
}

/// Menü ve klavye kısayollarının açıklığı. Kilitliyken ya da sunucu hazır değilken gezinme ve yeni keşif kapalıdır;
/// ayarlar ve çıkış her zaman açıktır. Hiçbiri onay ya da üretim başlatamaz.
public struct KabukKomutDurumu: Equatable, Sendable {
    public var yeniKesifEtkin: Bool
    public var paletEtkin: Bool
    public var gezinmeEtkin: Bool
    public var ayarlarEtkin: Bool
    public var cikisEtkin: Bool
}

public func kabukKomutDurumu(asama: AcilisAkisi.Asama, kilitli: Bool) -> KabukKomutDurumu {
    let acik = asama == .hazir && !kilitli
    return KabukKomutDurumu(yeniKesifEtkin: acik, paletEtkin: acik, gezinmeEtkin: acik, ayarlarEtkin: true, cikisEtkin: true)
}

/// Palet açık durumu: kilit gelince kapanır ve kilit kalkınca kendiliğinden yeniden açılmaz.
public struct PaletKapisi: Equatable, Sendable {
    public private(set) var acik = false
    public init() {}
    public mutating func ac(etkin: Bool) { if etkin { acik = true } }
    public mutating func kapat() { acik = false }
    public mutating func degistir(etkin: Bool) { if acik { acik = false } else { ac(etkin: etkin) } }
    public mutating func etkinlikDegisti(_ etkin: Bool) { if !etkin { acik = false } }
}

// MARK: Çıkış sırası

public enum KapanisKarari: Equatable, Sendable {
    /// Bu çağrı kapatmayı yürütür ve yanıtı verir.
    case ilk
    /// Kapatma başka bir yoldan sürüyor: ikinci yanıt verilmez.
    case suruyor
    /// Kapatma bitti: uygulama hemen çıkabilir.
    case bitti
}

public struct KapanisDurumu: Equatable, Sendable {
    private enum Evre { case bosta, suruyor, bitti }
    private var evre = Evre.bosta
    public init() {}
    public var basladi: Bool { evre != .bosta }
    public mutating func basla() -> KapanisKarari {
        switch evre {
        case .bosta: evre = .suruyor; return .ilk
        case .suruyor: return .suruyor
        case .bitti: return .bitti
        }
    }
    public mutating func bitir() { evre = .bitti }
}

// MARK: Konum başlığı ve adım şeridi

/// Üst çubuktaki ajan rozeti.
public func ajanRozeti(_ ajan: String) -> String { ajan == "sahte" ? "sahte ajan" : "ajan: \(ajan)" }

public let SERIT_ADIMLARI = ["Oyun", "Tür", "Konu", "Metin", "Üretim", "Video"]

public func konumBasligi(rota: Rota, durum: DurumYaniti?) -> String {
    switch rota {
    case .yeni: return "Yeni keşif"
    case .kesif(let k):
        guard let e = durum?.kesifler.first(where: { $0.kimlik == k }) else { return "Keşif" }
        return "\(e.oyun?.kisaAd ?? e.girdi) · \(kesifEtiketi(e.durum))"
    case .isKaydi(let ad):
        return durum?.isler.first(where: { $0.ad == ad })?.baslik ?? ad
    }
}

/// Şerit konumu yalnız durum özetlerinden (ekranlar kendi ayrıntı yanıtlarıyla `adimSeridiKonumu`'nu kullanır).
public func seritKonumuOzetten(rota: Rota, durum: DurumYaniti?) -> Int {
    switch rota {
    case .yeni: return 0
    case .kesif(let k):
        switch durum?.kesifler.first(where: { $0.kimlik == k })?.durum {
        case .turBekliyor?, .taraniyor?: return 1
        case .konuBekliyor?: return 2
        case .calisiyor?, .oyunBekliyor?, .hata?, nil: return 0
        }
    case .isKaydi(let ad):
        switch durum?.isler.first(where: { $0.ad == ad })?.asama {
        case .hazirlik?, .metinOnayi?: return 3
        case .bitti?: return 5
        case .uretim?, nil: return 4
        }
    }
}

// MARK: Ayarlar

/// Ayarlar'daki bir alan: ortamdan geliyorsa değer salt okunurdur (`cocukOrtami` ile aynı "dolu" kuralı).
public struct AyarAlani: Equatable, Sendable {
    public var deger: String
    public var ortamdan: String?
    public var saltOkunur: Bool { ortamdan != nil }
}

/// Ayarlar penceresinin durumu. Değişiklik `UserDefaults`'a yazılır; sunucuya yansıması bir sonraki açılışta.
/// Geçersiz port yazılmaz (önceki geçerli değer kalır) ve `portHatasi` görünür.
@MainActor @Observable
public final class AyarlarModeli {
    public static let NOT = "Değişiklik uygulamanın bir sonraki açılışında geçerli"
    public static let AJAN_KIPLERI = ["sahte"]

    public var ajanKipi: String { didSet { kaydet() } }
    public var senaryoDizini: String { didSet { kaydet() } }
    public var port: String { didSet { kaydet() } }
    public private(set) var portHatasi: String?

    public let ajanAlani: AyarAlani
    public let senaryoAlani: AyarAlani
    public let portAlani: AyarAlani
    public let varsayilanSenaryo: String

    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private var kayitta = true
    @ObservationIgnored private var son: StudyoAyarlari

    public init(ortam: [String: String], defaults: UserDefaults, depo: URL?) {
        func dolu(_ a: String) -> String? { ortam[a].flatMap { $0.isEmpty ? nil : $0 } }
        let kayitli = StudyoAyarlari.oku(defaults)
        let varsSenaryo = depo?.appendingPathComponent("arayuz/test/kayitlar").path ?? "arayuz/test/kayitlar"
        self.defaults = defaults
        self.son = kayitli
        self.varsayilanSenaryo = varsSenaryo
        let ajanOrtam = dolu("ARAYUZ_AJAN"), senOrtam = dolu("ARAYUZ_SENARYO"), portOrtam = dolu("ARAYUZ_PORT")
        ajanAlani = AyarAlani(deger: ajanOrtam ?? kayitli.ajanKipi, ortamdan: ajanOrtam)
        senaryoAlani = AyarAlani(deger: senOrtam ?? kayitli.senaryoDizini ?? varsSenaryo, ortamdan: senOrtam)
        portAlani = AyarAlani(deger: portOrtam ?? String(kayitli.port ?? 4317), ortamdan: portOrtam)
        ajanKipi = ajanAlani.deger
        senaryoDizini = senaryoAlani.deger
        port = portAlani.deger
        kayitta = false
    }

    private func kaydet() {
        guard !kayitta else { return }
        var yeni = son
        if !ajanAlani.saltOkunur { yeni.ajanKipi = ajanKipi.isEmpty ? StudyoAyarlari.varsayilanAjanKipi : ajanKipi }
        if !senaryoAlani.saltOkunur {
            let s = senaryoDizini.trimmingCharacters(in: .whitespaces)
            yeni.senaryoDizini = (s.isEmpty || s == varsayilanSenaryo) ? nil : s
        }
        if !portAlani.saltOkunur {
            let p = port.trimmingCharacters(in: .whitespaces)
            if p.isEmpty { yeni.port = nil; portHatasi = nil }
            else if let n = Int(p), (1...65535).contains(n) { yeni.port = n; portHatasi = nil }
            else { portHatasi = "Port 1–65535 arasında bir sayı olmalı" }
        }
        guard yeni != son else { return }
        son = yeni
        yeni.yaz(defaults)
    }
}
