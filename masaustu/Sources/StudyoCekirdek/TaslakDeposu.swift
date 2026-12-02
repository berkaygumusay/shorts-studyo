import Foundation

/// Kullanıcının metin düzenlemesi, ekran yeniden kurulsa da (iş `sirada` -> `bekliyor`) kalsın diye bellekte tutulur.
/// Düzenleme yalnız dayandığı taslağın sha'sıyla birlikte saklanır; sha farklıysa çakışma olarak gösterilir.
/// Yalnız uygulama ömrü boyunca bellek: diske ve `UserDefaults`'a yazılmaz.
@MainActor
public final class TaslakDeposu {
    /// `gonderilen`: en son onaya gönderilen metin.
    public struct Giris: Equatable, Sendable {
        public var sha: String
        public var metin: String
        public var gonderilen: String?
        public init(sha: String, metin: String, gonderilen: String?) { self.sha = sha; self.metin = metin; self.gonderilen = gonderilen }
    }

    private var kanalDepolari: [String: TaslakDeposu] = [:]
    private var girisler: [String: Giris] = [:]
    /// Gönderilmemiş düzeltme notu (kayıt adına göre): sunucu yeniden denemesinde yeni oturum aynı notu bulur.
    private var notlar: [String: String] = [:]

    public init() {}

    func kanalDeposu(_ kimlik: String?) -> TaslakDeposu {
        guard let kimlik else { return self }
        if let depo = kanalDepolari[kimlik] { return depo }
        let depo = TaslakDeposu()
        kanalDepolari[kimlik] = depo
        return depo
    }

    public func al(_ ad: String) -> Giris? { girisler[ad] }

    /// `gonderilen` verilmezse (`nil`) öncekisi korunur; `.some(nil)` açıkça temizler.
    public func yaz(_ ad: String, sha: String, metin: String, gonderilen: String?? = nil) {
        let g: String? = gonderilen ?? girisler[ad]?.gonderilen
        girisler[ad] = Giris(sha: sha, metin: metin, gonderilen: g)
    }

    public func notAl(_ ad: String) -> String? { notlar[ad] }
    /// Boş not saklanmaz.
    public func notYaz(_ ad: String, _ not: String) { notlar[ad] = not.isEmpty ? nil : not }

    /// Düzenlemeyi ve gönderilmemiş notu birlikte siler (not yalnız o düzenlemeye aittir).
    public func sil(_ ad: String) { girisler[ad] = nil; notlar[ad] = nil }
}
