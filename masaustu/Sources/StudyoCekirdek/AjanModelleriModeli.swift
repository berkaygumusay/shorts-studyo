import Foundation
import Observation

/// Ayarlar'daki "Ajan modelleri" bölümünün modeli. Seçim yalnız değişen alanı kısmi POST'lar; başarıda sunucunun
/// döndürdüğü durum gösterilir, 400/423'te önceki durum kalır ve ileti `kayit.hata`'da görünür.
@MainActor @Observable
public final class AjanModelleriModeli {
    public enum Gorunum: Equatable, Sendable {
        case yukleniyor
        /// Uç nokta yok (404): bölüm hiç gösterilmez.
        case gizli
        case hazir(AjanModelleri)
        case hata(String)
    }

    public static let NOT = "Değişiklik sonraki ajan koşularından itibaren geçerli"

    public private(set) var gorunum: Gorunum = .yukleniyor
    public let kayit = TekIstek()

    @ObservationIgnored private let api: any StudyoAPI
    /// `TekIstek` başarıdan sonra anahtar değişene dek kapalı kalır; her başarıda yeni anahtar verilir ki ardışık seçimler geçsin.
    @ObservationIgnored private var surum = 0

    public init(api: any StudyoAPI) { self.api = api }

    /// Her yükleme başlangıcı ve her başarılı kayıt nesli artırır; yalnız en güncel nesle ait yükleme yanıtı uygulanır
    /// (kayıttan önce başlayıp sonra dönen GET ya da üst üste binen eski yükleme yeni durumu ezmez).
    @ObservationIgnored private var nesil = 0

    public func yukle() async {
        nesil += 1
        let benim = nesil
        let sonuc = await api.ajanModelleri()
        guard benim == nesil else { return }
        switch sonuc {
        case .tamam(_, let a): gorunum = .hazir(a)
        case .hata(404, _): gorunum = .gizli
        case .hata(_, let ileti): gorunum = .hata(ileti)
        }
    }

    /// Yalnız `asamaAdlari`'ndan; görünen ada göre `tr` yerel ayarlı sıra.
    public var asamaSirasi: [(anahtar: String, ad: String)] {
        guard case .hazir(let a) = gorunum else { return [] }
        let tr = Locale(identifier: "tr")
        return a.asamaAdlari
            .map { (anahtar: $0.key, ad: $0.value) }
            .sorted {
                let s = $0.ad.compare($1.ad, locale: tr)
                return s == .orderedSame ? $0.anahtar < $1.anahtar : s == .orderedAscending
            }
    }

    public func genelSec(_ kimlik: String) {
        guard case .hazir(let a) = gorunum, a.genel != kimlik || kayit.hata != nil else { return }
        gonder(genel: kimlik, asamalar: nil)
    }

    /// `kimlik == nil`: "Genel modeli kullan".
    public func asamaSec(_ asama: String, _ kimlik: String?) {
        guard case .hazir(let a) = gorunum else { return }
        // Sonucu bilinmeyen (hatalı) bir kayıttan sonra aynı seçim yeniden gönderilir.
        if kayit.hata == nil {
            if let mevcut = a.asamalar[asama], mevcut == kimlik { return }
            if a.asamalar[asama] == nil, kimlik == nil { return }
        }
        gonder(genel: nil, asamalar: [asama: kimlik])
    }

    private func gonder(genel: String?, asamalar: [String: String?]?) {
        let api = self.api
        kayit.gonder({ await api.ajanModelleriKaydet(genel: genel, asamalar: asamalar) }) { [weak self] yeni in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.nesil += 1
                self.gorunum = .hazir(yeni)
                self.surum += 1
                self.kayit.anahtarDegisti("s\(self.surum)")
            }
        }
    }
}
