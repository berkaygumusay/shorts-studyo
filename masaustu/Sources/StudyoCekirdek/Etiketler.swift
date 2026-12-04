import Foundation

// React `metinler.ts` karşılığı: etiketler, adım adları ve durum işaretleri (saf işlevler).

public let ADIM_SIRASI: [Adim] = [.onay, .topla, .metin, .seslendir, .sik, .zaman, .muzik, .kurgu, .kur, .kontrol, .paket, .temizlik]

public func adimAdi(_ adim: Adim) -> String {
    switch adim {
    case .onay: return "Konu onayı"
    case .topla: return "İndirme ve döküm"
    case .metin: return "Metin"
    case .seslendir: return "Seslendirme"
    case .sik: return "Sessizlik kırpma"
    case .zaman: return "Zamanlama"
    case .muzik: return "Geçici müzik"
    case .kurgu: return "Kurgu"
    case .kur: return "Render"
    case .kontrol: return "Kontrol"
    case .paket: return "Paket"
    case .temizlik: return "Temizlik"
    }
}

public let DISK_ESIGI_GB = 2.0

/// Disk boş alanı tek biçimde: "42,5 GB" (Türkçe ondalık virgül, bir hane).
public func diskBicimi(_ gb: Double) -> String {
    String(format: "%.1f", gb).replacingOccurrences(of: ".", with: ",") + " GB"
}

public func boyutBicimi(_ bayt: Int64) -> String {
    if bayt >= 1_000_000_000 { return diskBicimi(Double(bayt) / 1_000_000_000) }
    if bayt >= 1_000_000 { return "\(bayt / 1_000_000) MB" }
    if bayt >= 1_000 { return "\(bayt / 1_000) KB" }
    return "\(max(0, bayt)) B"
}

public let EEL_IS_KOKU = "kanallar/easter-egg-lab/isler"
public let KILIT_PERDESI_ILETISI = "\(EEL_IS_KOKU)/.arayuz.kilitli dosyasını incele, sil, sonra aç"

public let CIKIS_SORUSU = "Üretim sürüyor; çıkarsan iş yarıda kalır. Yine de çık?"

public func kesifEtiketi(_ durum: KesifDurumu) -> String {
    switch durum {
    case .calisiyor: return "çalışıyor"
    case .oyunBekliyor: return "oyun seçimi"
    case .turBekliyor: return "tür seçimi"
    case .taraniyor: return "taranıyor"
    case .konuBekliyor: return "konu seçimi"
    case .hata: return "hata"
    }
}

public func isEtiketi(durum: IsDurumu, asama: Asama) -> String {
    switch durum {
    case .bitti: return "paketlendi"
    case .sirada: return "sırada"
    case .bekliyor: return asama == .metinOnayi ? "metin onayı" : "bekliyor"
    case .calisiyor: return asama == .uretim ? "üretimde" : "hazırlıkta"
    case .hata: return "hata"
    case .goruntuYetersiz: return "görüntü yetersiz"
    case .durduruldu: return "durduruldu"
    case .yarida: return "yarıda"
    }
}

/// Her durum rengin yanında bir simge ve bir erişilebilirlik metni taşır; renk tek başına bilgi vermez.
public enum DurumIsareti: Equatable, Sendable {
    case kanit, bilinmiyor, bekliyor, bitti, suruyor, tamam, henuzDegil, hata

    public var sembol: String {
        switch self {
        case .kanit, .bitti: return "●"
        case .bilinmiyor, .bekliyor: return "◌"
        case .suruyor: return "◐"
        case .tamam: return "✓"
        case .henuzDegil: return "○"
        case .hata: return "✕"
        }
    }

    public var erisilebilirlik: String {
        switch self {
        case .kanit: return "kanıt var"
        case .bilinmiyor: return "bilinmiyor"
        case .bekliyor: return "bekliyor"
        case .bitti: return "bitti"
        case .suruyor: return "sürüyor"
        case .tamam: return "tamam"
        case .henuzDegil: return "henüz değil"
        case .hata: return "hata"
        }
    }

    /// Kırmızı yalnız hata içindir.
    public var kirmizi: Bool { self == .hata }
}

public func kesifIsareti(_ durum: KesifDurumu) -> DurumIsareti {
    switch durum {
    case .calisiyor, .taraniyor: return .suruyor
    case .oyunBekliyor, .turBekliyor, .konuBekliyor: return .bekliyor
    case .hata: return .hata
    }
}

public func isIsareti(_ durum: IsDurumu) -> DurumIsareti {
    switch durum {
    case .calisiyor: return .suruyor
    case .sirada, .bekliyor, .durduruldu, .yarida: return .bekliyor
    case .bitti: return .bitti
    case .hata, .goruntuYetersiz: return .hata
    }
}

/// `hatali`: adım kendisi `hata` ya da işin hatası bu adıma ait (React `Uretim.tsx`).
public func adimIsareti(_ durum: AdimDurumu, hatali: Bool) -> DurumIsareti {
    if hatali { return .hata }
    switch durum {
    case .bitti: return .tamam
    case .suruyor: return .suruyor
    case .bekliyor: return .henuzDegil
    case .hata: return .hata
    }
}

public func iddiaIsareti(_ durum: IddiaDurumu) -> DurumIsareti {
    switch durum {
    case .kanit: return .kanit
    case .bilinmiyor: return .bilinmiyor
    }
}

private enum Bicimleyiciler {
    // ISO8601DateFormatter ve DateFormatter okuma/biçimlemede iş parçacığı güvenlidir; yalnız önbellek sözlüğü kilitlenir.
    static let ms: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
    static let tam: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime]; return f }()
    private static let kilit = NSLock()
    nonisolated(unsafe) private static var onbellek: [String: DateFormatter] = [:]

    static func tarih(_ kalip: String, _ dilim: TimeZone) -> DateFormatter {
        kilit.lock(); defer { kilit.unlock() }
        let anahtar = "\(kalip)|\(dilim.identifier)"
        if let f = onbellek[anahtar] { return f }
        let f = DateFormatter()
        f.locale = Locale(identifier: "tr_TR")
        f.timeZone = dilim
        f.dateFormat = kalip
        onbellek[anahtar] = f
        return f
    }
}

/// Sunucu zaman damgası (ISO 8601, kesirli saniye olsun olmasın); çözülemezse nil.
public func isoTarih(_ iso: String) -> Date? {
    Bicimleyiciler.ms.date(from: iso) ?? Bicimleyiciler.tam.date(from: iso)
}

/// Sunucu zaman damgası (ISO 8601) -> `tr_TR` yerel saat; çözülemezse aynen.
public func tarihBicimi(_ iso: String, saatDilimi: TimeZone = .current) -> String {
    guard let t = isoTarih(iso) else { return iso }
    return Bicimleyiciler.tarih("dd.MM.yyyy HH:mm:ss", saatDilimi).string(from: t)
}

/// Dar günlük sütunu için yalnız saat (`HH:mm:ss`); tam tarih yardım/erişilebilirlik metninde (`tarihBicimi`). Çözülemezse aynen.
public func saatBicimi(_ iso: String, saatDilimi: TimeZone = .current) -> String {
    guard let t = isoTarih(iso) else { return iso }
    return Bicimleyiciler.tarih("HH:mm:ss", saatDilimi).string(from: t)
}

public func baslikBol(_ s: String) -> (ana: String, alt: String?) {
    let parcalar = s.components(separatedBy: " · ")
    let alt = parcalar.dropFirst()
    return (parcalar[0], alt.isEmpty ? nil : alt.joined(separator: ", "))
}
