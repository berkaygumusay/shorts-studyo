import Foundation
import Observation

// Önceki videolar: uygulamanın üretmediği `inceleme/<tarih>-<ad>/` paketleri. YALNIZ OKUR: bu dosyada yazan bir API çağrısı,
// istek kapısı (`TekIstek`) ya da onay/üretim yolu yoktur (bkz. `KaynakTestleri`). Gösterilen metinler güvenilmez ajan çıktısıdır.

// MARK: Kimlik ve tarih (saf)

/// Sunucudaki desen: `^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,63}$` (yalnız ASCII; 75 bayta kadar). Takvim günü doğrulamasını sunucu yapar.
public func paketKimligiGecerli(_ kimlik: String) -> Bool {
    let b = Array(kimlik.utf8)
    guard (12...75).contains(b.count) else { return false }
    func rakam(_ c: UInt8) -> Bool { (48...57).contains(c) }
    func harf(_ c: UInt8) -> Bool { (97...122).contains(c) || rakam(c) }
    let tarih = b[0..<10]
    for (i, c) in tarih.enumerated() {
        if i == 4 || i == 7 { if c != 45 { return false } } else if !rakam(c) { return false }
    }
    guard b[10] == 45, harf(b[11]) else { return false }
    return b[12...].allSatisfy { harf($0) || $0 == 45 }
}

/// `2026-11-21-bigfoot` → `bigfoot`; geçersiz kimlik aynen döner.
public func paketAdi(kimlik: String) -> String {
    paketKimligiGecerli(kimlik) ? String(kimlik.dropFirst(11)) : kimlik
}

/// `2026-11-21` → `21.11.2026`. Dizge parçalarıyla: `Date`/saat dilimi yok (gün kayması olmaz). Beklenmedik biçim aynen döner.
public func paketTarihiBicimi(_ tarih: String) -> String {
    let p = tarih.split(separator: "-", omittingEmptySubsequences: false)
    guard p.count == 3, p[0].utf8.count == 4, p[1].utf8.count == 2, p[2].utf8.count == 2,
          p.allSatisfy({ $0.utf8.allSatisfy { (48...57).contains($0) } }) else { return tarih }
    return "\(p[2]).\(p[1]).\(p[0])"
}

// MARK: Kenar listesi modeli

/// "Önceki videolar" bölümünün verisi. Yoklamaya katılmaz: sunucu hazır olunca, bir iş `bitti`'ye geçince ve pencere öne gelince
/// (`StudyoModeli`) okunur. Her okuma yeni bir sayaç alır; yalnız en güncel okumanın yanıtı uygulanır (geç yanıt yenisini ezmez).
@MainActor @Observable
public final class PaketListesiModeli {
    public private(set) var paketler: [PaketOzeti] = []
    /// Uç nokta yok (404, eski sunucu): bölüm hiç gösterilmez.
    public private(set) var gizli = false
    /// Son okumanın hatası; eldeki liste kalır.
    public private(set) var hata: String?
    /// En az bir okuma tamamlandı (başarı ya da hata).
    public private(set) var yuklendi = false

    /// Bölüm yalnız listede paket varsa ya da okuma hatası gösterilecekse çizilir.
    public var gorunur: Bool { !gizli && (!paketler.isEmpty || hata != nil) }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private var sayac = 0
    @ObservationIgnored private var etkin = false
    @ObservationIgnored nonisolated(unsafe) private var gorev: Task<Void, Never>?

    public init(api: any StudyoAPI) { self.api = api }

    deinit { gorev?.cancel() }

    public func baslat() {
        guard !etkin else { return }
        etkin = true
        yenile()
    }

    /// Durdurulduktan sonra yanıt (iptal edilmemiş bile olsa) uygulanmaz.
    public func durdur() {
        etkin = false
        sayac += 1
        gorev?.cancel(); gorev = nil
    }

    public func yenile() {
        guard etkin else { return }
        gorev?.cancel()
        sayac += 1
        let no = sayac
        let api = self.api, kutu = Zayif(self)
        gorev = Task {
            let s = await api.paketler()
            kutu.nesne?.bitti(s, no)
        }
    }

    func kanalDegisti() {
        durdur()
        paketler = []
        gizli = false
        hata = nil
        yuklendi = false
    }

    func yereldeCikar(kimlik: String) {
        paketler.removeAll { $0.kimlik == kimlik }
    }

    private func bitti(_ s: ApiSonuc<PaketListesi>, _ no: Int) {
        guard no == sayac, etkin, !Task.isCancelled else { return }
        gorev = nil
        yuklendi = true
        switch s {
        case .tamam(_, let l):
            paketler = l.paketler; hata = nil; gizli = false
        case .hata(404, _):
            paketler = []; hata = nil; gizli = true
        case .hata(_, let ileti):
            hata = ileti
        }
    }
}

// MARK: Paket ekranı oturumu

