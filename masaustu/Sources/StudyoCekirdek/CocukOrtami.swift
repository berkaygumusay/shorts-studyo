import Foundation

public enum SunucuKipi: Equatable, Sendable { case motor, duman }

/// `STUDYO_SUNUCU=duman` yalnız `ARAYUZ_TEST=1` ve `UV_OFFLINE=1` ile birlikte kabul edilir; başka değer ya da eksik koşul hatadır.
public func sunucuKipiCoz(_ ortam: [String: String]) -> Result<SunucuKipi, AcilisHatasi> {
    guard let ham = ortam["STUDYO_SUNUCU"], !ham.isEmpty else { return .success(.motor) }
    guard ham == "duman" else {
        return .failure(AcilisHatasi(tur: .dumanKosulu, ileti: "STUDYO_SUNUCU yalnız \"duman\" olabilir."))
    }
    guard ortam["ARAYUZ_TEST"] == "1", ortam["UV_OFFLINE"] == "1" else {
        return .failure(AcilisHatasi(tur: .dumanKosulu, ileti: "Duman kipi için ARAYUZ_TEST=1 ve UV_OFFLINE=1 gerekir."))
    }
    return .success(.duman)
}

private let aynenGecenler = [
    "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "TMPDIR", "UV_CACHE_DIR", "UV_OFFLINE",
    "GTA6_TRANSKRIPT", "GTA6_WHISPER_MODEL", "GTA6_WHISPER_CPU",
    "MOTOR_DEPO", "MOTOR_ISLER", "MOTOR_KUYRUK", "MOTOR_INCELEME", "MOTOR_KESIF", "MOTOR_ISLENEN",
    "ARAYUZ_TEST",
]

/// Çocuk sürecin ortamı: yalnız izinli değişkenler. `PATH` sabittir (Finder'dan açılan uygulamanın PATH'i `npm`'i bulmaz).
/// `ARAYUZ_AJAN/SENARYO/PORT` önceliği: ortam (boş değil) > `ayarlar` > varsayılan.
public func cocukOrtami(surec: [String: String], ayarlar: StudyoAyarlari, depo: URL, ev: String, kip: SunucuKipi) -> [String: String] {
    var o: [String: String] = [:]
    for ad in aynenGecenler { if let d = surec[ad] { o[ad] = d } }
    if o["HOME"] == nil { o["HOME"] = ev }
    o["PATH"] = ["\(ev)/.local/bin", "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"].joined(separator: ":")
    if kip == .duman, let d = surec["DUMAN_KILITLE_SN"] { o["DUMAN_KILITLE_SN"] = d }

    func dolu(_ ad: String) -> String? { surec[ad].flatMap { $0.isEmpty ? nil : $0 } }
    o["ARAYUZ_AJAN"] = dolu("ARAYUZ_AJAN") ?? (ayarlar.ajanKipi.isEmpty ? StudyoAyarlari.varsayilanAjanKipi : ayarlar.ajanKipi)
    o["ARAYUZ_SENARYO"] = dolu("ARAYUZ_SENARYO") ?? ayarlar.senaryoDizini.flatMap { $0.isEmpty ? nil : $0 }
        ?? depo.appendingPathComponent("arayuz/test/kayitlar").path
    // Ortamdaki dolu değer olduğu gibi geçer: geçersizse sunucunun kendisi "ARAYUZ_PORT geçersiz" der (sessizce ayara düşmez).
    let ayarPortu = ayarlar.port.flatMap { (1...65535).contains($0) ? $0 : nil }
    o["ARAYUZ_PORT"] = dolu("ARAYUZ_PORT") ?? String(ayarPortu ?? 4317)
    return o
}
