import Foundation

/// Kullanıcı ayarları (UserDefaults). Ortam değişkenleri bunların üstündedir (bkz. `cocukOrtami`);
/// değişiklik bir sonraki sunucu açılışında geçerlidir.
public struct StudyoAyarlari: Equatable, Sendable {
    public var ajanKipi: String
    public var senaryoDizini: String?
    public var port: Int?

    public static let varsayilanAjanKipi = "sahte"

    public init(ajanKipi: String = StudyoAyarlari.varsayilanAjanKipi, senaryoDizini: String? = nil, port: Int? = nil) {
        self.ajanKipi = ajanKipi
        self.senaryoDizini = senaryoDizini
        self.port = port
    }

    enum Anahtar {
        static let ajanKipi = "studyo.ajanKipi"
        static let senaryoDizini = "studyo.senaryoDizini"
        static let port = "studyo.port"
    }

    public static func oku(_ d: UserDefaults) -> Self {
        let ajan = d.string(forKey: Anahtar.ajanKipi).flatMap { $0.isEmpty ? nil : $0 } ?? varsayilanAjanKipi
        let senaryo = d.string(forKey: Anahtar.senaryoDizini).flatMap { $0.isEmpty ? nil : $0 }
        let port = (d.object(forKey: Anahtar.port) as? Int).flatMap { (1...65535).contains($0) ? $0 : nil }
        return Self(ajanKipi: ajan, senaryoDizini: senaryo, port: port)
    }

    public func yaz(_ d: UserDefaults) {
        d.set(ajanKipi, forKey: Anahtar.ajanKipi)
        if let senaryoDizini { d.set(senaryoDizini, forKey: Anahtar.senaryoDizini) } else { d.removeObject(forKey: Anahtar.senaryoDizini) }
        if let port { d.set(port, forKey: Anahtar.port) } else { d.removeObject(forKey: Anahtar.port) }
    }
}
