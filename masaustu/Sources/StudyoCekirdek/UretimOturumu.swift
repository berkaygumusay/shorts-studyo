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
    public let kaynak: MedyaKaynagi
    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private var sayac = 0
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public init(api: StudyoAPI, kaynak: MedyaKaynagi, anahtar: MedyaAnahtari) {
        self.api = api; self.kaynak = kaynak; self.anahtar = anahtar
    }

    public convenience init(api: StudyoAPI, ad: String, anahtar: MedyaAnahtari) {
        self.init(api: api, kaynak: .isKaydi(ad), anahtar: anahtar)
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
        let api = self.api, kaynak = self.kaynak, anahtar = self.anahtar
        let kutu = Zayif(self)
        gorev = Task {
            let s = await api.medya(kaynak: kaynak, anahtar: anahtar)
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
    @ObservationIgnored private let kaynak: MedyaKaynagi
    @ObservationIgnored private let metinKaynagi: @MainActor () -> String?
    @ObservationIgnored private let karelerVar: @MainActor () -> Bool

    /// `karelerVar`: kare sayfası görseli var mı. Yoksa yükleyici hiç kurulmaz (istek yok) ve "görsel bilinmiyor" gösterilir;
    /// işte (varsayılan) sunucu cevaplar, yokluğu hata olarak görünür.
    public init(kaynak: MedyaKaynagi, api: StudyoAPI, metin: @escaping @MainActor () -> String?, karelerVar: @escaping @MainActor () -> Bool = { true }) {
        self.kaynak = kaynak; self.api = api; self.metinKaynagi = metin; self.karelerVar = karelerVar
    }

    public convenience init(ad: String, api: StudyoAPI, metin: @escaping @MainActor () -> String?) {
        self.init(kaynak: .isKaydi(ad), api: api, metin: metin)
    }

    /// Açık rapor sayfasında kare sayfası görseli yok (paket görseli bilinmiyor).
    public var karelerBilinmiyor: Bool { acik && kareler == nil }

    public static let BILINMIYOR = "rapor bilinmiyor"

    public var metin: String {
        guard let m = metinKaynagi(), !m.isEmpty else { return Self.BILINMIYOR }
        return m
    }

    public func ac() {
        guard !acik else { return }
        acik = true
        kareler = karelerVar() ? MedyaYukleyici(api: api, kaynak: kaynak, anahtar: .kareler) : nil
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

public struct UcretliSurdurOnayi: Equatable, Sendable {
    fileprivate let kayit: IsKaydi
    public let metinSha: String
    public let karakterSayisi: Int?
    /// Sayfa açılırken onaylı metin (sha'nın içeriği): "gördüğünü onayla" için sayfada gösterilir.
    public let metin: String?
}

@MainActor @Observable
public final class UretimOturumu {
    public let ad: String
    public let yukleyici: KayitYukleyici<IsYaniti>
    /// Durdur ve sürdür ayrı kapılardır; biri beklerken öteki de kapalıdır (`kapali`).
    public let durdurIstegi = TekIstek()
    public let surdurIstegi = TekIstek()
    public let sonKareYukleyici: SonKareYukleyici
    public let rapor: RaporOturumu
    public private(set) var bilgi: String?
    private var acilanSurdurOnayi: UcretliSurdurOnayi?
    private var surdurOnayiIcinEnAzOkuma = 0

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli   // güçlü: başarı kapanışları oturum bırakılsa da `yenile()`'yi kaybetmesin
    private var okunanHataKaydi: IsKaydi?
    private var hataKontrolOkumasi: YetenekliOkuma<KontrolRaporuV3>?

    init(ad: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<IsYaniti>, rapor: RaporOturumu) {
        self.ad = ad
        self.api = api
        self.model = model
        self.yukleyici = yukleyici
        self.sonKareYukleyici = SonKareYukleyici(api: api, ad: ad)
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
        surdurIstegi.hataTepkisi = { [weak self] durum in
            if durum == 409, let self {
                self.surdurOnayiniKapat()
                self.surdurOnayiIcinEnAzOkuma = self.yukleyici.okumaSayisi + 1
            }
            yenile(durum)
        }
    }

    /// Yükleyicinin en son yanıtının anahtarını iki kapıya bildirir (görünüm her yeni yanıtta ve bağlanırken çağırır).
    public func yanitUygula() {
        if acilanSurdurOnayi != nil, surdurOnayi == nil { surdurOnayiniKapat() }
        guard let k = yukleyici.veri?.kayit else { return }
        durdurmaSirasiDegisti()
        surdurIstegi.anahtarDegisti(uretimIstekAnahtari(ad: ad, kayit: k))
        // İş ilerlediyse açık rapor da kapanır.
        if rapor.acik && !raporDugmesiGorunur { rapor.kapat() }
    }

    /// Ekran bırakılırken açık sayfalar ve bekleyen kontrol okuması kapatılır.
    public func kapat() {
        surdurOnayiniKapat()
        sonKareYukleyici.durdur()
        hataKontrolOkumasi?.durdur()
        hataKontrolOkumasi = nil
        okunanHataKaydi = nil
        rapor.kapat()
    }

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

    public var canliSurecVar: Bool { model.yetenek("canli_surec") }

    private var canliIlerleme: CanliSurec.Ilerleme? {
        guard canliSurecVar, let kayit, kayit.durum == .calisiyor, let veri = yukleyici.canli.ilerleme,
              veri.adim.map({ kayit.adimlar[$0] == .suruyor }) ?? true else { return nil }
        return veri
    }

    public var canliYuzde: Double? { canliIlerleme?.deger.yuzde }
    public var canliKalanSure: CanliSureTahmini? { canliIlerleme?.kalanSure }

    public var sonKare: SonKare? {
        guard canliSurecVar, !kilitli, kayit?.durum == .calisiyor, !hataGorunur else { return nil }
        return yukleyici.canli.sonKare
    }

    public var sesZarfi: [Float]? {
        guard canliSurecVar, kayit?.adimlar[.seslendir] == .bitti,
              let tepeler = yukleyici.canli.sesZarfi, !tepeler.isEmpty else { return nil }
        return tepeler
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

    // MARK: Hata görünümü

    public var hataGorunur: Bool { kayit?.durum == .hata || kayit?.durum == .goruntuYetersiz }

    public var hataAdimi: Adim? {
        guard let kayit else { return nil }
        return kayit.hata?.adim ?? ADIM_SIRASI.first { kayit.adimlar[$0] == .hata }
    }

    public var hataKontrolKaydi: IsKaydi? {
        guard hataGorunur, !kilitli, model.yetenek("kontrol_yapisal"),
              let kayit, kayit.kurcalandi != true,
              kayit.adimlar[.kontrol] == .hata || kayit.adimlar[.kontrol] == .bitti else { return nil }
        return kayit
    }

    public var hataKontrolRaporu: KontrolRaporuV3? {
        guard let kayit = hataKontrolKaydi, kayit == okunanHataKaydi,
              let rapor = hataKontrolOkumasi?.deger, rapor.varMi else { return nil }
        return rapor
    }

    public func hataKontrolunuGuncelle() {
        let guncel = hataKontrolKaydi
        guard guncel != okunanHataKaydi else { return }
        hataKontrolOkumasi?.durdur()
        okunanHataKaydi = guncel
        hataKontrolOkumasi = guncel.map { _ in model.kontrolOkuma(.isKaydi(ad)) }
        hataKontrolOkumasi?.baslat()
        if rapor.acik && !raporDugmesiGorunur { rapor.kapat() }
    }

    public var hataIcinOneri: HataOnerisi? {
        guard hataGorunur, let kayit else { return nil }
        if yeniKesifGorunur {
            return HataOnerisi(aciklama: "Yeni video ile farklı bir konu seçebilirsin.", eylemler: [.yeniKesif])
        }
        let oneri = hataOnerisi(adim: hataAdimi, durum: kayit.durum, hataIletisi: kayit.hata?.ileti, kontrol: hataKontrolRaporu)
        let kontrolDusmus = oneri.eylemler.contains(.kontrolRaporu)
        var aciklama = oneri.aciklama
        var eylemler = oneri.eylemler
        // Seslendirme tamamlanmadan mevcut Sürdür düğmesi önerinin dışında kalır.
        if !surdurGorunur || (kayit.asama == .uretim && kayit.adimlar[.seslendir] != .bitti) {
            eylemler.removeAll { $0 == .surdur }
            if !kontrolDusmus { aciklama = "Günlükte hatanın ayrıntılarını inceleyebilirsin." }
        } else if !kontrolDusmus && kayit.asama == .metinOnayi {
            aciklama = "Günlüğe bak. Sürdür, metin onayı ekranına döner."
        }
        if serit?.rapor == true && !eylemler.contains(.kontrolRaporu) { eylemler.append(.kontrolRaporu) }
        return HataOnerisi(aciklama: aciklama, eylemler: eylemler)
    }

    // MARK: Kapı etkinliği

    public var serit: Serit? { kayit.flatMap(uretimSeridi) }
    public var bekliyor: Bool { durdurIstegi.bekliyor || surdurIstegi.bekliyor }
    private var kapali: Bool { kilitli || bekliyor }
    public var bekleyenYanKosular: [String] {
        guard kayit?.durum == .bitti else { return [] }
        let etiketler = ["taslak:\(ad)", "muzik-degisim:\(ad)", "cekim-yeniden:\(ad)"]
        return (model.durum?.sira.bekleyenler ?? []).filter {
            etiketler.contains($0) || $0.hasPrefix("varyant:\(ad):")
        }
    }
    public var durdurmaAnahtari: String? {
        kayit.map { uretimIstekAnahtari(ad: ad, kayit: $0) + "|" + bekleyenYanKosular.sorted().joined(separator: "|") }
    }
    public func durdurmaSirasiDegisti() {
        if let anahtar = durdurmaAnahtari { durdurIstegi.anahtarDegisti(anahtar) }
    }
    public var durdurGorunur: Bool { kayit.map(durdurulabilir) == true || !bekleyenYanKosular.isEmpty }
    public var durdurEtkin: Bool { durdurGorunur && !kapali }
    public var surdurGorunur: Bool { serit?.eylem == .surdur }
    public var surdurEtkin: Bool { surdurGorunur && !kapali && !(surdurOnayiIcinKayitEski && yukleyici.okuyor) }
    private var surdurOnaySha: String? {
        guard let kayit, kayit.asama == .uretim, kayit.adimlar[.seslendir] != .bitti,
              let sha = kayit.onayliMetinSha, !sha.isEmpty else { return nil }
        return sha
    }
    public var surdurUcretliMi: Bool { surdurOnaySha != nil }
    private var surdurOnayiIcinKayitEski: Bool { surdurUcretliMi && yukleyici.okumaSayisi < surdurOnayiIcinEnAzOkuma }
    public var surdurOnayi: UcretliSurdurOnayi? {
        guard let onay = acilanSurdurOnayi, onay.kayit == kayit,
              onay.karakterSayisi == seslendirmeKarakterSayisi(veri?.onayliMetin) else { return nil }
        return onay
    }
    public var surdurOnayiEtkin: Bool { surdurEtkin && surdurOnayi?.karakterSayisi != nil }
    public var yeniKesifGorunur: Bool { serit?.eylem == .yeniKesif }
    public var yeniKesifEtkin: Bool { yeniKesifGorunur && !kilitli }
    public var raporDugmesiGorunur: Bool { serit?.rapor == true || hataKontrolRaporu != nil }
    /// Görünür hata: iki kapıdan EN YENİSİ (eski bir hata yenisini ya da başarıyı gizlemez/geri getirmez).
    public var hata: String? {
        let adaylar: [(no: Int, ileti: String?)] = [(durdurIstegi.hataNo, durdurIstegi.hata), (surdurIstegi.hataNo, surdurIstegi.hata)]
        return adaylar.filter { $0.ileti != nil }.max { $0.no < $1.no }?.ileti ?? nil
    }

    // MARK: Eylemler (yalnız tıklama)

    public func durdur() {
        guard durdurEtkin else { return }
        bilgi = nil
        gonder(durdurIstegi, diger: surdurIstegi, { api, ad -> ApiSonuc<String?> in
            switch await api.durdurSonucu(ad: ad) {
            case .tamam(let durum, _, let uyari): return .tamam(durum: durum, veri: uyari)
            // Bilgi notu ve yenileme yoluna girer. Diğer 409'lar hata olarak kalır.
            case .varyantCalisiyor(let ileti): return .tamam(durum: 409, veri: ileti)
            case .hata(let durum, let ileti): return .hata(durum: durum, ileti: ileti)
            }
        }) { [weak self] uyari in
            self?.bilgi = uyari
        }
    }

    public func surdur() {
        guard surdurEtkin, !surdurUcretliMi else { return }
        gonder(surdurIstegi, diger: durdurIstegi, { api, ad in await api.surdur(ad: ad) })
    }

    public func surdurOnayiniAc() {
        guard surdurEtkin, surdurOnayi == nil, let kayit, let sha = surdurOnaySha else { return }
        // Çakışmadan sonraki okuma başarısızsa yeni onay yerine okumayı yeniden dene.
        if surdurOnayiIcinKayitEski { yukleyici.yenile(); return }
        acilanSurdurOnayi = UcretliSurdurOnayi(kayit: kayit, metinSha: sha, karakterSayisi: seslendirmeKarakterSayisi(veri?.onayliMetin),
                                               metin: veri?.onayliMetin)
    }

    public func surdurOnayiniKapat() { acilanSurdurOnayi = nil }

    public func surdur(metinSha: String) {
        guard surdurOnayiEtkin, surdurOnayi?.metinSha == metinSha, surdurOnaySha == metinSha else { return }
        surdurOnayiniKapat()
        gonder(surdurIstegi, diger: durdurIstegi, { api, ad in await api.surdur(ad: ad, metinSha: metinSha) })
    }

    private func gonder<T: Sendable>(_ kapi: TekIstek, diger: TekIstek,
                                     _ cagri: @escaping @Sendable (StudyoAPI, String) async -> ApiSonuc<T>,
                                     basari: @escaping (T) -> Void = { _ in }) {
        let api = self.api, ad = self.ad, model = self.model
        // Yeni istek: öteki kapının eski hatası bayat kalmasın. (`gonder` kapalıysa hiçbir şey olmaz; `etkin` zaten denetlendi.)
        diger.hatayiTemizle()
        let no = TekIstek.sonrakiHataNo()   // bu isteğin sırası: yalnız bundan ESKİ hatalar başarıyla silinir
        kapi.gonder({ await cagri(api, ad) }) { [weak self] veri in
            basari(veri)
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

/// Finder'da göster ve yolu kopyala: bitmiş iş ekranı ile önceki video ekranının ORTAK kodu. Yalnız klasör denetimi, pano ve Finder;
/// ağ çağrısı yoktur. Sonuç (`sonuc`) görünür iletidir.
@MainActor @Observable
public final class DosyaEylemleri {
    public private(set) var sonuc: EylemSonucu?
    @ObservationIgnored private let eylemler: BittiEylemleri

    public init(_ eylemler: BittiEylemleri) { self.eylemler = eylemler }

    public func goster(paket: String?) {
        guard let p = paket else { return }
        if let h = finderdaGostermeHatasi(p, klasorVar: eylemler.klasorVar) {
            sonuc = EylemSonucu(tamam: false, ileti: h)
            return
        }
        sonuc = nil
        eylemler.goster(URL(fileURLWithPath: p))
    }

    public func kopyala(paket: String?) {
        guard let p = paket else { return }
        guard eylemler.klasorVar(p) else {
            sonuc = EylemSonucu(tamam: false, ileti: "Kopyalanamadı: paket klasörü yok: \(p)")
            return
        }
        sonuc = eylemler.kopyala(p)
            ? EylemSonucu(tamam: true, ileti: "Kopyalandı")
            : EylemSonucu(tamam: false, ileti: "Kopyalanamadı: pano yazılamadı; yolu elle seçip kopyala")
    }
}

public struct YayinMetinleri: Equatable, Sendable {
    public var basliklar: [String]?
    public var aciklama: String?
    public var sabitYorum: String?
    public var ekranYazilari: [String]
    /// Ne yayın metni ne ekran yazısı var.
    public var bilinmiyor: Bool
}

/// Bitmiş bir videonun SALT OKUNUR kaynağı: uygulamanın bitmiş işi (`BittiOturumu`) ya da önceki video paketi (`PaketOturumu`).
/// Bitmiş video ekranı yalnız bunu bilir (video, Finder, yol kopyala, rapor, görseller, yayın metinleri); durdur/sürdür/onay hiçbir
/// yerden çağrılamaz. Görsel yoksa (`nil`) yükleyici kurulmaz ve "görsel bilinmiyor" gösterilir.
@MainActor
public protocol BittiKaynagi: AnyObject {
    var baslik: String { get }
    /// Başlığın yanındaki not (önceki videoda "uygulama kaydı yok"); işte nil.
    var baslikNotu: String? { get }
    var yuklendi: Bool { get }
    var yuklemeHatasi: String? { get }
    var yuklenemediIletisi: String { get }
    var okuyor: Bool { get }
    func yenidenOku()
    var videoAcik: Bool { get }
    var videoURL: URL { get }
    func videoCerezi() -> HTTPCookie?
    var videoYokIletisi: String? { get }
    var paket: String? { get }
    var paketVar: Bool { get }
    var eylemSonucu: EylemSonucu? { get }
    var yayinMetinleri: YayinMetinleri { get }
    var yuklemeKaydi: YuklemeKaydi? { get }
    /// Son bakışın emin olmadığı kareler (satır satır; paket yine çıkmıştır). Önceki video paketinde kayıt yok: boş.
    var kareUyarilari: [String] { get }
    var kancaGorseli: MedyaYukleyici? { get }
    var karelerGorseli: MedyaYukleyici? { get }
    func finderdaGoster()
    func yoluKopyala()
    func raporuAc()
    /// Ekran bırakılırken: görsel yüklemeleri ve açık rapor kapatılır.
    func kapat()
}

@MainActor @Observable
public final class BittiOturumu: BittiKaynagi {
    public let ad: String
    public let yukleyici: KayitYukleyici<IsYaniti>
    public let rapor: RaporOturumu
    @ObservationIgnored private let dosya: DosyaEylemleri
    public var eylemSonucu: EylemSonucu? { dosya.sonuc }
    public private(set) var kanca: MedyaYukleyici
    public private(set) var kareler: MedyaYukleyici

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli

    init(ad: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<IsYaniti>, eylemler: BittiEylemleri, rapor: RaporOturumu) {
        self.ad = ad
        self.api = api
        self.model = model
        self.yukleyici = yukleyici
        self.dosya = DosyaEylemleri(eylemler)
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

    public var yuklemeKaydi: YuklemeKaydi? { model.yetenek("yukleme_kaydi") ? veri?.yukleme : nil }

    /// `zaman` 0 ise (örn. "son bakış: …") yalnız neden; aksi halde `d:ss · neden`. Boş neden "bilinmiyor".
    public var kareUyarilari: [String] { (kayit?.kareUyarilari ?? []).map(Self.kareUyariSatiri) }
    public static func kareUyariSatiri(_ u: KareUyarisi) -> String {
        let neden = u.neden.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "bilinmiyor" : u.neden
        guard u.zaman.isFinite, u.zaman > 0 else { return neden }
        let sn = Int(min(u.zaman, 86_399).rounded(.down))
        return "\(sn / 60):\(String(format: "%02d", sn % 60)) · \(neden)"
    }

    // MARK: Eylemler

    public func finderdaGoster() { dosya.goster(paket: paket) }
    public func yoluKopyala() { dosya.kopyala(paket: paket) }

    public func raporuAc() { rapor.ac() }
    public func raporuKapat() { rapor.kapat() }

    // MARK: BittiKaynagi

    public var baslikNotu: String? { nil }
    public var yuklendi: Bool { kayit != nil }
    public var yuklemeHatasi: String? { yukleyici.hata }
    public var yuklenemediIletisi: String { "iş yüklenemedi" }
    public var okuyor: Bool { yukleyici.okuyor }
    public func yenidenOku() { yukleyici.yenile() }
    public var kancaGorseli: MedyaYukleyici? { kanca }
    public var karelerGorseli: MedyaYukleyici? { kareler }
}
