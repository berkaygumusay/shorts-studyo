import Foundation
import Observation

// Ana sayfa ve kenar listesinin ortak türetimleri (saf). Her kayıt (keşif, iş, önceki video) TEK bölümde görünür:
// kenar listesi de ana sayfa da aynı sınıflayıcıyı kullanır, birbirleriyle çelişemez. Bu dosya yalnız gezinir:
// konu/metin kapısını açan, onaylayan, üretim ya da istek başlatan hiçbir çağrı yoktur (bkz. `KaynakTestleri`).

// MARK: Bölüm sınıflayıcı (kayıt -> bölüm)

public enum KenarBolumu: CaseIterable, Hashable, Sendable {
    /// Senden bekleyen: oyun/tür/konu seçimi ve metin onayı.
    case bekleyen
    /// Sürüyor: çalışan ya da sırada.
    case suren
    /// Tamamlanmayan: hata, durduruldu, yarıda, görüntü yetersiz.
    case tamamlanmayan
    /// Videolar: bitmiş işler ve önceki videolar.
    case video
    /// Geçmiş keşifler: işi başlamış keşif (artık senden bir şey beklemez). Kenarın en altı; palette aranır, ana sayfada yok.
    case gecmis

    public var baslik: String {
        switch self {
        case .bekleyen: return "Senden bekleyen"
        case .suren: return "Sürüyor"
        case .tamamlanmayan: return "Tamamlanmayan"
        case .video: return "Videolar"
        case .gecmis: return "Geçmiş keşifler"
        }
    }
}

/// `isiVar`: bu keşfin kimliğiyle bir iş başlamış (`IsOzeti.kesif == kimlik`). Yalnız konu seçilmiş (`konu_bekliyor`) ve işi başlamış keşif
/// geçmişe düşer; öteki durumlar (tür seçimi, oyun seçimi, hata...) işi olsa da kendi bölümünde kalır.
public func kesifBolumu(_ durum: KesifDurumu, isiVar: Bool = false) -> KenarBolumu {
    if isiVar && durum == .konuBekliyor { return .gecmis }
    switch durum {
    case .oyunBekliyor, .turBekliyor, .konuBekliyor: return .bekleyen
    case .calisiyor, .taraniyor: return .suren
    case .hata: return .tamamlanmayan
    }
}

/// `bekliyor`: yalnız metin onayı aşamasında insan beklenir; başka aşamada `bekliyor` sürüyor sayılır (insana iş çıkarmaz).
public func isBolumu(durum: IsDurumu, asama: Asama) -> KenarBolumu {
    switch durum {
    case .bekliyor: return asama == .metinOnayi ? .bekleyen : .suren
    case .sirada, .calisiyor: return .suren
    case .hata, .goruntuYetersiz, .durduruldu, .yarida: return .tamamlanmayan
    case .bitti: return .video
    }
}

// MARK: Kayıt işareti (kenar satırının işaret dili)

/// Kenar satırının işareti: bekleyen (senden), sırada, sürüyor, durmuş (durduruldu/yarıda), biten, hata. Sırada olan her kayıt aynı işareti taşır.
public enum KayitIsareti: Hashable, Sendable, CaseIterable {
    case bekleyen, sirada, suruyor, durmus, biten, hata

    public var erisilebilirlik: String {
        switch self {
        case .bekleyen: return "senden bekliyor"
        case .sirada: return "sırada"
        case .suruyor: return "sürüyor"
        case .durmus: return "durdu"
        case .biten: return "bitti"
        case .hata: return "hata"
        }
    }
    public var kirmizi: Bool { self == .hata }
}

func kesifKayitIsareti(_ d: KesifDurumu, bolum: KenarBolumu, sirada: Bool) -> KayitIsareti {
    if d == .hata { return .hata }
    switch bolum {
    case .bekleyen: return .bekleyen
    case .suren: return sirada ? .sirada : .suruyor
    case .tamamlanmayan: return .hata
    case .video, .gecmis: return .biten
    }
}

