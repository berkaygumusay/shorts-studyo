import Foundation
import Observation

/// Döngülerin ve görevlerin nesneyi sahiplenmemesi için zayıf referans (`OlayAkisi`, modeller).
final class Zayif<T: AnyObject>: @unchecked Sendable {
    weak var nesne: T?
    init(_ n: T) { nesne = n }
}

enum OkumaSonucu<T: Sendable>: Sendable {
    case yanit(ApiSonuc<T>)
    case zamanAsimi
    /// Görev iptal edildi (`durdur`): sonuç sahibi değildir, `ULASILAMIYOR` olarak gösterilmemeli.
    case iptal
}

/// `oku` ile `zamanAsimi` süren `uyu` yarışır; zaman aşımında okuma iptal edilir. `oku` iptale uymalıdır (`Istemci` uyar; URLSession
/// görevi iptalde döner): uymayan bir API zaman aşımından sonra da çağıranı (ve `sirada` bayrağını) tutar. `Istemci` iptali `ULASILAMIYOR`
/// diye bildirdiği için görev iptal edilmişse sonuç `.iptal` sayılır.
///
/// Görev grubu (`withTaskGroup`) BİLEREK kullanılmaz: Swift 6.2.1'de görev grubunun zaman aşımı çocuğu iptal edilirken görev ayırıcısı
/// bozulup "freed pointer was not the last allocation" / SIGBUS ile çöküyordu (yığın: `Task.sleep` → `swift_task_addCancellationHandler`
/// → `StackAllocator::alloc`, çocuk `zamanAsimliOku` kapanışı). Çöküş 591b756'da gerçek `Task.sleep` ile yeniden üretildi; bu biçimle 5/5 temiz.
/// Okuma yapılandırılmamış bir görevde (görev yerellerini devralır), bekçi ayrı bir görevde koşar; ikisi de her çıkışta iptal edilir.
func zamanAsimliOku<T: Sendable>(zamanAsimi: Duration, uyu: @escaping @Sendable (Duration) async -> Void,
                                 _ oku: @escaping @Sendable () async -> ApiSonuc<T>) async -> OkumaSonucu<T> {
    let zamanAsti = ZamanAsimiBayragi()
    let okuma = Task { await oku() }
    let bekci = Task {
        await uyu(zamanAsimi)
        guard !Task.isCancelled else { return }
        zamanAsti.ayarla()
        okuma.cancel()
    }
    let sonuc = await withTaskCancellationHandler { await okuma.value } onCancel: {
        okuma.cancel()
        bekci.cancel()
    }
    bekci.cancel()
    if Task.isCancelled { return .iptal }
    return zamanAsti.deger ? .zamanAsimi : .yanit(sonuc)
}

/// Bekçinin zaman aşımını okumanın dönüşünden önce işaretlemesi için kilitli bayrak.
final class ZamanAsimiBayragi: @unchecked Sendable {
    private let kilit = NSLock()
    private var ayarli = false
    var deger: Bool { kilit.lock(); defer { kilit.unlock() }; return ayarli }
    func ayarla() { kilit.lock(); ayarli = true; kilit.unlock() }
}

/// `/api/durum` yoklaması (React `useDurum`): aynı anda tek istek, 10 sn zaman aşımı, elle yenileme sürerken gelirse
/// bitince bir kez daha okur. Döngü ve istekler modeli sahiplenmez; model bırakılınca iptal edilir.
@MainActor @Observable
public final class StudyoModeli {
    public private(set) var durum: DurumYaniti?
    public private(set) var ulasilamiyor = false
    public private(set) var hata: String?
    public private(set) var turler: [TurBilgisi] = []
    public var rota: Rota = .ana {
        didSet { if rota != oldValue { ilerlemeDurumunuYenile() } }
    }
    @ObservationIgnored private var kenarIlerlemesiAcik = false

    public func kenarIlerlemesiGorunur(_ gorunur: Bool) {
        guard kenarIlerlemesiAcik != gorunur else { return }
        kenarIlerlemesiAcik = gorunur
        ilerlemeDurumunuYenile()
    }

    private func ilerlemeDurumunuYenile() {
        anaSayfa.durumDegisti(kesitAkisi && (rota == .ana || kenarIlerlemesiAcik) ? durum : nil)
    }
    /// API v3 yetenekleri (`/api/yetenekler`). Okunamadı/404 ise boş küme: özellik gizli.
    public private(set) var yetenekler: Yetenekler = .bos
    public private(set) var kanalListesi: KanalListesi?
    public private(set) var seciliKanal: Kanal?
    public private(set) var kanalNesli = 0
    public private(set) var kanalIletisi: String?
    private var kanalYenidenOkunuyor = false
    public var kanalHazir: Bool { !yetenek("kanallar") || (kanalListesi != nil && !kanalYenidenOkunuyor) }
    public var kesitAkisi: Bool { !yetenek("kanallar") || (kanalHazir && seciliKanal?.uretimTuru == "kesit") }
    public var animasyonKanali: Bool { kanalHazir && seciliKanal?.uretimTuru == "animasyon" }
    private var animasyonUcuVar: Bool?
    // Yalnız yetenekle (sunucu uçları sunsa da `animasyon_hatti` bildirilmeden akış açılmaz).
    public var paKanali: Bool { animasyonKanali && seciliKanal?.akis == "pa" }
    public var paAkisi: Bool { paKanali && yetenek("plak_arkasi") }
    public var animasyonAkisi: Bool { animasyonKanali && seciliKanal?.akis != "pa" && yetenek("animasyon_hatti") }
    public private(set) var paBolumleri: [PABolumSatiri] = []
    public private(set) var animasyonBolumleri: [AnimasyonBolumOzeti] = []

