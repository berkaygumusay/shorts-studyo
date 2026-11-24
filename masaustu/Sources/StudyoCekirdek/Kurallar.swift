import Foundation

// Ekran seçimi, şerit, adım ilerlemesi, yeni keşif görünümü, konu seçimi, palet: hepsi saf ve arayüzden bağımsız.

// MARK: Rota ve ekran

public enum Rota: Hashable, Sendable {
    case yeni(oyun: String?)
    case kesif(String)
    case isKaydi(String)
    /// Önceki video: uygulamanın üretmediği `inceleme/<tarih>-<ad>/` paketi (kimlik = klasör adı).
    case paket(String)
}

public enum EkranAdi: Equatable, Sendable { case yeni, kesif, konu, metin, uretim, bitti, paket }

public func ekranSec(rota: Rota, kesif: Kesif?, is yanit: IsYaniti?) -> EkranAdi {
    switch rota {
    case .yeni: return .yeni
    case .kesif: return kesif?.durum == .konuBekliyor ? .konu : .kesif
    case .paket: return .paket
    case .isKaydi:
        guard let k = yanit?.kayit else { return .uretim }
        if k.asama == .metinOnayi && k.durum == .bekliyor { return .metin }
        if k.durum == .bitti { return .bitti }
        return .uretim
    }
}

/// Adım şeridi önceki video ekranında gösterilmez (paketin adım bilgisi yok); kararı çekirdek verir, görünüm uyar.
public func adimSeridiGorunur(rota: Rota) -> Bool {
    if case .paket = rota { return false }
    return true
}

/// 0 Oyun · 1 Tür · 2 Konu · 3 Metin · 4 Üretim · 5 Video.
public func adimSeridiKonumu(rota: Rota, kesif: Kesif?, is yanit: IsYaniti?) -> Int {
    switch rota {
    case .yeni: return 0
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
    return s.calisan != nil || s.bekleyenler.contains { !$0.hasPrefix("yaz:") }
}

public enum PaletEylemi: Hashable, Sendable {
    case git(Rota)
    case yeniKesif
    case finderdaGoster(String)
}

/// Palet yalnız gezinir ya da Finder açar; onay/üretim eylemi tanımlı değildir.
/// `paketler`: önceki videolar (gezinme komutu); `paketDizini`: açık önceki videonun klasörü ("Finder'da göster" onda da çalışır).
public func paletKomutlari(durum: DurumYaniti?, isPaketi: (ad: String, paket: String)?, paketler: [PaketOzeti] = [],
                           paketDizini: String? = nil) -> [(baslik: String, eylem: PaletEylemi)] {
    var k: [(baslik: String, eylem: PaletEylemi)] = [("Yeni keşif", .yeniKesif)]
    for e in durum?.kesifler ?? [] {
        k.append(("\(e.oyun?.kisaAd ?? e.girdi) · \(kesifEtiketi(e.durum))", .git(.kesif(e.kimlik))))
    }
    for i in durum?.isler ?? [] {
        k.append(("\(i.baslik) · \(isEtiketi(durum: i.durum, asama: i.asama))", .git(.isKaydi(i.ad))))
    }
    for p in paketler { k.append(("\(p.ad) · önceki video · \(paketTarihiBicimi(p.tarih))", .git(.paket(p.kimlik)))) }
    if let p = isPaketi, !p.paket.isEmpty, durum?.isler.contains(where: { $0.ad == p.ad && $0.durum == .bitti }) == true { k.append(("Finder'da göster", .finderdaGoster(p.paket))) }
    if let d = paketDizini, !d.isEmpty { k.append(("Finder'da göster", .finderdaGoster(d))) }
    return k
}