func isKayitIsareti(_ d: IsDurumu, bolum: KenarBolumu, sirada: Bool) -> KayitIsareti {
    switch d {
    case .bekliyor: return bolum == .bekleyen ? .bekleyen : (sirada ? .sirada : .suruyor)
    case .sirada: return .sirada
    case .calisiyor: return sirada ? .sirada : .suruyor
    case .durduruldu, .yarida: return .durmus
    case .bitti: return .biten
    case .hata, .goruntuYetersiz: return .hata
    }
}

// MARK: Kayıt satırı

public struct KenarKaydi: Equatable, Sendable, Identifiable {
    public let rota: Rota
    public let ad: String
    /// Kısa durum yazısı ("konu seçimi", "üretimde", "sırada · 2", "21.11.2026").
    public let durum: String
    public let isaret: DurumIsareti
    public let kayitIsareti: KayitIsareti
    public let bolum: KenarBolumu
    public let oyunAdi: String?
    /// Bitmiş iş ya da önceki video: kanca karesinin kaynağı (yoksa nil).
    public let kare: MedyaKaynagi?
    /// Sunucunun bildirdiği adım (varsa).
    public let adim: Adim?
    /// Sıralama için zaman; çözülemezse nil.
    public let zaman: Date?
    /// Kuyruk sırası (1'den); yalnız sıradaki kayıtta.
    public var sira: Int? = nil
    /// Oyunun tam adı (`oyun.ad`).
    public var oyunTamAd: String? = nil
    /// Aynı oyunun en yeni bitmiş işinin kanca karesi (varsa); kaydın kendi karesi değil, görsel yer tutucudur.
    public var oyunKaresi: MedyaKaynagi? = nil
    public var oyun: Oyun? = nil
    public var id: Rota { rota }

    /// Satırın tek eylemi gezinmedir: tür bunun dışında bir eylem taşıyamaz.
    public var eylem: PaletEylemi { .git(rota) }
}

public struct KenarBolumleri: Equatable, Sendable {
    public var bekleyen: [KenarKaydi] = []
    public var suren: [KenarKaydi] = []
    public var tamamlanmayan: [KenarKaydi] = []
    public var videolar: [KenarKaydi] = []
    public var gecmis: [KenarKaydi] = []

    public func kayitlar(_ b: KenarBolumu) -> [KenarKaydi] {
        switch b {
        case .bekleyen: return bekleyen
        case .suren: return suren
        case .tamamlanmayan: return tamamlanmayan
        case .video: return videolar
        case .gecmis: return gecmis
        }
    }
    public var tumu: [KenarKaydi] { KenarBolumu.allCases.flatMap { kayitlar($0) } }
    public var bos: Bool { tumu.isEmpty }
    /// Boş olmayan bölümler (boş bölüm gizli).
    public var dolular: [(bolum: KenarBolumu, kayitlar: [KenarKaydi])] {
        KenarBolumu.allCases.compactMap { b in kayitlar(b).isEmpty ? nil : (bolum: b, kayitlar: kayitlar(b)) }
    }

    /// Her öğe tembel listede tek bir görünüm üretir.
    public var listeOgeleri: [KenarListeOgesi] {
        dolular.flatMap { bolum in
            [.baslik(bolum.bolum, adet: bolum.kayitlar.count)] + bolum.kayitlar.map(KenarListeOgesi.kayit)
        }
    }
}

public enum KenarListeOgesi: Identifiable, Sendable {
    case baslik(KenarBolumu, adet: Int)
    case kayit(KenarKaydi)

    public enum Kimlik: Hashable, Sendable {
        case baslik(KenarBolumu)
        case kayit(Rota, KenarBolumu, KayitIsareti)
    }