    public func rotaKullanilabilir(_ rota: Rota) -> Bool {
        switch rota {
        case .ana, .kitaplik: return true
        case .yapilacaklar: return kanalHazir
        case .galeri, .karsilastir, .yeni, .kesif, .isKaydi, .paket: return kesitAkisi
        case .seri(let kimlik): return animasyonAkisi && Istemci.adGecerli(kimlik)
        case .bolum(let kimlik): return (animasyonAkisi || paAkisi) && Istemci.adGecerli(kimlik)
        }
    }

    public func kanalSec(_ kimlik: String) {
        guard yetenek("kanallar"), kanalHazir, !kilitli,
              kimlik != seciliKanal?.kimlik,
              let kanal = kanalListesi?.kanallar.first(where: { $0.kimlik == kimlik }) else { return }
        kanalIletisi = nil
        kanaliUygula(kanal)
    }

    public func kanalIletisiniKapat(_ ileti: String) {
        if kanalIletisi == ileti { kanalIletisi = nil }
    }

    public func kanalLogosu(yol: String) async -> Data? {
        guard yetenek("kanallar") else { return nil }
        return await api.kanalLogosu(yol: yol).veri
    }

    /// Ana sayfa ve kenarın paylaştığı çalışan iş ilerlemesi, ayrıca görünür kareler.
    public let anaSayfa: AnaSayfaModeli
    @ObservationIgnored private let taslakDeposu: TaslakDeposu
    public var taslaklar: TaslakDeposu { taslakDeposu.kanalDeposu(seciliKanal?.kimlik) }
    /// "Önceki videolar" bölümü: yoklamaya katılmaz (sunucu hazır olunca, bir iş bitince ve pencere öne gelince okunur).
    public let paketListesi: PaketListesiModeli
    public internal(set) var silmeOnayi: SilmeOturumu?
    public internal(set) var basligiDuzenlenen: String?
    public var youtubeAyarlariIstendi = false
    public internal(set) var youtubeAyarlariSurumu = 0
    public internal(set) var uretimAyariSurumu = 0

    /// Sunucu bu özelliği bildiriyor mu (`model.yetenek("bakim")`).
    public func yetenek(_ anahtar: String) -> Bool { yetenekler.iceriyor(anahtar) }

    public func bakimOkuma() -> YetenekliOkuma<BakimOzeti> {
        YetenekliOkuma(yetenekVar: { self.kanalHazir && self.yetenek("bakim") }) { [api] in await api.bakim() }
    }

    public func bakimOturumu() -> BakimOturumu { BakimOturumu(api: api, model: self) }

    public func ayarlarB6Oturumu() -> AyarlarB6Oturumu { AyarlarB6Oturumu(api: api, model: self) }

    public func kardesUretimAyari() -> YetenekliOkuma<UretimAyari> {
        YetenekliOkuma(yetenek: "ayni_konu_coklu", model: self) { [api] in await api.uretimAyari() }
    }

    public func konuKarsilastirmaOkumasi(grup: String) -> YetenekliOkuma<KarsilastirmaYaniti> {
        YetenekliOkuma(yetenek: "ayni_konu_coklu", model: self) { [api] in await api.konuKarsilastir(grup: grup) }
    }

    public func kardesIsOzetleri(grup: String) -> [IsOzeti] {
        durum?.isler.filter { $0.kardes?.grup == grup } ?? []
    }

    /// Durum özeti grup bilgisini taşımadığında aday, karşılaştırmayı yeniden okuma sinyali verir.
    public func konuDurumImzasi(grup: String, aday: String? = nil) -> [String] {
        let isler = durum?.isler ?? []
        let aday = aday ?? isler.first(where: { $0.ad == grup || $0.kardes?.grup == grup })?.aday
        return isler.filter { $0.kardes?.grup == grup || $0.ad == grup || $0.aday == aday }
            .map { "\($0.ad)|\($0.guncelleme)|\($0.asama.rawValue)|\($0.durum.rawValue)|\($0.yukleme?.zaman ?? "")" }
            .sorted()
    }

    public func kardesYuklemeKaydi(ad: String) async -> YuklemeKaydi? {
        guard yetenek("ayni_konu_coklu") else { return nil }
        return await api.isOku(ad: ad).veri?.yukleme
    }

