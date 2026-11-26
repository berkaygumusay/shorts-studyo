import Foundation
import CoreGraphics
import SwiftUI
import Observation
import StudyoCekirdek

/// Ana sayfa görünümlerinin saf türetimleri (metin, ızgara, kapalı nedeni); görünüm dosyalarından ayrı, test edilebilir.
enum AnaMetin {
    /// Oyunun baş harfleri (The/A/An/of atlanır): çok sözcükte ilk iki sözcüğün başı, tek sözcükte ilk iki harf; boşsa "?".
    static func basHarfler(_ ad: String) -> String {
        let tum = ad.split(whereSeparator: { $0.isWhitespace })
        let anlamli = tum.filter { !["the", "a", "an", "of"].contains($0.lowercased()) }
        let sozcukler = anlamli.isEmpty ? tum : anlamli
        let ham: String
        if sozcukler.count >= 2 { ham = sozcukler.prefix(2).compactMap { $0.first }.map(String.init).joined() }
        else { ham = sozcukler.first.map { String($0.prefix(2)) } ?? "" }
        return ham.isEmpty ? "?" : ham.uppercased(with: Locale(identifier: "tr_TR"))
    }

    /// Karesi olmayan kutunun yazısı: kısa ad olduğu gibi ("TotK", "RDR2"), uzunsa baş harfler.
    static func kutuYazisi(_ kisaAd: String) -> String {
        let a = kisaAd.trimmingCharacters(in: .whitespacesAndNewlines)
        return a.isEmpty ? "?" : (a.count <= 10 ? a : basHarfler(a))
    }

    /// Takvim gününe göre yaş: bugün saat/dakika, dün, 2-6 gün, sonra "24 Kasım" (başka yılsa yılla). Zaman yoksa nil.
    static func yas(_ zaman: Date?, simdi: Date = Date(), takvim: Calendar = .current) -> String? {
        guard let z = zaman else { return nil }
        let f = simdi.timeIntervalSince(z)
        if f < 0 { return tarih(z, takvim: takvim) }
        let gun = takvim.dateComponents([.day], from: takvim.startOfDay(for: z), to: takvim.startOfDay(for: simdi)).day ?? 0
        switch gun {
        case 0:
            if f < 60 { return "az önce" }
            if f < 3600 { return "\(Int(f / 60)) dakika önce" }
            return "\(Int(f / 3600)) saat önce"
        case 1: return "dün"
        case 2...6: return "\(gun) gün önce"
        default: return tarih(z, yilli: !takvim.isDate(z, equalTo: simdi, toGranularity: .year), takvim: takvim)
        }
    }

