import Foundation
import Observation

/// Tek istek kuralı: bir tıklama yığını en çok bir POST üretir. Hata olursa kapı açılır ve ileti görünür; başarıda
/// kayıt (`anahtar`) değişene dek kapalı kalır, böylece henüz eski durumdayken ikinci POST gitmez.
@MainActor @Observable
public final class TekIstek {
    public private(set) var bekliyor = false
    public private(set) var hata: String?
    public private(set) var hataDurumu: Int?
    /// Hatanın genel (kapılar arası) sırası: iki kapının hatası varsa en yenisi görünsün diye karşılaştırılır.
    public private(set) var hataNo = 0
    private static var sonHataNo = 0
    /// Ortak sıra sayacı: oturumların kendi iletileri de aynı sırada karşılaştırılır.
    public static func sonrakiHataNo() -> Int { sonHataNo += 1; return sonHataNo }

    /// Son isteğin hatası görünür olduktan sonra çağrılır (HTTP durumuyla; ağ hatasında 0). Eski isteğin hatası çağrılmaz.
    @ObservationIgnored public var hataTepkisi: (@MainActor (Int) -> Void)?

    @ObservationIgnored private var kapali = false
    @ObservationIgnored private var anahtar: String?
    /// Yalnız `gonder` artırır (anahtar değişimi değil): en son isteğin hatası her zaman görünür, eskisininki yutulur.
    @ObservationIgnored private var sira = 0

    public init() {}

    public func gonder<T: Sendable>(_ istek: @escaping () async -> ApiSonuc<T>, basari: @escaping (T) -> Void) {
        guard !kapali else { return }
        kapali = true
        bekliyor = true
        hata = nil
        hataDurumu = nil
        sira += 1
        let benim = sira
        let kutu = Zayif(self)
        // Kullanıcının işlemi (POST) kapı nesnesi bırakılsa da tamamlanır ve `basari` çalışır; yalnız hata yolu modeli zayıf tutar.
        Task {
            let s = await istek()
            switch s {
            case .tamam(_, let v):
                // Anahtar bu arada değişmiş olsa da sunucu işi yaptı: çağıran haberdar edilir.
                basari(v)
            case .hata(let durum, let ileti):
                kutu.nesne?.basarisiz(durum: durum, ileti: ileti, sira: benim)
            }
        }
    }

    private func basarisiz(durum: Int, ileti: String, sira benim: Int) {
        guard benim == sira else { return }
        kapali = false
        bekliyor = false
        hata = ileti
        hataDurumu = durum
        hataNo = Self.sonrakiHataNo()
        hataTepkisi?(durum)
    }

    /// Görünür hatayı siler (başka bir kapıdan yeni istek gidince eski kapının hatası bayat kalmasın). Bekleyen isteği etkilemez.
    public func hatayiTemizle() {
        hata = nil
        hataDurumu = nil
    }

    /// Kayıt değişti: kapı açılır (uçuştaki isteğin hatası yine de görünür). Aynı anahtarla yinelenen çağrı kapıyı açmaz.
    public func anahtarDegisti(_ yeni: String) {
        guard yeni != anahtar else { return }
        anahtar = yeni
        kapali = false
        bekliyor = false
    }
}