    public func yuklenenKardesAdi(grup: String, haric: String) async -> String? {
        guard yetenek("ayni_konu_coklu") else { return nil }
        if let yuklenen = kardesIsOzetleri(grup: grup).first(where: { $0.ad != haric && $0.yukleme != nil }) {
            return yuklenen.ad
        }
        let karsilastirma = await api.konuKarsilastir(grup: grup)
        for isOzeti in karsilastirma.veri?.isler ?? [] where isOzeti.ad != haric {
            guard !Task.isCancelled else { return nil }
            if isOzeti.yukleme != nil || durum?.isler.contains(where: { $0.ad == isOzeti.ad && $0.yukleme != nil }) == true {
                return isOzeti.ad
            }
            if await kardesYuklemeKaydi(ad: isOzeti.ad) != nil { return isOzeti.ad }
        }
        return nil
    }

    public func youtubeAyarOturumu() -> YoutubeAyarOturumu { YoutubeAyarOturumu(api: api, model: self) }

    public func youtubeOkuma() -> YetenekliOkuma<YoutubeDurumu> {
        YetenekliOkuma(yetenek: "uygulamadan_yukle", model: self) { [api] in await api.youtube() }
    }

    public func stilOkuma() -> YetenekliOkuma<StilListesi> {
        YetenekliOkuma(yetenek: "stil_hazir", model: self) { [api] in await api.stiller() }
    }

    public func markaOkuma() -> YetenekliOkuma<MarkaSeti> {
        YetenekliOkuma(yetenek: "marka_seti", model: self) { [api] in await api.marka() }
    }

    public func muzikOkuma() -> YetenekliOkuma<MuzikKitapligi> {
        YetenekliOkuma(yetenek: "muzik_kitapligi", model: self) { [api] in await api.muzikKitapligi() }
    }

    public func todoOkuma() -> YetenekliOkuma<TodoListesi> {
        YetenekliOkuma(yetenekVar: { self.kanalHazir && !self.animasyonKanali && self.yetenek("todolar") }) { [api] in await api.todolar() }
    }

    public func kuyrukOkuma() -> YetenekliOkuma<KuyrukDurumu> {
        YetenekliOkuma(yetenekVar: { self.kanalHazir && self.yetenek("kuyruk") }) { [api] in await api.kuyruk() }
    }

    func varyantOkuma(ad: String) -> YetenekliOkuma<VaryantListesi> {
        YetenekliOkuma(yetenek: "varyantlar", model: self) { [api] in await api.varyantlar(ad: ad) }
    }

    public func todoOturumu() -> TodoOturumu { TodoOturumu(api: api, model: self) }
    public func kuyrukOturumu() -> KuyrukOturumu { KuyrukOturumu(api: api, model: self) }

    public func markaOturumu() -> MarkaOturumu {
        MarkaOturumu(api: api, model: self)
    }

    public func muzikKitapligiOturumu() -> MuzikKitapligiOturumu {
        MuzikKitapligiOturumu(api: api, model: self)
    }

    public func videoURL(_ k: MedyaKaynagi) -> URL {
        api.medyaURL(kaynak: k, anahtar: .video)
    }

    public func muzikMedyaURL(_ kimlik: String) -> URL { api.muzikMedyaURL(kimlik: kimlik) }

    public func kanalMedyaOkuyucu() -> KanalMedyaOkuyucu? {
        guard yetenek("kanallar"), kanalHazir else { return nil }
        return (api as? Istemci)?.kanalMedyaOkuyucu()
    }

    public func medyaCerezi() -> HTTPCookie? { api.medyaCerezi() }

    public func kontrolOkuma(_ k: MedyaKaynagi) -> YetenekliOkuma<KontrolRaporuV3> {
        YetenekliOkuma(yetenek: "kontrol_yapisal", model: self) { [api] in await api.kontrolRaporu(kaynak: k) }
    }

    public func sureOkuma(isAdi: String) -> YetenekliOkuma<AsamaSureleri> {
        YetenekliOkuma(yetenek: "asama_sureleri", model: self) { [api] in await api.isSureleri(ad: isAdi) }
    }

    private var kanalGecisDurumu: DurumYaniti?
    private var guvenlikDurumu: DurumYaniti? { durum ?? kanalGecisDurumu }
    public var kilitli: Bool { guvenlikDurumu?.kilitli == true }
    public var kilitNedeni: String? { guvenlikDurumu?.kilitNedeni }
    public var diskAz: Bool { guvenlikDurumu.map { $0.diskBosGb < DISK_ESIGI_GB } ?? false }
    public var cikisSorulmali: Bool { cikisOnayiGerekli(guvenlikDurumu) }

    /// Bağlı (görünür) oturumun şerit konumu kaynağı; oturum `baslat`/`durdur` ile bağlar/bırakır. Gözlemlenir: bağlanınca şerit yenilenir.
    private var seritKaynagi: (rota: Rota, konum: @MainActor () -> Int?)?

    public func seritKaynagiBagla(rota: Rota, konum: @escaping @MainActor () -> Int?) { seritKaynagi = (rota, konum) }

    /// Yalnız aynı rotanın kaynağı bırakılır (yeni oturum önce bağlanmış olabilir).
    public func seritKaynagiBirak(rota: Rota) { if seritKaynagi?.rota == rota { seritKaynagi = nil } }

    /// Adım şeridinin görünürlüğünü rota belirler.
    public var seritGorunur: Bool { adimSeridiGorunur(rota: rota) }