    /// Gezinme rotası sabit kalır. Bölüm ya da işaret değişince liste yeni bir satır çizer.
    public var id: Kimlik {
        switch self {
        case .baslik(let bolum, _): return .baslik(bolum)
        case .kayit(let kayit): return .kayit(kayit.rota, kayit.bolum, kayit.kayitIsareti)
        }
    }
}

/// `sira.calisan` / `sira.bekleyenler` öğesinden iş adı (`is:<ad>`); başka tür (`kesif:`, `yaz:`) ya da öneksiz nil.
func siraIsAdi(_ s: String) -> String? { s.hasPrefix("is:") ? String(s.dropFirst(3)) : nil }
func siraKesifKimligi(_ s: String) -> String? { s.hasPrefix("kesif:") ? String(s.dropFirst(6)) : nil }

/// `2026-11-21` -> o günün yerel başlangıcı; biçim ya da takvim günü geçersizse nil.
func paketTarihiZamani(_ tarih: String) -> Date? {
    let p = tarih.split(separator: "-", omittingEmptySubsequences: false)
    guard p.count == 3, let y = Int(p[0]), let a = Int(p[1]), let g = Int(p[2]) else { return nil }
    let t = Calendar.current
    guard let d = t.date(from: DateComponents(year: y, month: a, day: g)) else { return nil }
    let c = t.dateComponents([.year, .month, .day], from: d)
    return c.year == y && c.month == a && c.day == g ? d : nil   // 2026-13-45 gibi taşan tarih geçersiz
}

/// Kenar ve palet aynı yazıyı kullanır: "sırada · 2".
public func siraYazisi(_ n: Int) -> String { "sırada · \(n)" }

/// Geçmiş keşif satırının durumu (kenar ve palet).
public let KESIF_GECMIS_ETIKETI = "konu seçildi"

/// Oyun adı karşılaştırma anahtarı (büyük/küçük harf, aksan ve kenar boşluğu duyarsız).
func oyunAnahtari(_ ad: String) -> String {
    ad.trimmingCharacters(in: .whitespacesAndNewlines).folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
}

/// Oyun adına göre en yeni bitmiş işin kanca karesi kaynağı: yalnız var olan `MedyaKaynagi` (uydurulmaz).
public func oyunKaresiKaynagi(durum: DurumYaniti?) -> (String) -> MedyaKaynagi? {
    var en: [String: (zaman: Date?, ad: String)] = [:]
    for i in durum?.isler ?? [] where i.durum == .bitti {
        let k = oyunAnahtari(i.oyun.ad), z = isoTarih(i.guncelleme)
        if let eski = en[k] {
            switch (z, eski.zaman) {
            case let (a?, b?): if a <= b { continue }
            case (nil, _?): continue
            case (nil, nil): continue
            case (_?, nil): break
            }
        }
        en[k] = (z, i.ad)
    }
    return { ad in en[oyunAnahtari(ad)].map { .isKaydi($0.ad) } }
}