/// Önceki video ekranı: tek GET ile yüklenen `PaketAyrintisi` + ortak salt okunur bitmiş video düzeni (`BittiKaynagi`).
/// Uygulama kaydı olmadığı için olay akışı, yoklama ve istek kapısı yoktur; durdur/sürdür/onay çağrılamaz.
@MainActor @Observable
public final class PaketOturumu: BittiKaynagi {
    public let kimlik: String
    public let yukleyici: KayitYukleyici<PaketAyrintisi>
    public let rapor: RaporOturumu

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private let dosya: DosyaEylemleri
    @ObservationIgnored private let kanca: MedyaYukleyici
    @ObservationIgnored private let kareler: MedyaYukleyici

    init(kimlik: String, api: any StudyoAPI, model: StudyoModeli, eylemler: BittiEylemleri) {
        self.kimlik = kimlik
        self.api = api
        self.model = model
        self.dosya = DosyaEylemleri(eylemler)
        let y = KayitYukleyici<PaketAyrintisi>(oku: { await api.paketOku(kimlik: kimlik) }, kaynak: nil)
        self.yukleyici = y
        self.rapor = RaporOturumu(kaynak: .paket(kimlik), api: api, metin: { [weak y] in y?.veri?.kontrolRaporu },
                                  karelerVar: { [weak y] in y?.veri?.medya.kareler == true })
        self.kanca = MedyaYukleyici(api: api, kaynak: .paket(kimlik), anahtar: .kanca)
        self.kareler = MedyaYukleyici(api: api, kaynak: .paket(kimlik), anahtar: .kareler)
    }

    public var veri: PaketAyrintisi? { yukleyici.veri }

    public func kontrolOkuma() -> YetenekliOkuma<KontrolRaporuV3> {
        YetenekliOkuma(yetenek: "kontrol_yapisal", model: model) { [api, kimlik] in await api.kontrolRaporu(kaynak: .paket(kimlik)) }
    }

    /// Ekran bağlanırken: palet "Finder'da göster" ve rapor sayfası bu paketten beslenir; ayrıntı bir kez okunur.
    public func baslat() {
        let rota = Rota.paket(kimlik)
        model.paketDizinKaynagiBagla(rota: rota) { [weak self] in self?.paket }
        model.raporKaynagiBagla(rota: rota, rapor: rapor)
        yukleyici.baslat()
    }

    /// Ekran bırakılırken: bağlar kalkar, yükleme ve görseller iptal edilir (geç yanıt uygulanmaz).
    public func durdur() {
        model.paketDizinKaynagiBirak(rota: .paket(kimlik))
        model.raporKaynagiBirak(rota: .paket(kimlik))
        kapat()
        yukleyici.durdur()
    }

    // MARK: BittiKaynagi

    public var baslik: String {
        let ad = veri?.ad ?? paketAdi(kimlik: kimlik)
        guard let v = veri else { return ad }
        return "\(ad) · \(paketTarihiBicimi(v.tarih))"
    }
    public var baslikNotu: String? { veri == nil ? nil : "uygulama kaydı yok" }
    public var yuklendi: Bool { veri != nil }
    public var yuklemeHatasi: String? { yukleyici.hata }
    public var yuklenemediIletisi: String { "paket yüklenemedi" }
    public var okuyor: Bool { yukleyici.okuyor }
    public func yenidenOku() { yukleyici.yenile() }

    public var videoAcik: Bool { !model.kilitli && veri != nil && videoYokIletisi == nil }
    public var videoURL: URL { api.paketMedyaURL(kimlik: kimlik, anahtar: .video) }
    public func videoCerezi() -> HTTPCookie? { api.medyaCerezi() }
    public var videoYokIletisi: String? {
        guard let v = veri else { return nil }
        return v.medya.video ? nil : "video bulunamadı: pakette video yok"
    }

    public var paket: String? { veri.flatMap { $0.dizin.isEmpty ? nil : $0.dizin } }
    public var paketVar: Bool { paket != nil }
    public var eylemSonucu: EylemSonucu? { dosya.sonuc }

    /// Bu paketlerde kare uyarısı yoktur (bölüm gösterilmez).
    public var kareUyarilari: [String] { [] }
    /// Yayın metni paketin YAYIN.md'sinden; yoksa "bilinmiyor". Ekran yazısı bu paketlerde yoktur (bölüm gösterilmez).
    public var yayinMetinleri: YayinMetinleri {
        let y = veri?.yayin
        return YayinMetinleri(basliklar: y?.basliklar, aciklama: y?.aciklama, sabitYorum: y?.sabitYorum, ekranYazilari: [], bilinmiyor: y == nil)
    }

    public var youtubeYuklemeVar: Bool { model.yetenek("uygulamadan_yukle") }
    public var yuklemeKaydi: YuklemeKaydi? { model.yetenek("yukleme_kaydi") ? veri?.yukleme : nil }

    /// Görsel pakette yoksa nil: yükleyici kurulmaz, istek atılmaz ("görsel bilinmiyor").
    public var kancaGorseli: MedyaYukleyici? { veri?.medya.kanca == true ? kanca : nil }
    public var karelerGorseli: MedyaYukleyici? { veri?.medya.kareler == true ? kareler : nil }

    public func finderdaGoster() { dosya.goster(paket: paket) }
    public func yoluKopyala() { dosya.kopyala(paket: paket) }
    public func raporuAc() { rapor.ac() }
    public func kapat() {
        kanca.durdur()
        kareler.durdur()
        rapor.kapat()
    }
}