    /// Bağlı işin paketi (yalnız `bitti` ve paketliyse): palet "Finder'da göster" bundan beslenir.
    private var paketKaynagi: (rota: Rota, paket: @MainActor () -> (ad: String, paket: String)?)?

    public func isPaketiKaynagiBagla(rota: Rota, paket: @escaping @MainActor () -> (ad: String, paket: String)?) { paketKaynagi = (rota, paket) }
    public func isPaketiKaynagiBirak(rota: Rota) { if paketKaynagi?.rota == rota { paketKaynagi = nil } }

    /// Seçili rotadaki bitmiş işin `(ad, paket)`'i; yoksa nil.
    public var seciliIsPaketi: (ad: String, paket: String)? {
        if let k = paketKaynagi, k.rota == rota { return k.paket() }
        return nil
    }

    /// Açık önceki videonun klasörü: palet "Finder'da göster" bundan beslenir (iş paketinden ayrı yol).
    private var paketDizinKaynagi: (rota: Rota, dizin: @MainActor () -> String?)?
    public func paketDizinKaynagiBagla(rota: Rota, dizin: @escaping @MainActor () -> String?) { paketDizinKaynagi = (rota, dizin) }
    public func paketDizinKaynagiBirak(rota: Rota) { if paketDizinKaynagi?.rota == rota { paketDizinKaynagi = nil } }
    public var seciliPaketDizini: String? {
        if let k = paketDizinKaynagi, k.rota == rota { return k.dizin() }
        return nil
    }

    /// Bağlı işin kontrol raporu sayfası: kabuk pencere düzeyinde (palet gibi) modal barındırır.
    private var raporKaynagi: (rota: Rota, rapor: RaporOturumu)?
    public func raporKaynagiBagla(rota: Rota, rapor: RaporOturumu) { raporKaynagi = (rota, rapor) }
    public func raporKaynagiBirak(rota: Rota) { if raporKaynagi?.rota == rota { raporKaynagi = nil } }
    /// Seçili rotadaki iş için rapor oturumu (açık ya da kapalı).
    public var seciliRapor: RaporOturumu? {
        if let k = raporKaynagi, k.rota == rota { return k.rapor }
        return nil
    }
    /// Açık rapor sayfası var mı (kabuk altını devre dışı bırakır).
    public var raporAcik: Bool { seciliRapor?.acik == true }

    /// Adım şeridi: bağlı oturumun ayrıntılı konumu; yoksa (henüz yüklenmedi) durum özetinden.
    public var seritKonumu: Int {
        if let k = seritKaynagi, k.rota == rota, let n = k.konum() { return n }
        return seritKonumuOzetten(rota: rota, durum: durum)
    }

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let ayarlar: AyarlarModeli?
    public private(set) var oyunKucukResimleri: OyunKucukResmiYukleyici
    @ObservationIgnored private let aralik: Duration
    @ObservationIgnored private let zamanAsimi: Duration
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored private var nesil = 0
    @ObservationIgnored private var sirada = false
    @ObservationIgnored private var tekrar = false
    @ObservationIgnored private var durumOkumasiEski = false
    @ObservationIgnored private var turlerOkundu = false
    @ObservationIgnored private var yeteneklerOkundu = false
    /// En son açılan sekiz işin geçmişi. Akış görevleri ve oturumlar ekranla birlikte bırakılır.
    @ObservationIgnored private(set) var isOlayGecmisleri: [String: OlayGecmisi] = [:]
    @ObservationIgnored private(set) var isOlayGecmisiSirasi: [String] = []
    /// Kalıcı hatada artan aralık: ardışık hata sayısı ve atlanacak durum okuması (3, 6, 12, 24, 30 sn sınırı).
    @ObservationIgnored private var yetenekHatalari = 0
    @ObservationIgnored private var yetenekAtla = 0
    @ObservationIgnored nonisolated(unsafe) private var kanalGorevi: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var yetenekGorevi: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var dongu: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var okuma: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var turGorevi: Task<Void, Never>?

    public init(api: StudyoAPI, aralik: Duration = .seconds(3), zamanAsimi: Duration = .seconds(10),
                uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
                taslaklar: TaslakDeposu? = nil, ayarlar: AyarlarModeli? = nil) {
        self.api = api
        self.ayarlar = ayarlar
        self.oyunKucukResimleri = OyunKucukResmiYukleyici(api: api)
        self.aralik = aralik
        self.zamanAsimi = zamanAsimi
        self.uyu = uyu
        self.taslakDeposu = taslaklar ?? TaslakDeposu()
        self.paketListesi = PaketListesiModeli(api: api)
        self.anaSayfa = AnaSayfaModeli(api: api)
        api.seciliKanal = nil
        (api as? Istemci)?.kanalHataAlicisiniAyarla { [weak self] hata in self?.kanalIstegiHatasi(hata) }
    }

    deinit {
        dongu?.cancel()
        okuma?.cancel()
        turGorevi?.cancel()
        yetenekGorevi?.cancel()
        kanalGorevi?.cancel()
    }

    public func turAdi(_ anahtar: String) -> String { turler.first { $0.anahtar == anahtar }?.ad ?? anahtar }

    // MARK: Seçili kayıt nesneleri (görünüm sahiplenir; kayıt değişince bırakılır, yükleyici ve akış iptal edilir)