public func kenarBolumleri(durum: DurumYaniti?, paketler: [PaketOzeti]) -> KenarBolumleri {
    var r = KenarBolumleri()
    let oyunKaresi = oyunKaresiKaynagi(durum: durum)
    // Sıra: yazma kayıtları (`yaz:`) listeye girmez; iş/keşif sırası 1'den sayılır.
    let sirali = (durum?.sira.bekleyenler ?? []).filter { !$0.hasPrefix("yaz:") }
    func sirasi(_ anahtar: String) -> Int? { sirali.firstIndex(of: anahtar).map { $0 + 1 } }
    let calisanlar = durum?.sira.calisanEtiketleri ?? []

    var suren: [(k: KenarKaydi, oncelik: Int)] = []
    func ekle(_ k: KenarKaydi, oncelik: Int = Int.max) {
        switch k.bolum {
        case .bekleyen: r.bekleyen.append(k)
        case .suren: suren.append((k, oncelik))
        case .tamamlanmayan: r.tamamlanmayan.append(k)
        case .video: r.videolar.append(k)
        case .gecmis: r.gecmis.append(k)
        }
    }

    let isliKesifler = Set((durum?.isler ?? []).map(\.kesif))
    var kesifGoruldu = Set<String>()
    for e in durum?.kesifler ?? [] {
        guard kesifGoruldu.insert(e.kimlik).inserted else { continue }   // aynı keşif iki kez listelenmişse tek satır
        let anahtar = "kesif:\(e.kimlik)"
        let b = kesifBolumu(e.durum, isiVar: isliKesifler.contains(e.kimlik))
        var yazi = b == .gecmis ? KESIF_GECMIS_ETIKETI : kesifEtiketi(e.durum)
        var oncelik = Int.max, sirada = false, siraNo: Int?
        if b == .suren {
            if let n = calisanlar.firstIndex(of: anahtar) { oncelik = n - calisanlar.count }
            else if let n = sirasi(anahtar) { oncelik = n; sirada = true; siraNo = n; yazi = siraYazisi(n) }
        }
        ekle(KenarKaydi(rota: .kesif(e.kimlik), ad: e.oyun?.kisaAd ?? e.girdi, durum: yazi, isaret: kesifIsareti(e.durum), kayitIsareti: kesifKayitIsareti(e.durum, bolum: b, sirada: sirada), bolum: b,
                        oyunAdi: e.oyun?.kisaAd, kare: nil, adim: nil, zaman: isoTarih(e.olusturma),
                        sira: siraNo, oyunTamAd: e.oyun?.ad, oyunKaresi: e.oyun.flatMap { oyunKaresi($0.ad) }, oyun: e.oyun), oncelik: oncelik)
    }
    var goruldu = Set<String>()
    for i in durum?.isler ?? [] {
        guard goruldu.insert(i.ad).inserted else { continue }   // aynı iş iki kez listelenmişse tek satır
        let anahtar = "is:\(i.ad)"
        let b = isBolumu(durum: i.durum, asama: i.asama)
        var yazi = isEtiketi(durum: i.durum, asama: i.asama)
        var oncelik = Int.max, sirada = false, siraNo: Int?
        if b == .suren {
            if let n = calisanlar.firstIndex(of: anahtar) { oncelik = n - calisanlar.count }
            else if let n = sirasi(anahtar) { oncelik = n; sirada = true; siraNo = n; yazi = siraYazisi(n) }
        }
        ekle(KenarKaydi(rota: .isKaydi(i.ad), ad: i.baslik, durum: yazi, isaret: isIsareti(i.durum), kayitIsareti: isKayitIsareti(i.durum, bolum: b, sirada: sirada), bolum: b, oyunAdi: i.oyun.kisaAd,
                        kare: b == .video ? .isKaydi(i.ad) : nil, adim: i.adim, zaman: isoTarih(i.guncelleme),
                        sira: siraNo, oyunTamAd: i.oyun.ad, oyunKaresi: b == .video ? nil : oyunKaresi(i.oyun.ad), oyun: i.oyun), oncelik: oncelik)
    }
    // Önceki videolar: sunucu uygulamanın kendi işlerinin paketlerini bu listeden çıkarır; aynı kimlik yine de tek satır.
    var paketGoruldu = Set<String>()
    for p in paketler {
        guard paketGoruldu.insert(p.kimlik).inserted else { continue }
        ekle(KenarKaydi(rota: .paket(p.kimlik), ad: p.ad, durum: paketTarihiBicimi(p.tarih), isaret: .bitti, kayitIsareti: .biten, bolum: .video, oyunAdi: nil,
                        kare: .paket(p.kimlik), adim: nil, zaman: paketTarihiZamani(p.tarih)))
    }

    func yeniden(_ a: KenarKaydi, _ b: KenarKaydi) -> Bool {
        switch (a.zaman, b.zaman) {
        case let (x?, y?): if x != y { return x > y }
        case (_?, nil): return true
        case (nil, _?): return false
        case (nil, nil): break
        }
        return a.ad.localizedStandardCompare(b.ad) == .orderedAscending
    }
    r.suren = suren.sorted { $0.oncelik != $1.oncelik ? $0.oncelik < $1.oncelik : yeniden($0.k, $1.k) }.map(\.k)
    r.bekleyen.sort(by: yeniden)
    r.tamamlanmayan.sort(by: yeniden)
    r.videolar.sort(by: yeniden)
    r.gecmis.sort(by: yeniden)
    return r
}

