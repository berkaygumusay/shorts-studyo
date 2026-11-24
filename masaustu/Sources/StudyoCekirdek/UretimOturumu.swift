import Foundation
import ImageIO
import Observation

// Üretim ve bitmiş video ekranlarının çekirdeği. Görünümler karar vermez: kapı etkinliği, etiketler, ilerleme, hata sınıfı,
// Finder/pano sonucu ve medya doğrulaması burada. Durdur/sürdür/yeni keşif yalnız tıklamayla gider (kısayol ya da varsayılan eylem yok).

/// `TekIstek` anahtarı (`"<ad>|<durum>|<güncelleme>"`): iş ilerleyince durdur ve sürdür kapıları açılır.
public func uretimIstekAnahtari(ad: String, kayit: IsKaydi) -> String {
    "\(ad)|\(kayit.durum.rawValue)|\(kayit.guncelleme)"
}

// MARK: Medya (görsel)

/// Görsel için üst sınır (bayt). Sunucudaki kare sayfası birkaç MB'tır; bundan büyüğü reddedilir.
public let GORSEL_EN_COK = 25 * 1024 * 1024
public let GORSEL_YUKLENEMEDI = "görsel yüklenemedi"

/// Boyut ve tür denetimi: dolu, sınırın altında, JPEG ya da PNG imzası taşıyan veri.
public func gorselVerisiGecerli(_ d: Data) -> Bool {
    guard !d.isEmpty, d.count <= GORSEL_EN_COK else { return false }
    let b = [UInt8](d.prefix(4))
    let jpeg = b.count >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF
    let png = b.count >= 4 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47
    return jpeg || png
}

/// Paket klasörü gerçekten var mı (Finder'da göster ve yolu kopyala bundan önce bakar).
public func paketKlasoruVar(_ yol: String) -> Bool {
    var klasor: ObjCBool = false
    return FileManager.default.fileExists(atPath: yol, isDirectory: &klasor) && klasor.boolValue
}

/// Finder'da göstermeden önce: klasör yoksa görünür ileti (palet ve bitmiş video ekranı aynı iletiyi kullanır), varsa nil.
public func finderdaGostermeHatasi(_ yol: String, klasorVar: (String) -> Bool = { paketKlasoruVar($0) }) -> String? {
    klasorVar(yol) ? nil : "Finder'da gösterilemedi: paket klasörü yok: \(yol)"
}

/// Görseli ImageIO ile çözer (en uzun kenar `enCokPiksel`'e küçültülür, hemen çözülür: `NSImage(data:)` bozuk JPEG'de tembel ve
/// sıfır boyutlu bir nesne verebilir). Çözülemeyen ya da sıfır boyutlu görsel nil.
public func gorselCoz(_ d: Data, enCokPiksel: Int = 1600) -> CGImage? {
    guard let k = CGImageSourceCreateWithData(d as CFData, nil), CGImageSourceGetCount(k) > 0 else { return nil }
    let o: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceShouldCacheImmediately: true,
                              kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: enCokPiksel]
    guard let g = CGImageSourceCreateThumbnailAtIndex(k, 0, o as CFDictionary), g.width > 0, g.height > 0 else { return nil }
    return g
}

/// Bir görseli `Istemci.medya` ile bayt olarak okur. Boyut/tür/ağ hatasının hepsi tek kullanıcı iletisi (`GORSEL_YUKLENEMEDI`);
/// kayıt değişince ya da ekran bırakılınca (`durdur`) yükleme iptal edilir ve sonuç yok sayılır.
@MainActor @Observable
public final class MedyaYukleyici {
    public enum Durum: Equatable, Sendable { case bos, yukleniyor, hazir(Data), hata }

    public private(set) var durum: Durum = .bos
    public let anahtar: MedyaAnahtari
    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let ad: String
    @ObservationIgnored private var sayac = 0
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public init(api: StudyoAPI, ad: String, anahtar: MedyaAnahtari) {
        self.api = api; self.ad = ad; self.anahtar = anahtar
    }