    private func animasyonOturumuEtkin() -> () -> Bool {
        let nesil = kanalNesli
        return { [weak self] in self?.kanalNesli == nesil && self?.animasyonAkisi == true }
    }

    public func animasyonAnaOturumu() -> AnimasyonAnaOturumu {
        AnimasyonAnaOturumu(api: api, etkin: animasyonOturumuEtkin(), kilit: { [weak self] in self?.kilitli ?? true })
    }

    public func seriOturumu(_ kimlik: String) -> SeriOturumu {
        SeriOturumu(api: api, kimlik: kimlik, etkin: animasyonOturumuEtkin(), kilit: { [weak self] in self?.kilitli ?? true },
                     yenile: { [weak self] in self?.yenile() })
    }

    public func bolumOturumu(_ kimlik: String) -> BolumOturumu {
        BolumOturumu(api: api, kimlik: kimlik, kanal: seciliKanal?.kimlik, etkin: animasyonOturumuEtkin(), kilit: { [weak self] in self?.kilitli ?? true })
    }

    private func paOturumuEtkin() -> () -> Bool {
        let nesil = kanalNesli
        return { [weak self] in self?.kanalNesli == nesil && self?.paAkisi == true }
    }

    public func paAnaOturumu() -> PAAnaOturumu {
        PAAnaOturumu(api: api, etkin: paOturumuEtkin(), kilit: { [weak self] in self?.kilitli ?? true })
    }

    public func paBolumOturumu(_ kimlik: String, ilkHata: String? = nil) -> PABolumOturumu {
        PABolumOturumu(api: api, kimlik: kimlik, kanal: seciliKanal?.kimlik, ilkHata: ilkHata,
                      etkin: paOturumuEtkin(), kilit: { [weak self] in self?.kilitli ?? true },
                      listeyiYenile: { [weak self] in self?.yenile() })
    }

    public func bolumYuklemeOturumu(_ bolum: BolumOturumu) -> YuklemeOturumu {
        let kimlik = bolum.kimlik
        let baglanti = AnimasyonKanalBaglantisi(api)
        let etkin = animasyonOturumuEtkin()
        return YuklemeOturumu(ad: kimlik, yetenekVar: { [weak self] in etkin() && self?.yetenek("uygulamadan_yukle") == true },
                             kilitli: { [weak self] in self?.kilitli ?? true }, eksikUcuGizle: true,
                             paketEngeli: { bolum.youtubePaketGuncel ? nil : "Başarılı yapım ve güncel YouTube teslimi gerekli." },
                             oku: {
                                 await baglanti.iste { await $0.bolumYuklemeDurumu(bolum: kimlik) }
                             }, gonder: { onay, kanalKimligi, yeniden in
                                 await baglanti.iste {
                                     await $0.bolumYukle(bolum: kimlik, onay: onay, kanalKimligi: kanalKimligi, yeniden: yeniden)
                                 }
                             })
    }

    public func kesifBaslatici(ekran: BaslaticiEkrani = .yeni) -> KesifBaslatici { KesifBaslatici(api: api, model: self, ekran: ekran) }

    public func kesifOturumu(_ kimlik: String) -> KesifOturumu {
        let api = self.api
        let y = KayitYukleyici<Kesif>(oku: { await api.kesifOku(kimlik: kimlik) }, kaynak: api.olayKaynagi(yol: .kesif(kimlik)))
        return KesifOturumu(kimlik: kimlik, api: api, model: self, yukleyici: y)
    }

    /// Önceki video ekranının oturumu (salt okunur; Finder/pano işlemleri görünüm hedefinden gelir).
    public func paketOturumu(_ kimlik: String, eylemler: BittiEylemleri) -> PaketOturumu {
        PaketOturumu(kimlik: kimlik, api: api, model: self, eylemler: eylemler)
    }

    public func isOturumu(_ ad: String) -> IsOturumu {
        let api = self.api
        let akis = api.olayKaynagi(yol: .isKaydi(ad)).map { kaynak in
            OlayAkisi(kaynak: kaynak, gecmis: isOlayGecmisi(ad))
        }
        let y = KayitYukleyici<IsYaniti>(oku: { await api.isOku(ad: ad) }, akis: akis)
        return IsOturumu(ad: ad, api: api, model: self, yukleyici: y)
    }

    private func isOlayGecmisi(_ ad: String) -> OlayGecmisi {
        let gecmis = isOlayGecmisleri[ad] ?? OlayGecmisi()
        isOlayGecmisleri[ad] = gecmis
        isOlayGecmisiSirasi.removeAll { $0 == ad }
        isOlayGecmisiSirasi.append(ad)
        if isOlayGecmisiSirasi.count > 8 {
            isOlayGecmisleri.removeValue(forKey: isOlayGecmisiSirasi.removeFirst())
        }
        return gecmis
    }

    public func silmeOturumu(_ hedef: SilmeHedefi) -> SilmeOturumu {
        SilmeOturumu(hedef: hedef, api: api, model: self)
    }

    public func baslikOturumu(ad: String) -> BaslikOturumu {
        BaslikOturumu(ad: ad, api: api, model: self)
    }

