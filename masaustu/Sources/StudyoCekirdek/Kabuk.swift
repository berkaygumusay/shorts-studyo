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

/// Menü ve klavye kısayollarının açıklığı. Kilitliyken ya da sunucu hazır değilken gezinme ve yeni keşif kapalıdır.
/// Hiçbiri onay ya da üretim başlatamaz. (Ayarlar ve çıkış kapıya bağlı değildir.)
public struct KabukKomutDurumu: Equatable, Sendable {
    public var yeniKesifEtkin: Bool
    public var paletEtkin: Bool
    public var gezinmeEtkin: Bool
}

public func kabukKomutDurumu(asama: AcilisAkisi.Asama, kilitli: Bool) -> KabukKomutDurumu {
    let acik = asama == .hazir && !kilitli
    return KabukKomutDurumu(yeniKesifEtkin: acik, paletEtkin: acik, gezinmeEtkin: acik)
}

/// Palet açık durumu. Durumun kendisi kapatır: açıkken kilit gelir ya da aşama hazırdan çıkarsa (sunucu durdu, kapanış)
/// bayrak düşer; pencere/görünüm bağlı olmasa da. Kilit kalkınca ya da yeniden açılınca kendiliğinden geri gelmez.
@MainActor @Observable
public final class PaletModeli {
    public private(set) var acik = false
    @ObservationIgnored private let etkin: @MainActor () -> Bool

    public init(acilis: AcilisAkisi) {
        // Güçlü yakalama: akış paletten uzun yaşar (uygulama ömrü); sahibi olmayan referans ömür sırasına bağlı olurdu.
        etkin = { [acilis] in kabukKomutDurumu(asama: acilis.asama, kilitli: acilis.model?.kilitli ?? false).paletEtkin }
        izle()
    }

    public func ac() { if etkin() { acik = true } }
    public func kapat() { acik = false }
    public func degistir() { if acik { acik = false } else { ac() } }
    /// Menü/⌘K: ana pencere öndeyse değiştirir. Ana pencere kapalıyken ya da Ayarlar öndeyken gelen ⌘K pencereyi geri getirir;
    /// palet zaten açıksa açık kalır (pencere dönünce kapanmış bulunmaz), kapalıysa açılır.
    public func menudenDegistir(anaPencereOnde: Bool) {
        if anaPencereOnde { degistir() } else { ac() }
    }
    /// Açık ve etkin değilse bayrağı düşürür (gözlem düzeneği ve testler çağırır).
    public func esitle() { if acik && !etkin() { acik = false } }

    private func izle() {
        withObservationTracking {
            _ = etkin()
        } onChange: { [weak self] in
            Task { @MainActor [weak self] in
                guard let s = self else { return }
                s.esitle()
                s.izle()
            }
        }
    }
}

// MARK: Uyarı satırları

public struct KabukUyarilari: Equatable, Sendable {
    public var disk: String?
    /// Ulaşılamıyor varsa sunucu hatası gösterilmez (ulaşılamıyor önceliklidir); ikisi aynı anda gelmez.
    public var baglanti: String?
    public static let ULASILAMIYOR = "Sunucuya ulaşılamıyor; yeniden deneniyor"
}

public func kabukUyarilari(durum: DurumYaniti?, ulasilamiyor: Bool, hata: String?) -> KabukUyarilari {
    var u = KabukUyarilari()
    if let gb = durum?.diskBosGb, gb < DISK_ESIGI_GB {
        u.disk = "Disk az: \(String(format: "%.1f", gb)) GB boş; yeni keşif ve üretim başlatılamaz"
    }
    u.baglanti = ulasilamiyor ? KabukUyarilari.ULASILAMIYOR : hata
    return u
}

/// Hata ekranında gösterilen son satırlar.
public func sonSatirlar(_ satirlar: [String], en: Int = 12) -> [String] { Array(satirlar.suffix(en)) }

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
public func ajanRozeti(_ ajan: String) -> String {
    switch ajan {
    case "sahte": return "sahte ajan"
    case "gercek": return "gerçek ajan"
    default: return "ajan: \(ajan)"
    }
}

public let SERIT_ADIMLARI = ["Oyun", "Tür", "Konu", "Metin", "Üretim", "Video"]

public func konumBasligi(rota: Rota, durum: DurumYaniti?) -> String {
    switch rota {
    case .yeni: return "Yeni keşif"
    case .kesif(let k):
        guard let e = durum?.kesifler.first(where: { $0.kimlik == k }) else { return "Keşif" }
        return "\(e.oyun?.kisaAd ?? e.girdi) · \(kesifEtiketi(e.durum))"
    case .isKaydi(let ad):
        return durum?.isler.first(where: { $0.ad == ad })?.baslik ?? ad
    case .paket(let kimlik):
        return paketAdi(kimlik: kimlik)   // yalnız kimlikten: liste henüz yüklenmeden de çalışır
    }
}

/// Şerit konumu yalnız durum özetlerinden; bağlı oturum varsa `StudyoModeli.seritKonumu` onun `adimSeridiKonumu`'nu kullanır, bu yalnız yedektir.
public func seritKonumuOzetten(rota: Rota, durum: DurumYaniti?) -> Int {
    switch rota {
    case .yeni: return 0
    case .kesif(let k):
        switch durum?.kesifler.first(where: { $0.kimlik == k })?.durum {
        case .turBekliyor?, .taraniyor?: return 1
        case .konuBekliyor?: return 2
        case .hata?:
            // Başarısız keşif "Oyun"a geri atlamaz: oyun tanınmışsa en az "Tür" (ayrıntıyı bağlı oturum bilir).
            return durum?.kesifler.first(where: { $0.kimlik == k })?.oyun == nil ? 0 : 1
        case .calisiyor?, .oyunBekliyor?, nil: return 0
        }
    case .isKaydi(let ad):
        switch durum?.isler.first(where: { $0.ad == ad })?.asama {
        case .hazirlik?, .metinOnayi?: return 3
        case .bitti?: return 5
        case .uretim?, nil: return 4
        }
    case .paket: return 5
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
    public static let AJAN_KIPLERI = ["sahte", "gercek"]
    /// Seçicide gösterilen insan okunur ad; saklanan değer (`sahte`/`gercek`) değişmez.
    public static func ajanKipiEtiketi(_ kip: String) -> String {
        switch kip {
        case "gercek": return "Gerçek ajan (Claude aboneliğinden harcar)"
        case "sahte": return "Sahte ajan (kayıtlı yanıtlar)"
        default: return kip
        }
    }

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