    deinit { gorev?.cancel() }

    /// Bir kez yükler; zaten yükleniyor ya da yüklüyse hiçbir şey yapmaz. Hata sonrası yeniden denenebilir.
    public func baslat() {
        switch durum {
        case .yukleniyor, .hazir: return
        case .bos, .hata: break
        }
        getir()
    }

    /// Zorla yeniden çeker (çözümleme hatasında da): yüklü bayt da olsa yeniden ister. Eski sonuç yok sayılır.
    public func yenidenYukle() { getir() }

    private func getir() {
        gorev?.cancel()
        durum = .yukleniyor
        sayac += 1
        let no = sayac
        let api = self.api, ad = self.ad, anahtar = self.anahtar
        let kutu = Zayif(self)
        gorev = Task {
            let s = await api.medya(ad: ad, anahtar: anahtar)
            kutu.nesne?.bitti(s, no)
        }
    }

    public func durdur() {
        sayac += 1
        gorev?.cancel(); gorev = nil
        if durum == .yukleniyor { durum = .bos }
    }

    private func bitti(_ s: ApiSonuc<Data>, _ no: Int) {
        guard no == sayac, !Task.isCancelled else { return }
        gorev = nil
        if case .tamam(_, let d) = s, gorselVerisiGecerli(d) { durum = .hazir(d) } else { durum = .hata }
    }
}

// MARK: Kontrol raporu sayfası

/// "Raporu aç" / "Kontrol raporu" sayfası: rapor metni + kare sayfası görseli. Açılınca görsel yüklenir, kapanınca bırakılır.
@MainActor @Observable
public final class RaporOturumu {
    public private(set) var acik = false
    public private(set) var kareler: MedyaYukleyici?
    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let ad: String
    @ObservationIgnored private let metinKaynagi: @MainActor () -> String?

    public init(ad: String, api: StudyoAPI, metin: @escaping @MainActor () -> String?) {
        self.ad = ad; self.api = api; self.metinKaynagi = metin
    }

    public static let BILINMIYOR = "rapor bilinmiyor"

    public var metin: String {
        guard let m = metinKaynagi(), !m.isEmpty else { return Self.BILINMIYOR }
        return m
    }

    public func ac() {
        guard !acik else { return }
        acik = true
        kareler = MedyaYukleyici(api: api, ad: ad, anahtar: .kareler)
    }

    public func kapat() {
        acik = false
        kareler?.durdur()
        kareler = nil
    }
}

// MARK: Üretim

public struct AdimSatiri: Equatable, Sendable {
    public var adim: Adim
    public var ad: String
    public var durum: AdimDurumu
    public var isaret: DurumIsareti
    /// Hatalı adımda işin `hata.ileti`'si.
    public var ileti: String?
    public var suruyor: Bool
}

public struct IlerlemeSatiri: Equatable, Sendable {
    /// Şimdiki adımın adı; adım yoksa (hepsi bitti ama iş bitmedi) nil.
    public var adimAdi: String?
    public var etiket: String
    public var oran: Double
}

@MainActor @Observable
public final class UretimOturumu {
    public let ad: String
    public let yukleyici: KayitYukleyici<IsYaniti>
    /// Durdur ve sürdür ayrı kapılardır; biri beklerken öteki de kapalıdır (`kapali`).
    public let durdurIstegi = TekIstek()
    public let surdurIstegi = TekIstek()
    public let rapor: RaporOturumu

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli   // güçlü: başarı kapanışları oturum bırakılsa da `yenile()`'yi kaybetmesin