    public func silmeyiAc(_ hedef: SilmeHedefi) {
        guard !kilitli, yetenek(hedef.yetenek) else { return }
        silmeOnayi?.onizleme.durdur()
        let oturum = silmeOturumu(hedef)
        silmeOnayi = oturum
        oturum.onizleme.baslat()
    }

    public func silmeyiKapat() {
        silmeOnayi?.onizleme.durdur()
        silmeOnayi = nil
    }

    public func baslikDuzenlemeyiAc(ad: String) {
        guard !kilitli, yetenek("is_yeniden_adlandir") else { return }
        basligiDuzenlenen = ad
    }

    public func baslikDuzenlemeyiKapat() { basligiDuzenlenen = nil }

    func silindi(_ hedef: SilmeHedefi) {
        switch hedef {
        case .is(let ad, _):
            if basligiDuzenlenen == ad { baslikDuzenlemeyiKapat() }
            durum?.isler.removeAll { $0.ad == ad }
            durumOkumasiEski = sirada
            isOlayGecmisleri.removeValue(forKey: ad)
            isOlayGecmisiSirasi.removeAll { $0 == ad }
            taslaklar.sil(ad)
        case .paket(let kimlik, _):
            paketListesi.yereldeCikar(kimlik: kimlik)
        }
        if rota == hedef.rota { rota = .ana }
        paketListesi.yenile()
        yenile()
    }

    func basligiGuncellendi(ad: String, baslik: String) {
        guard let i = durum?.isler.firstIndex(where: { $0.ad == ad }) else { return }
        durum?.isler[i].baslik = baslik
        durumOkumasiEski = sirada
    }

    public func baslat() {
        guard dongu == nil else { return }
        nesil += 1
        let benim = nesil
        yetenekHatalari = 0
        yetenekAtla = 0
        if kanalHazir && !animasyonKanali {
            paketListesi.baslat()   // sunucu hazır: ilk okuma (yoklamanın parçası değil)
            anaSayfa.baslat()
        }
        let kutu = Zayif(self), uyu = self.uyu, aralik = self.aralik
        dongu = Task { await Self.dongu(kutu: kutu, uyu: uyu, aralik: aralik, benim: benim) }
    }

    /// Durdurulduktan sonra hiçbir sonuç (zaman aşımı dahil) gösterilmez.
    public func durdur() {
        nesil += 1
        dongu?.cancel(); dongu = nil
        okuma?.cancel(); okuma = nil
        turGorevi?.cancel(); turGorevi = nil
        yetenekGorevi?.cancel(); yetenekGorevi = nil
        kanalGorevi?.cancel(); kanalGorevi = nil
        yetenekHatalari = 0
        yetenekAtla = 0
        paketListesi.durdur()
        anaSayfa.durdur()
        sirada = false
        tekrar = false
        durumOkumasiEski = false
    }

    public func yenile() {
        guard dongu != nil else { return }
        tetikle(elle: true)
    }

    /// Pencere öne gelince, seçili kanalın video veya bölüm listesi yeniden okunur.
    public func pencereOneGeldi() {
        guard dongu != nil, kanalHazir else { return }
        if animasyonKanali { yenile() }
        else { paketListesi.yenile() }
    }

    // Güçlü referans yalnız eşzamanlı `tikla` içinde tutulur; uykunun (await) üstünden taşınmaz.
    private static func dongu(kutu: Zayif<StudyoModeli>, uyu: @Sendable (Duration) async -> Void, aralik: Duration, benim: Int) async {
        while tikla(kutu, benim) { await uyu(aralik) }
    }

    private static func tikla(_ kutu: Zayif<StudyoModeli>, _ benim: Int) -> Bool {
        guard let s = kutu.nesne, s.nesil == benim, !Task.isCancelled else { return false }
        s.tetikle(elle: false)
        return true
    }

    /// Bir durum okuması uçuşta ve sonucu henüz işlenmedi (testler, yoklama turunun düşmeyeceğini bunla bekler).
    var okumaSurerken: Bool { sirada }

    private func tetikle(elle: Bool) {
        guard kanalHazir else { kanallariOku(); return }
        if sirada {
            if elle { tekrar = true }
            return
        }
        sirada = true
        let benim = nesil
        let kutu = Zayif(self), api = self.api, uyu = self.uyu, sure = zamanAsimi, kanal = kanalNesli
        if paKanali {
            guard paAkisi else { sirada = false; return }
            let oturum = paAnaOturumu()
            okuma = Task {
                let sonuc = await zamanAsimliOku(zamanAsimi: sure, uyu: uyu) { await oturum.listeyiOku() }
                kutu.nesne?.animasyonListesiOkundu(sonuc, benim, kanal: kanal) { model, liste in
                    var gorulen: Set<String> = []
                    model.paBolumleri = liste.bolumler.filter { Istemci.adGecerli($0.bolum) && gorulen.insert($0.bolum).inserted }
                }
            }
            return
        }
        if animasyonKanali {
            let baglanti = AnimasyonKanalBaglantisi(api)
            // Yetenek yoksa yoklama yok (yer tutucu ana sayfa kalır).
            if !animasyonAkisi { sirada = false; return }
            okuma = Task {
                let s = await zamanAsimliOku(zamanAsimi: sure, uyu: uyu) {
                    await baglanti.iste { await $0.animasyonBolumleri() }
                }
                kutu.nesne?.animasyonListesiOkundu(s, benim, kanal: kanal) { model, liste in
                    var gorulen: Set<String> = []
                    model.animasyonBolumleri = liste.bolumler.filter { Istemci.adGecerli($0.bolum) && gorulen.insert($0.bolum).inserted }
                }
            }
            return
        }
        if yetenek("kanallar"), seciliKanal == nil {
            sirada = false
            return
        }
        okuma = Task {
            let s = await zamanAsimliOku(zamanAsimi: sure, uyu: uyu) { await api.durum() }
            kutu.nesne?.okumaBitti(s, benim, kanal: kanal)
        }
    }

