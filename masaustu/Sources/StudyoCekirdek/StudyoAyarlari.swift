import Foundation

/// Kullanıcı ayarları (UserDefaults). Ortam değişkenleri bunların üstündedir (bkz. `cocukOrtami`);
/// port değişikliği bir sonraki sunucu açılışında, kenar çubuğu tercihi hemen geçerlidir.
///
/// Sahte ajan kipi kaldırıldı: eski sürümlerin yazdığı `studyo.ajanKipi` / `studyo.senaryoDizini` anahtarları
/// okunmaz ve hiçbir etkisi yoktur (diskte kalabilirler; silinmezler).
public struct StudyoAyarlari: Equatable, Sendable {
    public var port: Int?
    public var kenarSabit: Bool

    public init(port: Int? = nil, kenarSabit: Bool = true) {
        self.port = port
        self.kenarSabit = kenarSabit
    }

    enum Anahtar {
        static let port = "studyo.port"
        static let kenarSabit = "studyo.kenarSabit"
    }

    public static func oku(_ d: UserDefaults) -> Self {
        let port = (d.object(forKey: Anahtar.port) as? Int).flatMap { (1...65535).contains($0) ? $0 : nil }
        let kenarSabit = (d.object(forKey: Anahtar.kenarSabit) as? Bool) ?? true
        return Self(port: port, kenarSabit: kenarSabit)
    }

    public func yaz(_ d: UserDefaults) {
        if let port { d.set(port, forKey: Anahtar.port) } else { d.removeObject(forKey: Anahtar.port) }
        d.set(kenarSabit, forKey: Anahtar.kenarSabit)
    }
}