// MARK: Ana sayfa türetimleri

public struct SonOyun: Equatable, Sendable, Identifiable {
    /// Aramaya yazılan tam ad.
    public let ad: String
    public let kisaAd: String
    public var oyun: Oyun? = nil
    public var id: String { ad }
    /// Yeni video ekranına gider; arama alanı bu adla dolu açılır, hiçbir şey başlatılmaz.
    public var rota: Rota { .yeni(oyun: ad) }
}

/// Durum kayıtlarındaki tanınmış oyunlar: en yeni önce, yinelenmeyen, en çok `en`. Oyunu tanınmamış keşif (`oyun` nil) girmez.
public func sonOyunlar(durum: DurumYaniti?, en: Int = 6) -> [SonOyun] {
    guard let d = durum else { return [] }
    var adaylar: [(oyun: Oyun, zaman: Date?)] = []
    for k in d.kesifler { if let o = k.oyun { adaylar.append((o, isoTarih(k.olusturma))) } }
    for i in d.isler { adaylar.append((i.oyun, isoTarih(i.guncelleme))) }
    adaylar.sort {
        switch ($0.zaman, $1.zaman) {
        case let (x?, y?): return x > y
        case (_?, nil): return true
        default: return false
        }
    }
    var gorulen = Set<String>()
    var cikti: [SonOyun] = []
    for a in adaylar {
        let ad = a.oyun.ad.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !ad.isEmpty, gorulen.insert(ad.lowercased()).inserted else { continue }
        cikti.append(SonOyun(ad: ad, kisaAd: a.oyun.kisaAd.isEmpty ? ad : a.oyun.kisaAd, oyun: a.oyun))
        if cikti.count == en { break }
    }
    return cikti
}

public struct AnaSayfa: Equatable, Sendable {
    public var sonOyunlar: [SonOyun]
    public var bekleyenler: [KenarKaydi]
    public var surenler: [KenarKaydi]
    public var tamamlanmayanlar: [KenarKaydi]
    public var sonVideolar: [KenarKaydi]
    /// Gerçek video sayısı (`sonVideolar` kırpılmıştır).
    public var sonVideoToplam: Int = 0
    public var bos: Bool { bekleyenler.isEmpty && surenler.isEmpty && sonVideolar.isEmpty }
}

public let SON_VIDEO_EN_COK = 12

public func anaSayfa(durum: DurumYaniti?, paketler: [PaketOzeti], sonVideoEnCok: Int = SON_VIDEO_EN_COK) -> AnaSayfa {
    let b = kenarBolumleri(durum: durum, paketler: paketler)
    return AnaSayfa(sonOyunlar: sonOyunlar(durum: durum), bekleyenler: b.bekleyen, surenler: b.suren, tamamlanmayanlar: b.tamamlanmayan,
                    sonVideolar: Array(b.videolar.prefix(sonVideoEnCok)), sonVideoToplam: b.videolar.count)
}

public enum AnaSayfaDurumu: Equatable, Sendable {
    case yukleniyor
    /// İlk durum okunamadı (ulaşılamıyor ya da sunucu hatası); ileti kullanıcıya gösterilir.
    case hata(String)
    case bos
    case dolu
}

