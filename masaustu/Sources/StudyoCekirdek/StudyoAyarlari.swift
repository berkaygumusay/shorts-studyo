import Foundation

/// Kullanıcı ayarları (UserDefaults). Ortam değişkenleri bunların üstündedir (bkz. `cocukOrtami`);
/// değişiklik bir sonraki sunucu açılışında geçerlidir.
///
/// Sahte ajan kipi kaldırıldı: eski sürümlerin yazdığı `studyo.ajanKipi` / `studyo.senaryoDizini` anahtarları
/// okunmaz ve hiçbir etkisi yoktur (diskte kalabilirler; silinmezler).
public struct StudyoAyarlari: Equatable, Sendable {
    public var port: Int?

    public init(port: Int? = nil) {
        self.port = port
    }

    enum Anahtar {
        static let port = "studyo.port"
    }

    public static func oku(_ d: UserDefaults) -> Self {
        let port = (d.object(forKey: Anahtar.port) as? Int).flatMap { (1...65535).contains($0) ? $0 : nil }
        return Self(port: port)
    }

    public func yaz(_ d: UserDefaults) {
        if let port { d.set(port, forKey: Anahtar.port) } else { d.removeObject(forKey: Anahtar.port) }
    }
}
