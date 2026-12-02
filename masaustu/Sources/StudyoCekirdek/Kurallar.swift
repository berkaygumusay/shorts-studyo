import Foundation

// Ekran seçimi, şerit, adım ilerlemesi, yeni keşif görünümü, konu seçimi, palet: hepsi saf ve arayüzden bağımsız.

// MARK: Rota ve ekran

public enum Rota: Hashable, Sendable {
    /// Ana sayfa: uygulama açılışında varsayılan. Yalnız gezinme sunar; hiçbir kapıyı geçemez.
    case ana
    /// Bitmiş videoların ızgarası; yalnız gezinme ve oynatma, kapı yok.
    case galeri
    case karsilastir(String)
    case kitaplik
    case yapilacaklar
    case yeni(oyun: String?)
    case kesif(String)
    case isKaydi(String)
    /// Önceki video: uygulamanın üretmediği `inceleme/<tarih>-<ad>/` paketi (kimlik = klasör adı).
    case paket(String)
    case seri(String)
    case bolum(String)
}

public enum EkranAdi: Equatable, Sendable { case ana, galeri, karsilastir, kitaplik, yapilacaklar, yeni, kesif, konu, metin, uretim, bitti, paket, seri, bolum }

public func ekranSec(rota: Rota, kesif: Kesif?, is yanit: IsYaniti?) -> EkranAdi {
    switch rota {
    case .ana: return .ana
    case .galeri: return .galeri
    case .karsilastir: return .karsilastir
    case .kitaplik: return .kitaplik
    case .yapilacaklar: return .yapilacaklar
    case .yeni: return .yeni
    case .kesif: return kesif?.durum == .konuBekliyor ? .konu : .kesif
    case .paket: return .paket
    case .seri: return .seri
    case .bolum: return .bolum
    case .isKaydi:
        guard let k = yanit?.kayit else { return .uretim }
        if k.asama == .metinOnayi && k.durum == .bekliyor { return .metin }
        if k.durum == .bitti { return .bitti }
        return .uretim
    }
}

/// Adım şeridi ana sayfada, galeride, kitaplıkta ve önceki video ekranında gösterilmez.
public func adimSeridiGorunur(rota: Rota) -> Bool {
    switch rota {
    case .ana, .galeri, .karsilastir, .kitaplik, .yapilacaklar, .paket, .seri, .bolum: return false
    case .yeni, .kesif, .isKaydi: return true
    }
}

/// 0 Oyun · 1 Tür · 2 Konu · 3 Metin · 4 Üretim · 5 Video.
public func adimSeridiKonumu(rota: Rota, kesif: Kesif?, is yanit: IsYaniti?) -> Int {
    switch rota {
    case .ana, .galeri, .karsilastir, .kitaplik, .yapilacaklar, .yeni, .seri, .bolum: return 0
    case .paket: return 5
    case .kesif:
        guard let k = kesif else { return 0 }
        switch k.durum {
        case .calisiyor, .oyunBekliyor: return 0
        case .turBekliyor, .taraniyor: return 1
        case .konuBekliyor: return 2
        case .hata:
            if k.oyun == nil { return 0 }
            if k.secilenTur == nil { return 1 }
            return 2
        }
    case .isKaydi:
        switch yanit?.kayit.asama {
        case .hazirlik, .metinOnayi: return 3
        case .bitti: return 5
        case .uretim, nil: return 4
        }
    }
}

// MARK: Üretim şeridi ve adımlar

public enum SeritEylemi: Equatable, Sendable { case surdur, yeniKesif }

public struct Serit: Equatable, Sendable {
    public enum Tur: Equatable, Sendable { case hata, uyari, bilgi }
    public var tur: Tur
    public var metin: String
    public var eylem: SeritEylemi?
    public var rapor: Bool
    public init(tur: Tur, metin: String, eylem: SeritEylemi?, rapor: Bool) {
        self.tur = tur; self.metin = metin; self.eylem = eylem; self.rapor = rapor
    }
}

private let HAZIRLIK_ADIMLARI: [Adim] = [.onay, .topla, .metin]

public func gorunenAdimlar(_ k: IsKaydi) -> [Adim] {
    k.asama == .hazirlik || k.asama == .metinOnayi ? HAZIRLIK_ADIMLARI : ADIM_SIRASI
}

public func durdurulabilir(_ k: IsKaydi) -> Bool { k.durum == .sirada || k.durum == .calisiyor }