    static func tarih(_ z: Date, yilli: Bool = false, takvim: Calendar = .current) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "tr_TR")
        f.calendar = takvim
        f.timeZone = takvim.timeZone
        f.dateFormat = yilli ? "d MMMM yyyy" : "d MMMM"
        return f.string(from: z)
    }

    /// Kartın eylem çağrısı: keşifte oyun/tür/konu seçimi, işte metni okuma (onay yalnız metin ekranında verilir).
    static func bekleyenEylemi(_ k: KenarKaydi) -> String {
        switch k.rota {
        case .isKaydi: return "Metni oku"
        case .kesif:
            if k.durum == kesifEtiketi(.oyunBekliyor) { return "Oyunu seç" }
            if k.durum == kesifEtiketi(.turBekliyor) { return "Türü seç" }
            if k.durum == kesifEtiketi(.konuBekliyor) { return "Konu seç" }
            return "Senden bekliyor"
        default: return "Senden bekliyor"
        }
    }

    /// Kuyruk sırası çekirdek alanından ("2. sırada"); alan yoksa yalnız "Sırada".
    static func sirada(_ k: KenarKaydi) -> String { k.sira.map { "\($0). sırada" } ?? "Sırada" }

    /// Süren kayıt için canlı durumun adı (ilerleme okunmadıysa sunucunun bildirdiği adım ya da kısa durum).
    static func surenAdi(_ k: KenarKaydi, ilerleme: IsIlerlemesi?) -> String {
        if let a = ilerleme?.adim ?? k.adim { return adimAdi(a) }
        switch k.rota {
        case .kesif: return k.durum == kesifEtiketi(.taraniyor) ? "Konular taranıyor" : "Oyun aranıyor"
        default: return "Üretimde"
        }
    }

    /// Tamamlanmayan kaydın durumu cümle düzeninde ("hata" -> "Hata", "yarıda" -> "Yarıda kaldı").
    static func tamamlanmayan(_ k: KenarKaydi) -> String {
        if k.durum == "yarıda" { return "Yarıda kaldı" }
        return k.durum.prefix(1).uppercased(with: Locale(identifier: "tr_TR")) + k.durum.dropFirst()
    }

    /// Öksüz kart bırakmayan sütun sayısı: `adet`i tam bölen, `genislik`e `enAz` ile sığan en büyük sayı (en az 1).
    static func sutunlar(adet: Int, genislik: CGFloat, enAz: CGFloat, aralik: CGFloat) -> Int {
        guard adet > 1 else { return 1 }
        for c in stride(from: adet, through: 2, by: -1) where adet % c == 0 {
            if CGFloat(c) * enAz + CGFloat(c - 1) * aralik <= genislik { return c }
        }
        return 1
    }

    /// 12 sütunlu ızgarada `k` sütunluk genişlik.
    static func izgaraGenisligi(_ k: Int, toplam: CGFloat, oluk: CGFloat) -> CGFloat {
        let kol = (toplam - 11 * oluk) / 12
        return (CGFloat(k) * kol + CGFloat(k - 1) * oluk).rounded(.down)
    }

    /// Sığan afiş sayısı ve genişliği: en az `enAz` ile sığan kadar; az video varsa `enCok`a dek genişler.
    static func afisler(genislik: CGFloat, adet: Int, enAz: CGFloat, enCok: CGFloat, aralik: CGFloat) -> (sigan: Int, en: CGFloat) {
        let sigan = max(2, Int(((genislik + aralik) / (enAz + aralik)).rounded(.down)))
        let n = max(1, min(sigan, adet))
        return (sigan, min(enCok, max(enAz, ((genislik - CGFloat(n - 1) * aralik) / CGFloat(n)).rounded(.down))))
    }

    /// Afiş yüksekliği: 9:16; kısa ekranda gövde yüksekliğinin payına (en az `en * kirpma`) kırpılır, böylece ad ve tarih ilk ekranda kalır.
    static func afisYuksekligi(en: CGFloat, govdeYuksekligi: CGFloat, kirpma: CGFloat = Tema.Boy.afisKirpma, pay: CGFloat = Tema.Boy.afisYukOrani) -> CGFloat {
        let dogal = (en / Tema.Boy.afisOrani).rounded(.down)
        return min(dogal, max((en * kirpma).rounded(.down), (govdeYuksekligi * pay).rounded(.down)))
    }

    /// Aramanın neden kapalı olduğu (tek kaynak; kahramanın altında bir kez yazılır). Birden çok neden varsa hepsi yazılır.
    static func kapaliNedenleri(kilitli: Bool, diskAz: Bool, diskGb: Double?, ulasilamiyor: Bool) -> [String] {
        var n: [String] = []
        if kilitli { n.append("Kilit dosyası var; kilit kalkana dek yeni video başlatılamaz.") }
        if diskAz { n.append("Diskte yalnız \(diskBicimi(diskGb ?? 0)) kaldı (en az \(diskBicimi(DISK_ESIGI_GB)) gerekir); yer açılana dek yeni video başlatılamaz.") }
        if ulasilamiyor { n.append("Sunucuya ulaşılamıyor; bağlantı dönünce arama açılır.") }
        return n
    }
}

/// Kahraman arama mantığı (görünümden bağımsız, test edilebilir): çip yalnız metni yazar, arama yalnız `ara()` ile ve kapı açıkken.
@MainActor @Observable
final class KahramanModeli {
    var metin: String
    @ObservationIgnored private let nedenler: () -> [String]
    @ObservationIgnored private let etkin: (String) -> Bool
    @ObservationIgnored private let aramaYap: (String) -> Void

    init(metin: String = "", nedenler: @escaping () -> [String], etkin: @escaping (String) -> Bool, aramaYap: @escaping (String) -> Void) {
        self.metin = oyunAdiSinirla(metin)
        self.nedenler = nedenler
        self.etkin = etkin
        self.aramaYap = aramaYap
    }

    var kapaliNedenleri: [String] { nedenler() }
    var kapali: Bool { !nedenler().isEmpty }

    /// Çip: yalnız alana yazar, aramaz; kapalıyken de hiçbir şey olmaz.
    func cipSec(_ tamAd: String) { if !kapali { metin = oyunAdiSinirla(tamAd) } }

    func ara() {
        guard !kapali, etkin(metin) else { return }
        aramaYap(metin)
    }
}
