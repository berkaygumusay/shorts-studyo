import Observation

@MainActor @Observable
public final class YuklemeOturumu {
    public let ad: String
    public private(set) var durum: YuklemeDurumu?
    public private(set) var gonderiyor = false
    public private(set) var okumaHatasi: String?
    public private(set) var okumaBasarili = false
    private var acik = false
    private var zatenYuklendi = false

    @ObservationIgnored private let oku: @Sendable () async -> ApiSonuc<YuklemeDurumu>
    @ObservationIgnored private let gonder: @Sendable (String, String, Bool?) async -> YuklemeBaslatmaSonucu
    @ObservationIgnored private let eksikUcuGizle: Bool
    @ObservationIgnored private let yetenekVar: @MainActor () -> Bool
    @ObservationIgnored private let kilitli: @MainActor () -> Bool
    @ObservationIgnored private let paketEngeli: @MainActor () -> String?
    @ObservationIgnored private let kayit: @MainActor () -> YuklemeKaydi?
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored nonisolated(unsafe) private var yoklama: Task<Void, Never>?

    convenience init(ad: String, api: StudyoAPI, yetenekVar: @escaping @MainActor () -> Bool,
                     kilitli: @escaping @MainActor () -> Bool, kayit: @escaping @MainActor () -> YuklemeKaydi? = { nil },
                     uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) }) {
        self.init(ad: ad, yetenekVar: yetenekVar, kilitli: kilitli, kayit: kayit, uyu: uyu,
                  oku: { await api.isYuklemeDurumu(ad: ad) },
                  gonder: { await api.isYukle(ad: ad, onay: $0, kanalKimligi: $1, yeniden: $2) })
    }

    init(ad: String, yetenekVar: @escaping @MainActor () -> Bool, kilitli: @escaping @MainActor () -> Bool,
         kayit: @escaping @MainActor () -> YuklemeKaydi? = { nil },
         uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
         eksikUcuGizle: Bool = false,
         paketEngeli: @escaping @MainActor () -> String? = { nil },
         oku: @escaping @Sendable () async -> ApiSonuc<YuklemeDurumu>,
         gonder: @escaping @Sendable (String, String, Bool?) async -> YuklemeBaslatmaSonucu) {
        self.ad = ad
        self.yetenekVar = yetenekVar
        self.kilitli = kilitli
        self.paketEngeli = paketEngeli
        self.kayit = kayit
        self.uyu = uyu
        self.eksikUcuGizle = eksikUcuGizle
        self.oku = oku
        self.gonder = gonder
    }

    deinit { yoklama?.cancel() }

    public var oncekiYukleme: YuklemeKaydi? { durum?.yukleme ?? kayit() }
    public var yenidenGerekli: Bool { zatenYuklendi || oncekiYukleme != nil || durum?.durum == "bitti" }

    public var engel: String? {
        if kilitli() { return "Sunucu kilitli." }
        guard acik, yetenekVar(), !eksikUcuGizle || okumaBasarili else { return "YouTube yükleme kullanılamıyor." }
        if let engel = paketEngeli() { return engel }
        if gonderiyor || durum?.suruyor == true { return "YouTube yüklemesi sürüyor." }
        switch durum?.durum {
        case "yok", "bitti", "hata": return nil
        case nil: return okumaHatasi ?? "Yükleme durumu okunuyor."
        default: return "Yükleme durumu bilinmiyor."
        }
    }

    public func baslat() {
        guard yetenekVar(), !acik else { return }
        acik = true
        yenile()
    }

    public func durdur() {
        acik = false
        yoklama?.cancel()
        yoklama = nil
        if eksikUcuGizle { okumaBasarili = false }
    }

    public func yenile() {
        guard acik, yetenekVar(), !gonderiyor else { return }
        yoklama?.cancel()
        durum = nil
        okumaHatasi = nil
        yoklamayaBasla()
    }

    public func youtubeAyarlariDegisti() {
        guard durum?.durum == "hata", !gonderiyor,
              ["yetki_gerekli", "istemci_yok"].contains(durum?.hata?.kod ?? "") else { return }
        // Sunucu eski hatayı tutar. Güncel ayarlarla kullanıcı yeni bir onay açabilir.
        durum = .init(durum: "yok", yukleme: oncekiYukleme)
    }

    public func yukle(onay: String, kanalKimligi: String, yeniden: Bool) {
        guard engel == nil, yuklemeOnayiTutar(yazilan: onay, ad: ad),
              yeniden == yenidenGerekli, !kanalKimligi.isEmpty else { return }
        gonderiyor = true
        yoklama?.cancel()
        yoklama = nil
        okumaHatasi = nil
        Task {
            let sonuc = await gonder(onay, kanalKimligi, yeniden ? true : nil)
            gonderiyor = false
            switch sonuc {
            case .tamam(_, let yanit):
                durum = yanit
                yoklamayaBasla()
            case .hata(let http, let ileti, let kod):
                if http == 409, kod == "zaten_yuklendi" { zatenYuklendi = true }
                if http == 409, kod == "kullanimda" {
                    durum = .init(durum: "sirada", yukleme: oncekiYukleme)
                    yoklamayaBasla()
                    return
                }
                durum = .init(durum: "hata", hata: .init(kod: kod ?? "", ileti: ileti), yukleme: oncekiYukleme)
            }
        }
    }

    @ObservationIgnored private var ardisikHata = 0
    static let enCokArdisikHata = 20

    private func yoklamayaBasla() {
        guard acik, yetenekVar() else { return }
        ardisikHata = 0
        yoklama = Task { [weak self, oku, uyu] in
            while !Task.isCancelled {
                guard self?.yetenekVar() == true else { return }
                let sonuc = await oku()
                guard !Task.isCancelled, self?.yetenekVar() == true,
                      self?.durumuUygula(sonuc) == true else { return }
                await uyu(.milliseconds(1500))
            }
        }
    }

    private func durumuUygula(_ sonuc: ApiSonuc<YuklemeDurumu>) -> Bool {
        switch sonuc {
        case .tamam(_, let guncel):
            okumaBasarili = true
            durum = guncel
            okumaHatasi = nil
            ardisikHata = 0
            return guncel.suruyor
        case .hata(404, _) where eksikUcuGizle:
            durum = nil
            okumaBasarili = false
            okumaHatasi = nil
            return false
        case .hata(let http, let ileti):
            okumaHatasi = ileti
            // Yalnız ağ hatasında (0) ve en çok 20 ardışık denemede sürer; 4xx/5xx yoklamayı durdurur.
            ardisikHata = http == 0 ? ardisikHata + 1 : Self.enCokArdisikHata
            return http == 0 && ardisikHata < Self.enCokArdisikHata && durum?.suruyor == true
        }
    }
}
