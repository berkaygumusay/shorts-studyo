import Foundation
@testable import StudyoCekirdek

let ornekOyun = Oyun(ad: "Red Dead Redemption 2", kisaAd: "RDR2", takmaAdlar: [], yayinci: "Rockstar Games")

func kesifOrnegi(_ durum: KesifDurumu = .calisiyor, kimlik: String = "k1", oyun: Oyun? = ornekOyun, turler: [KesifTuru] = [],
                 secilenTur: String? = nil, konular: [Konu] = [], belirsiz: [Belirsiz] = [], hata: String? = nil) -> Kesif {
    Kesif(kimlik: kimlik, girdi: "rdr2", durum: durum, oyun: oyun, belirsiz: belirsiz, turler: turler, secilenTur: secilenTur,
          konular: konular, hata: hata, olusturma: "2026-11-23T10:00:00.000Z")
}

func konuOrnegi(_ aday: String, tiklanabilir: Bool = true) -> Konu {
    Konu(aday: aday, baslik: "Konu \(aday)", aciklama: "a", videolar: [], ekKaynaklar: [], videoKaynak: 2,
         tiklanabilir: tiklanabilir, nedenTiklanamaz: tiklanabilir ? nil : "tek kaynak", surprizbozan: false, onerilen: false)
}

func adimlarOrnegi(_ d: AdimDurumu = .bekliyor, _ ayrik: [Adim: AdimDurumu] = [:]) -> [Adim: AdimDurumu] {
    var s = Dictionary(uniqueKeysWithValues: Adim.allCases.map { ($0, d) })
    for (k, v) in ayrik { s[k] = v }
    return s
}

func isOrnegi(asama: Asama = .uretim, durum: IsDurumu = .calisiyor, adimlar: [Adim: AdimDurumu]? = nil, hata: IsHatasi? = nil,
              tukendi: Bool? = nil, sonRed: String? = nil, kurcalandi: Bool? = nil, paket: String? = nil) -> IsKaydi {
    IsKaydi(aday: "aday-1", oyun: ornekOyun, tur: "gizem", baslik: "RDR2 gizemi", kesif: "k1", asama: asama, durum: durum,
            adimlar: adimlar ?? adimlarOrnegi(), tukendi: tukendi, sonRed: sonRed, hata: hata,
            olusturma: "2026-11-23T10:00:00.000Z", guncelleme: "2026-11-23T10:40:00.000Z", paket: paket, kurcalandi: kurcalandi)
}

func isYanitiOrnegi(_ k: IsKaydi) -> IsYaniti { IsYaniti(kayit: k) }

func durumOrnegi(kesifler: [KesifOzeti] = [], isler: [IsOzeti] = [], calisan: String? = nil, bekleyenler: [String] = []) -> DurumYaniti {
    DurumYaniti(kesifler: kesifler, isler: isler, sira: Sira(calisan: calisan, bekleyenler: bekleyenler), diskBosGb: 50, kilitli: false)
}

func isOzetiOrnegi(ad: String, kesif: String = "k1", aday: String = "aday-1", guncelleme: String = "2026-11-23T10:00:00.000Z",
                   durum: IsDurumu = .calisiyor, asama: Asama = .uretim) -> IsOzeti {
    IsOzeti(ad: ad, aday: aday, baslik: "B \(ad)", tur: "gizem", oyun: ornekOyun, kesif: kesif, asama: asama, durum: durum, guncelleme: guncelleme)
}

/// Geçici `UserDefaults` alanı. Alan adı geçici dizindeki bir plist yoludur (CFPreferences mutlak yolu dosya olarak
/// kullanır): hiçbir şey `~/Library/Preferences`'a yazılmaz, yani kullanıcının Mac'inde `studyo.test.<UUID>` tercih
/// alanı oluşmaz. İş (başarı ya da hata) bitince alan `removePersistentDomain` ile silinir ve geçici dizin kaldırılır.
/// Makinedeki mevcut tercih alanlarına dokunulmaz.
func geciciAlan<T>(dizin: URL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("studyo-test-ayar-\(UUID().uuidString)"),
                   _ govde: (UserDefaults) throws -> T) rethrows -> T {
    try? FileManager.default.createDirectory(at: dizin, withIntermediateDirectories: true)
    let adi = dizin.appendingPathComponent("ayar").path
    let d = UserDefaults(suiteName: adi)!
    d.removePersistentDomain(forName: adi)
    defer {
        d.removePersistentDomain(forName: adi)
        try? FileManager.default.removeItem(at: dizin)
    }
    return try govde(d)
}