    init(ad: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<IsYaniti>, rapor: RaporOturumu) {
        self.ad = ad
        self.api = api
        self.model = model
        self.yukleyici = yukleyici
        self.rapor = rapor
        // Bağlanırken mevcut yanıtın anahtarı bildirilir (kapılar açık başlar); yanıt henüz yoksa ilk yanıt bildirir.
        yanitUygula()
        // 409: sunucudaki iş değişmiş olabilir; yeniden oku (hata iletisi yine görünür kalır).
        let yenile: @MainActor (Int) -> Void = { [weak self] d in
            guard d == 409 else { return }
            model.yenile()
            self?.yukleyici.yenile()
        }
        durdurIstegi.hataTepkisi = yenile
        surdurIstegi.hataTepkisi = yenile
    }

    /// Yükleyicinin en son yanıtının anahtarını iki kapıya bildirir (görünüm her yeni yanıtta ve bağlanırken çağırır).
    public func yanitUygula() {
        guard let k = yukleyici.veri?.kayit else { return }
        let a = uretimIstekAnahtari(ad: ad, kayit: k)
        durdurIstegi.anahtarDegisti(a)
        surdurIstegi.anahtarDegisti(a)
        // Şerit artık raporu sunmuyorsa (iş ilerledi, durum değişti) açık rapor da kapanır; geç gelen durum bile açık bırakmaz.
        if rapor.acik && serit?.rapor != true { rapor.kapat() }
    }

    /// Ekran bırakılırken: açık görsel yüklemesi iptal edilir.
    public func kapat() { rapor.kapat() }

    // MARK: Veri

    public var veri: IsYaniti? { yukleyici.veri }
    public var kayit: IsKaydi? { yukleyici.veri?.kayit }
    public var kilitli: Bool { model.kilitli }
    public var baslik: String {
        guard let k = kayit else { return ad }
        return "\(k.baslik) · \(k.oyun.kisaAd) · \(model.turAdi(k.tur))"
    }
    public var durumEtiketi: String? {
        guard let k = kayit, k.durum != .calisiyor else { return nil }
        return isEtiketi(durum: k.durum, asama: k.asama)
    }

    public var ilerleme: IlerlemeSatiri? {
        guard let k = kayit else { return nil }
        let i = uretimIlerlemesi(k)
        return IlerlemeSatiri(adimAdi: i.adim.map(adimAdi), etiket: "adım \(i.sira) / \(i.toplam)", oran: i.oran)
    }

    public var adimlar: [AdimSatiri] {
        guard let k = kayit else { return [] }
        let hataAdimi = k.hata?.adim
        return gorunenAdimlar(k).map { a in
            let d = k.adimlar[a] ?? .bekliyor
            let hatali = d == .hata || hataAdimi == a
            return AdimSatiri(adim: a, ad: adimAdi(a), durum: d, isaret: adimIsareti(d, hatali: hatali),
                              ileti: hatali ? k.hata?.ileti : nil, suruyor: d == .suruyor)
        }
    }

    /// "Şu an:" yalnız `calisiyor`'da ve olay varsa; durmuş işte eski olay "şu an" diye gösterilmez.
    public var suAn: String? {
        guard kayit?.durum == .calisiyor else { return nil }
        return yukleyici.olaylar.last?.ileti
    }

    public var gunluk: [Olay] { yukleyici.olaylar }

    // MARK: Kapı etkinliği

    public var serit: Serit? { kayit.flatMap(uretimSeridi) }
    public var bekliyor: Bool { durdurIstegi.bekliyor || surdurIstegi.bekliyor }
    private var kapali: Bool { kilitli || bekliyor }
    public var durdurGorunur: Bool { kayit.map(durdurulabilir) ?? false }
    public var durdurEtkin: Bool { durdurGorunur && !kapali }
    public var surdurGorunur: Bool { serit?.eylem == .surdur }
    public var surdurEtkin: Bool { surdurGorunur && !kapali }
    public var yeniKesifGorunur: Bool { serit?.eylem == .yeniKesif }
    public var yeniKesifEtkin: Bool { yeniKesifGorunur && !kilitli }
    public var raporGorunur: Bool { rapor.acik && serit?.rapor == true }
    public var raporDugmesiGorunur: Bool { serit?.rapor == true }
    /// Görünür hata (en son istek).
    /// Görünür hata: iki kapıdan EN YENİSİ (eski bir hata yenisini ya da başarıyı gizlemez/geri getirmez).
    public var hata: String? {
        let adaylar: [(no: Int, ileti: String?)] = [(durdurIstegi.hataNo, durdurIstegi.hata), (surdurIstegi.hataNo, surdurIstegi.hata)]
        return adaylar.filter { $0.ileti != nil }.max { $0.no < $1.no }?.ileti ?? nil
    }