/// Saf: durum henüz yokken hata yoksa yükleniyor; durum varken (bayat olsa da) içerik gösterilir, bağlantı uyarısını kabuk verir.
public func anaSayfaDurumu(durum: DurumYaniti?, ulasilamiyor: Bool, hata: String?, paketlerYuklendi: Bool, paketler: [PaketOzeti]) -> AnaSayfaDurumu {
    guard let d = durum else {
        if ulasilamiyor { return .hata(KabukUyarilari.ULASILAMIYOR) }
        if let h = hata { return .hata(h) }
        return .yukleniyor
    }
    if anaSayfa(durum: d, paketler: paketler).bos { return paketlerYuklendi ? .bos : .yukleniyor }
    return .dolu
}

// MARK: Süren işin ilerlemesi ve kare yükleyiciler

public struct IsIlerlemesi: Equatable, Sendable {
    public let ad: String
    public let adim: Adim?
    public let sira: Int
    public let toplam: Int
    public let oran: Double
    /// Görünen adımlarda bir sonraki adım (yoksa nil: son adım ya da bilinmiyor).
    public var sonraki: Adim? = nil
    /// "adım 7 / 12 · Render".
    public var yazi: String {
        let a = adim.map { " · \(adimAdi($0))" } ?? ""
        return "adım \(sira) / \(toplam)\(a)"
    }
}

/// İlerleme her çalışan iş için kendi durum imzasıyla okunur. Görünür kareler ayrıca yüklenir.
@MainActor @Observable
public final class AnaSayfaModeli {
    public var ilerleme: IsIlerlemesi? { ilkCalisanIs.flatMap { ilerlemeler[$0] } }
    private var ilkCalisanIs: String?
    private var ilerlemeler: [String: IsIlerlemesi] = [:]
    /// Bellekte tutulan en çok kare yükleyici (görünürden çıkan en eski bırakılır).
    public let kareSiniri: Int

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private var imzalar: [String: String] = [:]
    @ObservationIgnored private var nesiller: [String: Int] = [:]
    @ObservationIgnored private var sayac = 0
    @ObservationIgnored private var etkin = false
    @ObservationIgnored nonisolated(unsafe) private var gorevler: [String: Task<Void, Never>] = [:]
    @ObservationIgnored private var kareler: [MedyaKaynagi: MedyaYukleyici] = [:]
    @ObservationIgnored private var kareSirasi: [MedyaKaynagi] = []
    /// Aynı kareyi isteyen görünüm sayısı: yükleme yalnız sayı sıfırlanınca durur (biri kaybolunca öbürleri yüklemeye devam eder).
    @ObservationIgnored private var kareIstekleri: [MedyaKaynagi: Int] = [:]

    public init(api: any StudyoAPI, kareSiniri: Int = 16) {
        self.api = api
        self.kareSiniri = kareSiniri
    }

    deinit { for gorev in gorevler.values { gorev.cancel() } }

    public func ilerleme(kayit: KenarKaydi) -> IsIlerlemesi? {
        guard case .isKaydi(let ad) = kayit.rota else { return nil }
        return ilerlemeler[ad]
    }

    public func baslat() { etkin = true }

    public func durdur() {
        etkin = false
        for gorev in gorevler.values { gorev.cancel() }
        gorevler.removeAll()
        imzalar.removeAll()
        nesiller.removeAll()
        ilerlemeler.removeAll()
        ilkCalisanIs = nil
        for k in kareler.values { k.durdur() }
        kareler = [:]; kareSirasi = []; kareIstekleri = [:]
    }

