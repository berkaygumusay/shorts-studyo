/// Süreler sunucu açılışının başına göredir. İşlem sürüyorsa sıradaki sınır toplam süredir.
struct AcilisButcesi {
    private static let toplamSinir = Duration.seconds(300)
    private let normalSinir: Duration
    private var araciBaslangici: Duration?
    private var tamamlananAraciSuresi = Duration.zero

    init(normalSinir: Duration) { self.normalSinir = normalSinir }

    func kalan(gecen: Duration) -> Duration {
        let sinir = araciBaslangici == nil
            ? min(normalSinir + tamamlananAraciSuresi, Self.toplamSinir)
            : Self.toplamSinir
        return max(.zero, sinir - gecen)
    }

    mutating func araciDurumuDegisti(_ isleniyor: Bool, gecen: Duration) {
        if isleniyor {
            if araciBaslangici == nil, kalan(gecen: gecen) > .zero { araciBaslangici = gecen }
        } else if let baslangic = araciBaslangici {
            tamamlananAraciSuresi += gecen - baslangic
            araciBaslangici = nil
        }
    }
}