    // MARK: Eylemler (yalnız tıklama)

    public func durdur() {
        guard durdurEtkin else { return }
        gonder(durdurIstegi, diger: surdurIstegi) { api, ad in await api.durdur(ad: ad) }
    }

    public func surdur() {
        guard surdurEtkin else { return }
        gonder(surdurIstegi, diger: durdurIstegi) { api, ad in await api.surdur(ad: ad) }
    }

    private func gonder(_ kapi: TekIstek, diger: TekIstek, _ cagri: @escaping @Sendable (StudyoAPI, String) async -> ApiSonuc<IsKaydi>) {
        let api = self.api, ad = self.ad, model = self.model
        // Yeni istek: öteki kapının eski hatası bayat kalmasın. (`gonder` kapalıysa hiçbir şey olmaz; `etkin` zaten denetlendi.)
        diger.hatayiTemizle()
        let no = TekIstek.sonrakiHataNo()   // bu isteğin sırası: yalnız bundan ESKİ hatalar başarıyla silinir
        kapi.gonder({ await cagri(api, ad) }) { [weak self] _ in
            model.yenile()
            self?.yukleyici.yenile()
            for g in [self?.durdurIstegi, self?.surdurIstegi] { if let g, g.hataNo < no { g.hatayiTemizle() } }
        }
    }

    public func raporuAc() { if raporDugmesiGorunur { rapor.ac() } }
    public func raporuKapat() { rapor.kapat() }

    /// "Yeni keşif": yalnız tıklamayla; kilitliyken gitmez.
    public func yeniKesif() {
        guard yeniKesifEtkin else { return }
        model.rota = .yeni(oyun: nil)
    }
}

// MARK: Bitmiş video

/// Finder, pano ve dosya denetimi (sistem işlemleri görünüm hedefinden gelir; testte sahte).
public struct BittiEylemleri: Sendable {
    public var klasorVar: @Sendable (String) -> Bool
    public var kopyala: @MainActor @Sendable (String) -> Bool
    public var goster: @MainActor @Sendable (URL) -> Void
    public init(klasorVar: @escaping @Sendable (String) -> Bool = { paketKlasoruVar($0) },
                kopyala: @escaping @MainActor @Sendable (String) -> Bool,
                goster: @escaping @MainActor @Sendable (URL) -> Void) {
        self.klasorVar = klasorVar; self.kopyala = kopyala; self.goster = goster
    }
}

public struct EylemSonucu: Equatable, Sendable {
    public var tamam: Bool
    public var ileti: String
}

public struct YayinMetinleri: Equatable, Sendable {
    public var basliklar: [String]?
    public var aciklama: String?
    public var sabitYorum: String?
    public var ekranYazilari: [String]
    /// Ne yayın metni ne ekran yazısı var.
    public var bilinmiyor: Bool
}

@MainActor @Observable
public final class BittiOturumu {
    public let ad: String
    public let yukleyici: KayitYukleyici<IsYaniti>
    public let rapor: RaporOturumu
    public private(set) var eylemSonucu: EylemSonucu?
    public private(set) var kanca: MedyaYukleyici
    public private(set) var kareler: MedyaYukleyici

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private let eylemler: BittiEylemleri