    /// Her yeni durumda çağrılır; yalnız imzası değişen iş yeniden okunur.
    public func durumDegisti(_ d: DurumYaniti?) {
        guard etkin else { return }
        let isler = Dictionary((d?.isler ?? []).map { ($0.ad, $0) }, uniquingKeysWith: { ilk, _ in ilk })
        let calisanlar = (d?.sira.calisanEtiketleri ?? []).compactMap(siraIsAdi).compactMap { isler[$0] }
        ilkCalisanIs = calisanlar.first?.ad
        let adlar = Set(calisanlar.map(\.ad))
        for ad in Set(imzalar.keys).union(ilerlemeler.keys).subtracting(adlar) {
            gorevler.removeValue(forKey: ad)?.cancel()
            imzalar.removeValue(forKey: ad)
            nesiller.removeValue(forKey: ad)
            ilerlemeler.removeValue(forKey: ad)
        }

        for isOzeti in calisanlar {
            let ad = isOzeti.ad
            let imza = [isOzeti.guncelleme, isOzeti.durum.rawValue, isOzeti.asama.rawValue,
                        isOzeti.adim?.rawValue ?? ""].joined(separator: "|")
            guard imzalar[ad] != imza else { continue }
            imzalar[ad] = imza
            gorevler[ad]?.cancel()
            sayac += 1
            let no = sayac, api = self.api, kutu = Zayif(self)
            nesiller[ad] = no
            gorevler[ad] = Task {
                let sonuc = await api.isOku(ad: ad)
                kutu.nesne?.okumaBitti(sonuc, no, ad)
            }
        }
    }

    private func okumaBitti(_ sonuc: ApiSonuc<IsYaniti>, _ no: Int, _ ad: String) {
        guard nesiller[ad] == no, etkin, !Task.isCancelled else { return }
        gorevler.removeValue(forKey: ad)
        nesiller.removeValue(forKey: ad)
        guard let yanit = sonuc.veri else {
            ilerlemeler.removeValue(forKey: ad)
            imzalar.removeValue(forKey: ad)
            return
        }
        guard yanit.kayit.durum == .calisiyor || yanit.kayit.durum == .sirada else {
            ilerlemeler.removeValue(forKey: ad)
            return
        }
        let u = uretimIlerlemesi(yanit.kayit)
        let gorunen = gorunenAdimlar(yanit.kayit)
        ilerlemeler[ad] = IsIlerlemesi(ad: ad, adim: u.adim, sira: u.sira, toplam: u.toplam, oran: u.oran,
                                      sonraki: u.sira < gorunen.count ? gorunen[u.sira] : nil)
    }

    /// Kare görünür olunca: yükleyiciyi verir ve yüklemeyi başlatır. Sınır aşılırsa en eski kare bırakılır (iptal edilir).
    public func kareIste(_ kaynak: MedyaKaynagi) -> MedyaYukleyici {
        kareIstekleri[kaynak, default: 0] += 1
        if let y = kareler[kaynak] {
            kareSirasi.removeAll { $0 == kaynak }; kareSirasi.append(kaynak)
            y.baslat()
            return y
        }
        let y = MedyaYukleyici(api: api, kaynak: kaynak, anahtar: .kanca)
        kareler[kaynak] = y
        kareSirasi.append(kaynak)
        while kareSirasi.count > kareSiniri {
            let eski = kareSirasi.removeFirst()
            kareIstekleri.removeValue(forKey: eski)
            kareler.removeValue(forKey: eski)?.durdur()
        }
        y.baslat()
        return y
    }

    /// Kare görünürden çıkınca: yükleme sürüyorsa durdurulur (yüklü bayt sınır içinde kalır).
    /// Başka görünüm aynı kareyi hâlâ istiyorsa yükleme sürer.
    public func kareBirak(_ kaynak: MedyaKaynagi, yukleyici: MedyaYukleyici) {
        guard kareler[kaynak] === yukleyici else {
            yukleyici.durdur()
            return
        }
        let kalan = max(0, (kareIstekleri[kaynak] ?? 0) - 1)
        kareIstekleri[kaynak] = kalan == 0 ? nil : kalan
        if kalan == 0 { yukleyici.durdur() }
    }

    public var yuklu: Int { kareler.count }
}