    private func animasyonUcuOkundu(_ s: OkumaSonucu<AnimasyonSiniflari>, _ benim: Int, kanal: Int) {
        guard benim == nesil, kanal == kanalNesli else { return }
        sirada = false
        okuma = nil
        switch s {
        case .yanit(.tamam(_, _)): animasyonUcuVar = true; ulasilamiyor = false
        case .yanit(.hata(404, _)): animasyonUcuVar = false; ulasilamiyor = false
        case .zamanAsimi, .yanit(.hata(0, _)): ulasilamiyor = true
        default: break
        }
        let elle = tekrar
        tekrar = false
        if animasyonAkisi || elle { tetikle(elle: elle) }
    }

    private func animasyonListesiOkundu<Liste: Sendable>(_ s: OkumaSonucu<Liste>, _ benim: Int, kanal: Int,
                                              uygula: (StudyoModeli, Liste) -> Void) {
        guard benim == nesil, kanal == kanalNesli else { return }
        sirada = false
        okuma = nil
        switch s {
        case .yanit(.tamam(_, let liste)):
            uygula(self, liste)
            ulasilamiyor = false
            hata = nil
        case .zamanAsimi, .yanit(.hata(0, _)):
            ulasilamiyor = true
            hata = nil
        case .yanit(.hata(_, let ileti)):
            ulasilamiyor = false
            hata = ileti
        case .iptal:
            tekrar = false
            return
        }
        if tekrar {
            tekrar = false
            tetikle(elle: false)
        }
    }

    private func okumaBitti(_ s: OkumaSonucu<DurumYaniti>, _ benim: Int, kanal: Int) {
        guard benim == nesil, kanal == kanalNesli else { return }
        sirada = false
        okuma = nil
        // Yazmadan önce başlayan okuma, yerelde uygulanan silmeyi veya başlığı geri almasın.
        if durumOkumasiEski {
            durumOkumasiEski = false
            tekrar = false
            tetikle(elle: false)
            return
        }
        switch s {
        case .iptal:
            tekrar = false
            return
        case .zamanAsimi:
            ulasilamiyor = true
            hata = nil
        case .yanit(.tamam(_, let v)):
            // Bir iş `bitti`'ye geçtiyse paketi artık o işindir: önceki videolar listesi bir kez yeniden okunur.
            if let onceki = durum, yeniBitenIsVar(onceki: onceki, yeni: v) { paketListesi.yenile() }
            durum = v
            kanalGecisDurumu = nil
            if v.kilitli {
                silmeyiKapat()
                baslikDuzenlemeyiKapat()
            } else if let ad = basligiDuzenlenen, !v.isler.contains(where: { $0.ad == ad }) {
                baslikDuzenlemeyiKapat()
            }
            ulasilamiyor = false
            hata = nil
            if kesitAkisi { turleriOku() }
            yetenekleriOku()
            ilerlemeDurumunuYenile()
        case .yanit(.hata(let d, let ileti)):
            // Başlık gönderilmeden önce sunucunun varsayılanı animasyon ya da boş olabilir.
            if d == 404 || d == 409 { yetenekleriOku() }
            if d == 0 {
                ulasilamiyor = true
                hata = nil
            } else {
                ulasilamiyor = false
                hata = ileti
            }
        }
        if tekrar {
            tekrar = false
            tetikle(elle: false)
        }
    }

    /// Katalog bir kez okunur; başarısızsa sonraki başarılı durum okumasında yeniden denenir.
    private func turleriOku() {
        guard !turlerOkundu, turGorevi == nil else { return }
        let benim = nesil
        let kutu = Zayif(self), api = self.api
        turGorevi = Task {
            let s = await api.turler()
            kutu.nesne?.turlerBitti(s, benim)
        }
    }

    /// Bir kez okunur (sunucu hazır olunca, ilk başarılı durumdan sonra). 404 (eski sunucu) kesindir: boş küme, yeniden denenmez;
    /// başka hata ya da ulaşılamama sonraki başarılı durum okumasında yeniden denenir.
    private func yetenekleriOku() {
        guard !yeteneklerOkundu, yetenekGorevi == nil else { return }
        if yetenekAtla > 0 { yetenekAtla -= 1; return }
        let benim = nesil
        let kutu = Zayif(self), api = self.api
        yetenekGorevi = Task {
            let s = await api.yetenekler()
            kutu.nesne?.yeteneklerBitti(s, benim)
        }
    }