/// Öncelik güvenlik kuralıdır: kurcalanmış işe asla "Sürdür" sunulmaz.
public func uretimSeridi(_ k: IsKaydi) -> Serit? {
    if k.kurcalandi == true {
        return Serit(tur: .hata, metin: "Ajan bu işin dosyalarına dokundu; konu yeniden seçilmeli", eylem: .yeniKesif, rapor: false)
    }
    if k.durum == .goruntuYetersiz {
        return Serit(tur: .bilgi, metin: k.hata?.ileti ?? "Görüntü yetersiz", eylem: .yeniKesif, rapor: false)
    }
    if k.tukendi == true {
        if k.adimlar[.kontrol] == .hata { return Serit(tur: .hata, metin: "Kontrol 3 turda geçmedi", eylem: .surdur, rapor: true) }
        let ek: String
        if let red = k.sonRed, !red.isEmpty { ek = ": \(red)" } else { ek = "" }
        return Serit(tur: .hata, metin: "Kurgu taslağı 3 kez reddedildi\(ek)", eylem: .surdur, rapor: false)
    }
    if k.durum == .durduruldu || k.durum == .yarida {
        return Serit(tur: .uyari, metin: k.durum == .durduruldu ? "Durduruldu" : "Yarıda kaldı", eylem: .surdur, rapor: false)
    }
    if let h = k.hata { return Serit(tur: .hata, metin: h.ileti, eylem: .surdur, rapor: false) }
    return nil
}

/// "adım n / N": N görünen adım sayısı; n ilk `suruyor`, yoksa ilk `hata`, yoksa ilk `bekliyor` adımın sırası;
/// bitmiş işte N/N. Hiçbiri yoksa (hepsi bitti ama iş bitmedi) n = N, `adim` nil. `oran` = n / N.
public func uretimIlerlemesi(_ k: IsKaydi) -> (adim: Adim?, sira: Int, toplam: Int, oran: Double) {
    let adimlar = gorunenAdimlar(k)
    let toplam = adimlar.count
    if k.durum == .bitti { return (nil, toplam, toplam, 1.0) }
    func ilk(_ d: AdimDurumu) -> Int? { adimlar.firstIndex { (k.adimlar[$0] ?? .bekliyor) == d } }
    guard let i = ilk(.suruyor) ?? ilk(.hata) ?? ilk(.bekliyor) else { return (nil, toplam, toplam, 1.0) }
    return (adimlar[i], i + 1, toplam, Double(i + 1) / Double(toplam))
}

// MARK: Yeni keşif

public enum YeniKesifGorunumu: Equatable, Sendable {
    case giris
    case calisiyor(sirada: Bool)
    case oyunSecimi([Belirsiz])
    case turSecimi(Oyun, [KesifTuru])
    case taraniyor(turAdi: String, sirada: Bool)
    case iptalEdildi
    case hata(String)
}

/// `konu_bekliyor` buraya düşmez (`ekranSec` onu konu ekranına yollar); düşerse giriş gösterilir.
public func yeniKesifGorunumu(kesif: Kesif?, sira: Sira?) -> YeniKesifGorunumu {
    guard let k = kesif else { return .giris }
    let sirada = sira?.bekleyenler.contains("kesif:\(k.kimlik)") == true
    switch k.durum {
    case .calisiyor: return .calisiyor(sirada: sirada)
    case .oyunBekliyor: return .oyunSecimi(k.belirsiz)
    case .turBekliyor:
        guard let oyun = k.oyun else { return .hata("oyun bilgisi yok") }
        return .turSecimi(oyun, k.turler)
    case .taraniyor:
        let ad = k.turler.first { $0.anahtar == k.secilenTur }?.ad ?? k.secilenTur ?? ""
        return .taraniyor(turAdi: ad, sirada: sirada)
    case .konuBekliyor: return .giris
    case .hata:
        let h = k.hata
        return h?.contains("iptal edildi") == true ? .iptalEdildi : .hata(h ?? "bilinmeyen hata")
    }
}

/// Keşif SSE'si bugün adım göndermiyor. Mevcut `Olay.adim` değerleri üretim adımlarıdır ve keşif
/// aşamalarıyla eşleşmez. Hata için 0, önceki durum bilinmediğinde çizginin başlangıç konumudur.
public func kesifAsamasi(durum: KesifDurumu, olaylar _: [Olay]) -> Int {
    switch durum {
    case .calisiyor, .oyunBekliyor, .turBekliyor, .hata: 0
    case .taraniyor: 1
    case .konuBekliyor: 4
    }
}

/// Sunucuya gidecek oyun adı: JS `trim()` ile aynı boşluk kümesi kırpılır.
public func kirpilmisOyunAdi(_ metin: String) -> String { jsKirp(metin) }

