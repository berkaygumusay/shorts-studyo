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

public enum KenarGorunumu: Equatable, Sendable {
    case sutun, ustte, gizli
}

public func kenarGorunumu(sabit: Bool, gecici: Bool) -> KenarGorunumu {
    if sabit { return .sutun }
    return gecici ? .ustte : .gizli
}

/// Menü ve klavye kısayollarının açıklığı. Kilit, açılış durumu ve silme onayı komutları engelleyebilir.
/// Hiçbiri onay ya da üretim başlatamaz. (Ayarlar ve çıkış kapıya bağlı değildir.)
public struct KabukKomutDurumu: Equatable, Sendable {
    public var yeniKesifEtkin: Bool
    public var paletEtkin: Bool
    public var gezinmeEtkin: Bool
}

public func kabukKomutDurumu(asama: AcilisAkisi.Asama, kilitli: Bool, modalAcik: Bool) -> KabukKomutDurumu {
    let acik = asama == .hazir && !kilitli && !modalAcik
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
        etkin = { [acilis] in
            kabukKomutDurumu(asama: acilis.asama, kilitli: acilis.model?.kilitli ?? false,
                            modalAcik: acilis.model?.silmeOnayi != nil).paletEtkin
        }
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
        u.disk = "Disk az: \(diskBicimi(gb)) boş; yeni video ve üretim başlatılamaz"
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

public let SERIT_ADIMLARI = ["Oyun", "Tür", "Konu", "Metin", "Üretim", "Video"]

public func konumBasligi(rota: Rota, durum: DurumYaniti?, animasyonBolumleri: [AnimasyonBolumOzeti] = []) -> String {
    switch rota {
    case .ana: return "Ana sayfa"
    case .seri: return "Seri planı"
    case .bolum(let kimlik): return animasyonBolumleri.first { $0.bolum == kimlik }?.karakter ?? kimlik
    case .galeri: return "Galeri"
    case .karsilastir: return "Kardeş videolar"
    case .kitaplik: return "Kitaplık"
    case .yapilacaklar: return "Yapılacaklar"
    case .yeni: return "Yeni video"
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
    case .ana, .galeri, .karsilastir, .kitaplik, .yapilacaklar, .yeni, .seri, .bolum: return 0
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

/// Kullanıcı ayarlarının durumu. Kalıcı depo verilmezse değişiklikler bellekte kalır.
/// Geçersiz port yazılmaz (önceki geçerli değer kalır) ve `portHatasi` görünür.
@MainActor @Observable
public final class AyarlarModeli {
    public static let NOT = "Değişiklik uygulamanın bir sonraki açılışında geçerli"
    public var port: String { didSet { kaydet() } }
    public private(set) var portHatasi: String?
    public var kenarSabit: Bool { didSet { kaydet() } }

    public var seciliKanal: String? {
        get { son.seciliKanal }
        set {
            guard newValue != son.seciliKanal else { return }
            son.seciliKanal = newValue
            if let defaults { son.yaz(defaults) }
        }
    }

    public let portAlani: AyarAlani

    @ObservationIgnored private let defaults: UserDefaults?
    @ObservationIgnored private var kayitta = true
    @ObservationIgnored private var son: StudyoAyarlari

    public init(ortam: [String: String], defaults: UserDefaults? = nil) {
        func dolu(_ a: String) -> String? { ortam[a].flatMap { $0.isEmpty ? nil : $0 } }
        let kayitli = defaults.map(StudyoAyarlari.oku) ?? StudyoAyarlari()
        self.defaults = defaults
        self.son = kayitli
        kenarSabit = kayitli.kenarSabit
        let portOrtam = dolu("ARAYUZ_PORT")
        portAlani = AyarAlani(deger: portOrtam ?? String(kayitli.port ?? 4317), ortamdan: portOrtam)
        port = portAlani.deger
        kayitta = false
    }

    private func kaydet() {
        guard !kayitta else { return }
        var yeni = son
        yeni.kenarSabit = kenarSabit
        if !portAlani.saltOkunur {
            let p = port.trimmingCharacters(in: .whitespaces)
            if p.isEmpty { yeni.port = nil; portHatasi = nil }
            else if let n = Int(p), (1...65535).contains(n) { yeni.port = n; portHatasi = nil }
            else { portHatasi = "Port 1–65535 arasında bir sayı olmalı" }
        }
        guard yeni != son else { return }
        son = yeni
        if let defaults { yeni.yaz(defaults) }
    }
}