    init(ad: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<IsYaniti>, eylemler: BittiEylemleri, rapor: RaporOturumu) {
        self.ad = ad
        self.api = api
        self.model = model
        self.yukleyici = yukleyici
        self.eylemler = eylemler
        self.rapor = rapor
        self.kanca = MedyaYukleyici(api: api, ad: ad, anahtar: .kanca)
        self.kareler = MedyaYukleyici(api: api, ad: ad, anahtar: .kareler)
    }

    /// Ekran bırakılırken ya da kayıt değişirken: görsel yüklemeleri iptal edilir.
    public func kapat() {
        kanca.durdur()
        kareler.durdur()
        rapor.kapat()
    }

    public var veri: IsYaniti? { yukleyici.veri }
    public var kayit: IsKaydi? { yukleyici.veri?.kayit }
    public var kilitli: Bool { model.kilitli }
    public var baslik: String {
        guard let k = kayit else { return ad }
        return "\(k.baslik) · \(k.oyun.kisaAd) · \(model.turAdi(k.tur))"
    }

    /// Paket yolu; yoksa (ya da boşsa) nil: Finder ve kopyala sunulmaz.
    /// Yalnız `bitti` işte (paketlenmemiş işin paket yolu Finder/kopyala sunmaz).
    public var paket: String? {
        guard let k = kayit, k.durum == .bitti else { return nil }
        return k.paket.flatMap { $0.isEmpty ? nil : $0 }
    }
    public var paketVar: Bool { paket != nil }

    // MARK: Video

    /// Oynatıcı yalnız kilit yokken ve iş yüklüyken açık; kilitte ya da ekran bırakılınca kapatılır.
    public var videoAcik: Bool { !kilitli && kayit != nil && videoYokIletisi == nil }
    public var videoURL: URL { api.medyaURL(ad: ad, anahtar: .video) }
    public func videoCerezi() -> HTTPCookie? { api.medyaCerezi() }
    /// `video` dosyasının var olamayacağı açık durum: paketlenmemiş iş.
    public var videoYokIletisi: String? {
        guard let k = kayit else { return nil }
        if k.durum != .bitti { return "video bulunamadı: iş henüz bitmedi" }
        return paketVar ? nil : "video bulunamadı: bu işin paketi yok"
    }
    public static func videoHataIletisi(_ ayrinti: String?) -> String {
        "video açılamadı ya da sunucuda yok" + (ayrinti.map { ": \($0)" } ?? "")
    }

    // MARK: Yayın metinleri (ajan yazdı, onaydan geçmedi)

    public var yayinMetinleri: YayinMetinleri {
        let y = veri?.yayin
        let yazilar = veri?.ekranYazilari ?? []
        return YayinMetinleri(basliklar: y?.basliklar, aciklama: y?.aciklama, sabitYorum: y?.sabitYorum,
                              ekranYazilari: yazilar, bilinmiyor: y == nil && yazilar.isEmpty)
    }

    // MARK: Eylemler

    public func finderdaGoster() {
        guard let p = paket else { return }
        if let h = finderdaGostermeHatasi(p, klasorVar: eylemler.klasorVar) {
            eylemSonucu = EylemSonucu(tamam: false, ileti: h)
            return
        }
        eylemSonucu = nil
        eylemler.goster(URL(fileURLWithPath: p))
    }

    public func yoluKopyala() {
        guard let p = paket else { return }
        guard eylemler.klasorVar(p) else {
            eylemSonucu = EylemSonucu(tamam: false, ileti: "Kopyalanamadı: paket klasörü yok: \(p)")
            return
        }
        eylemSonucu = eylemler.kopyala(p)
            ? EylemSonucu(tamam: true, ileti: "Kopyalandı")
            : EylemSonucu(tamam: false, ileti: "Kopyalanamadı: pano yazılamadı; yolu elle seçip kopyala")
    }

    public func raporuAc() { rapor.ac() }
    public func raporuKapat() { rapor.kapat() }
}
