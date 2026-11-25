import Foundation
import StudyoCekirdek

/// Ana sayfa satırlarının saf metin türetimleri (görünüm dosyalarından ayrı, test edilebilir).
enum AnaMetin {
    /// Oyunun baş harfleri (The/A/An/of atlanır): çok sözcükte ilk iki sözcüğün başı ("Elden Ring" -> "ER"), tek sözcükte ilk iki harf ("RDR2" -> "RD"); boşsa "?".
    static func basHarfler(_ ad: String) -> String {
        let tum = ad.split(whereSeparator: { $0.isWhitespace })
        let anlamli = tum.filter { !["the", "a", "an", "of"].contains($0.lowercased()) }
        let sozcukler = anlamli.isEmpty ? tum : anlamli
        let ham: String
        if sozcukler.count >= 2 { ham = sozcukler.prefix(2).compactMap { $0.first }.map(String.init).joined() }
        else { ham = sozcukler.first.map { String($0.prefix(2)) } ?? "" }
        return ham.isEmpty ? "?" : ham.uppercased(with: Locale(identifier: "tr_TR"))
    }

    /// "az önce", "5 dakika önce", "2 saat önce", "dün", "3 gün önce", sonra "24 Kasım"; zaman yoksa nil.
    static func yas(_ zaman: Date?, simdi: Date = Date()) -> String? {
        guard let z = zaman else { return nil }
        let f = simdi.timeIntervalSince(z)
        if f < 0 { return tarih(z) }
        if f < 60 { return "az önce" }
        if f < 3600 { return "\(Int(f / 60)) dakika önce" }
        if f < 86400 { return "\(Int(f / 3600)) saat önce" }
        if f < 2 * 86400 { return "dün" }
        if f < 7 * 86400 { return "\(Int(f / 86400)) gün önce" }
        return tarih(z, yilli: !Calendar.current.isDate(z, equalTo: simdi, toGranularity: .year))
    }

    static func tarih(_ z: Date, yilli: Bool = false) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "tr_TR")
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

    /// "sırada · 2" -> "2. sırada"; çözülemezse yalnız "Sırada".
    static func sirada(_ k: KenarKaydi) -> String {
        if let n = k.durum.split(separator: "·").last.flatMap({ Int($0.trimmingCharacters(in: .whitespaces)) }) { return "\(n). sırada" }
        return "Sırada"
    }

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

    /// Sığan afiş sayısı ve genişliği (gerçek 9:16 afişler satırı tam doldurur).
    static func afisler(genislik: CGFloat, enAz: CGFloat, aralik: CGFloat) -> (adet: Int, en: CGFloat) {
        let n = max(2, Int(((genislik + aralik) / (enAz + aralik)).rounded(.down)))
        return (n, ((genislik - CGFloat(n - 1) * aralik) / CGFloat(n)).rounded(.down))
    }
}