    /// n. ardışık hatadan sonra atlanacak durum okuması (üs sınırlı: taşma yok, hep 0...9).
    static func yetenekAtlama(hata n: Int) -> Int {
        guard n > 0 else { return 0 }
        return min(10, 1 << min(n - 1, 8)) - 1
    }

    private func yeteneklerBitti(_ s: ApiSonuc<Yetenekler>, _ benim: Int) {
        guard benim == nesil else { return }
        yetenekGorevi = nil
        switch s {
        case .tamam(_, let v):
            yetenekler = v
            yeteneklerOkundu = true
            if yetenek("kanallar") {
                kanalGorunumunuSifirla()
                kanallariOku()
            }
        case .hata(404, _): yetenekler = .bos; yeteneklerOkundu = true
        case .hata:
            yetenekHatalari = min(yetenekHatalari + 1, 64)
            yetenekAtla = Self.yetenekAtlama(hata: yetenekHatalari)
        }
    }

    private func kanallariOku() {
        guard yetenek("kanallar"), kanalGorevi == nil else { return }
        let benim = nesil
        let kutu = Zayif(self), api = self.api
        kanalGorevi = Task {
            let sonuc = await api.kanallar()
            kutu.nesne?.kanallarBitti(sonuc, benim)
        }
    }

    private func kanallarBitti(_ sonuc: ApiSonuc<KanalListesi>, _ benim: Int) {
        guard benim == nesil else { return }
        kanalGorevi = nil
        guard let gelen = sonuc.veri else {
            kanalIletisi = "Kanallar okunamadı."
            return
        }
        let liste = KanalListesi(varsayilan: gelen.varsayilan, kanallar: gelen.kanallar.filter { Istemci.adGecerli($0.kimlik) })
        let tercih = kanalYenidenOkunuyor ? nil : ayarlar?.seciliKanal
        let kanal = liste.kanallar.first { $0.kimlik == tercih }
            ?? liste.kanallar.first { $0.kimlik == liste.varsayilan }
        kanalIletisi = kanalYenidenOkunuyor ? "Kanal yok. Varsayılana dönüldü." : nil
        if kanal == nil {
            kanalIletisi = "Kullanılabilir varsayılan kanal bulunamadı."
        }
        kanalListesi = liste
        kanalYenidenOkunuyor = false
        kanaliUygula(kanal)
    }

    func kanalIstegiHatasi(_ hata: KanalIstegiHatasi) {
        guard yetenek("kanallar"), dongu != nil, !kanalYenidenOkunuyor else { return }
        switch hata {
        case .kanalYok:
            kanalYenidenOkunuyor = true
            (api as? Istemci)?.kanalNesliniYenile()
            kanalIletisi = "Kanal bulunamadı. Kanallar yeniden okunuyor…"
            kanalGorunumunuSifirla()
            kanallariOku()
        case .uretimTuru:
            if rota != .ana { kanalOturumlariniKapat() }
            kanalIletisi = "Bu işlem bu kanal türünde kullanılamıyor."
        }
    }

    private func kanaliUygula(_ kanal: Kanal?) {
        api.seciliKanal = kanal?.kimlik
        seciliKanal = kanal
        if let kanal { ayarlar?.seciliKanal = kanal.kimlik }
        kanalGorunumunuSifirla()
        if kanal != nil && !animasyonKanali {
            anaSayfa.baslat()
            paketListesi.baslat()
        }
        yenile()
    }

    private func kanalOturumlariniKapat() {
        silmeyiKapat()
        baslikDuzenlemeyiKapat()
        seciliRapor?.kapat()
        seritKaynagi = nil
        paketKaynagi = nil
        paketDizinKaynagi = nil
        raporKaynagi = nil
        rota = .ana
    }

    private func kanalGorunumunuSifirla() {
        kanalNesli += 1
        okuma?.cancel(); okuma = nil
        turGorevi?.cancel(); turGorevi = nil
        sirada = false
        tekrar = false
        durumOkumasiEski = false
        turlerOkundu = false
        turler = []
        animasyonBolumleri = []
        paBolumleri = []
        animasyonUcuVar = nil
        if let durum { kanalGecisDurumu = durum }
        durum = nil
        hata = nil
        anaSayfa.durdur()
        paketListesi.kanalDegisti()
        oyunKucukResimleri = OyunKucukResmiYukleyici(api: api)
        isOlayGecmisleri.removeAll()
        isOlayGecmisiSirasi.removeAll()
        kanalOturumlariniKapat()
    }

    private func turlerBitti(_ s: ApiSonuc<[TurBilgisi]>, _ benim: Int) {
        guard benim == nesil else { return }
        turGorevi = nil
        if case .tamam(_, let v) = s {
            turler = v
            turlerOkundu = true
        }
    }
}

/// Önceki durumda `bitti` olmayan (ya da hiç görülmeyen) bir iş yenisinde `bitti` mi.
func yeniBitenIsVar(onceki: DurumYaniti, yeni: DurumYaniti) -> Bool {
    let eskiBitenler = Set(onceki.isler.filter { $0.durum == .bitti }.map(\.ad))
    return yeni.isler.contains { $0.durum == .bitti && !eskiBitenler.contains($0.ad) }
}