public func araEtkin(metin: String, diskAz: Bool, kilitli: Bool, bekliyor: Bool) -> Bool {
    !kirpilmisOyunAdi(metin).isEmpty && !diskAz && !kilitli && !bekliyor
}

public func taramaEtkin(secilenTur: String?, turler: [KesifTuru], kilitli: Bool, bekliyor: Bool) -> Bool {
    guard let s = secilenTur, let t = turler.first(where: { $0.anahtar == s }) else { return false }
    return !t.kilitli && !kilitli && !bekliyor
}

// MARK: Konu seçimi

public struct KonuSecimi: Equatable, Sendable {
    public private(set) var secili: String?
    public init(secili: String? = nil) { self.secili = secili }

    /// Tıklanamayan konu seçilemez.
    public mutating func sec(_ konu: Konu) {
        if konu.tiklanabilir { secili = konu.aday }
    }

    /// Seçili aday yeni listede yoksa ya da artık tıklanamazsa seçim düşer.
    public mutating func kesifGuncellendi(_ k: Kesif) {
        if let s = secili, !k.konular.contains(where: { $0.aday == s && $0.tiklanabilir }) { secili = nil }
    }

    public func devamEtkin(kesif: Kesif, kilitli: Bool, diskAz: Bool, bekliyor: Bool) -> Bool {
        guard let s = secili, kesif.konular.contains(where: { $0.aday == s && $0.tiklanabilir }) else { return false }
        return !kilitli && !diskAz && !bekliyor
    }
}

// MARK: İş adı, çıkış, palet

public let IS_YOK = "iş başlatıldı ama listede görünmedi: kenar listesine bak"

/// 202 sonrası durumda bu keşif+aday için en yeni (`guncelleme`) işin adı.
public func isAdiBul(durum: DurumYaniti, kesif: String, aday: String) -> String? {
    func zaman(_ iso: String) -> Date { isoTarih(iso) ?? .distantPast }
    return durum.isler
        .filter { $0.kesif == kesif && $0.aday == aday }
        .max { zaman($0.guncelleme) < zaman($1.guncelleme) }?.ad
}

/// Çalışan iş ya da `yaz:` dışı bekleyen varsa çıkışta sorulur; durum hiç okunmadıysa sorulmaz.
public func cikisOnayiGerekli(_ durum: DurumYaniti?) -> Bool {
    guard let s = durum?.sira else { return false }
    return !s.calisanEtiketleri.isEmpty || s.bekleyenler.contains { !$0.hasPrefix("yaz:") }
}

public enum PaletEylemi: Hashable, Sendable {
    case git(Rota)
    case yeniKesif
    case finderdaGoster(String)
    /// Ayarlar penceresini açar (gezinme türünden; hiçbir kapıya dokunmaz).
    case ayarlar
}

public enum PaletGrubu: CaseIterable, Equatable, Sendable {
    case git, bekleyen, isler, videolar, gecmis, komutlar

    public var baslik: String {
        switch self {
        case .git: return "Git"
        case .bekleyen: return "Senden bekleyen"
        case .isler: return "İşler"
        case .videolar: return "Videolar"
        case .gecmis: return "Geçmiş keşifler"
        case .komutlar: return "Komutlar"
        }
    }
}

public struct PaletKaydi: Equatable, Sendable {
    public let baslik: String
    public let eylem: PaletEylemi
    public let grup: PaletGrubu
    /// Satırın sağında görünen durum, tarih ya da kısayol ("konu seçimi", "21.11.2026", "⌘N").
    public let sag: String
    /// SF Symbols adı.
    public let simge: String
}

func paletGrubu(_ b: KenarBolumu) -> PaletGrubu {
    switch b {
    case .bekleyen: return .bekleyen
    case .suren, .tamamlanmayan: return .isler
    case .video: return .videolar
    case .gecmis: return .gecmis
    }
}

