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

/// `oku` ile `zamanAsimi` süren `uyu` yarışır; kaybeden iptal edilir. `oku` iptale uymalıdır (`Istemci` uyar; URLSession
/// görevi iptalde döner): uymayan bir API zaman aşımından sonra da grubu (ve `sirada` bayrağını) tutar. `Istemci` iptali `ULASILAMIYOR` diye bildirdiği için
/// görev iptal edilmişse hangi çocuk kazanmış olursa olsun sonuç `.iptal` sayılır.
func zamanAsimliOku<T: Sendable>(zamanAsimi: Duration, uyu: @escaping @Sendable (Duration) async -> Void,
                                 _ oku: @escaping @Sendable () async -> ApiSonuc<T>) async -> OkumaSonucu<T> {
    let s = await withTaskGroup(of: OkumaSonucu<T>.self) { g in
        g.addTask { .yanit(await oku()) }
        g.addTask { await uyu(zamanAsimi); return .zamanAsimi }
        let ilk = await g.next() ?? .iptal
        g.cancelAll()
        return ilk
    }
    return Task.isCancelled ? .iptal : s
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
        anaSayfa.durumDegisti(rota == .ana || kenarIlerlemesiAcik ? durum : nil)
    }
    /// API v3 yetenekleri (`/api/yetenekler`). Okunamadı/404 ise boş küme: özellik gizli.
    public private(set) var yetenekler: Yetenekler = .bos
    /// Ana sayfa ve kenarın paylaştığı çalışan iş ilerlemesi, ayrıca görünür kareler.
    public let anaSayfa: AnaSayfaModeli
    @ObservationIgnored public let taslaklar: TaslakDeposu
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
        YetenekliOkuma(yetenek: "bakim", model: self) { [api] in await api.bakim() }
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
        YetenekliOkuma(yetenek: "todolar", model: self) { [api] in await api.todolar() }
    }

    public func kuyrukOkuma() -> YetenekliOkuma<KuyrukDurumu> {
        YetenekliOkuma(yetenek: "kuyruk", model: self) { [api] in await api.kuyruk() }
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

    public func medyaCerezi() -> HTTPCookie? { api.medyaCerezi() }

    public func kontrolOkuma(_ k: MedyaKaynagi) -> YetenekliOkuma<KontrolRaporuV3> {
        YetenekliOkuma(yetenek: "kontrol_yapisal", model: self) { [api] in await api.kontrolRaporu(kaynak: k) }
    }

    public func sureOkuma(isAdi: String) -> YetenekliOkuma<AsamaSureleri> {
        YetenekliOkuma(yetenek: "asama_sureleri", model: self) { [api] in await api.isSureleri(ad: isAdi) }
    }

    public var kilitli: Bool { durum?.kilitli == true }
    public var diskAz: Bool { durum.map { $0.diskBosGb < DISK_ESIGI_GB } ?? false }
    public var cikisSorulmali: Bool { cikisOnayiGerekli(durum) }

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
    public let oyunKucukResimleri: OyunKucukResmiYukleyici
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
    @ObservationIgnored nonisolated(unsafe) private var yetenekGorevi: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var dongu: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var okuma: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var turGorevi: Task<Void, Never>?

    public init(api: StudyoAPI, aralik: Duration = .seconds(3), zamanAsimi: Duration = .seconds(10),
                uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
                taslaklar: TaslakDeposu? = nil) {
        self.api = api
        self.oyunKucukResimleri = OyunKucukResmiYukleyici(api: api)
        self.aralik = aralik
        self.zamanAsimi = zamanAsimi
        self.uyu = uyu
        self.taslaklar = taslaklar ?? TaslakDeposu()
        self.paketListesi = PaketListesiModeli(api: api)
        self.anaSayfa = AnaSayfaModeli(api: api)
    }

    deinit {
        dongu?.cancel()
        okuma?.cancel()
        turGorevi?.cancel()
        yetenekGorevi?.cancel()
    }

    public func turAdi(_ anahtar: String) -> String { turler.first { $0.anahtar == anahtar }?.ad ?? anahtar }

    // MARK: Seçili kayıt nesneleri (görünüm sahiplenir; kayıt değişince bırakılır, yükleyici ve akış iptal edilir)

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
        paketListesi.baslat()   // sunucu hazır: ilk okuma (yoklamanın parçası değil)
        anaSayfa.baslat()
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

    /// Pencere öne gelince: önceki videolar listesi yeniden okunur (durum yoklamasına dokunmaz; durmuşken etkisiz).
    public func pencereOneGeldi() {
        guard dongu != nil else { return }
        paketListesi.yenile()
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
        if sirada {
            if elle { tekrar = true }
            return
        }
        sirada = true
        let benim = nesil
        let kutu = Zayif(self), api = self.api, uyu = self.uyu, sure = zamanAsimi
        okuma = Task {
            let s = await zamanAsimliOku(zamanAsimi: sure, uyu: uyu) { await api.durum() }
            kutu.nesne?.okumaBitti(s, benim)
        }
    }

    private func okumaBitti(_ s: OkumaSonucu<DurumYaniti>, _ benim: Int) {
        guard benim == nesil else { return }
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
            if v.kilitli {
                silmeyiKapat()
                baslikDuzenlemeyiKapat()
            } else if let ad = basligiDuzenlenen, !v.isler.contains(where: { $0.ad == ad }) {
                baslikDuzenlemeyiKapat()
            }
            ulasilamiyor = false
            hata = nil
            turleriOku()
            yetenekleriOku()
            ilerlemeDurumunuYenile()
        case .yanit(.hata(let d, let ileti)):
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
        case .tamam(_, let v): yetenekler = v; yeteneklerOkundu = true
        case .hata(404, _): yetenekler = .bos; yeteneklerOkundu = true
        case .hata:
            yetenekHatalari = min(yetenekHatalari + 1, 64)
            yetenekAtla = Self.yetenekAtlama(hata: yetenekHatalari)
        }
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