/// Palet yalnız gezinir, Ayarlar'ı açar ya da Finder açar; onay/üretim eylemi tanımlı değildir.
/// Sıra: Ana sayfa, Yeni video, keşifler, işler, önceki videolar, Finder, Ayarlar.
/// `paketler`: önceki videolar (gezinme komutu); `paketDizini`: açık önceki videonun klasörü ("Finder'da göster" onda da çalışır).
public func paletKayitlari(durum: DurumYaniti?, isPaketi: (ad: String, paket: String)?, paketler: [PaketOzeti] = [],
                           paketDizini: String? = nil, yetenekler: Yetenekler = .bos) -> [PaletKaydi] {
    var k: [PaletKaydi] = [
        PaletKaydi(baslik: "Ana sayfa", eylem: .git(.ana), grup: .git, sag: "⌘0", simge: "house"),
        PaletKaydi(baslik: "Yeni video", eylem: .yeniKesif, grup: .git, sag: "⌘N", simge: "plus"),
    ]
    // Bölüm ve durum yazısı kenar listesiyle aynı kaynaktan (`kenarBolumleri`) gelir; sıra: keşifler, işler, önceki videolar.
    let kenar = Dictionary(kenarBolumleri(durum: durum, paketler: paketler).tumu.map { ($0.rota, $0) }, uniquingKeysWith: { a, _ in a })
    func ekle(_ rota: Rota, _ simge: String) {
        guard let kayit = kenar[rota] else { return }
        k.append(PaletKaydi(baslik: kayit.ad, eylem: kayit.eylem, grup: paletGrubu(kayit.bolum), sag: kayit.durum, simge: simge))
    }
    var goruldu = Set<Rota>()
    for e in durum?.kesifler ?? [] where goruldu.insert(.kesif(e.kimlik)).inserted { ekle(.kesif(e.kimlik), "sparkle.magnifyingglass") }
    for i in durum?.isler ?? [] where goruldu.insert(.isKaydi(i.ad)).inserted { ekle(.isKaydi(i.ad), "film") }
    for p in paketler where goruldu.insert(.paket(p.kimlik)).inserted { ekle(.paket(p.kimlik), "play.rectangle") }
    if let p = isPaketi, !p.paket.isEmpty, durum?.isler.contains(where: { $0.ad == p.ad && $0.durum == .bitti }) == true {
        k.append(PaletKaydi(baslik: "Finder'da göster", eylem: .finderdaGoster(p.paket), grup: .komutlar, sag: "Finder", simge: "folder"))
    }
    if let d = paketDizini, !d.isEmpty {
        k.append(PaletKaydi(baslik: "Finder'da göster", eylem: .finderdaGoster(d), grup: .komutlar, sag: "Finder", simge: "folder"))
    }
    k.append(PaletKaydi(baslik: "Galeri", eylem: .git(.galeri), grup: .komutlar, sag: "", simge: "square.grid.2x2"))
    if yetenekler.iceriyor("stil_hazir") || yetenekler.iceriyor("marka_seti") || yetenekler.iceriyor("muzik_kitapligi") {
        k.append(PaletKaydi(baslik: "Kitaplık", eylem: .git(.kitaplik), grup: .komutlar, sag: "", simge: "books.vertical"))
    }
    if yetenekler.iceriyor("todolar") {
        k.append(PaletKaydi(baslik: "Yapılacaklar", eylem: .git(.yapilacaklar), grup: .komutlar, sag: "", simge: "checklist"))
    }
    k.append(PaletKaydi(baslik: "Ayarlar", eylem: .ayarlar, grup: .komutlar, sag: "⌘,", simge: "gearshape"))
    return k
}

public func paletKomutlari(durum: DurumYaniti?, isPaketi: (ad: String, paket: String)?, paketler: [PaketOzeti] = [],
                           paketDizini: String? = nil, yetenekler: Yetenekler = .bos) -> [(baslik: String, eylem: PaletEylemi)] {
    paletKayitlari(durum: durum, isPaketi: isPaketi, paketler: paketler, paketDizini: paketDizini,
                  yetenekler: yetenekler).map { ($0.baslik, $0.eylem) }
}

/// Başlıkta büyük/küçük harf, aksan ve Türkçe i/ı ayrımı gözetmeden arar; boş sorgu hepsini verir.
public func paletSuz(_ kayitlar: [PaletKaydi], sorgu: String) -> [PaletKaydi] {
    let q = sorgu.trimmingCharacters(in: .whitespacesAndNewlines)
    if q.isEmpty { return kayitlar }
    let tr = Locale(identifier: "tr_TR")
    func ham(_ s: String) -> String { s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: tr).replacingOccurrences(of: "ı", with: "i") }
    let aranan = ham(q)
    // Başlık ve durum/tarih yazısı aranır; klavye kısayolu ("⌘N") aranmaz.
    return kayitlar.filter { ham($0.baslik).contains(aranan) || (!$0.sag.hasPrefix("⌘") && ham($0.sag).contains(aranan)) }
}

/// Gruplu görünüm: grup sırası sabit (Git, Senden bekleyen, İşler, Videolar, Geçmiş keşifler, Komutlar); boş grup yok; grup içi sıra korunur.
public func paletGruplari(_ kayitlar: [PaletKaydi]) -> [(grup: PaletGrubu, kayitlar: [PaletKaydi])] {
    PaletGrubu.allCases.compactMap { g in
        let l = kayitlar.filter { $0.grup == g }
        return l.isEmpty ? nil : (grup: g, kayitlar: l)
    }
}
